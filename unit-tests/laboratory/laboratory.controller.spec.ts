import { LaboratoryController } from '../../backend/src/laboratory/laboratory.controller';
import { LaboratoryService } from '../../backend/src/laboratory/laboratory.service';

describe('LaboratoryController (Unit)', () => {
  let controller: LaboratoryController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'pathologist' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      // Dashboard
      getDashboardMetrics: jest.fn().mockResolvedValue({ totalTests: 100, pendingOrders: 10 }),
      // Categories
      listCategories: jest.fn().mockResolvedValue([{ id: 'cat-1', name: 'Hematology' }]),
      getCategoryById: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Hematology' }),
      createCategory: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Hematology' }),
      updateCategory: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Hematology-UPD' }),
      deleteCategory: jest.fn().mockResolvedValue({ success: true, message: 'Category deleted' }),
      // Tests
      listTests: jest.fn().mockResolvedValue({ tests: [{ id: 'test-1', name: 'CBC' }], total: 1 }),
      getTestById: jest.fn().mockResolvedValue({ id: 'test-1', name: 'CBC' }),
      createTest: jest.fn().mockResolvedValue({ id: 'test-1', name: 'CBC' }),
      updateTest: jest.fn().mockResolvedValue({ id: 'test-1', name: 'CBC-UPD' }),
      deleteTest: jest.fn().mockResolvedValue({ success: true, message: 'Test deleted' }),
      // Orders
      listOrders: jest.fn().mockResolvedValue({ orders: [{ id: 'ord-1', status: 'Pending' }], total: 1 }),
      getOrderById: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'Pending' }),
      createOrder: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'Pending' }),
      updateOrder: jest.fn().mockResolvedValue({ id: 'ord-1', priority: 'Urgent' }),
      updateOrderStatus: jest.fn().mockResolvedValue({ id: 'ord-1', status: 'In_Progress' }),
      // Samples
      listSamples: jest.fn().mockResolvedValue({ samples: [{ id: 'samp-1', barcode: 'BAR-123' }], total: 1 }),
      getSampleById: jest.fn().mockResolvedValue({ id: 'samp-1', barcode: 'BAR-123' }),
      collectSample: jest.fn().mockResolvedValue({ id: 'samp-1', barcode: 'BAR-123' }),
      // Results
      listResults: jest.fn().mockResolvedValue({ results: [{ id: 'res-1', status: 'Verified' }], total: 1 }),
      getResultById: jest.fn().mockResolvedValue({ id: 'res-1', status: 'Verified' }),
      createResult: jest.fn().mockResolvedValue({ id: 'res-1', status: 'Draft' }),
      updateResult: jest.fn().mockResolvedValue({ id: 'res-1', status: 'Reviewed' }),
      updateResultStatus: jest.fn().mockResolvedValue({ id: 'res-1', status: 'Verified' }),
    };

    controller = new LaboratoryController(mockService as unknown as LaboratoryService);
  });

  describe('Dashboard Metrics', () => {
    it('GET /laboratory/dashboard (getDashboardMetrics)', async () => {
      const result = await controller.getDashboardMetrics(mockReq);
      expect(mockService.getDashboardMetrics).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalTests', 100);
    });
  });

  describe('Categories Endpoints', () => {
    it('GET /laboratory/categories (listCategories)', async () => {
      const result = await controller.listCategories(mockReq);
      expect(mockService.listCategories).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('GET /laboratory/categories/:id (getCategoryById)', async () => {
      const result = await controller.getCategoryById(mockReq, 'cat-1');
      expect(mockService.getCategoryById).toHaveBeenCalledWith(mockUser, 'cat-1');
      expect(result).toHaveProperty('id', 'cat-1');
    });

    it('POST /laboratory/categories (createCategory)', async () => {
      const dto: any = { name: 'Hematology', code: 'HEM' };
      const result = await controller.createCategory(mockReq, dto);
      expect(mockService.createCategory).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'cat-1');
    });

    it('PATCH /laboratory/categories/:id (updateCategory)', async () => {
      const dto: any = { name: 'Hematology-UPD' };
      const result = await controller.updateCategory(mockReq, 'cat-1', dto);
      expect(mockService.updateCategory).toHaveBeenCalledWith(mockUser, 'cat-1', dto);
      expect(result).toHaveProperty('name', 'Hematology-UPD');
    });

    it('DELETE /laboratory/categories/:id (deleteCategory)', async () => {
      const result = await controller.deleteCategory(mockReq, 'cat-1');
      expect(mockService.deleteCategory).toHaveBeenCalledWith(mockUser, 'cat-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Tests Catalog Endpoints', () => {
    it('GET /laboratory/tests (listTests)', async () => {
      const result = await controller.listTests(mockReq, {} as any);
      expect(mockService.listTests).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /laboratory/tests/:id (getTestById)', async () => {
      const result = await controller.getTestById(mockReq, 'test-1');
      expect(mockService.getTestById).toHaveBeenCalledWith(mockUser, 'test-1');
      expect(result).toHaveProperty('id', 'test-1');
    });

    it('POST /laboratory/tests (createTest)', async () => {
      const dto: any = { name: 'CBC', price: 25 };
      const result = await controller.createTest(mockReq, dto);
      expect(mockService.createTest).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'test-1');
    });

    it('PATCH /laboratory/tests/:id (updateTest)', async () => {
      const dto: any = { price: 30 };
      const result = await controller.updateTest(mockReq, 'test-1', dto);
      expect(mockService.updateTest).toHaveBeenCalledWith(mockUser, 'test-1', dto);
      expect(result).toHaveProperty('name', 'CBC-UPD');
    });

    it('DELETE /laboratory/tests/:id (deleteTest)', async () => {
      const result = await controller.deleteTest(mockReq, 'test-1');
      expect(mockService.deleteTest).toHaveBeenCalledWith(mockUser, 'test-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Orders Endpoints', () => {
    it('GET /laboratory/orders (listOrders)', async () => {
      const result = await controller.listOrders(mockReq, {} as any);
      expect(mockService.listOrders).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /laboratory/orders/:id (getOrderById)', async () => {
      const result = await controller.getOrderById(mockReq, 'ord-1');
      expect(mockService.getOrderById).toHaveBeenCalledWith(mockUser, 'ord-1');
      expect(result).toHaveProperty('id', 'ord-1');
    });

    it('POST /laboratory/orders (createOrder)', async () => {
      const dto: any = { patientId: 'pat-1', testIds: ['test-1'] };
      const result = await controller.createOrder(mockReq, dto);
      expect(mockService.createOrder).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'ord-1');
    });

    it('PATCH /laboratory/orders/:id (updateOrder)', async () => {
      const dto: any = { priority: 'Urgent' };
      const result = await controller.updateOrder(mockReq, 'ord-1', dto);
      expect(mockService.updateOrder).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('priority', 'Urgent');
    });

    it('PATCH /laboratory/orders/:id/status (updateOrderStatus)', async () => {
      const dto: any = { status: 'In_Progress' };
      const result = await controller.updateOrderStatus(mockReq, 'ord-1', dto);
      expect(mockService.updateOrderStatus).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('status', 'In_Progress');
    });
  });

  describe('Samples Endpoints', () => {
    it('GET /laboratory/samples (listSamples)', async () => {
      const result = await controller.listSamples(mockReq, {} as any);
      expect(mockService.listSamples).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /laboratory/samples/:id (getSampleById)', async () => {
      const result = await controller.getSampleById(mockReq, 'samp-1');
      expect(mockService.getSampleById).toHaveBeenCalledWith(mockUser, 'samp-1');
      expect(result).toHaveProperty('id', 'samp-1');
    });

    it('POST /laboratory/orders/:id/sample (collectSample)', async () => {
      const dto: any = { barcode: 'BAR-123', sampleType: 'Blood' };
      const result = await controller.collectSample(mockReq, 'ord-1', dto);
      expect(mockService.collectSample).toHaveBeenCalledWith(mockUser, 'ord-1', dto);
      expect(result).toHaveProperty('barcode', 'BAR-123');
    });
  });

  describe('Results Endpoints', () => {
    it('GET /laboratory/results (listResults)', async () => {
      const result = await controller.listResults(mockReq, {} as any);
      expect(mockService.listResults).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /laboratory/results/:id (getResultById)', async () => {
      const result = await controller.getResultById(mockReq, 'res-1');
      expect(mockService.getResultById).toHaveBeenCalledWith(mockUser, 'res-1');
      expect(result).toHaveProperty('id', 'res-1');
    });

    it('POST /laboratory/results (createResult)', async () => {
      const dto: any = { orderId: 'ord-1', parameters: [] };
      const result = await controller.createResult(mockReq, dto);
      expect(mockService.createResult).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'res-1');
    });

    it('PATCH /laboratory/results/:id (updateResult)', async () => {
      const dto: any = { parameters: [{ name: 'Hemoglobin', value: '14.5' }] };
      const result = await controller.updateResult(mockReq, 'res-1', dto);
      expect(mockService.updateResult).toHaveBeenCalledWith(mockUser, 'res-1', dto);
      expect(result).toHaveProperty('status', 'Reviewed');
    });

    it('PATCH /laboratory/results/:id/status (updateResultStatus)', async () => {
      const dto: any = { status: 'Verified' };
      const result = await controller.updateResultStatus(mockReq, 'res-1', dto);
      expect(mockService.updateResultStatus).toHaveBeenCalledWith(mockUser, 'res-1', dto);
      expect(result).toHaveProperty('status', 'Verified');
    });
  });
});

