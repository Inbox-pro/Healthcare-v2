import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { NursesService } from '../../backend/src/nurses/nurses.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('NursesService (Unit)', () => {
  let service: NursesService;
  let mockPrisma: any;

  const admin = { id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const baseDto = {
    customId: 'NUR-001',
    name: 'Nina Nurse',
    department: 'ICU',
    phone: '555-0100',
    email: 'Nina@Hospital.org',
  };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    // createNurse verifies the target hospital exists.
    mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-a' });
    const module: TestingModule = await Test.createTestingModule({
      providers: [NursesService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(NursesService);
  });

  describe('listNurses', () => {
    it('should scope to the caller hospital and only active nurses', async () => {
      mockPrisma.nurse.findMany.mockResolvedValue([{ id: 'n-1', name: 'Nina' }]);
      mockPrisma.nurse.count.mockResolvedValue(1);

      const result = await service.listNurses(admin, { search: 'nin' });

      const where = mockPrisma.nurse.findMany.mock.calls[0][0].where;
      expect(where.hospitalId).toBe('hosp-a');
      expect(where.isActive).toBe(true);
      expect(where.OR).toHaveLength(3);
      expect(result.nurses[0]._id).toBe('n-1');
      expect(result.total).toBe(1);
    });
  });

  describe('getNurseById', () => {
    it('should throw NotFound when missing', async () => {
      await expect(service.getNurseById(admin, 'nope')).rejects.toThrow(NotFoundException);
    });

    it('should forbid access to a nurse in another hospital', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ id: 'n-1', hospitalId: 'hosp-b' });
      await expect(service.getNurseById(admin, 'n-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('createNurse', () => {
    it('should only allow admins', async () => {
      await expect(
        service.createNurse({ id: 'd', role: 'doctor', hospitalId: 'hosp-a' }, baseDto as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should forbid a hospital admin creating a nurse in another hospital', async () => {
      await expect(
        service.createNurse(admin, { ...baseDto, hospitalId: 'hosp-b' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject a duplicate custom ID', async () => {
      mockPrisma.nurse.findUnique.mockResolvedValueOnce({ id: 'n-old' });
      await expect(service.createNurse(admin, baseDto as any)).rejects.toThrow(ConflictException);
    });

    it('should reject linking a user whose role is not nurse', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'doctor', hospitalId: 'hosp-a' });
      await expect(
        service.createNurse(admin, { ...baseDto, userId: 'u-1' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should create the nurse in the admin hospital with normalised email and availability', async () => {
      const result = await service.createNurse(admin, baseDto as any);

      const data = mockPrisma.nurse.create.mock.calls[0][0].data;
      expect(data.hospitalId).toBe('hosp-a');
      expect(data.email).toBe('nina@hospital.org');
      expect(data.isAvailable).toBe(true);
      expect(data.isActive).toBe(true);
      expect(result._id).toBe('mock-pg-id');
    });
  });

  describe('updateNurse', () => {
    it('should refuse to move a nurse to another hospital', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ id: 'n-1', hospitalId: 'hosp-a' });
      await expect(
        service.updateNurse(admin, 'n-1', { hospitalId: 'hosp-b' } as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should persist availability changes', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ id: 'n-1', hospitalId: 'hosp-a' });
      await service.updateNurse(admin, 'n-1', { isAvailable: false } as any);
      expect(mockPrisma.nurse.update).toHaveBeenCalledWith({ where: { id: 'n-1' }, data: { isAvailable: false } });
    });

    it('should surface database write failures', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ id: 'n-1', hospitalId: 'hosp-a' });
      mockPrisma.nurse.update.mockRejectedValueOnce(new Error('write failed'));
      await expect(service.updateNurse(admin, 'n-1', { name: 'X' } as any)).rejects.toThrow('write failed');
    });
  });

  describe('deleteNurse', () => {
    it('should archive rather than delete', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ id: 'n-1', hospitalId: 'hosp-a' });
      const result = await service.deleteNurse(admin, 'n-1');
      expect(mockPrisma.nurse.update).toHaveBeenCalledWith({
        where: { id: 'n-1' },
        data: { isActive: false, isAvailable: false },
      });
      expect(mockPrisma.nurse.delete).not.toHaveBeenCalled();
      expect(result.success).toBe(true);
    });
  });
});

describe('NursesService hardening', () => {
  let service: NursesService;
  let mockPrisma: any;

  const admin = { id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const nurseA = { id: 'n-1', customId: 'NUR-1', name: 'N', hospitalId: 'hosp-a', isActive: true };
  const baseDto: any = {
    customId: 'NUR-002',
    name: 'Nina Nurse',
    department: 'ICU',
    phone: '555-0100',
    email: 'nina@hospital.org',
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-a' });
    service = new NursesService(mockPrisma);
  });

  describe('department lookup is scoped to the nurse hospital', () => {
    it('queries by id or code within the hospital', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce({ id: 'dep-a', hospitalId: 'hosp-a' });
      await service.createNurse(admin, { ...baseDto, departmentId: 'ICU' });
      expect(mockPrisma.department.findFirst.mock.calls[0][0].where).toEqual({
        hospitalId: 'hosp-a',
        OR: [{ id: 'ICU' }, { code: 'ICU' }],
      });
      expect(mockPrisma.nurse.create.mock.calls[0][0].data.departmentId).toBe('dep-a');
    });

    it('a code that only exists in another hospital is "not found", not a false 403', async () => {
      mockPrisma.department.findFirst
        .mockResolvedValueOnce(null) // not in hosp-a
        .mockResolvedValueOnce(null); // no department has this as its id
      await expect(service.createNurse(admin, { ...baseDto, departmentId: 'ICU' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('an explicit department id from another hospital is still a 403', async () => {
      mockPrisma.department.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'dep-b' });
      await expect(service.createNurse(admin, { ...baseDto, departmentId: 'dep-b' })).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('fail-closed tenant isolation', () => {
    const unassigned = { id: 'u', role: 'receptionist', hospitalId: null };

    it('listNurses returns nothing for a user without a hospital', async () => {
      await expect(service.listNurses(unassigned)).resolves.toEqual({ nurses: [], total: 0 });
      expect(mockPrisma.nurse.findMany).not.toHaveBeenCalled();
    });

    it('getNurseById denies a user without a hospital', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue(nurseA);
      await expect(service.getNurseById(unassigned, 'n-1')).rejects.toThrow(ForbiddenException);
    });

    it('getNurseById denies a nurse record without a hospital', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ ...nurseA, hospitalId: null });
      await expect(service.getNurseById(admin, 'n-1')).rejects.toThrow(ForbiddenException);
    });

    it('createNurse refuses to link a user who has no hospital', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'nurse', hospitalId: null });
      await expect(service.createNurse(admin, { ...baseDto, userId: 'u-1' })).rejects.toThrow(
        /different hospital/,
      );
    });

    it('createNurse gives a super admin the default hospital, or refuses if none exists', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValueOnce({ id: 'hosp-a' });
      await service.createNurse({ id: 'sa', role: 'super_admin' }, baseDto);
      expect(mockPrisma.nurse.create.mock.calls[0][0].data.hospitalId).toBe('hosp-a');

      mockPrisma.hospital.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.createNurse({ id: 'sa', role: 'super_admin' }, { ...baseDto, customId: 'NUR-003' }),
      ).rejects.toThrow(/hospitalId is required/);
    });

    it('updateNurse rejects a hospitalId on a record that has none', async () => {
      mockPrisma.nurse.findFirst.mockResolvedValue({ ...nurseA, hospitalId: null });
      await expect(
        service.updateNurse({ id: 'sa', role: 'super_admin' }, 'n-1', { hospitalId: 'hosp-z' } as any),
      ).rejects.toThrow(/reassignment/);
    });

    it('maps a concurrent duplicate custom ID to 409', async () => {
      mockPrisma.nurse.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['customId'] } }),
      );
      await expect(service.createNurse(admin, baseDto)).rejects.toThrow(ConflictException);
    });
  });

  describe('CreateNurseDto', () => {
    it('no longer accepts the unused staffId field (rejected by the whitelist)', async () => {
      const { plainToInstance } = require('class-transformer');
      const { validate } = require('class-validator');
      const { CreateNurseDto } = require('../../backend/src/nurses/dto');
      const errors = await validate(plainToInstance(CreateNurseDto, { ...baseDto, staffId: 'S-1' }), {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      expect(errors.map((e: any) => e.property)).toContain('staffId');
    });
  });
});
