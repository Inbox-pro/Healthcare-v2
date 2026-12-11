import { Test, TestingModule } from '@nestjs/testing';
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DoctorsService } from '../../backend/src/doctors/doctors.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('DoctorsService (Unit)', () => {
  let service: DoctorsService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [DoctorsService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<DoctorsService>(DoctorsService);
  });

  const echoUpdate = (base: any) =>
    mockPrisma.doctor.update.mockImplementationOnce(({ data }: any) => Promise.resolve({ ...base, ...data }));

  describe('listDoctors', () => {
    it('should return active doctors scoped to the caller hospital', async () => {
      mockPrisma.doctor.count.mockResolvedValue(1);
      mockPrisma.doctor.findMany.mockResolvedValue([
        {
          id: 'doc-1',
          name: 'Dr. Gregory House',
          specialization: 'Diagnostic Medicine',
          department: 'Diagnostics',
          hospitalId: 'hosp-1',
          isAvailable: true,
          status: 'Active',
        },
      ]);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listDoctors(staffUser, { limit: 10 });

      expect(result.total).toBe(1);
      expect(result.doctors[0]).toMatchObject({ name: 'Dr. Gregory House', _id: 'doc-1', isActive: true });
      const where = mockPrisma.doctor.findMany.mock.calls[0][0].where;
      expect(where).toMatchObject({ hospitalId: 'hosp-1', status: { not: 'Inactive' } });
    });
  });

  describe('getDoctorById', () => {
    it('should return doctor details when found', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-1', name: 'Dr. John Watson', hospitalId: 'hosp-1' });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getDoctorById(staffUser, 'doc-1');

      expect(result.name).toBe('Dr. John Watson');
    });

    it('should throw NotFoundException if doctor does not exist', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(null);
      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getDoctorById(staffUser, 'doc-999')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital doctor lookup', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-1', name: 'Dr. John Watson', hospitalId: 'hosp-OTHER' });
      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-MINE' };
      await expect(service.getDoctorById(staffUser, 'doc-1')).rejects.toThrow(ForbiddenException);
    });

    it("matches a doctor code only inside the caller's hospital (codes repeat across hospitals)", async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-1', name: 'Dr. A', hospitalId: 'hosp-1' });
      await service.getDoctorById({ id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' }, 'DOC-001');

      expect(mockPrisma.doctor.findFirst).toHaveBeenCalledWith({
        where: { OR: [{ id: 'DOC-001' }, { customId: 'DOC-001', hospitalId: 'hosp-1' }] },
      });
    });
  });

  describe('createDoctor', () => {
    const baseDto: any = {
      name: 'Dr. New',
      email: 'Doc@HMS.org',
      customId: 'DOC-102',
      specialization: 'Cardiology',
      qualification: 'MD',
      department: 'Cardiology',
      phone: '555-0100',
    };

    it('should throw ForbiddenException if user role is not authorized to create doctors', async () => {
      const unauthorizedUser = { id: 'usr-nurse', role: 'nurse', hospitalId: 'hosp-1' };
      await expect(service.createDoctor(unauthorizedUser, baseDto)).rejects.toThrow(ForbiddenException);
    });

    it('should throw ConflictException if the doctor code is already assigned', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrisma.doctor.findUnique.mockResolvedValue({ id: 'doc-existing' });
      const adminUser = { id: 'usr-admin', role: 'super_admin' };
      await expect(
        service.createDoctor(adminUser, { ...baseDto, customId: 'DOC-101', hospitalId: 'hosp-1' }),
      ).rejects.toThrow(
        ConflictException,
      );
      // The clash check is per hospital: another hospital may use the same code.
      expect(mockPrisma.doctor.findUnique).toHaveBeenCalledWith({
        where: { hospitalId_customId: { hospitalId: 'hosp-1', customId: 'DOC-101' } },
      });
    });

    it('should create the doctor in the admin hospital and resolve the department there', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrisma.doctor.findUnique.mockResolvedValue(null);
      mockPrisma.department.findFirst.mockResolvedValue({ id: 'dept-1', name: 'Cardiology' });
      mockPrisma.doctor.create.mockImplementation(({ data }: any) => Promise.resolve({ id: 'doc-new', ...data }));

      const admin = { id: 'admin-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.createDoctor(admin, baseDto);

      expect(mockPrisma.department.findFirst.mock.calls[0][0].where).toMatchObject({
        name: 'Cardiology',
        hospitalId: 'hosp-1',
      });
      const data = mockPrisma.doctor.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ hospitalId: 'hosp-1', departmentId: 'dept-1', email: 'doc@hms.org' });
      expect(result).toMatchObject({ id: 'doc-new', _id: 'doc-new' });
    });

    it('should reject an explicit departmentId from another hospital', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrisma.doctor.findUnique.mockResolvedValue(null);
      mockPrisma.department.findFirst
        .mockResolvedValueOnce(null) // not in the caller's hospital
        .mockResolvedValueOnce({ id: 'dept-x', hospitalId: 'hosp-2' }); // exists elsewhere

      const admin = { id: 'admin-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createDoctor(admin, { ...baseDto, departmentId: 'dept-x' }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.doctor.create).not.toHaveBeenCalled();
    });
  });

  describe('updateDoctor', () => {
    it('should throw ForbiddenException if a doctor tries to modify another doctor profile', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({
        id: 'doc-target',
        customId: 'DOC-T',
        name: 'Dr. Target',
        hospitalId: 'hosp-1',
      });

      const doctorUser = { id: 'usr-doc', role: 'doctor', doctorId: 'doc-other', hospitalId: 'hosp-1' };
      await expect(
        service.updateDoctor(doctorUser, 'doc-target', { consultationFee: 200 } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.doctor.update).not.toHaveBeenCalled();
    });
  });

  describe('setDoctorBlockStatus', () => {
    it('should update doctor blocked status and blockReason', async () => {
      const doctor = { id: 'doc-1', name: 'Dr. Watson', hospitalId: 'hosp-1', isBlocked: false, blockReason: '' };
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      echoUpdate(doctor);

      const adminUser = { id: 'admin-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const updated = await service.setDoctorBlockStatus(adminUser, 'doc-1', true, 'Pending license verification');

      expect(updated.isBlocked).toBe(true);
      expect(updated.blockReason).toBe('Pending license verification');
    });
  });

  describe('deleteDoctor', () => {
    it('should deactivate and archive doctor profile safely', async () => {
      const doctor = { id: 'doc-1', name: 'Dr. Watson', hospitalId: 'hosp-1', status: 'Active', isAvailable: true };
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      echoUpdate(doctor);

      const adminUser = { id: 'admin-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.deleteDoctor(adminUser, 'doc-1');

      expect(result.success).toBe(true);
      expect(result.doctor).toMatchObject({ status: 'Inactive', isActive: false, isAvailable: false });
      expect(mockPrisma.doctor.delete).not.toHaveBeenCalled();
    });
  });
});

describe('DoctorsService hardening', () => {
  let service: DoctorsService;
  let mockPrisma: any;

  const doctorH1 = { id: 'doc-1', customId: 'DOC-1', name: 'Dr. A', hospitalId: 'hosp-1', status: 'Active' };
  const baseDto: any = {
    name: 'Dr. New',
    email: 'doc@hms.org',
    customId: 'DOC-102',
    department: 'Cardiology',
    phone: '555-0100',
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new DoctorsService(mockPrisma);
  });

  describe('fail-closed tenant isolation', () => {
    it('listDoctors returns nothing for a user without a hospital', async () => {
      const result = await service.listDoctors({ id: 'r', role: 'receptionist', hospitalId: null });
      expect(result).toEqual({ doctors: [], total: 0 });
      expect(mockPrisma.doctor.findMany).not.toHaveBeenCalled();
    });

    it('getDoctorById denies a user without a hospital', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctorH1);
      await expect(
        service.getDoctorById({ id: 'r', role: 'receptionist', hospitalId: null }, 'doc-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('getDoctorById denies a doctor record without a hospital', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctorH1, hospitalId: null });
      await expect(
        service.getDoctorById({ id: 'r', role: 'receptionist', hospitalId: 'hosp-1' }, 'doc-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('super admin still reaches any doctor', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctorH1, hospitalId: null });
      await expect(service.getDoctorById({ id: 'sa', role: 'super_admin' }, 'doc-1')).resolves.toBeDefined();
    });

    it('createDoctor gives a super admin the default hospital when none is sent', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue({ id: 'hosp-default' });
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-default' });
      await service.createDoctor({ id: 'sa', role: 'super_admin' }, { ...baseDto, specialization: 'X', qualification: 'MD' });
      expect(mockPrisma.doctor.create.mock.calls[0][0].data.hospitalId).toBe('hosp-default');
    });

    it('createDoctor refuses when no hospital exists at all', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValue(null);
      await expect(
        service.createDoctor({ id: 'sa', role: 'super_admin' }, { ...baseDto, specialization: 'X', qualification: 'MD' }),
      ).rejects.toThrow(/hospitalId is required/);
      expect(mockPrisma.doctor.create).not.toHaveBeenCalled();
    });

    it('createDoctor refuses to link a user who has no hospital', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'doctor', hospitalId: null });
      await expect(
        service.createDoctor(
          { id: 'ha', role: 'hospital_admin', hospitalId: 'hosp-1' },
          { ...baseDto, specialization: 'X', qualification: 'MD', userId: 'u-1' },
        ),
      ).rejects.toThrow(/different hospital/);
    });
  });

  describe('doctor self-edit field restrictions', () => {
    const self = { id: 'u-doc', role: 'doctor', doctorId: 'doc-1', hospitalId: 'hosp-1' };

    it.each([
      [{ isBlocked: false }],
      [{ rating: 5 }],
      [{ totalConsultations: 9999 }],
      [{ status: 'Active' }],
      [{ consultationFee: 1 }],
      [{ licenseNumber: 'FAKE' }],
    ])('rejects %j', async (dto) => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctorH1);
      await expect(service.updateDoctor(self, 'doc-1', dto as any)).rejects.toThrow(/Restricted field/);
      expect(mockPrisma.doctor.update).not.toHaveBeenCalled();
    });

    it('allows schedule, availability and contact changes', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctorH1);
      await service.updateDoctor(self, 'doc-1', {
        isAvailable: false,
        phone: '555',
        opdDays: ['Monday'],
      } as any);
      expect(mockPrisma.doctor.update.mock.calls[0][0].data).toEqual({
        isAvailable: false,
        phone: '555',
        opdDays: ['Monday'],
      });
    });

    it('admins keep full edit rights', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctorH1);
      await service.updateDoctor({ id: 'ha', role: 'hospital_admin', hospitalId: 'hosp-1' }, 'doc-1', {
        consultationFee: 150,
      } as any);
      expect(mockPrisma.doctor.update.mock.calls[0][0].data).toEqual({ consultationFee: 150 });
    });
  });

  describe('createDoctor aliases', () => {
    const admin = { id: 'ha', role: 'hospital_admin', hospitalId: 'hosp-1' };

    beforeEach(() => {
      mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-1' });
    });

    it('accepts specialty / qualifications when the canonical fields are absent', async () => {
      await service.createDoctor(admin, { ...baseDto, specialty: ' Neurology ', qualifications: ' MBBS ' });
      expect(mockPrisma.doctor.create.mock.calls[0][0].data).toMatchObject({
        specialization: 'Neurology',
        qualification: 'MBBS',
      });
    });

    it('prefers the canonical field when both are sent', async () => {
      await service.createDoctor(admin, {
        ...baseDto,
        specialization: 'Cardiology',
        specialty: 'Ignored',
        qualification: 'MD',
        qualifications: 'Ignored',
      });
      expect(mockPrisma.doctor.create.mock.calls[0][0].data).toMatchObject({
        specialization: 'Cardiology',
        qualification: 'MD',
      });
    });

    it('maps a doctor-code unique violation from a concurrent create to 409', async () => {
      mockPrisma.doctor.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['customId'] } }),
      );
      await expect(
        service.createDoctor(admin, { ...baseDto, specialization: 'X', qualification: 'MD' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});

describe('Doctor DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const { BlockDoctorDto, CreateDoctorDto } = require('../../backend/src/doctors/dto');

  const base = { customId: 'D-1', name: 'Dr', department: 'X', email: 'd@x.org', phone: '1' };

  it('CreateDoctorDto accepts either spelling but requires one of each pair', async () => {
    expect(await validate(plainToInstance(CreateDoctorDto, { ...base, specialty: 'S', qualifications: 'Q' }))).toHaveLength(0);
    expect(await validate(plainToInstance(CreateDoctorDto, { ...base, specialization: 'S', qualification: 'Q' }))).toHaveLength(0);
    const errors = await validate(plainToInstance(CreateDoctorDto, { ...base }));
    const props = errors.map((e: any) => e.property);
    expect(props).toEqual(expect.arrayContaining(['specialization', 'qualification']));
  });

  it('BlockDoctorDto rejects a non-boolean or missing isBlocked', async () => {
    expect(await validate(plainToInstance(BlockDoctorDto, { isBlocked: 'false' }))).not.toHaveLength(0);
    expect(await validate(plainToInstance(BlockDoctorDto, {}))).not.toHaveLength(0);
    expect(await validate(plainToInstance(BlockDoctorDto, { isBlocked: false, blockReason: 'ok' }))).toHaveLength(0);
  });
});
