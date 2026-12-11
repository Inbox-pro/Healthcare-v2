import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConsultationsService } from '../../backend/src/consultations/consultations.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('ConsultationsService (Unit)', () => {
  let service: ConsultationsService;
  let mockPrisma: any;
  let mockOwnershipService: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    mockOwnershipService = {
      isDoctorAssignedToPatient: jest.fn().mockResolvedValue(true),
      isPatientOwner: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultationsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<ConsultationsService>(ConsultationsService);
  });

  describe('listConsultations', () => {
    it('should throw ForbiddenException if patient attempts to view consultations of another patient', async () => {
      const patientUser = { id: 'usr-p1', role: 'patient', patientId: 'pat-1', patientCode: 'P-101' };
      await expect(
        service.listConsultations(patientUser, { patientId: 'pat-DIFFERENT' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if doctor attempts to view consultations of another doctor', async () => {
      const doctorUser = { id: 'usr-d1', role: 'doctor', doctorId: 'doc-1', doctorCode: 'DOC-101' };
      await expect(
        service.listConsultations(doctorUser, { doctorId: 'doc-DIFFERENT' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return paginated consultations scoped to user hospital', async () => {
      mockPrisma.consultation.count.mockResolvedValue(1);
      mockPrisma.consultation.findMany.mockResolvedValue([
        {
          id: 'c-1',
          customId: 'CON-1001',
          diagnosis: 'Acute Bronchitis',
          clinicalNotes: 'Rest',
          patient: { customId: 'P-1', firstName: 'Jane', lastName: 'Doe' },
          doctor: { customId: 'DOC-1', name: 'Dr. Gregory House', department: 'General Medicine' },
        },
      ]);

      const staffUser = { id: 'admin-1', role: 'hospital_admin', hospitalId: '507f1f77bcf86cd799439011' };
      const result = await service.listConsultations(staffUser, { page: 1, limit: 10 } as any);

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.data[0]).toMatchObject({
        diagnosis: 'Acute Bronchitis',
        _id: 'c-1',
        patientName: 'Jane Doe',
        doctorName: 'Dr. Gregory House',
        treatmentPlan: 'Rest',
      });
      const where = mockPrisma.consultation.findMany.mock.calls[0][0].where;
      expect(where.AND).toContainEqual({ hospitalId: '507f1f77bcf86cd799439011' });
    });
  });

  describe('getConsultationById', () => {
    it('should throw NotFoundException if consultation is not found', async () => {
      mockPrisma.consultation.findFirst.mockResolvedValue(null);

      const adminUser = { id: 'admin-1', role: 'super_admin' };
      await expect(service.getConsultationById(adminUser, 'con-999')).rejects.toThrow(NotFoundException);
    });

    it('should return sanitized consultation when found and authorized', async () => {
      const consultation = {
        id: '507f1f77bcf86cd799439012',
        customId: 'CON-1001',
        patient: { firstName: 'Jane', lastName: 'Doe' },
        diagnosis: 'Hypertension',
        hospitalId: '507f1f77bcf86cd799439011',
      };
      mockPrisma.consultation.findFirst.mockResolvedValue(consultation);

      const adminUser = { id: 'admin-1', role: 'hospital_admin', hospitalId: '507f1f77bcf86cd799439011' };
      const result = await service.getConsultationById(adminUser, '507f1f77bcf86cd799439012');

      expect(result).toBeDefined();
      expect(result.customId).toBe('CON-1001');
    });

    it('should throw ForbiddenException if patient does not own the consultation', async () => {
      const consultation = {
        id: '507f1f77bcf86cd799439012',
        patientId: '507f1f77bcf86cd799439099',
        patient: { customId: 'PAT-999', firstName: 'X', lastName: 'Y' },
      };
      mockPrisma.consultation.findFirst.mockResolvedValue(consultation);

      const patientUser = { id: 'usr-p', role: 'patient', patientId: '507f1f77bcf86cd799439011', patientCode: 'PAT-101' };
      await expect(service.getConsultationById(patientUser, '507f1f77bcf86cd799439012')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('finalizeConsultation', () => {
    it('should throw ForbiddenException if unauthorized role attempts to finalize', async () => {
      const unauthorizedUser = { id: 'usr-nurse', role: 'nurse', hospitalId: 'hosp-1' };
      await expect(
        service.finalizeConsultation(unauthorizedUser, {} as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if doctor attempts to finalize under another doctor identity', async () => {
      const doctorUser = { id: 'usr-d1', role: 'doctor', doctorId: 'doc-1', hospitalId: 'hosp-1' };
      await expect(
        service.finalizeConsultation(doctorUser, { doctorId: 'doc-OTHER' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if doctorId is missing for hospital admin finalize', async () => {
      const adminUser = { id: 'usr-admin', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.finalizeConsultation(adminUser, { doctorId: '' } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });
});


describe('ConsultationsService hardening', () => {
  let service: ConsultationsService;
  let mockPrisma: any;

  const docA = { id: 'doc-a', customId: 'DOC-A', name: 'Dr A', hospitalId: 'hosp-a', status: 'Active', isBlocked: false };
  const patA = { id: 'pat-a', customId: 'PAT-A', firstName: 'Pat', lastName: 'A', hospitalId: 'hosp-a', isActive: true };
  const apptA = { id: 'apt-a', customId: 'APT-A', hospitalId: 'hosp-a', patientId: 'pat-a', doctorId: 'doc-a', status: 'In_Consultation' };
  const doctorUser = { id: 'usr-doc-a', role: 'doctor', doctorId: 'doc-a', doctorCode: 'DOC-A', hospitalId: 'hosp-a' };
  const admin = { id: 'adm', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const baseDto: any = {
    patientId: 'pat-a',
    doctorId: 'doc-a',
    date: '2026-12-09',
    chiefComplaint: 'Cough',
    diagnosis: 'Bronchitis',
  };

  /** Wires doctor/patient/appointment lookups to the given records. */
  const world = (o: { doctor?: any; patient?: any; appointment?: any } = {}) => {
    const doctor = 'doctor' in o ? o.doctor : docA;
    const patient = 'patient' in o ? o.patient : patA;
    const appointment = 'appointment' in o ? o.appointment : apptA;
    mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
    mockPrisma.patient.findFirst.mockResolvedValue(patient);
    mockPrisma.appointment.findFirst.mockResolvedValue(appointment);
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new ConsultationsService({} as any, mockPrisma);
  });

  describe('finalizeConsultation cross-hospital checks', () => {
    it.each([
      ['doctor', { doctor: { ...docA, hospitalId: 'hosp-b' } }, /Doctor belongs to a different hospital/],
      ['patient', { patient: { ...patA, hospitalId: 'hosp-b' } }, /Patient belongs to a different hospital/],
      ['appointment', { appointment: { ...apptA, hospitalId: 'hosp-b' } }, /Appointment belongs to a different hospital/],
      ['doctor without a hospital', { doctor: { ...docA, hospitalId: null } }, /Doctor belongs/],
      ['patient without a hospital', { patient: { ...patA, hospitalId: null } }, /Patient belongs/],
    ])('refuses a %s from another hospital', async (_label, setup, msg) => {
      world(setup as any);
      await expect(
        service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'apt-a' }),
      ).rejects.toThrow(msg);
      expect(mockPrisma.consultation.create).not.toHaveBeenCalled();
    });

    it('refuses an appointment that belongs to another patient or doctor', async () => {
      world({ appointment: { ...apptA, patientId: 'pat-z' } });
      await expect(service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'apt-a' })).rejects.toThrow(
        /does not belong to this patient/,
      );
      world({ appointment: { ...apptA, doctorId: 'doc-z' } });
      await expect(service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'apt-a' })).rejects.toThrow(
        /different doctor/,
      );
    });

    it('refuses an unknown or cancelled appointment instead of ignoring it', async () => {
      world({ appointment: null });
      await expect(service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'nope' })).rejects.toThrow(
        NotFoundException,
      );
      world({ appointment: { ...apptA, status: 'Cancelled' } });
      await expect(service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'apt-a' })).rejects.toThrow(
        /cancelled or no-show/,
      );
    });

    it('refuses an inactive patient or blocked doctor', async () => {
      world({ patient: { ...patA, isActive: false } });
      await expect(service.finalizeConsultation(admin, baseDto)).rejects.toThrow(/inactive or archived patient/);
      world({ doctor: { ...docA, isBlocked: true } });
      await expect(service.finalizeConsultation(admin, baseDto)).rejects.toThrow(/inactive or blocked doctor/);
    });

    it('super admin without a hospital uses the patient hospital, never an arbitrary one', async () => {
      world({ appointment: null });
      const r = await service.finalizeConsultation({ id: 'sa', role: 'super_admin' }, baseDto);
      expect(r.data.consultation.hospitalId).toBe('hosp-a');
      expect(mockPrisma.hospital.findFirst).not.toHaveBeenCalled();

      world({ appointment: null, patient: { ...patA, hospitalId: null } });
      await expect(service.finalizeConsultation({ id: 'sa', role: 'super_admin' }, baseDto)).rejects.toThrow(
        /supply hospitalId/,
      );
    });
  });

  describe('existing consultation for the appointment', () => {
    it('createConsultation refuses to overwrite another doctor\'s consultation', async () => {
      world();
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', doctorId: 'doc-other', status: 'Completed' });
      await expect(
        service.createConsultation(admin, { ...baseDto, appointmentId: 'apt-a' }),
      ).rejects.toThrow(/another doctor/);
      expect(mockPrisma.consultation.update).not.toHaveBeenCalled();
    });

    it('createConsultation updates the existing one and completes the appointment, in one transaction', async () => {
      world();
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', doctorId: 'doc-a', status: 'In_Consultation', clinicalNotes: 'x' });
      await service.createConsultation(doctorUser, { ...baseDto, appointmentId: 'apt-a' });
      expect(mockPrisma.$transaction).toHaveBeenCalled();
      expect(mockPrisma.consultation.update.mock.calls[0][0].data.status).toBe('Completed');
      expect(mockPrisma.appointment.update).toHaveBeenCalledWith({
        where: { id: 'apt-a' },
        data: { status: 'Completed' },
      });
    });

    it('a cancelled consultation is not rewritten', async () => {
      world();
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', doctorId: 'doc-a', status: 'Cancelled' });
      await expect(service.createConsultation(admin, { ...baseDto, appointmentId: 'apt-a' })).rejects.toThrow(
        /cancelled/,
      );
    });

    it('a draft does not complete the appointment', async () => {
      world();
      await service.createConsultation(admin, { ...baseDto, appointmentId: 'apt-a', status: 'Draft' });
      expect(mockPrisma.appointment.update).not.toHaveBeenCalled();
    });

    it('finalize also refuses another doctor\'s consultation for the appointment', async () => {
      world();
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', doctorId: 'doc-other', status: 'Completed' });
      await expect(
        service.finalizeConsultation(admin, { ...baseDto, appointmentId: 'apt-a' }),
      ).rejects.toThrow(/another doctor/);
    });

    it('finalize without an appointment only dedupes against unlinked, non-cancelled consultations', async () => {
      world({ appointment: null });
      await service.finalizeConsultation(admin, baseDto);
      expect(mockPrisma.consultation.findFirst.mock.calls[0][0].where).toEqual({
        appointmentId: null,
        patientId: 'pat-a',
        doctorId: 'doc-a',
        date: '2026-12-09',
        status: { not: 'Cancelled' },
      });
    });
  });

  describe('radiology orders', () => {
    const rad = (testName: string, extra: any = {}) => ({ testName, modality: 'X-Ray', bodyPart: 'Chest', ...extra });

    it('creates one order with every requested study, tied to the consultation', async () => {
      world({ appointment: null });
      mockPrisma.imagingTest.findFirst.mockImplementation(({ where }: any) =>
        Promise.resolve(
          JSON.stringify(where).includes('Chest X-Ray')
            ? { id: 'img-1', customId: 'IMG-1', code: 'CXR', name: 'Chest X-Ray', modality: 'X-Ray', bodyPart: 'Chest', price: 50 }
            : null,
        ),
      );
      await service.finalizeConsultation(admin, {
        ...baseDto,
        radiologyInvestigations: [rad('Chest X-Ray'), rad('Knee MRI', { modality: 'MRI', bodyPart: 'Knee' }), rad('chest x-ray')],
      });

      expect(mockPrisma.radiologyOrder.findMany.mock.calls[0][0].where).toEqual({ consultationId: 'mock-pg-id' });
      expect(mockPrisma.radiologyOrder.create).toHaveBeenCalledTimes(1);
      const data = mockPrisma.radiologyOrder.create.mock.calls[0][0].data;
      expect(data.tests.map((t: any) => t.testName)).toEqual(['Chest X-Ray', 'Knee MRI']);
      expect(data.consultationId).toBe('mock-pg-id');
      expect(data.imagingTestId).toBe('img-1');
      expect(data.totalAmount).toBe(50);
      // The catalog is never extended from a consultation.
      expect(mockPrisma.imagingTest.create).not.toHaveBeenCalled();
    });

    it('a retry adds only the missing studies to the still-open order', async () => {
      world({ appointment: null });
      mockPrisma.radiologyOrder.findMany.mockResolvedValue([
        { id: 'rad-1', status: 'Ordered', testName: 'Chest X-Ray', tests: [{ testName: 'Chest X-Ray', price: 0 }] },
      ]);
      await service.finalizeConsultation(admin, {
        ...baseDto,
        radiologyInvestigations: [rad('Chest X-Ray'), rad('Knee MRI')],
      });
      expect(mockPrisma.radiologyOrder.create).not.toHaveBeenCalled();
      const upd = mockPrisma.radiologyOrder.update.mock.calls[0][0];
      expect(upd.where).toEqual({ id: 'rad-1' });
      expect(upd.data.tests.map((t: any) => t.testName)).toEqual(['Chest X-Ray', 'Knee MRI']);
    });

    it('a retry with nothing new changes nothing; an order in progress gets a new order for new studies', async () => {
      world({ appointment: null });
      mockPrisma.radiologyOrder.findMany.mockResolvedValue([
        { id: 'rad-1', status: 'Scheduled', testName: 'Chest X-Ray', tests: [{ testName: 'Chest X-Ray' }] },
      ]);
      await service.finalizeConsultation(admin, { ...baseDto, radiologyInvestigations: [rad('Chest X-Ray')] });
      expect(mockPrisma.radiologyOrder.create).not.toHaveBeenCalled();
      expect(mockPrisma.radiologyOrder.update).not.toHaveBeenCalled();

      await service.finalizeConsultation(admin, { ...baseDto, radiologyInvestigations: [rad('Knee MRI')] });
      expect(mockPrisma.radiologyOrder.create).toHaveBeenCalledTimes(1);
      expect(mockPrisma.radiologyOrder.create.mock.calls[0][0].data.tests.map((t: any) => t.testName)).toEqual(['Knee MRI']);
    });

    it('an explicit imaging test id must exist in the hospital catalog', async () => {
      world({ appointment: null });
      await expect(
        service.finalizeConsultation(admin, { ...baseDto, radiologyInvestigations: [rad('X', { testId: 'IMG-404' })] }),
      ).rejects.toThrow(/not found in this hospital's catalog/);
    });
  });

  describe('status vocabulary', () => {
    it('list filter for In Progress also matches legacy In_Consultation rows', async () => {
      await service.listConsultations(admin, { status: 'In Progress' } as any);
      expect(mockPrisma.consultation.findMany.mock.calls[0][0].where.AND).toContainEqual({
        status: { in: ['In Progress', 'In_Consultation', 'In Consultation'] },
      });
    });

    it('legacy rows are returned as In Progress', async () => {
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', hospitalId: 'hosp-a', doctorId: 'doc-a', status: 'In_Consultation' });
      const c = await service.getConsultationById(admin, 'c-1');
      expect(c.status).toBe('In Progress');
    });

    it('the DTOs accept the appointment-style spelling and store the canonical one', async () => {
      const { plainToInstance } = require('class-transformer');
      const { validate } = require('class-validator');
      const dto = require('../../backend/src/consultations/dto');
      for (const cls of [dto.UpdateConsultationStatusDto, dto.UpdateConsultationDto]) {
        const inst = plainToInstance(cls, { status: 'In_Consultation' });
        expect(await validate(inst)).toHaveLength(0);
        expect(inst.status).toBe('In Progress');
        expect(await validate(plainToInstance(cls, { status: 'Bogus' }))).not.toHaveLength(0);
      }
      const q = plainToInstance(dto.ConsultationQueryDto, { status: 'in progress' });
      expect(await validate(q)).toHaveLength(0);
      expect(q.status).toBe('In Progress');
    });
  });

  describe('updateConsultation fields', () => {
    const existing = { id: 'c-1', hospitalId: 'hosp-a', doctorId: 'doc-a', status: 'Completed' };

    it('saves clinicalNotes and an explicit followUpDate', async () => {
      mockPrisma.consultation.findFirst.mockResolvedValue(existing);
      await service.updateConsultation(admin, 'c-1', {
        clinicalNotes: ' Rest ',
        treatmentPlan: 'ignored when clinicalNotes is sent',
        followUpDate: '2027-01-15',
        followUpDays: 30,
      } as any);
      expect(mockPrisma.consultation.update.mock.calls[0][0].data).toMatchObject({
        clinicalNotes: 'Rest',
        followUpDate: '2027-01-15',
        followUpDays: 30,
      });
    });

    it('the DTO accepts the fields and validates the date', async () => {
      const { plainToInstance } = require('class-transformer');
      const { validate } = require('class-validator');
      const { UpdateConsultationDto } = require('../../backend/src/consultations/dto');
      const ok = await validate(plainToInstance(UpdateConsultationDto, { clinicalNotes: 'x', followUpDate: '2027-01-15' }), {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      expect(ok).toHaveLength(0);
      const bad = await validate(plainToInstance(UpdateConsultationDto, { followUpDate: '2027-02-30' }));
      expect(bad.map((e: any) => e.property)).toContain('followUpDate');
    });
  });

  describe('fail-closed access', () => {
    it('staff without a hospital cannot read a consultation', async () => {
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', hospitalId: 'hosp-a', doctorId: 'doc-a' });
      await expect(
        service.getConsultationById({ id: 'u', role: 'hospital_admin', hospitalId: null }, 'c-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('a consultation without a hospital is refused to hospital staff', async () => {
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', hospitalId: null, doctorId: 'doc-a' });
      await expect(service.getConsultationById(admin, 'c-1')).rejects.toThrow(ForbiddenException);
    });

    it('staff without a hospital list nothing', async () => {
      const r = await service.listConsultations({ id: 'u', role: 'hospital_admin', hospitalId: null }, {} as any);
      expect(r.data).toEqual([]);
      expect(mockPrisma.consultation.findMany).not.toHaveBeenCalled();
    });

    it('a doctor without doctorId can see consultations stored under their user id', async () => {
      const doc = { id: 'usr-9', role: 'doctor', hospitalId: 'hosp-a' };
      mockPrisma.consultation.findFirst.mockResolvedValue({ id: 'c-1', hospitalId: 'hosp-a', doctorId: 'usr-9' });
      await expect(service.getConsultationById(doc, 'c-1')).resolves.toBeDefined();

      await service.listConsultations(doc, {} as any);
      expect(mockPrisma.consultation.findMany.mock.calls[0][0].where.AND).toContainEqual({ OR: [{ doctorId: 'usr-9' }] });
    });
  });
});
