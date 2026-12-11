import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { BillingService } from '../../backend/src/billing/billing.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('BillingService (Unit)', () => {
  let service: BillingService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BillingService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BillingService>(BillingService);
  });

  describe('listInvoices', () => {
    it('should throw ForbiddenException if a patient attempts to access another patient invoices', async () => {
      const patientUser = { id: 'usr-p1', role: 'patient', patientId: 'pat-1' };
      await expect(
        service.listInvoices(patientUser, { patientId: 'pat-OTHER' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should list invoices with tenant filtering', async () => {
      const mockInvoices = [
        {
          id: 'inv-1',
          invoiceNumber: 'INV-2026-001',
          patientId: 'pat-1',
          hospitalId: 'hosp-1',
          totalAmount: 150.0,
          balanceAmount: 150.0,
        },
      ];
      mockPrisma.invoice.findMany.mockResolvedValue(mockInvoices);
      mockPrisma.invoice.count.mockResolvedValue(1);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listInvoices(staffUser, {});

      expect(result).toBeDefined();
      expect(result.invoices.length).toBe(1);
    });
  });

  describe('getInvoiceById', () => {
    it('should return invoice when found', async () => {
      const invoiceData = {
        id: 'inv-1',
        invoiceNumber: 'INV-2026-001',
        hospitalId: 'hosp-1',
        patientId: 'pat-1',
        items: [],
        payments: [],
      };
      mockPrisma.invoice.findFirst.mockResolvedValue(invoiceData);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getInvoiceById(staffUser, 'inv-1');

      expect(result).toBeDefined();
      expect(result.id).toBe('inv-1');
    });

    it('should throw NotFoundException if invoice does not exist', async () => {
      mockPrisma.invoice.findFirst.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getInvoiceById(staffUser, 'inv-999')).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital invoice lookup', async () => {
      const invoiceData = {
        id: 'inv-1',
        hospitalId: 'hosp-OTHER',
      };
      mockPrisma.invoice.findFirst.mockResolvedValue(invoiceData);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-MINE' };
      await expect(service.getInvoiceById(staffUser, 'inv-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createInvoice & Calculations', () => {
    it('should throw BadRequestException if items array is missing or empty', async () => {
      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createInvoice(staffUser, { patientId: 'pat-1', items: [] } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException if patient does not exist', async () => {
      mockPrisma.patient.findUnique.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.createInvoice(staffUser, {
          patientId: 'pat-nonexistent',
          items: [{ description: 'Consultation', category: 'General', quantity: 1, unitPrice: 100 }],
        } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should correctly calculate line items total, discount, tax, net, and balance', async () => {
      const patient = {
        id: 'pat-1',
        firstName: 'Arthur',
        lastName: 'Dent',
        hospitalId: 'hosp-1',
      };
      mockPrisma.patient.findUnique.mockResolvedValue(patient);

      let createdInvoiceData: any = null;
      mockPrisma.invoice.create.mockImplementation(({ data }: any) => {
        createdInvoiceData = data;
        return Promise.resolve({ id: 'inv-calc', ...data });
      });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const dto = {
        patientId: 'pat-1',
        items: [
          { description: 'CBC Test', category: 'Laboratory', quantity: 2, unitPrice: 25.0 },
          { description: 'Antibiotics', category: 'Pharmacy', quantity: 3, unitPrice: 10.0 },
        ],
        discountAmount: 10.0,
        taxAmount: 5.0,
      };

      const result = await service.createInvoice(staffUser, dto as any);

      expect(result).toBeDefined();
      expect(createdInvoiceData.totalAmount).toBe(80);
      expect(createdInvoiceData.discountAmount).toBe(10);
      expect(createdInvoiceData.taxAmount).toBe(5);
      expect(createdInvoiceData.netAmount).toBe(75);
      expect(createdInvoiceData.balanceAmount).toBe(75);
      expect(createdInvoiceData.paidAmount).toBe(0);
      expect(createdInvoiceData.paymentStatus).toBe('Pending');
    });
  });

  describe('recordPayment', () => {
    it('should throw BadRequestException if payment amount is zero or negative', async () => {
      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.recordPayment(staffUser, 'inv-1', { amount: 0 } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if payment amount exceeds outstanding balance', async () => {
      const invoice = {
        id: 'inv-1',
        hospitalId: 'hosp-1',
        balanceAmount: 50.0,
        paidAmount: 50.0,
        netAmount: 100.0,
        paymentStatus: 'Partially_Paid',
      };
      mockPrisma.invoice.findFirst.mockResolvedValue(invoice);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.recordPayment(staffUser, 'inv-1', { amount: 75.0, paymentMethod: 'Cash' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully record partial payment and update status to Partial', async () => {
      const invoice = {
        id: 'inv-1',
        hospitalId: 'hosp-1',
        patientId: 'pat-1',
        balanceAmount: 100.0,
        paidAmount: 0.0,
        netAmount: 100.0,
        paymentStatus: 'Pending',
      };
      mockPrisma.invoice.findFirst.mockResolvedValue(invoice);

      let updatedInvoiceData: any = null;
      mockPrisma.invoice.update.mockImplementation(({ data }: any) => {
        updatedInvoiceData = data;
        return Promise.resolve({ ...invoice, ...data });
      });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await service.recordPayment(staffUser, 'inv-1', { amount: 40.0, paymentMethod: 'Card' } as any);

      expect(mockPrisma.payment.create).toHaveBeenCalled();
      expect(updatedInvoiceData.paidAmount).toBe(40.0);
      expect(updatedInvoiceData.balanceAmount).toBe(60.0);
      // 'Partial' is the status the rest of the system (constants, dashboard, UI) uses.
      expect(updatedInvoiceData.paymentStatus).toBe('Partial');
    });

    it('should mark invoice as Paid when full remaining balance is received', async () => {
      const invoice = {
        id: 'inv-1',
        hospitalId: 'hosp-1',
        patientId: 'pat-1',
        balanceAmount: 60.0,
        paidAmount: 40.0,
        netAmount: 100.0,
        paymentStatus: 'Partially_Paid',
      };
      mockPrisma.invoice.findFirst.mockResolvedValue(invoice);

      let updatedInvoiceData: any = null;
      mockPrisma.invoice.update.mockImplementation(({ data }: any) => {
        updatedInvoiceData = data;
        return Promise.resolve({ ...invoice, ...data });
      });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await service.recordPayment(staffUser, 'inv-1', { amount: 60.0, paymentMethod: 'Card' } as any);

      expect(updatedInvoiceData.paidAmount).toBe(100.0);
      expect(updatedInvoiceData.balanceAmount).toBe(0.0);
      expect(updatedInvoiceData.paymentStatus).toBe('Paid');
    });
  });
});


describe('BillingService hardening', () => {
  const { BadRequestException, ConflictException, ForbiddenException } = require('@nestjs/common');
  let svc: BillingService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1', name: 'Admin' };
  const patient = { id: 'pat-1', hospitalId: 'hosp-1', firstName: 'Jo', lastName: 'Doe' };
  const invoice = {
    id: 'inv-1', invoiceNumber: 'INV-1', hospitalId: 'hosp-1', patientId: 'pat-1',
    netAmount: 0.3, paidAmount: 0, balanceAmount: 0.3, paymentStatus: 'Pending', notes: null,
  };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new BillingService(prisma);
    jest.spyOn(svc as any, 'createAuditLog').mockResolvedValue(undefined);
  });

  describe('patient and hospital isolation', () => {
    it('a patient login without a patient record sees no invoices or payments', async () => {
      const p = { id: 'u-p', role: 'patient', hospitalId: 'hosp-1' };
      await expect(svc.listInvoices(p, {} as any)).resolves.toMatchObject({ invoices: [], total: 0 });
      await expect(svc.listPayments(p, {} as any)).resolves.toMatchObject({ payments: [], total: 0 });
      expect(prisma.invoice.findMany).not.toHaveBeenCalled();
      expect(prisma.payment.findMany).not.toHaveBeenCalled();
      prisma.invoice.findFirst.mockResolvedValue(invoice);
      await expect(svc.getInvoiceById(p, 'inv-1')).rejects.toThrow(ForbiddenException);
    });

    it('staff without a hospital see nothing and cannot act', async () => {
      const n = { id: 'u', role: 'accountant' };
      await expect(svc.listInvoices(n, {} as any)).resolves.toMatchObject({ invoices: [] });
      await expect(svc.listPayments(n, {} as any)).resolves.toMatchObject({ payments: [] });
      prisma.invoice.findFirst.mockResolvedValue(invoice);
      await expect(svc.getInvoiceById(n, 'inv-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.recordPayment(n, 'inv-1', { amount: 0.1, paymentMethod: 'Cash' } as any)).rejects.toThrow(ForbiddenException);
      await expect(svc.voidInvoice(n, 'inv-1')).rejects.toThrow(ForbiddenException);
      await expect(svc.createInvoice(n, { patientId: 'pat-1', items: [{ description: 'x', category: 'y', quantity: 1, unitPrice: 1 }] } as any)).rejects.toThrow(ForbiddenException);
    });

    it('an invoice record without a hospital is refused, not allowed', async () => {
      prisma.invoice.findFirst.mockResolvedValue({ ...invoice, hospitalId: null });
      await expect(svc.getInvoiceById(admin, 'inv-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('recordPayment', () => {
    it('locks the invoice and validates against the locked, current balance', async () => {
      prisma.invoice.findFirst
        .mockResolvedValueOnce(invoice) // initial lookup
        .mockResolvedValueOnce({ ...invoice, paidAmount: 0.2, balanceAmount: 0.1, paymentStatus: 'Partial' }); // after lock
      await expect(svc.recordPayment(admin, 'inv-1', { amount: 0.2, paymentMethod: 'Cash' } as any)).rejects.toThrow(
        /exceeds outstanding balance \(\$0\.10\)/,
      );
      expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain('FOR UPDATE');
      expect(prisma.payment.create).not.toHaveBeenCalled();
    });

    it('exact cent arithmetic: paying 0.1 then 0.2 on a 0.3 invoice marks it Paid', async () => {
      prisma.invoice.findFirst
        .mockResolvedValueOnce(invoice)
        .mockResolvedValueOnce({ ...invoice, paidAmount: 0.1, balanceAmount: 0.2 });
      await svc.recordPayment(admin, 'inv-1', { amount: 0.2, paymentMethod: 'Cash' } as any);
      expect(prisma.invoice.update.mock.calls[0][0].data).toEqual({
        paidAmount: 0.3, balanceAmount: 0, paymentStatus: 'Paid',
      });
    });

    it('a voided invoice found under the lock cannot be paid', async () => {
      prisma.invoice.findFirst.mockResolvedValueOnce(invoice).mockResolvedValueOnce({ ...invoice, paymentStatus: 'Cancelled' });
      await expect(svc.recordPayment(admin, 'inv-1', { amount: 0.1, paymentMethod: 'Cash' } as any)).rejects.toThrow(/cancelled/);
    });

    it('uses random receipt numbers and retries a collision', async () => {
      prisma.invoice.findFirst.mockResolvedValue(invoice);
      prisma.payment.create
        .mockRejectedValueOnce(Object.assign(new Error('dup'), { code: 'P2002' }))
        .mockImplementation(({ data }: any) => Promise.resolve({ id: 'p', ...data }));
      const res = await svc.recordPayment(admin, 'inv-1', { amount: 0.1, paymentMethod: 'Cash' } as any);
      const [first, second] = prisma.payment.create.mock.calls.map((c: any) => c[0].data);
      expect(second.receiptNumber).toMatch(/^REC-\d{8}-[0-9A-Z]{10}$/);
      expect(second.customId).toMatch(/^PAY-[0-9A-Z]{10}$/);
      expect(second.receiptNumber).not.toBe(first.receiptNumber);
      expect(res.payment).toBeDefined();
    });
  });

  describe('voidInvoice', () => {
    it('refuses to void twice', async () => {
      prisma.invoice.findFirst.mockResolvedValueOnce(invoice).mockResolvedValueOnce({ ...invoice, paymentStatus: 'Cancelled' });
      await expect(svc.voidInvoice(admin, 'inv-1', 'dup')).rejects.toThrow(ConflictException);
      expect(prisma.invoice.update).not.toHaveBeenCalled();
    });

    it('re-checks payments under the lock', async () => {
      prisma.invoice.findFirst.mockResolvedValueOnce(invoice).mockResolvedValueOnce({ ...invoice, paidAmount: 0.1 });
      await expect(svc.voidInvoice(admin, 'inv-1')).rejects.toThrow(/recorded payments/);
    });

    it('voids an unpaid invoice and clears its balance', async () => {
      prisma.invoice.findFirst.mockResolvedValue(invoice);
      await svc.voidInvoice(admin, 'inv-1', 'Duplicate');
      expect(prisma.invoice.update.mock.calls[0][0].data).toMatchObject({
        paymentStatus: 'Cancelled', balanceAmount: 0, notes: 'Voided: Duplicate',
      });
    });
  });

  describe('createInvoice', () => {
    const items = [{ description: 'Consult', category: 'Consultation', quantity: 3, unitPrice: 0.1 }];

    beforeEach(() => {
      prisma.patient.findUnique.mockResolvedValue(patient);
    });

    it('a discount larger than the line items is refused instead of absorbing the tax', async () => {
      await expect(
        svc.createInvoice(admin, { patientId: 'pat-1', items, discountAmount: 5, taxAmount: 2 } as any),
      ).rejects.toThrow(/cannot exceed the line-item total \(\$0\.30\)/);
    });

    it('computes totals in exact cents', async () => {
      await svc.createInvoice(admin, { patientId: 'pat-1', items, discountAmount: 0.1, taxAmount: 0.05 } as any);
      const data = prisma.invoice.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ totalAmount: 0.3, discountAmount: 0.1, taxAmount: 0.05, netAmount: 0.25, balanceAmount: 0.25 });
      expect(data.invoiceNumber).toMatch(/^INV-\d{8}-[0-9A-Z]{8}$/);
    });

    it('refuses a patient from another hospital or without one', async () => {
      prisma.patient.findUnique.mockResolvedValue({ ...patient, hospitalId: 'hosp-2' });
      await expect(svc.createInvoice(admin, { patientId: 'pat-1', items } as any)).rejects.toThrow(ForbiddenException);
      prisma.patient.findUnique.mockResolvedValue({ ...patient, hospitalId: null });
      await expect(svc.createInvoice(admin, { patientId: 'pat-1', items } as any)).rejects.toThrow(ForbiddenException);
    });

    it('an admissionId must be this patient admission in this hospital', async () => {
      await expect(
        svc.createInvoice(admin, { patientId: 'pat-1', items, admissionId: 'adm-x' } as any),
      ).rejects.toThrow(/admissionId/);
      expect(prisma.iPDAdmission.findFirst.mock.calls[0][0].where).toEqual({ id: 'adm-x', patientId: 'pat-1', hospitalId: 'hosp-1' });
    });
  });

  it('pagination never passes NaN to Prisma; the status filter matches the legacy spelling', async () => {
    await svc.listInvoices(admin, { limit: 'abc', skip: 'xyz', paymentStatus: 'Partial' } as any);
    const args = prisma.invoice.findMany.mock.calls[0][0];
    expect(args.take).toBe(50);
    expect(args.skip).toBe(0);
    expect(args.where.paymentStatus).toEqual({ in: ['Partial', 'Partially_Paid'] });
  });

  it('legacy Partially_Paid rows are returned as Partial', async () => {
    prisma.invoice.findFirst.mockResolvedValue({ ...invoice, paymentStatus: 'Partially_Paid' });
    await expect(svc.getInvoiceById(admin, 'inv-1')).resolves.toMatchObject({ paymentStatus: 'Partial' });
  });
});

describe('Billing DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const dto = require('../../backend/src/billing/dto');
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e: any) => e.property);

  it('an invoice needs at least one item; quantities are whole and amounts have 2 decimals', async () => {
    expect(await props(dto.CreateInvoiceDto, { patientId: 'p', items: [] })).toContain('items');
    expect(await props(dto.CreateInvoiceDto, { patientId: 'p', items: [{ description: 'a', category: 'b', quantity: 1.5, unitPrice: 1 }] })).toContain('items');
    expect(await props(dto.CreateInvoiceDto, { patientId: 'p', items: [{ description: 'a', category: 'b', quantity: 1, unitPrice: 1.005 }] })).toContain('items');
    expect(await props(dto.CreateInvoiceDto, { patientId: 'p', items: [{ description: 'a', category: 'b', quantity: 1, unitPrice: 1.5 }], dueDate: '2026-02-30' })).toContain('dueDate');
    expect(await props(dto.RecordPaymentDto, { amount: 10.001, paymentMethod: 'Cash' })).toContain('amount');
  });

  it('query limit/skip must be whole numbers', async () => {
    expect(await props(dto.BillingQueryDto, { limit: 'abc' })).toContain('limit');
    expect(await props(dto.PaymentQueryDto, { skip: '-1' })).toContain('skip');
    expect(await props(dto.BillingQueryDto, { limit: '20', skip: '40', paymentStatus: 'Partial' })).toEqual([]);
    expect(await props(dto.BillingQueryDto, { paymentStatus: 'Whatever' })).toContain('paymentStatus');
  });
});
