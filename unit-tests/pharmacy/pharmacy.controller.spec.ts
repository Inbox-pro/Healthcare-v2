import { PharmacyController } from '../../backend/src/pharmacy/pharmacy.controller';
import { PharmacyService } from '../../backend/src/pharmacy/pharmacy.service';

describe('PharmacyController (Unit)', () => {
  let controller: PharmacyController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'pharmacist' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      // Dashboard
      getDashboardMetrics: jest.fn().mockResolvedValue({ totalMedicines: 200, lowStockCount: 5 }),
      // Categories
      listCategories: jest.fn().mockResolvedValue([{ id: 'cat-1', name: 'Antibiotics' }]),
      getCategoryById: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Antibiotics' }),
      createCategory: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Antibiotics' }),
      updateCategory: jest.fn().mockResolvedValue({ id: 'cat-1', name: 'Antibiotics-UPD' }),
      deleteCategory: jest.fn().mockResolvedValue({ success: true, message: 'Category deleted' }),
      // Suppliers
      listSuppliers: jest.fn().mockResolvedValue([{ id: 'sup-1', name: 'PharmaCorp' }]),
      getSupplierById: jest.fn().mockResolvedValue({ id: 'sup-1', name: 'PharmaCorp' }),
      createSupplier: jest.fn().mockResolvedValue({ id: 'sup-1', name: 'PharmaCorp' }),
      updateSupplier: jest.fn().mockResolvedValue({ id: 'sup-1', name: 'PharmaCorp-UPD' }),
      // Medicines
      listMedicines: jest.fn().mockResolvedValue({ medicines: [{ id: 'med-1', name: 'Amoxicillin' }], total: 1 }),
      getMedicineById: jest.fn().mockResolvedValue({ id: 'med-1', name: 'Amoxicillin' }),
      createMedicine: jest.fn().mockResolvedValue({ id: 'med-1', name: 'Amoxicillin' }),
      updateMedicine: jest.fn().mockResolvedValue({ id: 'med-1', name: 'Amoxicillin-UPD' }),
      deleteMedicine: jest.fn().mockResolvedValue({ success: true, message: 'Medicine deleted' }),
      // Batches & Stock
      listBatches: jest.fn().mockResolvedValue([{ id: 'bat-1', batchNumber: 'BAT-101' }]),
      createBatch: jest.fn().mockResolvedValue({ id: 'bat-1', batchNumber: 'BAT-101' }),
      listStock: jest.fn().mockResolvedValue([{ id: 'stk-1', availableStock: 100 }]),
      listStockMovements: jest.fn().mockResolvedValue([{ id: 'mov-1', type: 'IN' }]),
      createStockMovement: jest.fn().mockResolvedValue({ id: 'mov-1', type: 'IN' }),
      // Dispense, Transactions & Inventory
      dispensePrescription: jest.fn().mockResolvedValue({ success: true, transactionId: 'tx-1' }),
      listTransactions: jest.fn().mockResolvedValue({ transactions: [{ id: 'tx-1', amount: 50 }], total: 1 }),
      getTransactionById: jest.fn().mockResolvedValue({ id: 'tx-1', amount: 50 }),
      listInventory: jest.fn().mockResolvedValue({ items: [{ id: 'inv-1', stock: 100 }], total: 1 }),
      updateInventory: jest.fn().mockResolvedValue({ id: 'inv-1', stock: 120 }),
    };

    controller = new PharmacyController(mockService as unknown as PharmacyService);
  });

  describe('Dashboard Metrics', () => {
    it('GET /pharmacy/dashboard (getDashboardMetrics)', async () => {
      const result = await controller.getDashboardMetrics(mockReq);
      expect(mockService.getDashboardMetrics).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveProperty('totalMedicines', 200);
    });
  });

  describe('Categories Endpoints', () => {
    it('GET /pharmacy/categories (listCategories)', async () => {
      const result = await controller.listCategories(mockReq);
      expect(mockService.listCategories).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('GET /pharmacy/categories/:id (getCategoryById)', async () => {
      const result = await controller.getCategoryById(mockReq, 'cat-1');
      expect(mockService.getCategoryById).toHaveBeenCalledWith(mockUser, 'cat-1');
      expect(result).toHaveProperty('name', 'Antibiotics');
    });

    it('POST /pharmacy/categories (createCategory)', async () => {
      const dto: any = { name: 'Antibiotics' };
      const result = await controller.createCategory(mockReq, dto);
      expect(mockService.createCategory).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'cat-1');
    });

    it('PATCH /pharmacy/categories/:id (updateCategory)', async () => {
      const dto: any = { name: 'Antibiotics-UPD' };
      const result = await controller.updateCategory(mockReq, 'cat-1', dto);
      expect(mockService.updateCategory).toHaveBeenCalledWith(mockUser, 'cat-1', dto);
      expect(result).toHaveProperty('name', 'Antibiotics-UPD');
    });

    it('DELETE /pharmacy/categories/:id (deleteCategory)', async () => {
      const result = await controller.deleteCategory(mockReq, 'cat-1');
      expect(mockService.deleteCategory).toHaveBeenCalledWith(mockUser, 'cat-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Suppliers Endpoints', () => {
    it('GET /pharmacy/suppliers (listSuppliers)', async () => {
      const result = await controller.listSuppliers(mockReq);
      expect(mockService.listSuppliers).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('GET /pharmacy/suppliers/:id (getSupplierById)', async () => {
      const result = await controller.getSupplierById(mockReq, 'sup-1');
      expect(mockService.getSupplierById).toHaveBeenCalledWith(mockUser, 'sup-1');
      expect(result).toHaveProperty('name', 'PharmaCorp');
    });

    it('POST /pharmacy/suppliers (createSupplier)', async () => {
      const dto: any = { name: 'PharmaCorp' };
      const result = await controller.createSupplier(mockReq, dto);
      expect(mockService.createSupplier).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'sup-1');
    });

    it('PATCH /pharmacy/suppliers/:id (updateSupplier)', async () => {
      const dto: any = { name: 'PharmaCorp-UPD' };
      const result = await controller.updateSupplier(mockReq, 'sup-1', dto);
      expect(mockService.updateSupplier).toHaveBeenCalledWith(mockUser, 'sup-1', dto);
      expect(result).toHaveProperty('name', 'PharmaCorp-UPD');
    });
  });

  describe('Medicines Catalog Endpoints', () => {
    it('GET /pharmacy/medicines (listMedicines)', async () => {
      const result = await controller.listMedicines(mockReq, {} as any);
      expect(mockService.listMedicines).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /pharmacy/medicines/:id (getMedicineById)', async () => {
      const result = await controller.getMedicineById(mockReq, 'med-1');
      expect(mockService.getMedicineById).toHaveBeenCalledWith(mockUser, 'med-1');
      expect(result).toHaveProperty('id', 'med-1');
    });

    it('POST /pharmacy/medicines (createMedicine)', async () => {
      const dto: any = { name: 'Amoxicillin', unit: 'Tablet' };
      const result = await controller.createMedicine(mockReq, dto);
      expect(mockService.createMedicine).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('id', 'med-1');
    });

    it('PATCH /pharmacy/medicines/:id (updateMedicine)', async () => {
      const dto: any = { name: 'Amoxicillin-UPD' };
      const result = await controller.updateMedicine(mockReq, 'med-1', dto);
      expect(mockService.updateMedicine).toHaveBeenCalledWith(mockUser, 'med-1', dto);
      expect(result).toHaveProperty('name', 'Amoxicillin-UPD');
    });

    it('DELETE /pharmacy/medicines/:id (deleteMedicine)', async () => {
      const result = await controller.deleteMedicine(mockReq, 'med-1');
      expect(mockService.deleteMedicine).toHaveBeenCalledWith(mockUser, 'med-1');
      expect(result).toHaveProperty('success', true);
    });
  });

  describe('Batches & Stock Movement Endpoints', () => {
    it('GET /pharmacy/batches (listBatches)', async () => {
      const result = await controller.listBatches(mockReq, 'med-1');
      expect(mockService.listBatches).toHaveBeenCalledWith(mockUser, 'med-1');
      expect(result).toHaveLength(1);
    });

    it('POST /pharmacy/batches (createBatch)', async () => {
      const dto: any = { medicineId: 'med-1', batchNumber: 'BAT-101' };
      const result = await controller.createBatch(mockReq, dto);
      expect(mockService.createBatch).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('batchNumber', 'BAT-101');
    });

    it('GET /pharmacy/stock (listStock)', async () => {
      const result = await controller.listStock(mockReq);
      expect(mockService.listStock).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('GET /pharmacy/stock/movements (listStockMovements)', async () => {
      const result = await controller.listStockMovements(mockReq);
      expect(mockService.listStockMovements).toHaveBeenCalledWith(mockUser);
      expect(result).toHaveLength(1);
    });

    it('POST /pharmacy/stock/movements (createStockMovement)', async () => {
      const dto: any = { medicineId: 'med-1', type: 'IN', quantity: 50 };
      const result = await controller.createStockMovement(mockReq, dto);
      expect(mockService.createStockMovement).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('type', 'IN');
    });
  });

  describe('Dispense, Transactions & Inventory', () => {
    it('POST /pharmacy/dispense/:prescriptionId (dispensePrescription)', async () => {
      const dto: any = { items: [{ medicineId: 'med-1', quantity: 10 }] };
      const result = await controller.dispensePrescription(mockReq, 'pres-1', dto);
      expect(mockService.dispensePrescription).toHaveBeenCalledWith(mockUser, 'pres-1', dto);
      expect(result).toHaveProperty('success', true);
    });

    it('GET /pharmacy/transactions (listTransactions)', async () => {
      const result = await controller.listTransactions(mockReq, {} as any);
      expect(mockService.listTransactions).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('GET /pharmacy/transactions/:id (getTransactionById)', async () => {
      const result = await controller.getTransactionById(mockReq, 'tx-1');
      expect(mockService.getTransactionById).toHaveBeenCalledWith(mockUser, 'tx-1');
      expect(result).toHaveProperty('id', 'tx-1');
    });

    it('GET /pharmacy/inventory (listInventory)', async () => {
      const result = await controller.listInventory(mockReq, {} as any);
      expect(mockService.listInventory).toHaveBeenCalledWith(mockUser, {});
      expect(result).toHaveProperty('total', 1);
    });

    it('PATCH /pharmacy/inventory/:id (updateInventory)', async () => {
      const dto: any = { stock: 120 };
      const result = await controller.updateInventory(mockReq, 'inv-1', dto);
      expect(mockService.updateInventory).toHaveBeenCalledWith(mockUser, 'inv-1', dto);
      expect(result).toHaveProperty('stock', 120);
    });
  });
});
