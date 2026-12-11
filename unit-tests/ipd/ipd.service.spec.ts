import { Test, TestingModule } from '@nestjs/testing';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { IpdService } from '../../backend/src/ipd/ipd.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

const HOSP_A = 'hosp-a';
const HOSP_B = 'hosp-b';

describe('IpdService (Unit)', () => {
  let service: IpdService;
  let mockPrisma: any;

  const staffUser = { id: 'usr-staff', role: 'hospital_admin', hospitalId: HOSP_A };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    const mockOwnershipService = {
      isDoctorAssignedToPatient: jest.fn().mockResolvedValue(true),
      isPatientOwner: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IpdService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<IpdService>(IpdService);
  });

  describe('createAdmission', () => {
    const doctor = { id: 'doc-1', customId: 'DOC-1', name: 'Gregory House', hospitalId: HOSP_A, status: 'Active', department: 'Diagnostics' };
    const patient = { id: 'pat-1', customId: 'PAT-1', firstName: 'Jane', lastName: 'Doe', hospitalId: HOSP_A, isActive: true, age: 40, gender: 'Female' };

    it('should throw ForbiddenException if user role is not authorized to admit patients', async () => {
      await expect(
        service.createAdmission({ id: 'usr-pat', role: 'patient' }, {} as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if doctor does not exist', async () => {
      await expect(
        service.createAdmission(staffUser, { doctorId: 'doc-404' } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if doctor belongs to another hospital facility', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctor, hospitalId: HOSP_B });
      const doctorUser = { id: 'usr-doc', role: 'doctor', hospitalId: HOSP_A, doctorId: 'doc-1' };
      await expect(
        service.createAdmission(doctorUser, { doctorId: 'doc-1' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should also enforce doctor hospital isolation for hospital admins', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ ...doctor, hospitalId: HOSP_B });
      await expect(
        service.createAdmission(staffUser, { doctorId: 'doc-1', patientId: 'pat-1' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject a second active admission for the same patient', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.iPDAdmission.findFirst.mockResolvedValueOnce({ id: 'adm-old', customId: 'IPD-OLD' });
      await expect(
        service.createAdmission(staffUser, { doctorId: 'doc-1', patientId: 'pat-1', reasonForAdmission: 'x' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should create the admission, mark the patient Inpatient and return API status spelling', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.iPDAdmission.findFirst
        .mockResolvedValueOnce(null) // no active admission
        .mockResolvedValueOnce(null) // re-check inside the transaction, under the patient row lock
        .mockImplementationOnce(() =>
          Promise.resolve({ id: 'mock-pg-id', status: 'Admitted', patientId: 'pat-1', patient, doctor, departmentName: 'Diagnostics' }),
        );

      const result = await service.createAdmission(staffUser, {
        doctorId: 'doc-1',
        patientId: 'pat-1',
        reasonForAdmission: 'Observation',
      } as any);

      const createArgs = mockPrisma.iPDAdmission.create.mock.calls[0][0].data;
      expect(createArgs.hospitalId).toBe(HOSP_A);
      expect(createArgs.patientName).toBe('Jane Doe');
      expect(createArgs.doctorName).toBe('Dr. Gregory House');
      expect(createArgs.status).toBe('Admitted');
      expect(mockPrisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { status: 'Inpatient' } });
      expect(result._id).toBe('mock-pg-id');
      expect(result.patientCustomId).toBe('PAT-1');
      expect(result.department).toBe('Diagnostics');
    });

    it('should fail with Conflict when the requested bed is taken concurrently', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctor);
      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.bed.findFirst.mockResolvedValue({ id: 'bed-1', bedNumber: 'B-1', status: 'Available', hospitalId: HOSP_A, roomId: 'room-1' });
      mockPrisma.bed.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.createAdmission(staffUser, { doctorId: 'doc-1', patientId: 'pat-1', bedId: 'bed-1', reasonForAdmission: 'x' } as any),
      ).rejects.toThrow(ConflictException);
      // The patient row is updated first (to lock it) inside the same transaction, so losing the
      // bed race rolls that update back together with the admission.
      expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
      expect(mockPrisma.iPDAdmission.create).toHaveBeenCalledTimes(1);
    });
  });

  describe('getAdmissionById', () => {
    it('should throw NotFoundException if admission does not exist', async () => {
      await expect(
        service.getAdmissionById({ id: 'usr-admin', role: 'super_admin' }, 'adm-999'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if user belongs to another hospital', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ id: 'adm-1', hospitalId: HOSP_B, status: 'Admitted' });
      await expect(service.getAdmissionById(staffUser, 'adm-1')).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a patient from reading another patient admission', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({
        id: 'adm-1', hospitalId: HOSP_A, patientId: 'pat-2', patient: { customId: 'PAT-2' }, status: 'Admitted',
      });
      const patientUser = { id: 'usr-p', role: 'patient', hospitalId: HOSP_A, patientId: 'pat-1', patientCode: 'PAT-1' };
      await expect(service.getAdmissionById(patientUser, 'adm-1')).rejects.toThrow(ForbiddenException);
    });

    it('should map the DB status enum to the API spelling', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ id: 'adm-1', hospitalId: HOSP_A, status: 'Ready_for_Discharge' });
      const result = await service.getAdmissionById(staffUser, 'adm-1');
      expect(result.status).toBe('Ready for Discharge');
    });
  });

  describe('listAdmissions', () => {
    it('should keep the patient scope when a search term is given', async () => {
      const patientUser = { id: 'usr-p', role: 'patient', hospitalId: HOSP_A, patientId: 'pat-1' };
      await service.listAdmissions(patientUser, { search: 'Doe' } as any);

      const where = mockPrisma.iPDAdmission.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(
        expect.arrayContaining([
          { OR: [{ patientId: 'pat-1' }] },
          { hospitalId: HOSP_A },
        ]),
      );
      expect(where.AND.length).toBe(3);
    });

    it('should translate a status filter to the DB enum', async () => {
      await service.listAdmissions(staffUser, { status: 'Bed Assigned' } as any);
      const where = mockPrisma.iPDAdmission.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(expect.arrayContaining([{ status: 'Bed_Assigned' }]));
    });
  });

  describe('listBeds & bed management', () => {
    it('should return bed list scoped to hospital facility', async () => {
      mockPrisma.bed.findMany.mockResolvedValue([
        { id: 'bed-1', bedNumber: 'B-101', status: 'Available', hospitalId: HOSP_A, patientName: null },
      ]);
      mockPrisma.bed.count.mockResolvedValue(1);

      const result = await service.listBeds(staffUser, { page: 1, limit: 10 } as any);

      expect(mockPrisma.bed.findMany.mock.calls[0][0].where).toEqual({ AND: [{ hospitalId: HOSP_A }] });
      expect(result.data.length).toBe(1);
      expect(result.data[0].bedNumber).toBe('B-101');
      expect(result.data[0]._id).toBe('bed-1');
    });

    it('should throw NotFoundException if bed does not exist on getBedById', async () => {
      await expect(service.getBedById(staffUser, 'bed-404')).rejects.toThrow(NotFoundException);
    });

    it('should update bed status successfully', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue({ id: 'bed-1', bedNumber: 'B-101', status: 'Available', hospitalId: HOSP_A });

      const result = await service.updateBedStatus(staffUser, 'bed-1', { status: 'Maintenance' } as any);

      expect(mockPrisma.bed.update).toHaveBeenCalledWith({ where: { id: 'bed-1' }, data: { status: 'Maintenance' } });
      expect(result.status).toBe('Maintenance');
    });

    it('should refuse to free an occupied bed that still has a patient', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue({
        id: 'bed-1', bedNumber: 'B-101', status: 'Occupied', hospitalId: HOSP_A, patientId: 'pat-1', admissionId: 'adm-1',
      });
      await expect(
        service.updateBedStatus(staffUser, 'bed-1', { status: 'Available' } as any),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.bed.update).not.toHaveBeenCalled();
    });

    it('should require a hospital for super admins creating a bed', async () => {
      await expect(
        service.createBed({ id: 'sa', role: 'super_admin' }, { bedNumber: 'B-1', roomNumber: '101' } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('assignBed', () => {
    it('should throw Conflict when the bed was taken concurrently', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ id: 'adm-1', hospitalId: HOSP_A, status: 'Admitted', patientId: 'pat-1' });
      mockPrisma.bed.findFirst.mockResolvedValue({ id: 'bed-1', bedNumber: 'B-1', hospitalId: HOSP_A, roomId: 'room-1' });
      mockPrisma.bed.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.assignBed(staffUser, 'adm-1', { bedId: 'bed-1' } as any),
      ).rejects.toThrow(ConflictException);
      expect(mockPrisma.iPDAdmission.update).not.toHaveBeenCalled();
    });
  });

  describe('updateVital', () => {
    it('should require a correction reason', async () => {
      mockPrisma.vital.findFirst.mockResolvedValue({ id: 'v-1', hospitalId: HOSP_A });
      await expect(
        service.updateVital(staffUser, 'v-1', { temperature: 38 } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getDischargeSummary', () => {
    it('should throw NotFoundException if discharge summary is not found', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ id: 'adm-1', hospitalId: HOSP_A, status: 'Admitted' });
      await expect(service.getDischargeSummary(staffUser, 'adm-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateDischargeStatus', () => {
    it('should release the bed and discharge the admission and patient on approval', async () => {
      mockPrisma.dischargeSummary.findFirst.mockResolvedValue({
        id: 'dis-1',
        hospitalId: HOSP_A,
        doctorId: 'doc-1',
        dischargeDate: '2026-12-07',
        admission: { id: 'adm-1', status: 'Ready_for_Discharge', bedId: 'bed-1', patientId: 'pat-1' },
      });

      await service.updateDischargeStatus(staffUser, 'dis-1', { status: 'Approved' } as any);

      // The bed is released only while it is still held by this admission.
      expect(mockPrisma.bed.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'bed-1', OR: [{ admissionId: 'adm-1' }, { admissionId: null }] },
          data: expect.objectContaining({ status: 'Available', patientId: null }),
        }),
      );
      // The admission is closed only if still open, so concurrent discharges cannot both run.
      expect(mockPrisma.iPDAdmission.updateMany).toHaveBeenCalledWith({
        where: { id: 'adm-1', status: { in: expect.arrayContaining(['Ready_for_Discharge']) } },
        data: { status: 'Discharged', dischargeDate: '2026-12-07' },
      });
      expect(mockPrisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { status: 'Discharged' } });
    });
  });
});

describe('IpdService hardening', () => {
  let service: IpdService;
  let mockPrisma: any;

  const admin = { id: 'adm-u', role: 'hospital_admin', hospitalId: HOSP_A };
  const ownDoctor = { id: 'u-d1', role: 'doctor', hospitalId: HOSP_A, doctorId: 'doc-1', doctorCode: 'DOC-1' };
  const otherDoctor = { id: 'u-d2', role: 'doctor', hospitalId: HOSP_A, doctorId: 'doc-2', doctorCode: 'DOC-2' };
  const admission = {
    id: 'adm-1',
    customId: 'IPD-1',
    hospitalId: HOSP_A,
    patientId: 'pat-1',
    patientName: 'Jane Doe',
    doctorId: 'doc-1',
    attendingDoctorId: 'doc-1',
    status: 'Bed_Assigned',
    bedId: 'bed-1',
    bedNumber: 'B-1',
    doctor: { customId: 'DOC-1' },
    patient: { customId: 'PAT-1' },
  };
  const occupiedBed = {
    id: 'bed-1', bedNumber: 'B-1', hospitalId: HOSP_A, roomId: 'room-1', roomNumber: '101', wardType: 'ICU',
    status: 'Occupied', patientId: 'pat-1', patientName: 'Jane Doe', admissionId: 'adm-1', doctorName: 'Dr. A',
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    service = new IpdService({} as any, mockPrisma);
  });

  describe('bed PHI for patients', () => {
    it('hides another patient\'s occupancy on list and get', async () => {
      mockPrisma.bed.findMany.mockResolvedValue([occupiedBed]);
      mockPrisma.bed.findFirst.mockResolvedValue(occupiedBed);
      const patient = { id: 'u-p', role: 'patient', hospitalId: HOSP_A, patientId: 'pat-OTHER' };

      const list = await service.listBeds(patient, {} as any);
      const one = await service.getBedById(patient, 'bed-1');
      for (const bed of [list.data[0], one]) {
        expect(bed.status).toBe('Occupied');
        expect(bed.currentPatientName).toBeNull();
        expect(bed.patientName).toBeNull();
        expect(bed.currentAdmissionId).toBeNull();
        expect(bed.currentPatientId).toBeNull();
        expect(bed.assignedDoctorName).toBeNull();
      }
    });

    it('still shows a patient their own bed, and staff see everything', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue(occupiedBed);
      const own = await service.getBedById({ id: 'u-p', role: 'patient', hospitalId: HOSP_A, patientId: 'pat-1' }, 'bed-1');
      expect(own.currentPatientName).toBe('Jane Doe');
      const staff = await service.getBedById(admin, 'bed-1');
      expect(staff.currentAdmissionId).toBe('adm-1');
    });

    it('patients cannot search beds by occupant name', async () => {
      await service.listBeds({ id: 'u-p', role: 'patient', hospitalId: HOSP_A, patientId: 'x' }, { search: 'Jane' } as any);
      const where = JSON.stringify(mockPrisma.bed.findMany.mock.calls[0][0].where);
      expect(where).not.toContain('patientName');
    });
  });

  describe('doctor assignment on mutations', () => {
    beforeEach(() => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
    });

    it.each([
      ['updateAdmission', (svc: IpdService, u: any) => svc.updateAdmission(u, 'adm-1', { notes: 'x' } as any)],
      ['updateAdmissionStatus', (svc: IpdService, u: any) => svc.updateAdmissionStatus(u, 'adm-1', { status: 'Under Treatment' } as any)],
      ['assignBed', (svc: IpdService, u: any) => svc.assignBed(u, 'adm-1', { bedId: 'bed-2' } as any)],
      ['transferPatient', (svc: IpdService, u: any) => svc.transferPatient(u, 'adm-1', { newBedId: 'bed-2', reason: 'x' } as any)],
      ['recordVitals', (svc: IpdService, u: any) => svc.recordVitals(u, 'adm-1', { temperature: 37 } as any)],
      ['createDischargeSummary', (svc: IpdService, u: any) => svc.createDischargeSummary(u, 'adm-1', { dischargeDate: '2026-12-10', finalDiagnosis: 'x' } as any)],
    ])('%s refuses a doctor not assigned to the admission', async (_name, call) => {
      await expect(call(service, otherDoctor)).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.iPDAdmission.update).not.toHaveBeenCalled();
      expect(mockPrisma.iPDAdmission.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.vital.create).not.toHaveBeenCalled();
      expect(mockPrisma.dischargeSummary.create).not.toHaveBeenCalled();
    });

    it('the assigned doctor can still update', async () => {
      await service.updateAdmission(ownDoctor, 'adm-1', { notes: 'x' } as any);
      expect(mockPrisma.iPDAdmission.update).toHaveBeenCalled();
    });

    it('updateVital and updateDischargeSummary check the doctor too', async () => {
      mockPrisma.vital.findFirst.mockResolvedValue({ id: 'v-1', hospitalId: HOSP_A, admission });
      await expect(
        service.updateVital(otherDoctor, 'v-1', { correctionReason: 'typo', temperature: 38 } as any),
      ).rejects.toThrow(ForbiddenException);

      mockPrisma.dischargeSummary.findFirst.mockResolvedValue({
        id: 'dis-1', hospitalId: HOSP_A, doctorId: 'doc-1', status: 'Draft', admission, doctor: { customId: 'DOC-1' },
      });
      await expect(service.updateDischargeSummary(otherDoctor, 'dis-1', { notes: 'x' } as any)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('updateBedStatus: a doctor may only touch beds of their own patients', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue(occupiedBed);
      await expect(service.updateBedStatus(otherDoctor, 'bed-1', { status: 'Reserved' } as any)).rejects.toThrow(
        ForbiddenException,
      );
      mockPrisma.bed.findFirst.mockResolvedValue({ ...occupiedBed, status: 'Available', admissionId: null, patientId: null });
      await expect(service.updateBedStatus(ownDoctor, 'bed-1', { status: 'Reserved' } as any)).rejects.toThrow(
        /occupied by patients in their care/,
      );
    });
  });

  describe('updateAdmissionStatus side effects', () => {
    it('Discharged releases the bed and marks the patient Discharged', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      await service.updateAdmissionStatus(admin, 'adm-1', { status: 'Discharged' } as any);
      expect(mockPrisma.iPDAdmission.updateMany.mock.calls[0][0].data.status).toBe('Discharged');
      expect(mockPrisma.bed.updateMany.mock.calls[0][0].where.id).toBe('bed-1');
      expect(mockPrisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { status: 'Discharged' } });
    });

    it('Cancelled without a bed still returns the patient to Active', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ ...admission, status: 'Admitted', bedId: null });
      await service.updateAdmissionStatus(admin, 'adm-1', { status: 'Cancelled' } as any);
      expect(mockPrisma.bed.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { status: 'Active' } });
    });

    it('repeating a terminal status is a no-op; changing it is refused', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ ...admission, status: 'Discharged' });
      await service.updateAdmissionStatus(admin, 'adm-1', { status: 'Discharged' } as any);
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
      await expect(
        service.updateAdmissionStatus(admin, 'adm-1', { status: 'Admitted' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('a concurrent change makes the status update fail instead of silently overwriting', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      mockPrisma.iPDAdmission.updateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.updateAdmissionStatus(admin, 'adm-1', { status: 'Discharged' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('Transferred and bed-less Bed Assigned must go through the bed endpoints', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ ...admission, status: 'Admitted', bedId: null });
      await expect(service.updateAdmissionStatus(admin, 'adm-1', { status: 'Bed Assigned' } as any)).rejects.toThrow(
        /bed allocation endpoint/,
      );
      await expect(service.updateAdmissionStatus(admin, 'adm-1', { status: 'Transferred' } as any)).rejects.toThrow(
        /transfer endpoint/,
      );
    });
  });

  describe('races', () => {
    const freeBed = { id: 'bed-2', bedNumber: 'B-2', hospitalId: HOSP_A, roomId: 'room-1', roomNumber: '101', wardType: 'ICU', status: 'Available' };

    it('assignBed claims the admission conditionally on the bed it was read with', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      mockPrisma.bed.findFirst.mockResolvedValue(freeBed);
      await service.assignBed(admin, 'adm-1', { bedId: 'bed-2' } as any);
      const claim = mockPrisma.iPDAdmission.updateMany.mock.calls[0][0];
      expect(claim.where).toMatchObject({ id: 'adm-1', bedId: 'bed-1' });
      expect(claim.data.bedId).toBe('bed-2');
      // The old bed is released only while still held by this admission.
      expect(mockPrisma.bed.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'bed-1', OR: [{ admissionId: 'adm-1' }, { admissionId: null }] } }),
      );
    });

    it('a lost race on the admission aborts the whole move (no bed is occupied)', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      mockPrisma.bed.findFirst.mockResolvedValue(freeBed);
      mockPrisma.iPDAdmission.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.transferPatient(admin, 'adm-1', { newBedId: 'bed-2', reason: 'x' } as any)).rejects.toThrow(
        ConflictException,
      );
      expect(mockPrisma.bed.updateMany).not.toHaveBeenCalled();
    });

    it('transfer to the same bed is refused', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      mockPrisma.bed.findFirst.mockResolvedValue(occupiedBed);
      await expect(service.transferPatient(admin, 'adm-1', { newBedId: 'bed-1', reason: 'x' } as any)).rejects.toThrow(
        /already in this bed/,
      );
    });

    it('createAdmission locks the patient row and re-checks for an active admission inside the transaction', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-1', name: 'A', hospitalId: HOSP_A, status: 'Active' });
      mockPrisma.patient.findFirst.mockResolvedValue({ id: 'pat-1', firstName: 'J', lastName: 'D', hospitalId: HOSP_A, isActive: true });
      mockPrisma.iPDAdmission.findFirst
        .mockResolvedValueOnce(null) // pre-check passes
        .mockResolvedValueOnce({ id: 'adm-concurrent', customId: 'IPD-C' }); // a concurrent admission committed meanwhile
      await expect(
        service.createAdmission(admin, { doctorId: 'doc-1', patientId: 'pat-1', reasonForAdmission: 'x' } as any),
      ).rejects.toThrow(/IPD-C/);
      expect(mockPrisma.patient.update.mock.invocationCallOrder[0]).toBeLessThan(
        mockPrisma.iPDAdmission.findFirst.mock.invocationCallOrder[1],
      );
      expect(mockPrisma.iPDAdmission.create).not.toHaveBeenCalled();
    });
  });

  describe('discharge summary workflow', () => {
    it('refuses to author or approve for a cancelled admission', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue({ ...admission, status: 'Cancelled' });
      await expect(
        service.createDischargeSummary(admin, 'adm-1', { dischargeDate: '2026-12-10', finalDiagnosis: 'x' } as any),
      ).rejects.toThrow(/cancelled admission/);

      mockPrisma.dischargeSummary.findFirst.mockResolvedValue({
        id: 'dis-1', hospitalId: HOSP_A, doctorId: 'doc-1', status: 'Draft', admission: { ...admission, status: 'Cancelled' },
      });
      await expect(service.updateDischargeStatus(admin, 'dis-1', { status: 'Approved' } as any)).rejects.toThrow(
        /cancelled admission/,
      );
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });

    it('creating a summary as Approved executes the discharge', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      await service.createDischargeSummary(admin, 'adm-1', {
        dischargeDate: '2026-12-10',
        finalDiagnosis: 'Recovered',
        status: 'Approved',
      } as any);
      expect(mockPrisma.dischargeSummary.create.mock.calls[0][0].data).toMatchObject({ status: 'Approved', approvedBy: expect.any(String) });
      expect(mockPrisma.iPDAdmission.updateMany.mock.calls[0][0].data).toEqual({ status: 'Discharged', dischargeDate: '2026-12-10' });
      expect(mockPrisma.patient.update).toHaveBeenCalledWith({ where: { id: 'pat-1' }, data: { status: 'Discharged' } });
    });

    it('a Draft summary only moves the admission to Ready for Discharge', async () => {
      mockPrisma.iPDAdmission.findFirst.mockResolvedValue(admission);
      await service.createDischargeSummary(admin, 'adm-1', { dischargeDate: '2026-12-10', finalDiagnosis: 'x' } as any);
      expect(mockPrisma.iPDAdmission.update).toHaveBeenCalledWith({ where: { id: 'adm-1' }, data: { status: 'Ready_for_Discharge' } });
      expect(mockPrisma.patient.update).not.toHaveBeenCalled();
    });

    it('persists approval remarks in notes and refuses changes to a final summary', async () => {
      mockPrisma.dischargeSummary.findFirst.mockResolvedValue({
        id: 'dis-1', hospitalId: HOSP_A, doctorId: 'doc-1', status: 'Draft', notes: 'Prior note',
        admission: { ...admission, status: 'Discharged' },
      });
      await service.updateDischargeStatus(admin, 'dis-1', { status: 'Finalized', remarks: 'Checked meds' } as any);
      const notes = mockPrisma.dischargeSummary.update.mock.calls[0][0].data.notes;
      expect(notes).toMatch(/^Prior note\n\[Finalized by .+\] Checked meds$/);

      mockPrisma.dischargeSummary.findFirst.mockResolvedValue({
        id: 'dis-1', hospitalId: HOSP_A, doctorId: 'doc-1', status: 'Discharged', admission,
      });
      await expect(service.updateDischargeStatus(admin, 'dis-1', { status: 'Approved' } as any)).rejects.toThrow(
        /already final/,
      );
    });
  });

  describe('beds and rooms', () => {
    it('updateBed refuses a room number that does not exist instead of leaving roomId stale', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue({ ...occupiedBed, admissionId: null, patientId: null, status: 'Available' });
      await expect(service.updateBed(admin, 'bed-1', { roomNumber: '999' } as any)).rejects.toThrow(/Room '999' not found/);
      expect(mockPrisma.bed.update).not.toHaveBeenCalled();
    });

    it('updateBed honours roomId and ward, and moves the occupying admission with the bed', async () => {
      mockPrisma.bed.findFirst.mockResolvedValue(occupiedBed);
      mockPrisma.room.findFirst.mockResolvedValue({ id: 'room-2', roomNumber: '202', hospitalId: HOSP_A });
      await service.updateBed(admin, 'bed-1', { roomId: 'room-2', ward: 'General Ward' } as any);
      expect(mockPrisma.bed.update.mock.calls[0][0].data).toMatchObject({
        roomId: 'room-2',
        roomNumber: '202',
        wardType: 'General Ward',
      });
      expect(mockPrisma.iPDAdmission.updateMany).toHaveBeenCalledWith({
        where: { id: 'adm-1', bedId: 'bed-1' },
        data: { roomId: 'room-2', roomNumber: '202', wardType: 'General Ward' },
      });
    });

    it('createBed refuses an unknown roomId rather than silently using roomNumber', async () => {
      mockPrisma.room.findFirst.mockResolvedValue(null);
      await expect(
        service.createBed(admin, { bedNumber: 'B-9', roomId: 'room-x', roomNumber: '101' } as any),
      ).rejects.toThrow(/Room 'room-x' not found/);
    });

    it('createBed accepts ward as an alias of wardType', async () => {
      mockPrisma.room.findFirst.mockResolvedValue({ id: 'room-1', roomNumber: '101', hospitalId: HOSP_A, wardType: 'ICU' });
      await service.createBed(admin, { bedNumber: 'B-9', roomNumber: '101', ward: 'Maternity' } as any);
      expect(mockPrisma.bed.create.mock.calls[0][0].data.wardType).toBe('Maternity');
    });

    it('listRooms honours type/roomType, floor and (super admin) hospitalId', async () => {
      await service.listRooms({ id: 'sa', role: 'super_admin' }, { type: 'ICU', floor: 2, hospitalId: HOSP_B } as any);
      expect(mockPrisma.room.findMany.mock.calls[0][0].where.AND).toEqual(
        expect.arrayContaining([{ hospitalId: HOSP_B }, { wardType: 'ICU' }, { floor: 2 }]),
      );
    });

    it('lists return nothing to staff without a hospital', async () => {
      const u = { id: 'x', role: 'nurse', hospitalId: null };
      await service.listBeds(u, {} as any);
      await service.listRooms(u, {} as any);
      await service.listAdmissions(u, {} as any);
      for (const d of [mockPrisma.bed, mockPrisma.room, mockPrisma.iPDAdmission]) {
        expect(d.findMany.mock.calls[0][0].where.AND).toContainEqual({ id: { in: [] } });
      }
    });

    it('a non-super-admin hospitalId query parameter cannot widen the scope', async () => {
      await service.listBeds(admin, { hospitalId: HOSP_B } as any);
      expect(mockPrisma.bed.findMany.mock.calls[0][0].where.AND).toEqual([{ hospitalId: HOSP_A }]);
    });
  });
});

describe('IPD DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const dto = require('../../backend/src/ipd/dto');
  const strict = { whitelist: true, forbidNonWhitelisted: true };

  it('IpdQueryDto accepts hospitalId, roomType, type and floor, and does not force limit=20', async () => {
    const q = plainToInstance(dto.IpdQueryDto, { hospitalId: 'h', roomType: 'ICU', type: 'ICU', floor: '2', limit: '200' });
    expect(await validate(q, strict)).toHaveLength(0);
    expect(q.floor).toBe(2);
    expect(plainToInstance(dto.IpdQueryDto, {}).limit).toBeUndefined();
  });

  it('bed DTOs reject unpersisted department fields and validate ward', async () => {
    for (const cls of [dto.CreateBedDto, dto.UpdateBedDto]) {
      const errs = await validate(plainToInstance(cls, { bedNumber: 'B', roomNumber: '1', departmentId: 'd' }), strict);
      expect(errs.map((e: any) => e.property)).toContain('departmentId');
      const bad = await validate(plainToInstance(cls, { bedNumber: 'B', roomNumber: '1', ward: 'Basement' }), strict);
      expect(bad.map((e: any) => e.property)).toContain('ward');
    }
  });

  it('CreateBedDto needs roomNumber only when roomId is absent', async () => {
    expect(await validate(plainToInstance(dto.CreateBedDto, { bedNumber: 'B', roomId: 'r' }), strict)).toHaveLength(0);
    const errs = await validate(plainToInstance(dto.CreateBedDto, { bedNumber: 'B' }), strict);
    expect(errs.map((e: any) => e.property)).toContain('roomNumber');
  });
});
