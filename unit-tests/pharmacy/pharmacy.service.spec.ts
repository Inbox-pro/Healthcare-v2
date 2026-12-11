import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PharmacyService } from '../../backend/src/pharmacy/pharmacy.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('PharmacyService (Unit)', () => {
  let service: PharmacyService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PharmacyService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<PharmacyService>(PharmacyService);
  });

  describe('getAvailableStock & Stock Rules', () => {
    it('should return 0 available stock if medicine is inactive or archived', async () => {
      const inactiveMed = {
        id: 'med-1',
        name: 'Amoxicillin',
        isActive: false,
        isArchived: false,
        stockQuantity: 50,
      };

      const stock = await service.getAvailableStock(inactiveMed, 'hosp-1');
      expect(stock).toBe(0);
    });

    it('should return 0 available stock if medicine is past its expiration date', async () => {
      const expiredMed = {
        id: 'med-2',
        name: 'Paracetamol',
        isActive: true,
        isArchived: false,
        expiryDate: '2020-01-01',
        stockQuantity: 100,
      };

      const stock = await service.getAvailableStock(expiredMed, 'hosp-1');
      expect(stock).toBe(0);
    });

    it('should compute stock from non-expired and non-quarantined batches', async () => {
      const med = {
        id: 'med-3',
        name: 'Ibuprofen',
        isActive: true,
        isArchived: false,
        stockQuantity: 60,
      };

      mockPrisma.medicineBatch.findMany.mockResolvedValue([
        {
          id: 'b-1',
          batchNumber: 'B101',
          currentQuantity: 25,
          expiryDate: '2028-12-31',
          status: 'Active',
        },
        {
          id: 'b-2',
          batchNumber: 'B102',
          currentQuantity: 20,
          expiryDate: '2020-01-01',
          status: 'Active',
        },
        {
          id: 'b-3',
          batchNumber: 'B103',
          currentQuantity: 15,
          expiryDate: '2028-12-31',
          status: 'Quarantined',
        },
      ]);

      const stock = await service.getAvailableStock(med, 'hosp-1');
      expect(stock).toBe(25);
    });
  });

  describe('dispensePrescription', () => {
    it('should throw ForbiddenException if user role is not allowed to dispense', async () => {
      const unauthorizedUser = { id: 'usr-nurse', role: 'nurse', hospitalId: 'hosp-1' };
      await expect(
        service.dispensePrescription(unauthorizedUser, 'rx-1', {} as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if prescription does not exist', async () => {
      mockPrisma.prescription.findFirst.mockResolvedValue(null);

      const pharmacist = { id: 'usr-pharm', role: 'pharmacist', hospitalId: 'hosp-1' };
      await expect(
        service.dispensePrescription(pharmacist, 'rx-999', {} as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital prescription dispensing', async () => {
      const rx = {
        id: 'rx-1',
        hospitalId: 'hosp-OTHER',
        isDispensed: false,
        items: [{ medicineId: 'med-1', quantity: 2 }],
      };
      mockPrisma.prescription.findFirst.mockResolvedValue(rx);

      const pharmacist = { id: 'usr-pharm', role: 'pharmacist', hospitalId: 'hosp-MINE' };
      await expect(
        service.dispensePrescription(pharmacist, 'rx-1', {} as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ConflictException if prescription has already been dispensed', async () => {
      const rx = {
        id: 'rx-1',
        hospitalId: 'hosp-1',
        isDispensed: true,
        status: 'Dispensed',
        items: [{ medicineId: 'med-1', quantity: 2 }],
      };
      mockPrisma.prescription.findFirst.mockResolvedValue(rx);

      const pharmacist = { id: 'usr-pharm', role: 'pharmacist', hospitalId: 'hosp-1' };
      await expect(
        service.dispensePrescription(pharmacist, 'rx-1', {} as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw BadRequestException if prescription contains no line items', async () => {
      const rx = {
        id: 'rx-1',
        hospitalId: 'hosp-1',
        isDispensed: false,
        status: 'Active',
        items: [],
      };
      mockPrisma.prescription.findFirst.mockResolvedValue(rx);

      const pharmacist = { id: 'usr-pharm', role: 'pharmacist', hospitalId: 'hosp-1' };
      await expect(
        service.dispensePrescription(pharmacist, 'rx-1', {} as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ConflictException if requested medicine stock is insufficient', async () => {
      const rx = {
        id: 'rx-1',
        hospitalId: 'hosp-1',
        isDispensed: false,
        status: 'Active',
        items: [{ medicineId: 'med-1', quantity: 10, medicineName: 'Amoxicillin' }],
      };
      mockPrisma.prescription.findFirst.mockResolvedValue(rx);

      const med = {
        id: 'med-1',
        name: 'Amoxicillin',
        stockQuantity: 2,
        hospitalId: 'hosp-1',
        isActive: true,
      };
      mockPrisma.medicine.findFirst.mockResolvedValue(med);
      mockPrisma.medicineBatch.findMany.mockResolvedValue([]);

      const pharmacist = { id: 'usr-pharm', role: 'pharmacist', hospitalId: 'hosp-1' };
      await expect(
        service.dispensePrescription(pharmacist, 'rx-1', {
          items: [{ medicineId: 'med-1', quantityToDispense: 10 }],
        } as any),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('listMedicines & getMedicineById', () => {
    it('should list medicines scoped to user hospital', async () => {
      const mockMeds = [
        { id: 'm-1', name: 'Aspirin', hospitalId: 'hosp-1', stockQuantity: 100 },
      ];
      mockPrisma.medicine.findMany.mockResolvedValue(mockMeds);
      mockPrisma.medicine.count.mockResolvedValue(1);

      const staff = { id: 'usr-1', role: 'pharmacist', hospitalId: 'hosp-1' };
      const result = await service.listMedicines(staff, { page: 1, limit: 10 });

      expect(result).toBeDefined();
      expect(result.data.length).toBe(1);
      expect(result.data[0].name).toBe('Aspirin');
    });

    it('should throw NotFoundException if medicine does not exist', async () => {
      mockPrisma.medicine.findFirst.mockResolvedValue(null);

      const staff = { id: 'usr-1', role: 'pharmacist', hospitalId: 'hosp-1' };
      await expect(service.getMedicineById(staff, 'nonexistent-med')).rejects.toThrow(NotFoundException);
    });

    it('should return medicine details when found', async () => {
      const med = { id: 'm-1', name: 'Aspirin', hospitalId: 'hosp-1', stockQuantity: 50 };
      mockPrisma.medicine.findFirst.mockResolvedValue(med);

      const staff = { id: 'usr-1', role: 'pharmacist', hospitalId: 'hosp-1' };
      const result = await service.getMedicineById(staff, 'm-1');

      expect(result).toBeDefined();
      expect(result.name).toBe('Aspirin');
    });
  });
});


describe('PharmacyService hardening', () => {
  let svc: PharmacyService;
  let prisma: any;
  const pharmacist = { id: 'u-ph', role: 'pharmacist', hospitalId: 'hosp-1', name: 'Pharm' };
  const med = {
    id: 'med-1', customId: 'MED-1', name: 'Amoxicillin', genericName: 'Amoxicillin', hospitalId: 'hosp-1',
    stockQuantity: 30, minStockLevel: 5, isActive: true, isArchived: false, expiryDate: '2030-01-01', sellingPrice: 2,
  };
  const batchA = { id: 'b-a', batchNumber: 'A', medicineId: 'med-1', hospitalId: 'hosp-1', currentQuantity: 10, expiryDate: '2027-01-01', status: 'Active', isActive: true };
  const batchB = { id: 'b-b', batchNumber: 'B', medicineId: 'med-1', hospitalId: 'hosp-1', currentQuantity: 15, expiryDate: '2028-01-01', status: 'Active', isActive: true };
  const expired = { id: 'b-x', batchNumber: 'X', medicineId: 'med-1', hospitalId: 'hosp-1', currentQuantity: 5, expiryDate: '2020-01-01', status: 'Active', isActive: true };

  beforeEach(() => {
    prisma = createMockPrismaService();
    prisma.medicine.fields = { minStockLevel: { name: 'minStockLevel', modelName: 'Medicine' } };
    svc = new PharmacyService(prisma);
  });

  describe('createStockMovement', () => {
    beforeEach(() => {
      prisma.medicine.findFirst.mockResolvedValue(med);
    });

    it('locks the medicine row and uses the live stock, not the value read before the transaction', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'med-1', stockQuantity: 3 }]);
      await expect(
        svc.createStockMovement(pharmacist, { medicineId: 'med-1', movementType: 'ADJUSTMENT_SUB', quantity: 5 } as any),
      ).rejects.toThrow(/Available: 3/);
      expect(prisma.medicine.update).not.toHaveBeenCalled();
    });

    it('spills a reduction across batches first-expiry-first-out instead of clamping one batch', async () => {
      prisma.$queryRaw.mockResolvedValue([{ id: 'med-1', stockQuantity: 25 }]);
      prisma.medicineBatch.findMany.mockResolvedValue([batchA, batchB]);
      const res = await svc.createStockMovement(pharmacist, {
        medicineId: 'med-1', movementType: 'ADJUSTMENT_SUB', quantity: 12,
      } as any);
      const updates = prisma.medicineBatch.update.mock.calls.map((c: any) => [c[0].where.id, c[0].data.currentQuantity]);
      expect(updates).toEqual([['b-a', 0], ['b-b', 13]]);
      expect(res.movements.map((m: any) => [m.batchId, m.quantity])).toEqual([['b-a', 10], ['b-b', 2]]);
      expect(prisma.medicine.update.mock.calls[0][0].data.stockQuantity).toBe(13);
    });

    it('refuses a reduction larger than the batches plus unbatched stock', async () => {
      // 30 in stock, but batches A+B hold 25: 5 unbatched. Dispensing only uses usable batches.
      prisma.$queryRaw.mockResolvedValue([{ id: 'med-1', stockQuantity: 30 }]);
      prisma.medicineBatch.findMany.mockResolvedValue([expired, batchA, batchB]);
      await expect(
        svc.createStockMovement(pharmacist, { medicineId: 'med-1', movementType: 'DISPENSE', quantity: 30 } as any),
      ).rejects.toThrow(ConflictException);
      expect(prisma.medicine.update).not.toHaveBeenCalled();
    });

    it('a given batchId must belong to this medicine and hold the quantity', async () => {
      prisma.medicineBatch.findFirst.mockResolvedValue(null);
      await expect(
        svc.createStockMovement(pharmacist, { medicineId: 'med-1', batchId: 'b-other-med', movementType: 'STOCK_IN', quantity: 5 } as any),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.medicineBatch.findFirst.mock.calls[0][0].where).toMatchObject({
        id: 'b-other-med', medicineId: 'med-1', hospitalId: 'hosp-1',
      });

      prisma.medicineBatch.findFirst.mockResolvedValue(batchA);
      await expect(
        svc.createStockMovement(pharmacist, { medicineId: 'med-1', batchId: 'b-a', movementType: 'ADJUSTMENT_SUB', quantity: 11 } as any),
      ).rejects.toThrow(/holds only 10/);
    });
  });

  describe('updateMedicine', () => {
    it('an unchanged stockQuantity (form echo) changes no stock', async () => {
      prisma.medicine.findFirst.mockResolvedValue(med);
      await svc.updateMedicine(pharmacist, 'med-1', { name: 'Amoxil', stockQuantity: 30 } as any);
      const data = prisma.medicine.update.mock.calls[0][0].data;
      expect(data.stockQuantity).toBeUndefined();
      expect(prisma.stockMovement.create).not.toHaveBeenCalled();
    });

    it('a different stockQuantity becomes an audited adjustment through the batches', async () => {
      prisma.medicine.findFirst.mockResolvedValue(med);
      prisma.$queryRaw.mockResolvedValue([{ id: 'med-1', stockQuantity: 30 }]);
      prisma.medicineBatch.findMany.mockResolvedValue([batchA, batchB]);
      await svc.updateMedicine(pharmacist, 'med-1', { stockQuantity: 24 } as any);
      expect(prisma.medicine.update.mock.calls[0][0].data.stockQuantity).toBeUndefined();
      expect(prisma.medicine.update.mock.calls[1][0].data.stockQuantity).toBe(24);
      expect(prisma.stockMovement.create.mock.calls[0][0].data).toMatchObject({
        movementType: 'ADJUSTMENT_SUB', quantity: 6, balanceAfter: 24,
      });
    });
  });

  describe('dispensePrescription', () => {
    const rx = {
      id: 'rx-1', customId: 'RX-1', hospitalId: 'hosp-1', patientId: 'pat-1', isDispensed: false, status: 'Active',
      items: [{ id: 'it-1', medicineId: 'med-1', medicineName: 'Amoxicillin', quantity: 4 }], dispenses: [],
    };

    it('locks the prescription and refuses if another dispense landed meanwhile', async () => {
      prisma.prescription.findFirst
        .mockResolvedValueOnce(rx)
        .mockResolvedValueOnce({ status: 'Active', isDispensed: false });
      prisma.medicine.findFirst.mockResolvedValue(med);
      prisma.pharmacyDispense.count.mockResolvedValue(1);
      await expect(svc.dispensePrescription(pharmacist, 'rx-1', {} as any)).rejects.toThrow(/another user/);
      expect(prisma.$queryRaw.mock.calls[0][0].join('')).toContain('FROM prescriptions');
      expect(prisma.medicine.update).not.toHaveBeenCalled();
    });

    it('re-checks expiry inside the transaction and never takes expired batches', async () => {
      prisma.prescription.findFirst.mockResolvedValueOnce(rx).mockResolvedValueOnce({ status: 'Active', isDispensed: false });
      prisma.medicine.findFirst.mockResolvedValue(med);
      prisma.$queryRaw
        .mockResolvedValueOnce([{ id: 'rx-1' }])
        .mockResolvedValueOnce([{ id: 'med-1', stockQuantity: 30, expiryDate: '2020-02-02', isActive: true, isArchived: false }]);
      await expect(svc.dispensePrescription(pharmacist, 'rx-1', {} as any)).rejects.toThrow(/expired/);
    });

    it('dispenses first-expiry-first-out from usable batches', async () => {
      prisma.prescription.findFirst.mockResolvedValueOnce(rx).mockResolvedValueOnce({ status: 'Active', isDispensed: false });
      prisma.medicine.findFirst.mockResolvedValue(med);
      prisma.medicineBatch.findMany.mockResolvedValue([expired, batchA, batchB]);
      prisma.$queryRaw
        .mockResolvedValueOnce([{ id: 'rx-1' }])
        .mockResolvedValueOnce([{ id: 'med-1', stockQuantity: 30, expiryDate: '2030-01-01', isActive: true, isArchived: false }]);
      const res = await svc.dispensePrescription(pharmacist, 'rx-1', {} as any);
      expect(res.success).toBe(true);
      const touched = prisma.medicineBatch.update.mock.calls.map((c: any) => c[0].where.id);
      expect(touched).toEqual(['b-a']);
      expect(prisma.medicine.update.mock.calls[0][0].data.stockQuantity).toBe(26);
    });

    it('a central-catalogue medicine is not dispensed from its shared stock', async () => {
      prisma.prescription.findFirst.mockResolvedValue(rx);
      prisma.medicine.findFirst
        .mockResolvedValueOnce({ ...med, id: 'med-central', hospitalId: null }) // item.medicineId
        .mockResolvedValueOnce(null) // no local equivalent by name
        .mockResolvedValueOnce(null); // no inactive local one
      await expect(svc.dispensePrescription(pharmacist, 'rx-1', {} as any)).rejects.toThrow(/central catalogue/);
    });

    it('a central-catalogue reference resolves to the hospital own stocked equivalent', async () => {
      const centralRx = { ...rx, items: [{ ...rx.items[0], medicineId: 'med-central' }] };
      prisma.prescription.findFirst.mockResolvedValueOnce(centralRx).mockResolvedValueOnce({ status: 'Active', isDispensed: false });
      prisma.medicine.findFirst
        .mockResolvedValueOnce({ ...med, id: 'med-central', hospitalId: null })
        .mockResolvedValue(med);
      prisma.$queryRaw.mockResolvedValue([]);
      await svc.dispensePrescription(pharmacist, 'rx-1', {} as any);
      expect(prisma.prescriptionItem.update.mock.calls[0][0].data.medicineId).toBe('med-1');
      expect(prisma.medicine.update.mock.calls[0][0].where.id).toBe('med-1');
    });
  });

  it('listMedicines filters low stock in the database so pagination is right', async () => {
    await svc.listMedicines(pharmacist, { lowStock: 'true', page: 2, limit: 10 } as any);
    const where = prisma.medicine.findMany.mock.calls[0][0].where;
    expect(where.stockQuantity).toEqual({ lte: prisma.medicine.fields.minStockLevel });
    expect(prisma.medicine.count.mock.calls[0][0].where).toBe(where);
    expect(prisma.medicine.findMany.mock.calls[0][0].skip).toBe(10);
  });

  describe('transactions', () => {
    it('honours patient, prescription, date, search and paging filters', async () => {
      await svc.listTransactions(pharmacist, {
        patientId: 'pat-1', prescriptionId: 'RX-1', dateFrom: '2026-12-01', dateTo: '2026-12-09', search: 'DSP', page: 2, limit: 20,
      } as any);
      const args = prisma.pharmacyDispense.findMany.mock.calls[0][0];
      expect(args.where).toMatchObject({
        hospitalId: 'hosp-1',
        patientId: 'pat-1',
        prescription: { OR: [{ id: 'RX-1' }, { customId: 'RX-1' }] },
        dispensedAt: { gte: new Date('2026-12-01T00:00:00.000Z'), lte: new Date('2026-12-09T23:59:59.999Z') },
      });
      expect(args.where.OR).toBeDefined();
      expect(args.skip).toBe(20);
      expect(args.take).toBe(20);
    });

    it('patients only see their own; bad dates are rejected', async () => {
      await svc.listTransactions({ id: 'p', role: 'patient', hospitalId: 'hosp-1', patientId: 'pat-1' }, { patientId: 'pat-2' } as any);
      expect(prisma.pharmacyDispense.findMany.mock.calls[0][0].where.patientId).toBe('pat-1');
      await expect(svc.listTransactions(pharmacist, { dateFrom: 'yesterday' } as any)).rejects.toThrow(BadRequestException);
    });

    it('getTransactionById fails closed and isolates patients', async () => {
      prisma.pharmacyDispense.findFirst.mockResolvedValue({ id: 't', hospitalId: 'hosp-1', patientId: 'pat-2' });
      await expect(svc.getTransactionById({ id: 'x', role: 'pharmacist' }, 't')).rejects.toThrow(ForbiddenException);
      await expect(
        svc.getTransactionById({ id: 'p', role: 'patient', hospitalId: 'hosp-1', patientId: 'pat-1' }, 't'),
      ).rejects.toThrow(ForbiddenException);
      await expect(svc.getTransactionById(pharmacist, 't')).resolves.toBeDefined();
    });
  });
});
