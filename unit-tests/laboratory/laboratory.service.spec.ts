import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { LaboratoryService } from '../../backend/src/laboratory/laboratory.service';
import { OwnershipService } from '../../backend/src/rbac/services/ownership.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('LaboratoryService (Unit)', () => {
  let service: LaboratoryService;
  let mockPrisma: any;
  let mockOwnershipService: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    mockOwnershipService = {
      verifyPatientOwnership: jest.fn().mockReturnValue(true),
      enforcePatientIsolation: jest.fn(),
      verifyHospitalIsolation: jest.fn().mockReturnValue(true),
      enforceHospitalIsolation: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LaboratoryService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: OwnershipService, useValue: mockOwnershipService },
      ],
    }).compile();

    service = module.get<LaboratoryService>(LaboratoryService);
  });

  describe('listOrders', () => {
    it('should return paginated lab orders scoped to user hospital', async () => {
      const orders = [
        {
          id: 'ord-1',
          customId: 'LAB-1001',
          patientName: 'Bruce Wayne',
          testName: 'Complete Blood Count',
          hospitalId: 'hosp-1',
          status: 'Ordered',
        },
      ];
      mockPrisma.labOrder.findMany.mockResolvedValue(orders);
      mockPrisma.labOrder.count.mockResolvedValue(1);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listOrders(staffUser, { page: 1, limit: 10 });

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.pagination.total).toBe(1);
    });

    it('should restrict patient user to only view their own lab orders', async () => {
      mockPrisma.labOrder.findMany.mockResolvedValue([]);
      mockPrisma.labOrder.count.mockResolvedValue(0);

      const patientUser = { id: 'usr-p', role: 'patient', patientId: 'pat-1', hospitalId: 'hosp-1' };
      await service.listOrders(patientUser, { page: 1, limit: 10 } as any);

      // Scopes are now AND-combined (hospital + patient), so neither can override the other.
      expect(mockPrisma.labOrder.findMany.mock.calls[0][0].where.AND).toEqual(
        expect.arrayContaining([{ hospitalId: 'hosp-1' }, { patientId: 'pat-1' }]),
      );
    });
  });

  describe('getOrderById', () => {
    it('should return lab order details when found', async () => {
      const order = {
        id: 'ord-1',
        customId: 'LAB-1001',
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        status: 'Ordered',
      };
      mockPrisma.labOrder.findFirst.mockResolvedValue(order);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getOrderById(staffUser, 'ord-1');

      expect(result).toBeDefined();
      expect(result.id).toBe('ord-1');
    });

    it('should throw NotFoundException if lab order is not found', async () => {
      mockPrisma.labOrder.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getOrderById(staffUser, 'non-existent')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital order lookup', async () => {
      const order = {
        id: 'ord-1',
        hospitalId: 'hosp-OTHER',
      };
      mockPrisma.labOrder.findFirst.mockResolvedValue(order);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-MINE' };
      await expect(service.getOrderById(staffUser, 'ord-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createOrder', () => {
    it('should throw ForbiddenException if user role is not authorized to create orders', async () => {
      const unauthorizedUser = { id: 'usr-nurse', role: 'nurse', hospitalId: 'hosp-1' };
      await expect(
        service.createOrder(unauthorizedUser, { patientId: 'pat-1' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if patient does not exist', async () => {
      mockPrisma.patient.findFirst.mockResolvedValue(null);

      const doctorUser = { id: 'usr-doc', role: 'doctor', hospitalId: 'hosp-1' };
      await expect(
        service.createOrder(doctorUser, { patientId: 'pat-999' } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should successfully create lab order with line items', async () => {
      const patient = {
        id: 'pat-1',
        customId: 'P-101',
        firstName: 'Clark',
        lastName: 'Kent',
        hospitalId: 'hosp-1',
      };
      const createdOrder = {
        id: 'ord-new',
        customId: 'LAB-999',
        patientId: 'pat-1',
        hospitalId: 'hosp-1',
        status: 'Ordered',
      };

      mockPrisma.patient.findFirst.mockResolvedValue(patient);
      mockPrisma.labOrder.create.mockResolvedValue(createdOrder);
      mockPrisma.labOrder.findUnique.mockResolvedValue(createdOrder);

      const doctorUser = { id: 'usr-doc', role: 'doctor', hospitalId: 'hosp-1', name: 'Dr. House' };
      const dto = {
        patientId: 'pat-1',
        priority: 'Urgent',
        tests: [
          { testName: 'Lipid Panel', price: 50.0, specimenType: 'Blood' },
        ],
      };

      const result = await service.createOrder(doctorUser, dto as any);

      expect(result).toBeDefined();
      expect(result.id).toBe('ord-new');
      expect(mockPrisma.labOrderItem.create).toHaveBeenCalled();
    });
  });

  describe('collectSample', () => {
    it('should throw NotFoundException if lab order is not found', async () => {
      mockPrisma.labOrder.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.collectSample(staffUser, 'non-existent', { specimenType: 'Blood' } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should successfully record sample collection and update order status', async () => {
      const order = {
        id: 'ord-1',
        hospitalId: 'hosp-1',
        patientId: 'pat-1',
        status: 'Ordered',
      };
      const sample = {
        id: 'smp-1',
        labOrderId: 'ord-1',
        sampleIdentifier: 'BAR-123456',
        status: 'Collected',
      };

      mockPrisma.labOrder.findFirst.mockResolvedValue(order);
      mockPrisma.labSample.create.mockResolvedValue(sample);
      // The order is now moved conditionally (updateMany on its current status), then re-read.
      mockPrisma.labOrder.findUnique.mockResolvedValue({
        ...order,
        status: 'Sample Collected',
      });

      const staffUser = { id: 'usr-phleb', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'John Doe' };
      const result = await service.collectSample(staffUser, 'ord-1', {
        specimenType: 'Blood',
        sampleIdentifier: 'BAR-123456',
      } as any);

      expect(result).toBeDefined();
      expect(result.sample).toBeDefined();
      expect(result.order.status).toBe('Sample Collected');
      expect(mockPrisma.labOrder.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'ord-1', status: order.status },
          data: expect.objectContaining({
            status: 'Sample Collected',
          }),
        }),
      );
    });
  });

  describe('listTests & getTestById', () => {
    it('should list available diagnostic lab tests', async () => {
      const tests = [
        { id: 't-1', name: 'Complete Blood Count', category: 'Hematology', price: 45.0 },
      ];
      mockPrisma.labTest.findMany.mockResolvedValue(tests);
      mockPrisma.labTest.count.mockResolvedValue(1);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listTests(staffUser, { page: 1, limit: 10 });

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.data[0].name).toBe('Complete Blood Count');
    });

    it('should throw NotFoundException if lab test is not found', async () => {
      mockPrisma.labTest.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getTestById(staffUser, 't-999')).rejects.toThrow(NotFoundException);
    });
  });
});


describe('LaboratoryService hardening', () => {
  const { BadRequestException, ConflictException, ForbiddenException } = require('@nestjs/common');
  let svc: LaboratoryService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'Admin' };
  const patientUser = { id: 'u-p', role: 'patient', hospitalId: 'hosp-1', patientId: 'pat-1' };
  const patient = { id: 'pat-1', customId: 'PAT-1', hospitalId: 'hosp-1', firstName: 'Jo', lastName: 'Doe' };
  const order = {
    id: 'ord-1', hospitalId: 'hosp-1', patientId: 'pat-1', status: 'Ordered', priority: 'Urgent', urgency: 'Urgent',
    testName: 'CBC', patientName: 'Jo Doe',
  };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new LaboratoryService(prisma, {} as any);
  });

  describe('samples: patient isolation', () => {
    it('listSamples scopes a patient to their own samples, ignoring patientId in the query', async () => {
      await svc.listSamples(patientUser, { patientId: 'pat-OTHER' } as any);
      expect(prisma.labSample.findMany.mock.calls[0][0].where.AND).toEqual([
        { hospitalId: 'hosp-1' },
        { patientId: 'pat-1' },
      ]);
    });

    it('getSampleById refuses another patient sample', async () => {
      prisma.labSample.findFirst.mockResolvedValue({ id: 's-1', hospitalId: 'hosp-1', patientId: 'pat-2' });
      await expect(svc.getSampleById(patientUser, 's-1')).rejects.toThrow(ForbiddenException);
      prisma.labSample.findFirst.mockResolvedValue({ id: 's-1', hospitalId: 'hosp-1', patientId: 'pat-1' });
      await expect(svc.getSampleById(patientUser, 's-1')).resolves.toBeDefined();
    });

    it('a patient login without a patient record sees nothing', async () => {
      await svc.listSamples({ id: 'u', role: 'patient', hospitalId: 'hosp-1' }, {} as any);
      expect(prisma.labSample.findMany.mock.calls[0][0].where.AND).toContainEqual({ id: { in: [] } });
      prisma.labOrder.findFirst.mockResolvedValue(order);
      await expect(svc.getOrderById({ id: 'pat-1', role: 'patient', hospitalId: 'hosp-1' }, 'ord-1')).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('fail-closed tenancy', () => {
    const noHosp = { id: 'u', role: 'nurse' };

    it('lists match nothing for a user without a hospital', async () => {
      await svc.listOrders(noHosp, {} as any);
      await svc.listResults(noHosp, {} as any);
      await svc.listSamples(noHosp, {} as any);
      await svc.listTests(noHosp, {} as any);
      await svc.listCategories(noHosp);
      for (const d of [prisma.labOrder, prisma.labResult, prisma.labSample]) {
        expect(d.findMany.mock.calls[0][0].where.AND).toContainEqual({ id: { in: [] } });
      }
      expect(prisma.labTest.findMany.mock.calls[0][0].where).toMatchObject({ id: { in: [] } });
      expect(prisma.labCategory.findMany.mock.calls[0][0].where).toEqual({ id: { in: [] } });
    });

    it('single-record reads refuse a user without a hospital', async () => {
      prisma.labOrder.findFirst.mockResolvedValue(order);
      prisma.labResult.findFirst.mockResolvedValue({ id: 'r', hospitalId: 'hosp-1', patientId: 'pat-1' });
      prisma.labSample.findFirst.mockResolvedValue({ id: 's', hospitalId: 'hosp-1', patientId: 'pat-1' });
      prisma.labTest.findFirst.mockResolvedValue({ id: 't', hospitalId: 'hosp-1' });
      prisma.labCategory.findUnique.mockResolvedValue({ id: 'c', hospitalId: 'hosp-1' });
      await expect(svc.getOrderById(noHosp, 'ord-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.getResultById(noHosp, 'r')).rejects.toThrow(ForbiddenException);
      await expect(svc.getSampleById(noHosp, 's')).rejects.toThrow(ForbiddenException);
      await expect(svc.getTestById(noHosp, 't')).rejects.toThrow(ForbiddenException);
      await expect(svc.getCategoryById(noHosp, 'c')).rejects.toThrow(ForbiddenException);
    });

    it('a patient record without a hospital is refused, not accepted', async () => {
      prisma.patient.findFirst.mockResolvedValue({ ...patient, hospitalId: null });
      await expect(svc.createOrder(admin, { patientId: 'pat-1' } as any)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createOrder', () => {
    beforeEach(() => {
      prisma.patient.findFirst.mockResolvedValue(patient);
    });

    it('refuses a doctor from another hospital', async () => {
      prisma.doctor.findFirst.mockResolvedValue({ id: 'doc-x', name: 'X', hospitalId: 'hosp-2' });
      await expect(svc.createOrder(admin, { patientId: 'pat-1', doctorId: 'doc-x' } as any)).rejects.toThrow(
        /Doctor does not belong/,
      );
      expect(prisma.labOrder.create).not.toHaveBeenCalled();
    });

    it('takes prices from the catalogue, never from the request', async () => {
      prisma.labTest.findFirst.mockResolvedValue({
        id: 't-1', name: 'CBC', code: 'CBC', price: 400, hospitalId: 'hosp-1', isActive: true, isArchived: false,
      });
      await svc.createOrder(admin, {
        patientId: 'pat-1',
        tests: [{ testId: 't-1', testName: 'CBC', price: 1 }],
      } as any);
      expect(prisma.labOrderItem.create.mock.calls[0][0].data.price).toBe(400);
      expect(prisma.labOrder.create.mock.calls[0][0].data.totalAmount).toBe(400);
      expect(prisma.labTest.findFirst.mock.calls[0][0].where.hospitalId).toBe('hosp-1');
    });

    it('a free-text test not in the catalogue costs nothing, whatever price is sent', async () => {
      await svc.createOrder(admin, { patientId: 'pat-1', tests: [{ testName: 'Custom panel', price: 99999 }] } as any);
      expect(prisma.labOrderItem.create.mock.calls[0][0].data).toMatchObject({ labTestId: null, price: 0 });
    });

    it('refuses unknown, other-hospital or archived tests', async () => {
      await expect(svc.createOrder(admin, { patientId: 'pat-1', testIds: ['t-x'] } as any)).rejects.toThrow(
        /not found in this hospital/,
      );
      prisma.labTest.findFirst.mockResolvedValue({ id: 't-1', name: 'Old', hospitalId: 'hosp-1', isArchived: true });
      await expect(svc.createOrder(admin, { patientId: 'pat-1', testIds: ['t-1'] } as any)).rejects.toThrow(
        /not active/,
      );
    });

    it('urgency follows priority (Urgent/STAT)', async () => {
      await svc.createOrder(admin, { patientId: 'pat-1', priority: 'STAT' } as any);
      expect(prisma.labOrder.create.mock.calls[0][0].data).toMatchObject({ priority: 'STAT', urgency: 'Urgent' });
    });
  });

  describe('updateOrder', () => {
    beforeEach(() => {
      prisma.labOrder.findFirst.mockResolvedValue(order);
    });

    it('does not reset urgency when priority is not being changed', async () => {
      await svc.updateOrder(admin, 'ord-1', { clinicalNotes: 'fasting' } as any);
      const data = prisma.labOrder.updateMany.mock.calls[0][0].data;
      expect(data).toEqual({ notes: 'fasting' });
    });

    it('updates urgency together with priority', async () => {
      await svc.updateOrder(admin, 'ord-1', { priority: 'Normal' } as any);
      expect(prisma.labOrder.updateMany.mock.calls[0][0].data).toEqual({ priority: 'Normal', urgency: 'Routine' });
    });

    it('status changes follow the same transition rules', async () => {
      await expect(svc.updateOrder(admin, 'ord-1', { status: 'Verified' } as any)).rejects.toThrow(BadRequestException);
    });
  });

  describe('order status transitions', () => {
    it('allows the UI flow and records who collected the sample', async () => {
      const steps: Array<[string, string]> = [
        ['Sample Collected', 'Sample Collected'], // re-sent right after collectSample
        ['Sample Collected', 'In Analysis'],
        ['In Analysis', 'Completed'],
        ['Completed', 'Verified'],
      ];
      for (const [from, to] of steps) {
        prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: from });
        await expect(svc.updateOrderStatus(admin, 'ord-1', { status: to } as any)).resolves.not.toThrow();
      }
      // The re-sent "Sample Collected" is a no-op; the three real moves were written.
      expect(prisma.labOrder.updateMany).toHaveBeenCalledTimes(3);
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Ordered' });
      await svc.updateOrderStatus(admin, 'ord-1', { status: 'Sample Collected' } as any);
      const data = prisma.labOrder.updateMany.mock.calls.at(-1)[0].data;
      expect(data).toMatchObject({ sampleCollectedBy: 'Admin', collectedBy: 'Admin' });
    });

    it('refuses skipping steps and leaving a final status', async () => {
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Ordered' });
      await expect(svc.updateOrderStatus(admin, 'ord-1', { status: 'Verified' } as any)).rejects.toThrow(/Cannot move/);
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Cancelled' });
      await expect(svc.updateOrderStatus(admin, 'ord-1', { status: 'Ordered' } as any)).rejects.toThrow(/no longer/);
    });

    it('a concurrent change is a conflict', async () => {
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Sample Collected' });
      prisma.labOrder.updateMany.mockResolvedValue({ count: 0 });
      await expect(svc.updateOrderStatus(admin, 'ord-1', { status: 'In Analysis' } as any)).rejects.toThrow(
        ConflictException,
      );
    });

    it('samples cannot be collected for cancelled or finished orders; results need a sample', async () => {
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Cancelled' });
      await expect(svc.collectSample(admin, 'ord-1', {} as any)).rejects.toThrow(BadRequestException);
      prisma.labOrder.findFirst.mockResolvedValue({ ...order, status: 'Ordered' });
      await expect(svc.createResult(admin, { orderId: 'ord-1' } as any)).rejects.toThrow(/Collect the sample/);
    });
  });

  describe('results', () => {
    const result = {
      id: 'res-1', hospitalId: 'hosp-1', patientId: 'pat-1', labOrderId: 'ord-1', status: 'Result Ready',
      abnormalFlag: 'Normal', remarks: 'Tech note', labOrder: { status: 'Result Ready' },
    };

    it('status must follow the result workflow and remarks are appended', async () => {
      prisma.labResult.findFirst.mockResolvedValue(result);
      await svc.updateResultStatus(admin, 'res-1', { status: 'Verified', notes: 'Looks fine' } as any);
      const { where, data } = prisma.labResult.updateMany.mock.calls[0][0];
      expect(where).toEqual({ id: 'res-1', status: 'Result Ready' });
      expect(data.verifiedBy).toBe('Admin');
      expect(data.remarks).toMatch(/^Tech note\n\[Verified by Admin on .+\] Looks fine$/);
      expect(prisma.labOrder.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'Verified' }) }),
      );

      prisma.labResult.findFirst.mockResolvedValue({ ...result, status: 'Finalized' });
      await expect(svc.updateResultStatus(admin, 'res-1', { status: 'Result Ready' } as any)).rejects.toThrow(
        /no longer change/,
      );
      prisma.labResult.findFirst.mockResolvedValue(result);
      await expect(svc.updateResultStatus(admin, 'res-1', { status: 'Finalized' } as any)).rejects.toThrow(/Cannot move/);
    });

    it('updateResult stores findings, technician and pathologist notes, items and isAbnormal', async () => {
      prisma.labResult.findFirst.mockResolvedValue(result);
      await svc.updateResult(admin, 'res-1', {
        findings: 'Mild anaemia',
        technicianNotes: 'Haemolysed slightly',
        pathologistComments: 'Repeat in 2 weeks',
        items: [{ parameterName: 'Hb', value: '9.8', isAbnormal: true, isCritical: false }],
      } as any);
      const data = prisma.labResult.update.mock.calls[0][0].data;
      expect(data).toMatchObject({
        notes: 'Mild anaemia',
        remarks: 'Haemolysed slightly',
        interpretation: 'Repeat in 2 weeks',
        isAbnormal: true,
        hasCriticalValues: false,
      });
      expect(prisma.labResultItem.deleteMany).toHaveBeenCalledWith({ where: { labResultId: 'res-1' } });
      expect(prisma.labResultItem.create.mock.calls[0][0].data).toMatchObject({ parameter: 'Hb', value: '9.8' });
    });

    it('correcting a verified result needs an admin and a reason, which is recorded', async () => {
      prisma.labResult.findFirst.mockResolvedValue({ ...result, status: 'Verified' });
      await expect(svc.updateResult({ ...admin, role: 'doctor' }, 'res-1', { resultValue: '1' } as any)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(svc.updateResult(admin, 'res-1', { resultValue: '1' } as any)).rejects.toThrow(/correctionReason/);
      await svc.updateResult(admin, 'res-1', { resultValue: '1', correctionReason: 'Transcription error' } as any);
      expect(prisma.labResult.update.mock.calls[0][0].data.remarks).toMatch(/Corrected by Admin .*Transcription error/);
    });
  });

  it('dashboard metrics for a patient only count their own orders', async () => {
    await svc.getDashboardMetrics(patientUser);
    for (const call of prisma.labOrder.count.mock.calls) {
      expect(call[0].where).toMatchObject({ hospitalId: 'hosp-1', patientId: 'pat-1' });
    }
  });
});

describe('Laboratory DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const dto = require('../../backend/src/laboratory/dto');
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e: any) => e.property);

  it('validates priorities and statuses', async () => {
    expect(await props(dto.CreateLabOrderDto, { patientId: 'p', priority: 'Normal' })).toEqual([]);
    expect(await props(dto.CreateLabOrderDto, { patientId: 'p', priority: 'Whenever' })).toContain('priority');
    expect(await props(dto.UpdateLabOrderDto, { status: 'Bogus' })).toContain('status');
    expect(await props(dto.UpdateLabResultStatusDto, { status: 'Verified', notes: 'ok' })).toEqual([]);
    expect(await props(dto.UpdateLabResultStatusDto, { status: 'Approved' })).toContain('status');
    expect(await props(dto.CreateLabResultDto, { orderId: 'o', status: 'Verified' })).toContain('status');
  });

  it('UpdateLabResultDto validates isAbnormal and no longer accepts a status', async () => {
    expect(await props(dto.UpdateLabResultDto, { isAbnormal: 'yes' })).toContain('isAbnormal');
    const strict = await validate(plainToInstance(dto.UpdateLabResultDto, { status: 'Verified' }), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(strict.map((e: any) => e.property)).toContain('status');
  });
});
