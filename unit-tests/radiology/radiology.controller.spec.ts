import { RadiologyController } from '../../backend/src/radiology/radiology.controller';
import { RadiologyService } from '../../backend/src/radiology/radiology.service';

describe('RadiologyController (Unit)', () => {
  let controller: RadiologyController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'radiologist' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      // Tests
      listTests: jest.fn().mockResolvedValue({ tests: [{ id: 'test-1', name: 'Chest X-Ray' }], total: 1 }),
      getTestById: jest.fn().mockResolvedValue({ id: 'test-1', name: 'Chest X-Ray' }),
      createTest: jest.fn().mockResolvedValue({ id: 'test-1', name: 'Chest X-Ray' }),
      updateTest: jest.fn().mockResolvedValue({ id: 'test-1', name: 'Chest X-Ray-UPD' }),
      deleteTest: jest.fn().mockResolvedValue({ success: true, message: 'Test deleted' }),
      // Orders
      listOrders: jest.fn().mockResolvedValue({ orders: [{ id: 'ord-1', modality: 'X-RAY' }], total: 1 }),
      getOrderById: jest.fn().mockResolvedValue({ id: 'ord-1', modality: 'X-RAY' }),
      createOrder: jest.fn().mockResolvedValue({ id: 'ord-1', modality: 'X-RAY' }),
      updateOrder: jest.fn().mockResolvedValue({ id: 'ord-1', priority: 'Stat' }),
      updateOrderStatus: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'Completed' }),
      scheduleOrder: jest.fn().mockResolvedValue({ id: 'ord-1', scheduledAt: '2026-11-05T10:00:00Z' }),
      startProcedure: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'In_Progress' }),
      completeProcedure: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'Completed' }),
      // Reports
      listReports: jest.fn().mockResolvedValue({ reports: [{ id: 'rep-1', findings: 'Normal' }], total: 1 }),
      getReportById: jest.fn().mockResolvedValue({ id: 'rep-1', findings: 'Normal' }),
      createReport: jest.fn().mockResolvedValue({ id: 'rep-1', findings: 'Normal' }),
      updateReport: jest.fn().mockResolvedValue({ id: 'rep-1', findings: 'Mild infiltrate' }),
      updateReportStatus: jest.fn().mockResolvedValue({ id: 'rep-1', status: 'Final' }),
    };

    controller = new RadiologyController(mockService as unknown as RadiologyService);
  });

  describe('Tests Catalog Endpoints', () => {
    it('GET /radiology/tests (listTests)', async () => {
      const result = await controller.listTests(mockReq, {} as any);
      expect(mockService.listTests).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /radiology/tests/:id (getTestById)', async () => {
      const result = await controller.getTestById(mockReq, 'test-1');
      expect(mockService.getTestById).toHaveBeenCalledWith(mockUser, 'test-1');
      expect(result).toHaveProperty('name', 'Chest X-Ray');
    });

    it('POST /radiology/tests (createTest)', async () => {
      const dto: any = { name: 'Chest X-Ray', modality: 'X-RAY', cost: 100 };
      const result = await controller.createTest(mockReq, dto);
      expect(mockService.createTest).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'test-1');
    });

    it('PATCH /radiology/tests/:id (updateTest)', async () => {
      const dto: any = { name: 'Chest X-Ray-UPD' };
      const result = await controller.updateTest(mockReq, 'test-1', dto);
      expect(mockService.updateTest).toHaveBeenCalledWith(mockUser, 'test-1', dto);
      expect(result).toHaveProperty('name', 'Chest X-Ray-UPD');
    });

    it('DELETE /radiology/tests/:id (deleteTest)', async () => {
      const result = await controller.deleteTest(mockReq, 'test-1');
      expect(mockService.deleteTest).toHaveBeenCalledWith(mockUser, 'test-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Imaging Orders Endpoints', () => {
    it('GET /radiology/orders (listOrders)', async () => {
      const result = await controller.listOrders(mockReq, {} as any);
      expect(mockService.listOrders).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /radiology/orders/:id (getOrderById)', async () => {
      const result = await controller.getOrderById(mockReq, 'ord-1');
      expect(mockService.getOrderById).toHaveBeenCalledWith(mockUser, 'ord-1');
      expect(result).toHaveProperty('id', 'ord-1');
    });

    it('POST /radiology/orders (createOrder)', async () => {
      const dto: any = { patientId: 'pat-1', testId: 'test-1' };
      const result = await controller.createOrder(mockReq, dto);
      expect(mockService.createOrder).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'ord-1');
    });

    it('PATCH /radiology/orders/:id (updateOrder)', async () => {
      const dto: any = { priority: 'Stat' };
      const result = await controller.updateOrder(mockReq, 'ord-1', dto);
      expect(mockService.updateOrder).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('priority', 'Stat');
    });

    it('PATCH /radiology/orders/:id/status (updateOrderStatus)', async () => {
      const dto: any = { status: 'Completed' };
      const result = await controller.updateOrderStatus(mockReq, 'ord-1', dto);
      expect(mockService.updateOrderStatus).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('status', 'Completed');
    });

    it('POST /radiology/orders/:id/schedule (scheduleOrder)', async () => {
      const dto: any = { scheduledAt: '2026-11-05T10:00:00Z' };
      const result = await controller.scheduleOrder(mockReq, 'ord-1', dto);
      expect(mockService.scheduleOrder).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('scheduledAt', '2026-11-05T10:00:00Z');
    });

    it('POST /radiology/orders/:id/start (startProcedure)', async () => {
      const dto: any = { startedAt: '2026-11-05T10:05:00Z' };
      const result = await controller.startProcedure(mockReq, 'ord-1', dto);
      expect(mockService.startProcedure).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('status', 'In_Progress');
    });

    it('POST /radiology/orders/:id/complete (completeProcedure)', async () => {
      const dto: any = { completedAt: '2026-11-05T10:20:00Z' };
      const result = await controller.completeProcedure(mockReq, 'ord-1', dto);
      expect(mockService.completeProcedure).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('status', 'Completed');
    });
  });

  describe('Diagnostic Reports Endpoints', () => {
    it('GET /radiology/reports (listReports)', async () => {
      const result = await controller.listReports(mockReq, {} as any);
      expect(mockService.listReports).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /radiology/reports/:id (getReportById)', async () => {
      const result = await controller.getReportById(mockReq, 'rep-1');
      expect(mockService.getReportById).toHaveBeenCalledWith(mockUser, 'rep-1');
      expect(result).toHaveProperty('findings', 'Normal');
    });

    it('POST /radiology/reports (createReport)', async () => {
      const dto: any = { orderId: 'ord-1', findings: 'Normal' };
      const result = await controller.createReport(mockReq, dto);
      expect(mockService.createReport).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'rep-1');
    });

    it('PATCH /radiology/reports/:id (updateReport)', async () => {
      const dto: any = { findings: 'Mild infiltrate' };
      const result = await controller.updateReport(mockReq, 'rep-1', dto);
      expect(mockService.updateReport).toHaveBeenCalledWith(mockUser, 'rep-1', dto);
      expect(result).toHaveProperty('findings', 'Mild infiltrate');
    });

    it('PATCH /radiology/reports/:id/status (updateReportStatus)', async () => {
      const dto: any = { status: 'Final' };
      const result = await controller.updateReportStatus(mockReq, 'rep-1', dto);
      expect(mockService.updateReportStatus).toHaveBeenCalledWith(mockUser, 'rep-1', dto);
      expect(result).toHaveProperty('status', 'Final');
    });
  });
});

