import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { BloodBankService } from '../../backend/src/blood-bank/blood-bank.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('BloodBankService (Unit)', () => {
  let service: BloodBankService;
  let mockPrisma: any;

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BloodBankService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<BloodBankService>(BloodBankService);
  });

  describe('listStock', () => {
    it('should return list of blood stock records formatted with friendly blood groups', async () => {
      const mockRecords = [
        {
          id: 'bb-1',
          hospitalId: 'hosp-1',
          bloodGroup: 'O_POS',
          unitsAvailable: 20,
          storageLocation: 'Central Blood Refrigerator 01',
          status: 'Available',
        },
      ];
      mockPrisma.bloodBank.findMany.mockResolvedValue(mockRecords);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.listStock(staffUser);

      expect(result).toBeDefined();
      // The real record, then zero-unit placeholders (id: null) for the 7 groups never stocked.
      expect(result.length).toBe(8);
      expect(result[0].bloodGroup).toBe('O+');
      expect(result[0].unitsAvailable).toBe(20);
      expect(result.slice(1).every((r: any) => r.id === null && r.unitsAvailable === 0)).toBe(true);
    });
  });

  describe('getStockById', () => {
    it('should throw NotFoundException if stock record does not exist', async () => {
      mockPrisma.bloodBank.findUnique.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(service.getStockById(staffUser, 'bb-404')).rejects.toThrow(NotFoundException);
    });

    it('should return formatted stock details when found', async () => {
      const record = {
        id: 'bb-1',
        hospitalId: 'hosp-1',
        bloodGroup: 'A_NEG',
        unitsAvailable: 8,
        storageLocation: 'Cold Vault 2',
      };
      mockPrisma.bloodBank.findUnique.mockResolvedValue(record);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.getStockById(staffUser, 'bb-1');

      expect(result).toBeDefined();
      expect(result.bloodGroup).toBe('A-');
      expect(result.unitsAvailable).toBe(8);
    });
  });

  describe('adjustUnits', () => {
    it('should throw NotFoundException if blood stock record not found', async () => {
      mockPrisma.bloodBank.findUnique.mockResolvedValue(null);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.adjustUnits(staffUser, 'bb-404', { delta: 5, reason: 'New shipment' } as any),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException on cross-hospital stock adjustment', async () => {
      const record = {
        id: 'bb-1',
        hospitalId: 'hosp-OTHER',
        bloodGroup: 'O_POS',
        unitsAvailable: 10,
      };
      mockPrisma.bloodBank.findUnique.mockResolvedValue(record);

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-MINE' };
      await expect(
        service.adjustUnits(staffUser, 'bb-1', { delta: -2, reason: 'Transfusion' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('refuses to issue more units than are in stock instead of clamping to 0', async () => {
      // Previously: 3 units, issue 5 -> silently 0. Now the conditional update matches nothing.
      const record = { id: 'bb-1', hospitalId: 'hosp-1', bloodGroup: 'B_POS', unitsAvailable: 3 };
      mockPrisma.bloodBank.findUnique.mockResolvedValue(record);
      mockPrisma.bloodBank.updateMany.mockResolvedValue({ count: 0 });

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      await expect(
        service.adjustUnits(staffUser, 'bb-1', { delta: -5, reason: 'Emergency transfusion' } as any),
      ).rejects.toThrow(/Insufficient B\+ units: 3 available, 5 requested/);
      expect(mockPrisma.bloodBank.updateMany).toHaveBeenCalledWith({
        where: { id: 'bb-1', unitsAvailable: { gte: 5 } },
        data: { unitsAvailable: { increment: -5 } },
      });
      expect(mockPrisma.bloodBank.update).not.toHaveBeenCalled();
    });

    it('switches status to Out of Stock when the last units are issued', async () => {
      const record = { id: 'bb-1', hospitalId: 'hosp-1', bloodGroup: 'B_POS', unitsAvailable: 3 };
      mockPrisma.bloodBank.findUnique
        .mockResolvedValueOnce(record)
        .mockResolvedValueOnce({ ...record, unitsAvailable: 0 });
      mockPrisma.bloodBank.update.mockImplementation(({ data }: any) =>
        Promise.resolve({ ...record, unitsAvailable: 0, ...data }),
      );

      const staffUser = { id: 'usr-1', role: 'hospital_admin', hospitalId: 'hosp-1' };
      const result = await service.adjustUnits(staffUser, 'bb-1', { delta: -3, reason: 'Transfusion' } as any);

      expect(result.unitsAvailable).toBe(0);
      expect(result.status).toBe('Out of Stock');
      expect(mockPrisma.bloodBank.update).toHaveBeenCalledWith({ where: { id: 'bb-1' }, data: { status: 'Out of Stock' } });
    });
  });
});


describe('BloodBankService hardening', () => {
  let svc: BloodBankService;
  let prisma: any;
  const admin = { id: 'u-1', role: 'hospital_admin', hospitalId: 'hosp-1' };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new BloodBankService(prisma);
    jest.spyOn(svc as any, 'createAuditLog').mockResolvedValue(undefined);
  });

  it('listStock never writes, even for a hospital with no records', async () => {
    const res = await svc.listStock(admin);
    expect(prisma.bloodBank.createMany).not.toHaveBeenCalled();
    expect(prisma.bloodBank.create).not.toHaveBeenCalled();
    expect(res).toHaveLength(8);
    expect(res.every((r: any) => r.id === null && r.unitsAvailable === 0)).toBe(true);
  });

  it('expired stock is neither issued nor topped up', async () => {
    prisma.bloodBank.findUnique.mockResolvedValue({
      id: 'bb-1', hospitalId: 'hosp-1', bloodGroup: 'A_NEG', unitsAvailable: 10, expiryDate: '2020-01-01',
    });
    await expect(svc.adjustUnits(admin, 'bb-1', { delta: -1 } as any)).rejects.toThrow(/expired on 2020-01-01/);
    await expect(svc.adjustUnits(admin, 'bb-1', { delta: 2 } as any)).rejects.toThrow(/new stock record/);
    expect(prisma.bloodBank.updateMany).not.toHaveBeenCalled();
  });

  it('receiving units is an atomic increment', async () => {
    prisma.bloodBank.findUnique.mockResolvedValue({ id: 'bb-1', hospitalId: 'hosp-1', bloodGroup: 'A_NEG', unitsAvailable: 1 });
    await svc.adjustUnits(admin, 'bb-1', { delta: 4 } as any);
    expect(prisma.bloodBank.updateMany).toHaveBeenCalledWith({
      where: { id: 'bb-1' },
      data: { unitsAvailable: { increment: 4 } },
    });
  });

  it('an unknown blood group is rejected, not stored as O+', async () => {
    await expect(svc.createStock(admin, { bloodGroup: 'Z+', unitsAvailable: 1 } as any)).rejects.toThrow(/Invalid blood group/);
    await svc.createStock(admin, { bloodGroup: 'AB-', unitsAvailable: 1 } as any);
    expect(prisma.bloodBank.create.mock.calls[0][0].data.bloodGroup).toBe('AB_NEG');
  });

  it('getStats sums records of the same group and skips expired stock', async () => {
    prisma.bloodBank.findMany.mockResolvedValue([
      { bloodGroup: 'O_POS', unitsAvailable: 4 },
      { bloodGroup: 'O_POS', unitsAvailable: 6 },
      { bloodGroup: 'A_POS', unitsAvailable: 9, expiryDate: '2020-01-01' },
    ]);
    const stats = await svc.getStats(admin);
    expect(stats.byGroup['O+']).toBe(10);
    expect(stats.byGroup['A+']).toBe(0);
    expect(stats.totalUnits).toBe(10);
    // Every group except O+ is under 5 units.
    expect(stats.criticalGroups).toBe(7);
  });

  it('fails closed for staff without a hospital', async () => {
    const noHosp = { id: 'x', role: 'nurse' };
    await expect(svc.listStock(noHosp)).resolves.toEqual([]);
    await expect(svc.getStats(noHosp)).resolves.toEqual({ totalUnits: 0, criticalGroups: 0, byGroup: {} });
    prisma.bloodBank.findUnique.mockResolvedValue({ id: 'bb-1', hospitalId: 'hosp-1', bloodGroup: 'O_POS', unitsAvailable: 5 });
    await expect(svc.getStockById(noHosp, 'bb-1')).rejects.toThrow(ForbiddenException);
    await expect(svc.adjustUnits(noHosp, 'bb-1', { delta: -1 } as any)).rejects.toThrow(ForbiddenException);
    await expect(svc.createStock(noHosp, { bloodGroup: 'O+', unitsAvailable: 1 } as any)).rejects.toThrow(ForbiddenException);
    expect(prisma.bloodBank.findMany).not.toHaveBeenCalled();
  });
});

describe('Blood bank DTOs', () => {
  const { plainToInstance } = require('class-transformer');
  const { validate } = require('class-validator');
  const { AdjustBloodUnitsDto, CreateBloodStockDto } = require('../../backend/src/blood-bank/dto');
  const props = async (cls: any, body: any) => (await validate(plainToInstance(cls, body))).map((e: any) => e.property);

  it('delta must be a non-zero whole number within bounds', async () => {
    expect(await props(AdjustBloodUnitsDto, { delta: -2 })).toEqual([]);
    expect(await props(AdjustBloodUnitsDto, { delta: 1.5 })).toContain('delta');
    expect(await props(AdjustBloodUnitsDto, { delta: 0 })).toContain('delta');
    expect(await props(AdjustBloodUnitsDto, { delta: 100000 })).toContain('delta');
  });

  it('blood group and expiry date are validated', async () => {
    expect(await props(CreateBloodStockDto, { bloodGroup: 'O-', unitsAvailable: 2, expiryDate: '2027-01-31' })).toEqual([]);
    expect(await props(CreateBloodStockDto, { bloodGroup: 'O', unitsAvailable: 2 })).toContain('bloodGroup');
    expect(await props(CreateBloodStockDto, { bloodGroup: 'O-', unitsAvailable: 2, expiryDate: 'soon' })).toContain('expiryDate');
  });
});
