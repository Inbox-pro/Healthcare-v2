import { BillingController } from '../../backend/src/billing/billing.controller';
import { BillingService } from '../../backend/src/billing/billing.service';

describe('BillingController (Unit)', () => {
  let controller: BillingController;
  let mockService: Record<string, jest.Mock>;
  const mockUser = { id: 'user-1', hospitalId: 'hosp-1', role: 'accountant' };
  const mockReq = { user: mockUser };

  beforeEach(() => {
    mockService = {
      listInvoices: jest.fn().mockResolvedValue({ invoices: [{ id: 'inv-1', totalAmount: 500 }], total: 1 }),
      getInvoiceById: jest.fn().mockResolvedValue({ id: 'inv-1', totalAmount: 500 }),
      createInvoice: jest.fn().mockResolvedValue({ id: 'inv-1', totalAmount: 500 }),
      recordPayment: jest.fn().mockResolvedValue({ id: 'inv-1', paidAmount: 500, status: 'Paid' }),
      voidInvoice: jest.fn().mockResolvedValue({ id: 'inv-1', status: 'Void' }),
      listPayments: jest.fn().mockResolvedValue({ payments: [{ id: 'pay-1', amount: 500 }], total: 1 }),
    };

    controller = new BillingController(mockService as unknown as BillingService);
  });

  describe('GET /billing/invoices (listInvoices)', () => {
    it('should list invoices with filter query', async () => {
      const query: any = { page: 1, limit: 10, status: 'Unpaid' };
      const result = await controller.listInvoices(mockReq, query);
      expect(mockService.listInvoices).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });

    it('should propagate service errors', async () => {
      mockService.listInvoices.mockRejectedValueOnce(new Error('Invoice query failed'));
      await expect(controller.listInvoices(mockReq, {} as any)).rejects.toThrow('Invoice query failed');
    });
  });

  describe('GET /billing/invoices/:id (getInvoiceById)', () => {
    it('should get invoice by ID', async () => {
      const result = await controller.getInvoiceById(mockReq, 'inv-1');
      expect(mockService.getInvoiceById).toHaveBeenCalledWith(mockUser, 'inv-1');
      expect(result).toHaveProperty('id', 'inv-1');
    });
  });

  describe('POST /billing/invoices (createInvoice)', () => {
    it('should create new billing invoice', async () => {
      const dto: any = { patientId: 'pat-1', items: [{ description: 'Consultation', amount: 500 }] };
      const result = await controller.createInvoice(mockReq, dto);
      expect(mockService.createInvoice).toHaveBeenCalledWith(mockUser, dto);
      expect(result).toHaveProperty('totalAmount', 500);
    });
  });

  describe('POST /billing/invoices/:id/payments (recordPayment)', () => {
    it('should record payment against invoice', async () => {
      const dto: any = { amount: 500, paymentMethod: 'Card' };
      const result = await controller.recordPayment(mockReq, 'inv-1', dto);
      expect(mockService.recordPayment).toHaveBeenCalledWith(mockUser, 'inv-1', dto);
      expect(result).toHaveProperty('status', 'Paid');
    });
  });

  describe('PATCH /billing/invoices/:id/void (voidInvoice)', () => {
    it('should void invoice with audit reason', async () => {
      const result = await controller.voidInvoice(mockReq, 'inv-1', 'Billing error');
      expect(mockService.voidInvoice).toHaveBeenCalledWith(mockUser, 'inv-1', 'Billing error');
      expect(result).toHaveProperty('status', 'Void');
    });
  });

  describe('GET /billing/payments (listPayments)', () => {
    it('should list payments with query', async () => {
      const query: any = { page: 1, limit: 10 };
      const result = await controller.listPayments(mockReq, query);
      expect(mockService.listPayments).toHaveBeenCalledWith(mockUser, query);
      expect(result).toHaveProperty('total', 1);
    });
  });
});

