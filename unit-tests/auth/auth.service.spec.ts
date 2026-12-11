import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException, ConflictException, ForbiddenException, BadRequestException, HttpException, HttpStatus, InternalServerErrorException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService } from '../../backend/src/auth/auth.service';
import { EmailService } from '../../backend/src/auth/email.service';
import { PrismaService } from '../../backend/src/database/prisma.service';
import {
  createMockPrismaService,
  createMockJwtService,
  createMockConfigService,
} from '../test-mocks';

describe('AuthService (Unit)', () => {
  let service: AuthService;
  let mockPrisma: any;
  let mockJwt: any;
  let mockConfig: any;
  let mockEmail: any;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test_access_secret_longer_than_32_characters_12345';
    process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_longer_than_32_characters_12345';
    process.env.BOOTSTRAP_TOKEN = 'valid_bootstrap_token_minimum_32_characters_long';

    mockPrisma = createMockPrismaService();
    mockJwt = createMockJwtService();
    mockConfig = createMockConfigService();
    mockEmail = {
      sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
      sendVerificationEmail: jest.fn().mockResolvedValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: JwtService, useValue: mockJwt },
        { provide: ConfigService, useValue: mockConfig },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EmailService, useValue: mockEmail },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    service.clearRateLimit();
  });

  describe('login', () => {
    it('should throw UnauthorizedException if email is not found', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(null);

      await expect(
        service.login({ email: 'unknown@hms.org', password: 'Password123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException if password hash does not match', async () => {
      const passwordHash = await bcrypt.hash('CorrectPassword123!', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'usr-1',
        email: 'doctor@hms.org',
        passwordHash,
        isActive: true,
        status: 'Active',
        role: 'doctor',
      });

      await expect(
        service.login({ email: 'doctor@hms.org', password: 'WrongPassword!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should return safe user and JWT token pair on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('ValidPass123!', 10);
      const userRecord = {
        id: 'usr-1',
        email: 'doctor@hms.org',
        passwordHash,
        isActive: true,
        status: 'Active',
        role: 'doctor',
        name: 'Dr. John Watson',
        hospitalId: 'hosp-1',
      };
      mockPrisma.user.findFirst.mockResolvedValue(userRecord);
      mockPrisma.user.findUnique.mockResolvedValue(userRecord);
      mockPrisma.$queryRaw.mockResolvedValue([userRecord]);

      const result = await service.login({ email: 'doctor@hms.org', password: 'ValidPass123!' });

      expect(result).toHaveProperty('tokens');
      expect(result.tokens).toHaveProperty('accessToken');
      expect(result.tokens).toHaveProperty('refreshToken');
      expect(result.user).toBeDefined();
      expect(result.user.email).toBe('doctor@hms.org');
      expect(result.user).not.toHaveProperty('passwordHash');
    });

    it('should throw UnauthorizedException if user account is deactivated', async () => {
      const passwordHash = await bcrypt.hash('ValidPass123!', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'usr-inactive',
        email: 'inactive@hms.org',
        passwordHash,
        isActive: false,
        status: 'Inactive',
        role: 'doctor',
      });

      await expect(
        service.login({ email: 'inactive@hms.org', password: 'ValidPass123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('should throw UnauthorizedException if refresh token is expired or invalid', async () => {
      mockJwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));

      await expect(
        service.refresh({ refreshToken: 'expired-token' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should return newly rotated token pair when refresh token is valid', async () => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', email: 'doctor@hms.org', role: 'doctor' });
      const session = {
        id: 'sess-1',
        userId: 'usr-1',
        tokenHash: 'hashed',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 86400000),
      };
      mockPrisma.authSession.findUnique.mockResolvedValue(session);
      mockPrisma.authSession.findFirst.mockResolvedValue(session);
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'usr-1',
        email: 'doctor@hms.org',
        role: 'doctor',
        isActive: true,
        status: 'Active',
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'usr-1',
        email: 'doctor@hms.org',
        role: 'doctor',
        isActive: true,
        status: 'Active',
      });

      const result = await service.refresh({ refreshToken: 'valid-token' });

      expect(result).toBeDefined();
      expect(result).toHaveProperty('accessToken');
      expect(result).toHaveProperty('refreshToken');
    });

    it('should revoke every session of the user when a validly signed token has no session (replay)', async () => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', role: 'doctor' });
      mockPrisma.authSession.findUnique.mockResolvedValue(null);

      await expect(service.refresh({ refreshToken: 'already-used-token' })).rejects.toThrow(
        /already been used or revoked/,
      );
      expect(mockPrisma.authSession.deleteMany).toHaveBeenCalledWith({ where: { userId: 'usr-1' } });
    });

    it('should not revoke sessions when the session lookup itself fails', async () => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', role: 'doctor' });
      mockPrisma.authSession.findUnique.mockRejectedValue(new Error('connection reset'));

      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toThrow(
        ServiceUnavailableException, // 503: a database error is not a dead session
      );
      expect(mockPrisma.authSession.deleteMany).not.toHaveBeenCalled();
    });

    it('should reject an expired session without rotating it', async () => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', role: 'doctor' });
      mockPrisma.authSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        userId: 'usr-1',
        expiresAt: new Date(Date.now() - 1000),
      });

      await expect(service.refresh({ refreshToken: 'old-token' })).rejects.toThrow(/expired/);
      expect(mockPrisma.authSession.create).not.toHaveBeenCalled();
    });

    const setupValidRefresh = () => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', role: 'doctor' });
      mockPrisma.authSession.findUnique.mockResolvedValue({
        id: 'sess-1',
        userId: 'usr-1',
        expiresAt: new Date(Date.now() + 86400000),
      });
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'usr-1',
        email: 'doctor@hms.org',
        role: 'doctor',
        isActive: true,
        status: 'Active',
      });
    };

    it('should rotate the session inside a single transaction', async () => {
      setupValidRefresh();

      // The rotation runs in one withTenantContext transaction, in the system context: the
      // refresh request has no signed-in user, and RLS on auth_sessions grants nothing
      // to a missing role.
      const inRotation: string[] = [];
      mockPrisma.withTenantContext.mockImplementation(async (ctxOrFn: any, maybeFn: any) => {
        const fn = typeof ctxOrFn === 'function' ? ctxOrFn : maybeFn;
        const before = mockPrisma.authSession.create.mock.calls.length;
        const result = await fn(mockPrisma);
        if (ctxOrFn?.role === 'super_admin' && mockPrisma.authSession.create.mock.calls.length > before) {
          inRotation.push('create');
          if (mockPrisma.authSession.deleteMany.mock.calls.length > 0) inRotation.unshift('delete');
        }
        return result;
      });

      await service.refresh({ refreshToken: 'valid-token' });

      expect(inRotation).toEqual(['delete', 'create']);
    });

    it('should not return new tokens when persisting the rotated session fails', async () => {
      setupValidRefresh();
      mockPrisma.authSession.create.mockRejectedValueOnce(new Error('write failed'));

      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('should reject when a concurrent refresh already claimed the session', async () => {
      setupValidRefresh();
      mockPrisma.authSession.deleteMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toThrow(
        /already been used or revoked/,
      );
      expect(mockPrisma.authSession.create).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    const validRecord = () => ({
      id: 'prt-1',
      userId: 'usr-1',
      isUsed: false,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      user: { id: 'usr-1', role: 'doctor', hospitalId: 'hosp-1', isActive: true, status: 'Active' },
    });

    it('should look up the token inside a tenant context', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue(validRecord());

      await service.resetPassword({ token: 'a'.repeat(64), newPassword: 'NewPassword123!' } as any);

      expect(mockPrisma.withTenantContext).toHaveBeenCalledWith(
        { role: 'super_admin' },
        expect.any(Function),
      );
    });

    it('should atomically claim the token and reject if it was already claimed', async () => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue(validRecord());
      mockPrisma.passwordResetToken.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(
        service.resetPassword({ token: 'a'.repeat(64), newPassword: 'NewPassword123!' } as any),
      ).rejects.toThrow(BadRequestException);

      expect(mockPrisma.passwordResetToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'prt-1', isUsed: false, usedAt: null }),
        }),
      );
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('legacy plaintext password check', () => {
    it('should accept a matching legacy password and reject a mismatched one', async () => {
      const legacyUser = {
        id: 'usr-legacy',
        email: 'legacy@hms.org',
        passwordHash: 'LegacyPass1!',
        isActive: true,
        status: 'Active',
        role: 'doctor',
      };
      mockPrisma.$queryRaw.mockResolvedValue([{ ...legacyUser }]);
      await expect(
        service.login({ email: 'legacy@hms.org', password: 'LegacyPass1!' }),
      ).resolves.toHaveProperty('tokens');

      mockPrisma.$queryRaw.mockResolvedValue([{ ...legacyUser }]);
      await expect(
        service.login({ email: 'legacy@hms.org', password: 'LegacyPass1' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('getBootstrapStatus', () => {
    it('should fail closed and never offer setup when the database cannot be read', async () => {
      mockPrisma.withTenantContext.mockRejectedValueOnce(new Error('database unreachable'));

      const status = await service.getBootstrapStatus();

      expect(status.canBootstrap).toBe(false);
      expect(status.isSetupComplete).toBe(true);
    });

    it('should offer setup only when no super admin has ever existed', async () => {
      const status = await service.getBootstrapStatus();
      expect(status.canBootstrap).toBe(true);
    });
  });

  describe('bootstrapSuperAdmin', () => {
    const bootstrapToken = 'valid_bootstrap_token_minimum_32_characters_long';

    it('should reject bootstrap if invalid bootstrap token provided', async () => {
      await expect(
        service.createInitialSuperAdmin(
          {
            name: 'Super Admin',
            email: 'admin@hms.org',
            password: 'StrongPassword123!',
            bootstrapToken: 'wrong-token',
          },
          'wrong-token',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject bootstrap if an active Super Admin already exists', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'existing-admin-id',
        email: 'existing@hms.org',
        role: 'super_admin',
        isActive: true,
        status: 'Active',
      });

      await expect(
        service.createInitialSuperAdmin(
          {
            name: 'Super Admin',
            email: 'admin@hms.org',
            password: 'StrongPassword123!',
            bootstrapToken,
          },
          bootstrapToken,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should create initial Super Admin when system is uninitialized', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(null);
      mockPrisma.user.count.mockResolvedValue(0);
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({
        id: 'super-admin-id',
        email: 'superadmin@hms.org',
        role: 'super_admin',
        isActive: true,
      });

      const result = await service.createInitialSuperAdmin(
        {
          name: 'Super Admin',
          email: 'superadmin@hms.org',
          password: 'StrongSuperAdminPass!2026',
          bootstrapToken,
        },
        bootstrapToken,
      );

      expect(result).toBeDefined();
      expect(result.email).toBe('superadmin@hms.org');
    });
  });

  describe('changePassword', () => {
    const mockUser = {
      id: 'usr-1',
      email: 'user@hms.org',
      role: 'doctor',
      hospitalId: 'hosp-1',
      name: 'Dr. Unit Test',
      passwordHash: '',
    };

    it('should throw BadRequestException if old password does not match', async () => {
      const oldPasswordHash = await bcrypt.hash('OldPassword123!', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });

      await expect(
        service.changePassword('usr-1', {
          currentPassword: 'IncorrectOldPassword!',
          newPassword: 'NewValidPassword123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException if new password is too short', async () => {
      const oldPasswordHash = await bcrypt.hash('OldPassword123!', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });

      await expect(
        service.changePassword('usr-1', {
          currentPassword: 'OldPassword123!',
          newPassword: 'short',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should successfully update password when current password matches', async () => {
      const oldPasswordHash = await bcrypt.hash('OldPassword123!', 10);
      mockPrisma.user.findFirst.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });
      mockPrisma.user.findUnique.mockResolvedValue({
        ...mockUser,
        passwordHash: oldPasswordHash,
      });
      mockPrisma.user.update.mockResolvedValue({ ...mockUser, id: 'usr-1' });

      const result = await service.changePassword('usr-1', {
        currentPassword: 'OldPassword123!',
        newPassword: 'NewValidPassword123!',
      });

      expect(result.success).toBe(true);
      expect(mockPrisma.user.update).toHaveBeenCalled();
    });
  });

  describe('Rate Limiting & Security Defenses', () => {
    it('should trigger rate limit block (HTTP 429) after 5 consecutive failed login attempts', () => {
      const emailKey = 'rate-limit-test@hms.org';
      const ipKey = '192.168.1.100';

      for (let i = 0; i < 5; i++) {
        service.recordLoginFailure(emailKey, ipKey);
      }

      expect(() => {
        service.checkLoginRateLimit(emailKey, ipKey);
      }).toThrow(HttpException);
    });

    it('should handle forgotPassword gracefully without leaking user existence', async () => {
      mockPrisma.user.findFirst.mockResolvedValue(null);

      const result = await service.forgotPassword({ email: 'nonexistent@hms.org' });
      expect(result.success).toBe(true);
      expect(result.message).toContain('If an account exists for this email');
    });

    it('should issue password reset token and send email when account exists', async () => {
      mockPrisma.user.findFirst.mockResolvedValue({
        id: 'usr-reset-1',
        email: 'target@hms.org',
        name: 'Target User',
        isActive: true,
      });
      mockPrisma.passwordResetToken.create.mockResolvedValue({ id: 'tok-1', token: 'reset-token' });

      const result = await service.forgotPassword({ email: 'target@hms.org' });
      expect(result.success).toBe(true);
      expect(mockEmail.sendPasswordResetEmail).toHaveBeenCalled();
    });

    it('should logout and invalidate auth session safely', async () => {
      const result = await service.logout({ refreshToken: 'session-token-to-revoke' });
      expect(result.success).toBe(true);
      expect(result.message).toContain('Logged out successfully');
    });
  });
  describe('refresh: database errors and locked accounts', () => {
    const session = { id: 'sess-1', userId: 'usr-1', tokenHash: 'hashed', expiresAt: new Date(Date.now() + 86400000) };
    beforeEach(() => {
      mockJwt.verifyAsync.mockResolvedValue({ sub: 'usr-1', role: 'doctor' });
    });

    it('reports a failed session lookup as 503, not 401 (the client keeps the session)', async () => {
      mockPrisma.authSession.findUnique.mockRejectedValue(new Error('connection closed'));
      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(mockPrisma.authSession.deleteMany).not.toHaveBeenCalled();
    });

    it('reports a failed user lookup as 503, not 401', async () => {
      mockPrisma.authSession.findUnique.mockResolvedValue(session);
      mockPrisma.user.findFirst.mockRejectedValue(new Error('connection closed'));
      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toBeInstanceOf(ServiceUnavailableException);
    });

    it('refuses a locked account even when its status reads Active', async () => {
      mockPrisma.authSession.findUnique.mockResolvedValue(session);
      mockPrisma.user.findFirst.mockResolvedValue({ id: 'usr-1', role: 'doctor', isActive: true, status: 'Active', isLocked: true });
      await expect(service.refresh({ refreshToken: 'valid-token' })).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('password reset: account status and email masking', () => {
    const record = (user: any) => ({
      id: 'prt-1',
      userId: 'usr-1',
      isUsed: false,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      user: { id: 'usr-1', role: 'doctor', hospitalId: 'hosp-1', email: 'doctor@hms.org', isActive: true, status: 'Active', ...user },
    });
    const blocked = [
      ['isLocked', { isLocked: true }],
      ['status Locked', { status: 'Locked' }],
      ['status Suspended', { status: 'Suspended' }],
    ] as const;

    it.each(blocked)('forgotPassword sends nothing for a %s account (same generic reply)', async (_label, state) => {
      mockPrisma.$queryRaw.mockResolvedValue([{ id: 'usr-1', email: 'doctor@hms.org', isActive: true, status: 'Active', ...state }]);
      const result = await service.forgotPassword({ email: 'doctor@hms.org' } as any);
      expect(result.success).toBe(true);
      expect(mockPrisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(mockEmail.sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it.each(blocked)('verifyResetToken and resetPassword refuse a %s account', async (_label, state) => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue(record(state));
      await expect(service.verifyResetToken({ token: 'a'.repeat(64) } as any)).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.resetPassword({ token: 'a'.repeat(64), newPassword: 'NewPassword123!' } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(mockPrisma.user.update).not.toHaveBeenCalled();
    });

    it.each([
      ['doctor@hms.org', 'do***@hms.org'],
      ['abc@hms.org', 'a***@hms.org'],
      ['ab@hms.org', 'a***@hms.org'],
      ['a@hms.org', '***@hms.org'],
    ])('masks %s as %s (never the whole local part)', async (email, masked) => {
      mockPrisma.passwordResetToken.findUnique.mockResolvedValue(record({ email }));
      await expect(service.verifyResetToken({ token: 'a'.repeat(64) } as any)).resolves.toEqual({ valid: true, email: masked });
    });
  });
});
