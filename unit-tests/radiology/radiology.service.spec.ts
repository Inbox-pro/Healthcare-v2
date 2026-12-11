import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { RadiologyService } from '../../backend/src/radiology/radiology.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

const HOSP_A = 'hosp-a';
const HOSP_B = 'hosp-b';

describe('RadiologyService (Unit)', () => {
  let service: RadiologyService;
  let mockPrisma: any;

  const adminUser = { id: 'usr-admin', role: 'hospital_admin', hospitalId: HOSP_A };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    const mockOwnershipService = {
      isDoctorAssignedToPatient: jest.fn().mockResolvedValue(true),
      isPatientOwner: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RadiologyService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<RadiologyService>(RadiologyService);
  });

  describe('listTests', () => {
    it('should return paginated list of imaging tests scoped to the hospital', async () => {
      mockPrisma.imagingTest.findMany.mockResolvedValue([
        { id: 'img-1', name: 'Chest X-Ray', code: 'XR-CHEST', hospitalId: HOSP_A, preparationNotes: 'None' },
      ]);
      mockPrisma.imagingTest.count.mockResolvedValue(1);

      const result = await service.listTests(adminUser, { page: 1, limit: 10 } as any);

      expect(mockPrisma.imagingTest.findMany.mock.calls[0][0].where).toEqual({ hospitalId: HOSP_A, isArchived: false });
      expect(result.data.length).toBe(1);
      expect(result.data[0]._id).toBe('img-1');
      expect(result.data[0].preparationInstructions).toBe('None');
      expect(result.pagination.total).toBe(1);
    });
  });

  describe('getTestById', () => {
    it('should throw NotFoundException if imaging test is not found', async () => {
      await expect(service.getTestById(adminUser, 'missing')).rejects.toThrow(NotFoundException);
    });

    it('should return test details when found', async () => {
      mockPrisma.imagingTest.findFirst.mockResolvedValue({ id: 'img-1', name: 'Chest X-Ray', hospitalId: HOSP_A });
      const result = await service.getTestById(adminUser, 'img-1');
      expect(result.name).toBe('Chest X-Ray');
    });

    it('should throw ForbiddenException on cross-hospital imaging test access', async () => {
      mockPrisma.imagingTest.findFirst.mockResolvedValue({ id: 'img-1', hospitalId: HOSP_B });
      await expect(service.getTestById(adminUser, 'img-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createTest', () => {
    it('should throw ForbiddenException if user role is not authorized to create tests', async () => {
      await expect(
        service.createTest({ id: 'n', role: 'nurse', hospitalId: HOSP_A }, { code: 'X' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw BadRequestException if price is negative', async () => {
      await expect(
        service.createTest(adminUser, { code: 'XR', price: -5 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if test with code already exists', async () => {
      mockPrisma.imagingTest.findFirst.mockResolvedValue({ id: 'img-1', code: 'XR-CHEST' });
      await expect(
        service.createTest(adminUser, { code: 'xr-chest', name: 'Chest', modality: 'X-Ray', bodyPart: 'Chest' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should create the test in the caller hospital with an upper-case code', async () => {
      await service.createTest(adminUser, {
        code: 'xr-chest', name: 'Chest', modality: 'X-Ray', bodyPart: 'Chest', price: 100, preparationInstructions: 'Remove metal',
      } as any);
      const data = mockPrisma.imagingTest.create.mock.calls[0][0].data;
      expect(data.hospitalId).toBe(HOSP_A);
      expect(data.code).toBe('XR-CHEST');
      expect(data.preparationNotes).toBe('Remove metal');
    });
  });

  describe('listOrders', () => {
    it('should keep the patient scope when a search term is given', async () => {
      const patientUser = { id: 'p', role: 'patient', hospitalId: HOSP_A, patientId: 'pat-1' };
      await service.listOrders(patientUser, { search: 'chest' } as any);
      const where = mockPrisma.radiologyOrder.findMany.mock.calls[0][0].where;
      expect(where.AND).toEqual(expect.arrayContaining([{ OR: [{ patientId: 'pat-1' }] }, { hospitalId: HOSP_A }]));
      expect(where.AND.length).toBe(3);
    });
  });

  describe('createOrder', () => {
    it('should store free-text tests without a catalog link and total the prices', async () => {
      mockPrisma.doctor.findFirst.mockResolvedValue({ id: 'doc-1', customId: 'DOC-1', name: 'Smith', hospitalId: HOSP_A, status: 'Active' });
      mockPrisma.patient.findFirst.mockResolvedValue({ id: 'pat-1', customId: 'PAT-1', firstName: 'Jane', lastName: 'Doe', hospitalId: HOSP_A, isActive: true });

      await service.createOrder(adminUser, {
        patientId: 'pat-1',
        doctorId: 'doc-1',
        tests: [{ testName: 'Knee MRI', price: 300 }, { testName: 'Hip X-Ray', price: 50 }],
      } as any);

      const data = mockPrisma.radiologyOrder.create.mock.calls[0][0].data;
      expect(data.imagingTestId).toBeUndefined();
      expect(data.tests).toHaveLength(2);
      expect(data.totalAmount).toBe(350);
      expect(data.doctorName).toBe('Dr. Smith');
      expect(data.hospitalId).toBe(HOSP_A);
    });
  });

  describe('createReport', () => {
    it('should refuse a report before the procedure is completed', async () => {
      mockPrisma.radiologyOrder.findFirst.mockResolvedValue({ id: 'ord-1', hospitalId: HOSP_A, status: 'Scheduled' });
      await expect(
        service.createReport(adminUser, { imagingOrderId: 'ord-1', findings: 'f', impression: 'i' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should refuse a second report for the same order', async () => {
      mockPrisma.radiologyOrder.findFirst.mockResolvedValue({ id: 'ord-1', hospitalId: HOSP_A, status: 'Completed' });
      mockPrisma.radiologyReport.findFirst.mockResolvedValue({ id: 'rep-1' });
      await expect(
        service.createReport(adminUser, { imagingOrderId: 'ord-1', findings: 'f', impression: 'i' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should create the report and move the order to Reported', async () => {
      mockPrisma.radiologyOrder.findFirst.mockResolvedValue({
        id: 'ord-1', hospitalId: HOSP_A, status: 'Completed', patientId: 'pat-1', doctorId: 'doc-1',
        tests: [{ testName: 'Chest X-Ray', status: 'Completed' }],
      });

      await service.createReport(adminUser, { imagingOrderId: 'ord-1', findings: ' Clear ', impression: 'Normal' } as any);

      const data = mockPrisma.radiologyReport.create.mock.calls[0][0].data;
      expect(data.findings).toBe('Clear');
      expect(data.testName).toBe('Chest X-Ray');
      expect(mockPrisma.radiologyOrder.update).toHaveBeenCalledWith({
        where: { id: 'ord-1' },
        data: { status: 'Reported', tests: [{ testName: 'Chest X-Ray', status: 'Reported' }] },
      });
    });
  });

  describe('updateReport', () => {
    it('should require a correction reason to edit a finalized report', async () => {
      mockPrisma.radiologyReport.findFirst.mockResolvedValue({ id: 'rep-1', hospitalId: HOSP_A, status: 'Reported' });
      await expect(
        service.updateReport(adminUser, 'rep-1', { findings: 'changed' } as any),
      ).rejects.toThrow(BadRequestException);
    });
  });
  describe('createOrder pricing', () => {
    const doctorRecord = { id: 'doc-1', customId: 'DOC-1', name: 'Smith', hospitalId: HOSP_A, status: 'Active' };
    const doctorUser = { id: 'usr-doc', role: 'doctor', hospitalId: HOSP_A, doctorId: 'doc-1', doctorCode: 'DOC-1' };
    const catalogTest = { id: 'img-1', customId: 'IMG-1', code: 'XR-CHEST', name: 'Chest X-Ray', hospitalId: HOSP_A, price: 120, isActive: true, isArchived: false };

    beforeEach(() => {
      mockPrisma.doctor.findFirst.mockResolvedValue(doctorRecord);
      mockPrisma.patient.findFirst.mockResolvedValue({ id: 'pat-1', customId: 'PAT-1', firstName: 'Jane', lastName: 'Doe', hospitalId: HOSP_A, isActive: true });
      mockPrisma.imagingTest.findFirst.mockResolvedValue(catalogTest);
    });

    it.each([
      ['an administrator', adminUser],
      ['a doctor', doctorUser],
    ])('charges the catalogue price even when %s sends another price', async (_label, user) => {
      await service.createOrder(user, { patientId: 'pat-1', doctorId: 'doc-1', tests: [{ testId: 'img-1', price: 1 }] } as any);
      const data = mockPrisma.radiologyOrder.create.mock.calls[0][0].data;
      expect(data.tests[0].price).toBe(120);
      expect(data.totalAmount).toBe(120);
    });

    it("records a doctor's price for a test outside the catalogue as 0", async () => {
      mockPrisma.imagingTest.findFirst.mockResolvedValue(null);
      await service.createOrder(doctorUser, { patientId: 'pat-1', doctorId: 'doc-1', tests: [{ testName: 'Knee MRI', price: 5000 }] } as any);
      expect(mockPrisma.radiologyOrder.create.mock.calls[0][0].data.totalAmount).toBe(0);
    });
  });

  describe('updateReport doctor scope', () => {
    const report = {
      id: 'rep-1',
      hospitalId: HOSP_A,
      status: 'Draft',
      doctorId: 'doc-1',
      radiologistId: 'doc-rad',
      radiologyOrder: { doctorCustomId: 'DOC-1' },
    };
    const doctor = (doctorId: string, doctorCode: string) => ({ id: `usr-${doctorId}`, role: 'doctor', hospitalId: HOSP_A, doctorId, doctorCode });

    beforeEach(() => {
      mockPrisma.radiologyReport.findFirst.mockResolvedValue(report);
      mockPrisma.radiologyReport.update.mockImplementation(async ({ data }: any) => ({ ...report, ...data }));
    });

    it('refuses a doctor who neither ordered nor wrote the report', async () => {
      await expect(
        service.updateReport(doctor('doc-other', 'DOC-OTHER'), 'rep-1', { findings: 'changed' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.radiologyReport.update).not.toHaveBeenCalled();
    });

    it('lets the ordering doctor and the reporting radiologist edit', async () => {
      await expect(service.updateReport(doctor('doc-1', 'DOC-1'), 'rep-1', { findings: 'a' } as any)).resolves.toBeDefined();
      await expect(service.updateReport(doctor('doc-rad', 'DOC-RAD'), 'rep-1', { findings: 'b' } as any)).resolves.toBeDefined();
    });
  });
});
