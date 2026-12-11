import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { EmergencyService } from '../../backend/src/emergency/emergency.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('EmergencyService (Unit)', () => {
  let service: EmergencyService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmergencyService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<EmergencyService>(EmergencyService);
  });

  describe('listCases', () => {
    it('should throw ForbiddenException if patient attempts to view another patient emergency cases', async () => {
      const patientUser = { id: 'usr-p', role: 'patient', patientId: 'pat-1' };
      await expect(
        service.listCases(patientUser, { patientId: 'pat-OTHER' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return list of emergency cases filtered by hospital', async () => {
      const mockCases = [
        {
          id: 'emg-1',
          customId: 'EMG-101',
          patientName: 'John Doe',
          triagePriority: 'High',
          status: 'Triage',
          hospitalId: 'hosp-1',
        },
      ];
      mockPrisma.emergency.findMany.mockResolvedValue(mockCases);
      mockPrisma.emergency.count.mockResolvedValue(1);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listCases(staffUser, {});

      expect(result).toBeDefined();
      expect(result.cases.length).toBe(1);
      expect(result.cases[0].triagePriority).toBe('High');
      expect(result.total).toBe(1);
    });
  });

  describe('getCaseById', () => {
    it('should throw NotFoundException if emergency case does not exist', async () => {
      mockPrisma.emergency.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getCaseById(staffUser, 'emg-404')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital case lookup', async () => {
      const erCase = {
        id: 'emg-1',
        hospitalId: 'hosp-OTHER',
      };
      mockPrisma.emergency.findFirst.mockResolvedValue(erCase);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-MINE' };
      await expect(service.getCaseById(staffUser, 'emg-1')).rejects.toThrow(ForbiddenException);
    });

    it('should return emergency case when found and authorized', async () => {
      const erCase = {
        id: 'emg-1',
        customId: 'EMG-101',
        patientName: 'Sarah Connor',
        triagePriority: 'Immediate',
        hospitalId: 'hosp-1',
      };
      mockPrisma.emergency.findFirst.mockResolvedValue(erCase);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getCaseById(staffUser, 'emg-1');

      expect(result).toBeDefined();
      expect(result.customId).toBe('EMG-101');
    });
  });

  describe('createCase', () => {
    it('should throw ForbiddenException if patient belongs to another hospital', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({
        id: 'pat-1',
        hospitalId: 'hosp-OTHER',
      });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createCase(staffUser, {
          patientId: 'pat-1',
          chiefComplaint: 'Chest pain',
        } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should successfully create emergency case with triage category', async () => {
      const createdCase = {
        id: 'emg-new',
        customId: 'EMG-999',
        patientName: 'Arthur Dent',
        chiefComplaint: 'Acute allergic reaction',
        triagePriority: 'High',
        status: 'Triage',
        hospitalId: 'hosp-1',
      };
      mockPrisma.emergency.create.mockResolvedValue(createdCase);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.createCase(staffUser, {
        patientName: 'Arthur Dent',
        chiefComplaint: 'Acute allergic reaction',
        triagePriority: 'High',
      } as any);

      expect(result).toBeDefined();
      expect(result.id).toBe('emg-new');
      expect(mockPrisma.emergency.create).toHaveBeenCalled();
    });
  });
});


describe('EmergencyService hardening', () => {
  const { ConflictException } = require('@nestjs/common');
  let service: EmergencyService;
  let mockPrisma: any;

  const nurse = { id: 'u-n', role: 'nurse', hospitalId: 'hosp-a' };
  const erCase = {
    id: 'er-1', customId: 'EMG-1', hospitalId: 'hosp-a', patientId: 'pat-1', patientName: 'Jo',
    status: 'Stabilized', assignedDoctorId: 'doc-1', assignedDoctorName: 'Dr A',
  };
  const freeBed = { id: 'bed-1', bedNumber: 'ICU-1', hospitalId: 'hosp-a', wardType: 'ICU', status: 'Available' };
  const baseDto: any = { patientName: 'Jo', age: 30, chiefComplaint: 'Chest pain' };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new EmergencyService(mockPrisma);
    jest.spyOn((service as any), 'createAuditLog').mockResolvedValue(undefined);
  });

  describe('transferCase', () => {
    beforeEach(() => {
      mockPrisma.emergency.findFirst.mockResolvedValue(erCase);
    });

    it('only looks up beds in the case hospital', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue(null);
      await expect(service.transferCase(nurse, 'er-1', { destination: 'ICU', bedId: 'bed-other-hosp' })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockPrisma.bed.findFirst.mock.calls[0][0].where).toEqual({
        hospitalId: 'hosp-a',
        OR: [{ id: 'bed-other-hosp' }, { customId: 'bed-other-hosp' }],
      });
      expect(mockPrisma.emergency.updateMany).not.toHaveBeenCalled();
    });

    it('never overwrites an occupied bed; the failure is not swallowed', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue({ ...freeBed, status: 'Occupied' });
      mockPrisma.bed.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.transferCase(nurse, 'er-1', { destination: 'ICU', bedId: 'bed-1' })).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrisma.bed.updateMany.mock.calls[0][0].where).toEqual({
        id: 'bed-1', hospitalId: 'hosp-a', status: 'Available',
      });
    });

    it('occupies an available bed with the patient and doctor', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue(freeBed);
      await service.transferCase(nurse, 'er-1', { destination: 'ICU', bedId: 'bed-1', wardType: 'ICU', notes: 'O2 4L' });
      expect(mockPrisma.bed.updateMany.mock.calls[0][0].data).toMatchObject({
        status: 'Occupied', patientId: 'pat-1', patientName: 'Jo', doctorId: 'doc-1',
      });
      expect((service as any).createAuditLog).toHaveBeenCalledWith(
        nurse,
        'EMERGENCY_CASE_TRANSFERRED',
        expect.stringMatching(/bed ICU-1 \(ICU\).*notes: O2 4L/),
      );
    });

    it('checks the requested ward against the bed', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue({ ...freeBed, wardType: 'General Ward' });
      await expect(
        service.transferCase(nurse, 'er-1', { destination: 'ICU', bedId: 'bed-1', wardType: 'ICU' }),
      ).rejects.toThrow(/not the requested ward ICU/);
    });

    it('refuses a second transfer, including a concurrent one', async () => {
      mockPrisma.emergency.findFirst.mockResolvedValue({ ...erCase, status: 'Transferred' });
      await expect(service.transferCase(nurse, 'er-1', { destination: 'IPD' })).rejects.toThrow(/already|transferred/);

      mockPrisma.emergency.findFirst.mockResolvedValue(erCase);
      mockPrisma.emergency.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.transferCase(nurse, 'er-1', { destination: 'IPD' })).rejects.toThrow(ConflictException);
    });

    it('refuses another hospital, and staff without a hospital', async () => {
      await expect(
        service.transferCase({ id: 'x', role: 'nurse', hospitalId: 'hosp-b' }, 'er-1', { destination: 'IPD' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.transferCase({ id: 'x', role: 'nurse', hospitalId: null }, 'er-1', { destination: 'IPD' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createCase', () => {
    it('refuses a patient id that does not exist', async () => {
      await expect(service.createCase(nurse, { ...baseDto, patientId: 'ghost' })).rejects.toThrow(NotFoundException);
      expect(mockPrisma.emergency.create).not.toHaveBeenCalled();
    });

    it('stores the resolved patient id when given a patient code', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue({ id: 'pat-1', customId: 'PAT-1', hospitalId: 'hosp-a' });
      await service.createCase(nurse, { ...baseDto, patientId: 'PAT-1' });
      expect(mockPrisma.emergency.create.mock.calls[0][0].data.patientId).toBe('pat-1');
    });

    it('refuses a doctor from another hospital, unknown, or inactive', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-b', name: 'B', hospitalId: 'hosp-b', status: 'Active' });
      await expect(service.createCase(nurse, { ...baseDto, assignedDoctorId: 'doc-b' })).rejects.toThrow(
        /different hospital/,
      );
      mockPrisma.doctor.findFirst.mockResolvedValue(null);
      await expect(service.createCase(nurse, { ...baseDto, assignedDoctorId: 'ghost' })).rejects.toThrow(NotFoundException);
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-a', name: 'A', hospitalId: 'hosp-a', status: 'Inactive' });
      await expect(service.createCase(nurse, { ...baseDto, assignedDoctorId: 'doc-a' })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockPrisma.emergency.create).not.toHaveBeenCalled();
    });

    it('stores the doctor record id and name', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-a', customId: 'DOC-A', name: 'Dr A', hospitalId: 'hosp-a', status: 'Active' });
      await service.createCase(nurse, { ...baseDto, assignedDoctorId: 'DOC-A', assignedDoctorName: 'typed name' });
      expect(mockPrisma.emergency.create.mock.calls[0][0].data).toMatchObject({
        assignedDoctorId: 'doc-a',
        assignedDoctorName: 'Dr A',
      });
    });

    it('staff without a hospital cannot register cases; super admin needs a patient or doctor to place one', async () => {
      await expect(service.createCase({ id: 'x', role: 'nurse' }, baseDto)).rejects.toThrow(ForbiddenException);
      await expect(service.createCase({ id: 'sa', role: 'super_admin' }, baseDto)).rejects.toThrow(
        /Cannot determine the hospital/,
      );
      mockPrisma.patient.findFirst.mockResolvedValue({ id: 'pat-1', hospitalId: 'hosp-a' });
      await service.createCase({ id: 'sa', role: 'super_admin' }, { ...baseDto, patientId: 'pat-1' });
      expect(mockPrisma.emergency.create.mock.calls[0][0].data.hospitalId).toBe('hosp-a');
    });
  });

  describe('getStats', () => {
    it('a patient only gets figures for their own cases', async () => {
      await service.getStats({ id: 'p', role: 'patient', hospitalId: 'hosp-a', patientId: 'pat-1' });
      for (const call of mockPrisma.emergency.count.mock.calls) {
        expect(call[0].where).toMatchObject({ hospitalId: 'hosp-a', patientId: 'pat-1' });
      }
    });

    it('a patient without a patient record, or staff without a hospital, get zeros', async () => {
      const zero = { total: 0, triage: 0, critical: 0, admitted: 0, transferred: 0 };
      await expect(service.getStats({ id: 'p', role: 'patient', hospitalId: 'hosp-a' })).resolves.toEqual(zero);
      await expect(service.getStats({ id: 'n', role: 'nurse' })).resolves.toEqual(zero);
      expect(mockPrisma.emergency.count).not.toHaveBeenCalled();
    });
  });

  describe('pagination', () => {
    it('never passes NaN to Prisma, even for unvalidated input', async () => {
      await service.listCases(nurse, { limit: 'abc', skip: 'xyz' } as any);
      const args = mockPrisma.emergency.findMany.mock.calls[0][0];
      expect(args.take).toBe(50);
      expect(args.skip).toBe(0);
    });

    it('the query DTO rejects non-numeric limit/skip and converts numeric ones', async () => {
      const { plainToInstance } = require('class-transformer');
      const { validate } = require('class-validator');
      const { EmergencyQueryDto } = require('../../backend/src/emergency/dto');
      const bad = await validate(plainToInstance(EmergencyQueryDto, { limit: 'abc', skip: '-1' }));
      expect(bad.map((e: any) => e.property).sort()).toEqual(['limit', 'skip']);
      const ok = plainToInstance(EmergencyQueryDto, { limit: '20', skip: '40' });
      expect(await validate(ok)).toHaveLength(0);
      expect(ok.limit).toBe(20);
    });

    it('staff without a hospital list nothing', async () => {
      const r = await service.listCases({ id: 'x', role: 'nurse' }, {} as any);
      expect(r.cases).toEqual([]);
      expect(mockPrisma.emergency.findMany).not.toHaveBeenCalled();
    });
  });

  describe('status changes', () => {
    it('a transferred case cannot be edited', async () => {
      mockPrisma.emergency.findFirst.mockResolvedValue({ ...erCase, status: 'Transferred' });
      await expect(service.updateStatus(nurse, 'er-1', { status: 'Treating' })).rejects.toThrow(BadRequestException);
      await expect(service.updateTriage(nurse, 'er-1', { triagePriority: 'High' })).rejects.toThrow(BadRequestException);
    });
  });
});

describe('Emergency DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const dto = require('../../backend/src/emergency/dto');
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e: any) => e.property);
  const base = { patientName: 'Jo', age: 30, chiefComplaint: 'x' };

  it('status must be a known value; Transferred only via the transfer endpoint', async () => {
    expect(await props(dto.CreateEmergencyDto, { ...base, status: 'In Treatment' })).toEqual([]);
    expect(await props(dto.CreateEmergencyDto, { ...base, status: 'Bogus' })).toContain('status');
    expect(await props(dto.UpdateEmergencyStatusDto, { status: 'Transferred' })).toContain('status');
    expect(await props(dto.UpdateEmergencyTriageDto, { status: 'Bogus' })).toContain('status');
    expect(await props(dto.EmergencyQueryDto, { status: 'Transferred' })).toEqual([]);
  });

  it('vitals are validated as a nested object', async () => {
    expect(await props(dto.CreateEmergencyDto, { ...base, vitals: { bp: '150/95', hr: 110, temp: 98.6, spo2: 92, rr: 24 } })).toEqual([]);
    for (const bad of [{ spo2: 140 }, { hr: 'fast' }, { bp: 'high' }, { temp: 500 }]) {
      const errs = await validate(plainToInstance(dto.CreateEmergencyDto, { ...base, vitals: bad }));
      expect(errs.map((e: any) => e.property)).toContain('vitals');
    }
    const triage = await validate(plainToInstance(dto.UpdateEmergencyTriageDto, { vitals: { spo2: -1 } }));
    expect(triage.map((e: any) => e.property)).toContain('vitals');
  });

  it('transfer destination and ward are checked', async () => {
    expect(await props(dto.TransferEmergencyDto, { destination: 'ICU', wardType: 'ICU' })).toEqual([]);
    expect(await props(dto.TransferEmergencyDto, { destination: 'Moon' })).toContain('destination');
    expect(await props(dto.TransferEmergencyDto, { destination: 'IPD', wardType: 'Basement' })).toContain('wardType');
  });
});
