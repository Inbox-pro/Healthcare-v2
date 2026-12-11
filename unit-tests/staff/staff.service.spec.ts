import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { StaffService } from '../../backend/src/staff/staff.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('StaffService (Unit)', () => {
  let service: StaffService;
  let mockPrisma: any;

  const admin = { id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const baseDto = {
    customId: 'STF-001',
    name: 'Sam Staff',
    role: 'receptionist',
    designation: 'Front Desk',
    department: 'Administration',
    email: 'Sam@Hospital.org',
    phone: '555-0101',
    joinedDate: '2026-01-15',
    salary: 42000,
  };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();
    // createStaff verifies the target hospital exists.
    mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-a' });
    const module: TestingModule = await Test.createTestingModule({
      providers: [StaffService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    service = module.get(StaffService);
  });

  describe('createStaff', () => {
    it('should only allow admins', async () => {
      await expect(
        service.createStaff({ id: 'n', role: 'nurse', hospitalId: 'hosp-a' }, baseDto as any),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject an unknown role', async () => {
      await expect(
        service.createStaff(admin, { ...baseDto, role: 'janitor-king' } as any),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject a duplicate custom ID', async () => {
      mockPrisma.staff.findUnique.mockResolvedValueOnce({ id: 's-old' });
      await expect(service.createStaff(admin, baseDto as any)).rejects.toThrow(ConflictException);
    });

    it('should reject linking a user already linked to another staff profile', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'receptionist', hospitalId: 'hosp-a' });
      mockPrisma.staff.findUnique
        .mockResolvedValueOnce(null) // customId free
        .mockResolvedValueOnce({ id: 's-other' }); // user already linked
      await expect(
        service.createStaff(admin, { ...baseDto, userId: 'u-1' } as any),
      ).rejects.toThrow(ConflictException);
    });

    it('should store designation, salary and joining date', async () => {
      const result = await service.createStaff(admin, baseDto as any);

      const data = mockPrisma.staff.create.mock.calls[0][0].data;
      expect(data.hospitalId).toBe('hosp-a');
      expect(data.designation).toBe('Front Desk');
      expect(data.salary).toBe(42000);
      expect(data.joiningDate).toBe('2026-01-15');
      expect(data.email).toBe('sam@hospital.org');
      expect(result.joinedDate).toBe('2026-01-15');
      expect(result._id).toBe('mock-pg-id');
    });
  });

  describe('getStaffById', () => {
    it('should throw NotFound when missing', async () => {
      await expect(service.getStaffById(admin, 'nope')).rejects.toThrow(NotFoundException);
    });

    it('should forbid access to staff in another hospital', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue({ id: 's-1', hospitalId: 'hosp-b' });
      await expect(service.getStaffById(admin, 's-1')).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateStaff', () => {
    it('should refuse cross-hospital reassignment', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue({ id: 's-1', hospitalId: 'hosp-a' });
      await expect(
        service.updateStaff(admin, 's-1', { hospitalId: 'hosp-b' } as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});

describe('StaffService hardening', () => {
  let service: StaffService;
  let mockPrisma: any;

  const admin = { id: 'adm-1', role: 'hospital_admin', hospitalId: 'hosp-a' };
  const staffA = { id: 's-1', customId: 'STF-1', role: 'receptionist', hospitalId: 'hosp-a', userId: null };
  const baseDto: any = {
    customId: 'STF-002',
    name: 'Sam Staff',
    role: 'receptionist',
    designation: 'Front Desk',
    department: 'Administration',
    email: 'sam@hospital.org',
    phone: '555-0101',
    joinedDate: '2026-01-15',
  };

  beforeEach(() => {
    mockPrisma = createMockPrismaService();
    mockPrisma.hospital.findUnique.mockResolvedValue({ id: 'hosp-a' });
    service = new StaffService(mockPrisma);
  });

  describe('department lookup is scoped to the staff hospital', () => {
    it('queries by id or code within the hospital', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce({ id: 'dep-a', hospitalId: 'hosp-a' });
      await service.createStaff(admin, { ...baseDto, departmentId: 'ADM' });
      expect(mockPrisma.department.findFirst.mock.calls[0][0].where).toEqual({
        hospitalId: 'hosp-a',
        OR: [{ id: 'ADM' }, { code: 'ADM' }],
      });
      expect(mockPrisma.staff.create.mock.calls[0][0].data.departmentId).toBe('dep-a');
    });

    it('a code that only exists in another hospital is 404, not a false 403', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
      await expect(service.createStaff(admin, { ...baseDto, departmentId: 'ADM' })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('an explicit department id from another hospital is still 403', async () => {
      mockPrisma.department.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'dep-b' });
      await expect(service.createStaff(admin, { ...baseDto, departmentId: 'dep-b' })).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('fail-closed tenant isolation', () => {
    const unassigned = { id: 'u', role: 'accountant', hospitalId: null };

    it('listStaff returns nothing for a user without a hospital', async () => {
      await expect(service.listStaff(unassigned)).resolves.toEqual({ staff: [], total: 0 });
      expect(mockPrisma.staff.findMany).not.toHaveBeenCalled();
    });

    it('getStaffById denies a user without a hospital', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue(staffA);
      await expect(service.getStaffById(unassigned, 's-1')).rejects.toThrow(ForbiddenException);
    });

    it('getStaffById denies a staff record without a hospital', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue({ ...staffA, hospitalId: null });
      await expect(service.getStaffById(admin, 's-1')).rejects.toThrow(ForbiddenException);
    });

    it('createStaff refuses to link a user who has no hospital', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'receptionist', hospitalId: null });
      await expect(service.createStaff(admin, { ...baseDto, userId: 'u-1' })).rejects.toThrow(/different hospital/);
    });

    it('createStaff gives a super admin the default hospital, or refuses if none exists', async () => {
      mockPrisma.hospital.findFirst.mockResolvedValueOnce({ id: 'hosp-a' });
      await service.createStaff({ id: 'sa', role: 'super_admin' }, baseDto);
      expect(mockPrisma.staff.create.mock.calls[0][0].data.hospitalId).toBe('hosp-a');

      mockPrisma.hospital.findFirst.mockResolvedValueOnce(null);
      await expect(
        service.createStaff({ id: 'sa', role: 'super_admin' }, { ...baseDto, customId: 'STF-003' }),
      ).rejects.toThrow(/hospitalId is required/);
    });

    it('updateStaff rejects a hospitalId on a record that has none', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue({ ...staffA, hospitalId: null });
      await expect(
        service.updateStaff({ id: 'sa', role: 'super_admin' }, 's-1', { hospitalId: 'hosp-z' } as any),
      ).rejects.toThrow(/reassignment/);
    });

    it('maps a concurrent duplicate custom ID to 409', async () => {
      mockPrisma.staff.create.mockRejectedValueOnce(
        Object.assign(new Error('unique'), { code: 'P2002', meta: { target: ['customId'] } }),
      );
      await expect(service.createStaff(admin, baseDto)).rejects.toThrow(ConflictException);
    });
  });

  describe('role validation', () => {
    it.each(['super_admin', 'patient'])('createStaff rejects the %s role', async (role) => {
      await expect(service.createStaff(admin, { ...baseDto, role })).rejects.toThrow(BadRequestException);
      expect(mockPrisma.staff.create).not.toHaveBeenCalled();
    });

    it.each(['super_admin', 'patient'])('updateStaff rejects the %s role', async (role) => {
      mockPrisma.staff.findFirst.mockResolvedValue(staffA);
      await expect(service.updateStaff(admin, 's-1', { role } as any)).rejects.toThrow(BadRequestException);
      expect(mockPrisma.staff.update).not.toHaveBeenCalled();
    });

    it.each([['patient'], ['super_admin'], ['doctor']])(
      'createStaff refuses to link a %s user to a receptionist record',
      async (userRole) => {
        mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: userRole, hospitalId: 'hosp-a' });
        await expect(service.createStaff(admin, { ...baseDto, userId: 'u-1' })).rejects.toThrow(
          /must match the staff role/,
        );
      },
    );

    it('links a user whose role matches', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'u-1', role: 'receptionist', hospitalId: 'hosp-a' });
      await service.createStaff(admin, { ...baseDto, userId: 'u-1' });
      expect(mockPrisma.staff.create.mock.calls[0][0].data.userId).toBe('u-1');
    });

    it('updateStaff refuses a role change that would diverge from the linked account', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue({ ...staffA, userId: 'u-1' });
      mockPrisma.user.findUnique.mockResolvedValue({ role: 'receptionist' });
      await expect(service.updateStaff(admin, 's-1', { role: 'accountant' } as any)).rejects.toThrow(
        /Change the account role first/,
      );
    });

    it('updateStaff allows a role change on an unlinked record', async () => {
      mockPrisma.staff.findFirst.mockResolvedValue(staffA);
      await service.updateStaff(admin, 's-1', { role: 'accountant' } as any);
      expect(mockPrisma.staff.update.mock.calls[0][0].data).toEqual({ role: 'accountant' });
    });

    it('the DTOs reject super_admin and patient', async () => {
      const { plainToInstance } = require('class-transformer');
      const { validate } = require('class-validator');
      const { CreateStaffDto, UpdateStaffDto } = require('../../backend/src/staff/dto');
      for (const role of ['super_admin', 'patient']) {
        const c = await validate(plainToInstance(CreateStaffDto, { ...baseDto, role }));
        expect(c.map((e: any) => e.property)).toContain('role');
        const u = await validate(plainToInstance(UpdateStaffDto, { role }));
        expect(u.map((e: any) => e.property)).toContain('role');
      }
      expect(await validate(plainToInstance(CreateStaffDto, baseDto))).toHaveLength(0);
    });
  });
});
