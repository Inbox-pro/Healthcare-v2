import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UsersService } from '../../backend/src/users/users.service';
import { UpdateUserDto } from '../../backend/src/users/dto';
import { PrismaService } from '../../backend/src/database/prisma.service';
import { createMockPrismaService } from '../test-mocks';

describe('UsersService (Unit)', () => {
  let service: UsersService;
  let mockPrisma: any;

  const mockAdmin = { id: 'admin-1', hospitalId: 'hosp-1', role: 'super_admin' };

  beforeEach(async () => {
    mockPrisma = createMockPrismaService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  describe('sanitizeUser', () => {
    it('should strip passwordHash and sensitive tokens from user object', () => {
      const rawUser: any = {
        id: 'usr-1',
        email: 'doctor@hms.org',
        name: 'Dr. Jane',
        role: 'doctor',
        passwordHash: '$2b$10$encryptedhash...',
        refreshToken: 'secret-refresh-token',
        passwordResetToken: 'reset-token',
      };

      const sanitized = service.sanitizeUser(rawUser);
      expect(sanitized).toHaveProperty('id', 'usr-1');
      expect(sanitized).toHaveProperty('email', 'doctor@hms.org');
      expect((sanitized as any).passwordHash).toBeUndefined();
      expect((sanitized as any).refreshToken).toBeUndefined();
    });
  });

  describe('listUsers', () => {
    it('should return paginated list of sanitized users', async () => {
      mockPrisma.withTenantContext.mockImplementation(async (ctx, fn) => {
        return fn({
          user: {
            findMany: jest.fn().mockResolvedValue([
              { id: 'usr-1', email: 'doc@hms.org', name: 'Dr. Doc', role: 'doctor' },
            ]),
            count: jest.fn().mockResolvedValue(1),
          },
        });
      });

      const result = await service.listUsers(mockAdmin, { role: 'doctor' });
      expect(result).toHaveProperty('total', 1);
      expect(result.users).toHaveLength(1);
    });
  });

  describe('getUserById', () => {
    it('should return user when found', async () => {
      mockPrisma.withTenantContext.mockImplementation(async (ctx, fn) => {
        return fn({
          user: {
            findFirst: jest.fn().mockResolvedValue({ id: 'usr-1', email: 'doc@hms.org', role: 'doctor' }),
          },
        });
      });

      const result = await service.getUserById(mockAdmin, 'usr-1');
      expect(result).toHaveProperty('id', 'usr-1');
    });

    it('should throw NotFoundException if user not found', async () => {
      mockPrisma.withTenantContext.mockImplementation(async (ctx, fn) => {
        return fn({
          user: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        });
      });

      await expect(service.getUserById(mockAdmin, 'unknown')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createUser', () => {
    it('should create and sanitize new user', async () => {
      mockPrisma.withTenantContext.mockImplementation(async (ctx, fn) => {
        return fn({
          user: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: jest.fn().mockResolvedValue({
              id: 'usr-2',
              email: 'new@hms.org',
              name: 'New Staff',
              role: 'nurse',
              hospitalId: 'hosp-1',
            }),
          },
        });
      });

      const result = await service.createUser(mockAdmin, {
        email: 'new@hms.org',
        password: 'Password123!',
        name: 'New Staff',
        role: 'nurse',
      });

      expect(result).toHaveProperty('id', 'usr-2');
      expect(result).toHaveProperty('email', 'new@hms.org');
    });

    it('should reject an unknown hospitalId instead of re-assigning to another hospital', async () => {
      mockPrisma.hospital.findUnique.mockResolvedValueOnce(null);

      await expect(
        service.createUser(mockAdmin, {
          email: 'x@hms.org',
          password: 'Password123!',
          name: 'X',
          role: 'nurse',
          hospitalId: 'missing-hosp',
        } as any),
      ).rejects.toThrow(BadRequestException);
      expect(mockPrisma.hospital.findFirst).not.toHaveBeenCalled();
    });
  });

  describe('updateUser', () => {
    it('should surface a PostgreSQL write failure instead of reporting success', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce({
        id: 'usr-5',
        email: 'n@hms.org',
        name: 'N',
        role: 'nurse',
        hospitalId: 'hosp-1',
      });
      mockPrisma.withTenantContext.mockImplementationOnce(async () => {
        throw new Error('connection lost');
      });

      await expect(service.updateUser(mockAdmin, 'usr-5', { name: 'New' } as any)).rejects.toThrow(
        'connection lost',
      );
    });

    const nurse = { id: 'usr-5', email: 'n@hms.org', name: 'N', role: 'nurse', hospitalId: 'hosp-1' };

    it('revokes all sessions of the target when the password changes', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(nurse);

      await service.updateUser(mockAdmin, 'usr-5', { password: 'NewPassword123!' } as any);

      expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr-5' } });
    });

    it('revokes all sessions of the target when the role changes', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(nurse);

      await service.updateUser(mockAdmin, 'usr-5', { role: 'receptionist' } as any);

      expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr-5' } });
    });

    it('keeps sessions for a profile-only update', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(nurse);

      await service.updateUser(mockAdmin, 'usr-5', { name: 'New Name' } as any);

      expect(mockPrisma.authSession.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('unassigned hospital admin (hospitalId null)', () => {
    const unassignedAdmin = { id: 'ha-1', role: 'hospital_admin', hospitalId: null };
    const unassignedUser = { id: 'usr-9', email: 'x@hms.org', name: 'X', role: 'nurse', hospitalId: null };

    it('cannot read another unassigned user', async () => {
      mockPrisma.withTenantContext.mockImplementationOnce(async (_ctx: any, fn: any) =>
        fn({ user: { findFirst: jest.fn().mockResolvedValue(unassignedUser) } }),
      );
      await expect(service.getUserById(unassignedAdmin, 'usr-9')).rejects.toThrow(ForbiddenException);
    });

    it('cannot update another unassigned user', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(unassignedUser);
      await expect(
        service.updateUser(unassignedAdmin, 'usr-9', { name: 'Y' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('cannot change the status of another unassigned user', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(unassignedUser);
      await expect(
        service.updateUserStatus(unassignedAdmin, 'usr-9', { status: 'Locked' } as any),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it('an assigned admin still cannot reach an unassigned user', async () => {
      mockPrisma.user.findFirst.mockResolvedValueOnce(unassignedUser);
      await expect(
        service.updateUser({ id: 'ha-2', role: 'hospital_admin', hospitalId: 'hosp-1' }, 'usr-9', { name: 'Y' } as any),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('unique constraint (P2002) messages', () => {
    const failCreateWith = (target: any) => {
      mockPrisma.withTenantContext.mockImplementationOnce(async () => {
        throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002', meta: { target } });
      });
      return service.createUser(mockAdmin, {
        email: 'new@hms.org',
        password: 'Password123!',
        name: 'New Staff',
        role: 'doctor',
        doctorCode: 'DOC-1',
      } as any);
    };

    it.each([
      [['email'], 'Email address is already registered'],
      [['customId'], 'User custom ID is already in use'],
      [['doctorCode'], 'Doctor code is already in use'],
      ['users_doctorCode_key', 'Doctor code is already in use'],
      [['somethingElse'], 'A user with the same unique details already exists'],
    ])('target %j -> %s', async (target, message) => {
      await expect(failCreateWith(target)).rejects.toThrow(new ConflictException(message));
    });
  });
  describe('session revocation on status change', () => {
    const target = { id: 'usr-2', role: 'doctor', hospitalId: 'hosp-1', name: 'Dr X', email: 'x@hms.org', isActive: true, status: 'Active' };

    beforeEach(() => {
      mockPrisma.user.findFirst.mockResolvedValue(target);
      mockPrisma.user.update.mockImplementation(async ({ data }: any) => ({ ...target, ...data }));
    });

    it.each(['Locked', 'Suspended', 'Inactive'])('ends every session when the account becomes %s', async (status) => {
      await service.updateUserStatus(mockAdmin, 'usr-2', { status } as any);
      expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr-2' } });
    });

    it('keeps sessions when an account is reactivated', async () => {
      await service.updateUserStatus(mockAdmin, 'usr-2', { status: 'Active' } as any);
      expect(mockPrisma.authSession.deleteMany).not.toHaveBeenCalled();
    });

    it('ends every session when the account is deactivated through deleteUser', async () => {
      await service.deleteUser(mockAdmin, 'usr-2');
      expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr-2' } });
    });

    it('reports a failed lookup as unavailable, not as "user not found"', async () => {
      mockPrisma.user.findFirst.mockRejectedValue(new Error('connection closed'));
      await expect(service.updateUserStatus(mockAdmin, 'usr-2', { status: 'Locked' } as any)).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
    });
  });
});

describe('UpdateUserDto password policy', () => {
  const errorsFor = async (password: string) => {
    const dto = plainToInstance(UpdateUserDto, { password });
    return (await validate(dto)).filter((e) => e.property === 'password');
  };

  it('rejects an 8-character password that CreateUserDto would also reject', async () => {
    expect(await errorsFor('abcd1234')).not.toHaveLength(0);
  });

  it('rejects a long password lacking complexity', async () => {
    expect(await errorsFor('alllowercaseletters')).not.toHaveLength(0);
  });

  it('accepts a password meeting the CreateUserDto policy', async () => {
    expect(await errorsFor('Str0ng!Passw0rd')).toHaveLength(0);
  });

  it('still allows omitting the password', async () => {
    const dto = plainToInstance(UpdateUserDto, { name: 'Someone' });
    expect(await validate(dto)).toHaveLength(0);
  });
});
