import { AuthController } from '../../backend/src/auth/auth.controller';
import { AuthService } from '../../backend/src/auth/auth.service';

describe('AuthController (Unit)', () => {
  let controller: AuthController;
  let mockAuthService: Record<string, jest.Mock>;
  let mockRes: any;
  let mockReq: any;

  beforeEach(() => {
    mockAuthService = {
      getBootstrapStatus: jest.fn().mockResolvedValue({ isBootstrapped: true }),
      createInitialSuperAdmin: jest.fn().mockResolvedValue({ id: 'sa-1', email: 'admin@hms.org', role: 'super_admin' }),
      register: jest.fn().mockResolvedValue({
        user: { id: 'user-1', email: 'test@hms.org' },
        tokens: { accessToken: 'mock-access', refreshToken: 'mock-refresh' },
      }),
      login: jest.fn().mockResolvedValue({
        user: { id: 'user-1', email: 'test@hms.org' },
        tokens: { accessToken: 'mock-access', refreshToken: 'mock-refresh' },
      }),
      refresh: jest.fn().mockResolvedValue({ accessToken: 'new-access', refreshToken: 'new-refresh' }),
      logout: jest.fn().mockResolvedValue({ success: true, message: 'Logged out successfully' }),
      getProfile: jest.fn().mockResolvedValue({ id: 'user-1', email: 'test@hms.org', name: 'Dr. Test' }),
      forgotPassword: jest.fn().mockResolvedValue({ message: 'If the account exists, instructions were sent' }),
      verifyResetToken: jest.fn().mockResolvedValue({ email: 'test@hms.org' }),
      resetPassword: jest.fn().mockResolvedValue({ message: 'Password reset successfully' }),
      changePassword: jest.fn().mockResolvedValue({ message: 'Password changed successfully' }),
    };

    mockRes = {
      cookie: jest.fn(),
      clearCookie: jest.fn(),
    };

    mockReq = {
      headers: { 'x-bootstrap-token': 'token-123', 'user-agent': 'Jest-Agent' },
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
      user: { id: 'user-1', email: 'test@hms.org', role: 'doctor' },
      cookies: {},
    };

    controller = new AuthController(mockAuthService as unknown as AuthService);
  });

  describe('GET /auth/bootstrap/status (getBootstrapStatus)', () => {
    it('should retrieve bootstrap status', async () => {
      const res = await controller.getBootstrapStatus();
      expect(mockAuthService.getBootstrapStatus).toHaveBeenCalled();
      expect(res.data.isBootstrapped).toBe(true);
    });
  });

  describe('POST /auth/bootstrap/super-admin (createInitialSuperAdmin)', () => {
    it('should create initial super admin with token from header', async () => {
      const dto: any = { email: 'admin@hms.org', password: 'StrongPassword123!' };
      const res = await controller.createInitialSuperAdmin(dto, mockReq);
      expect(mockAuthService.createInitialSuperAdmin).toHaveBeenCalledWith(dto, 'token-123', '127.0.0.1');
      expect(res.data.user.id).toBe('sa-1');
    });
  });

  describe('POST /auth/register (register)', () => {
    it('should register user and set cookie', async () => {
      const dto: any = { email: 'test@hms.org', password: 'Password123!', name: 'Test' };
      const res = await controller.register(dto, mockReq, mockRes);
      expect(mockAuthService.register).toHaveBeenCalled();
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'inbox_hms_refresh_token',
        'mock-refresh',
        expect.any(Object),
      );
      expect(res.data.accessToken).toBe('mock-access');
      expect(res.data).not.toHaveProperty('refreshToken');
    });
  });

  describe('POST /auth/login (login)', () => {
    it('should authenticate user and issue cookie', async () => {
      const dto: any = { email: 'test@hms.org', password: 'Password123!' };
      const res = await controller.login(dto, mockReq, mockRes);
      expect(mockAuthService.login).toHaveBeenCalled();
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'inbox_hms_refresh_token',
        'mock-refresh',
        expect.objectContaining({ httpOnly: true, sameSite: 'strict', path: '/api/auth' }),
      );
      expect(res.data.accessToken).toBe('mock-access');
      // The refresh token must never be readable by page scripts.
      expect(res.data).not.toHaveProperty('refreshToken');
    });
  });

  describe('POST /auth/refresh (refresh)', () => {
    it('should exchange refresh token from body or cookie', async () => {
      const dto: any = { refreshToken: 'mock-refresh' };
      const res = await controller.refresh(dto, mockReq, mockRes);
      expect(mockAuthService.refresh).toHaveBeenCalledWith({ refreshToken: 'mock-refresh' }, '127.0.0.1', 'Jest-Agent');
      expect(res.data.accessToken).toBe('new-access');
      expect(res.data).not.toHaveProperty('refreshToken');
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'inbox_hms_refresh_token',
        'new-refresh',
        expect.objectContaining({ httpOnly: true }),
      );
    });

    it('should fallback to cookie if body does not have refreshToken', async () => {
      mockReq.cookies['inbox_hms_refresh_token'] = 'cookie-refresh-token';
      const dto: any = {};
      const res = await controller.refresh(dto, mockReq, mockRes);
      expect(mockAuthService.refresh).toHaveBeenCalledWith({ refreshToken: 'cookie-refresh-token' }, '127.0.0.1', 'Jest-Agent');
      expect(res.data.accessToken).toBe('new-access');
    });
  });

  describe('POST /auth/logout (logout)', () => {
    it('should invalidate session and clear cookie', async () => {
      const res = await controller.logout({ refreshToken: 'mock-refresh' }, mockReq, mockRes);
      expect(mockAuthService.logout).toHaveBeenCalledWith({ refreshToken: 'mock-refresh' });
      expect(mockRes.clearCookie).toHaveBeenCalledWith(
        'inbox_hms_refresh_token',
        expect.any(Object),
      );
      expect(res.success).toBe(true);
    });
  });

  describe('GET /auth/me & /auth/profile (getProfile)', () => {
    it('should return user profile using req.user.id', async () => {
      const res = await controller.getProfile(mockReq);
      expect(mockAuthService.getProfile).toHaveBeenCalledWith('user-1');
      expect(res.data.name).toBe('Dr. Test');
    });
  });

  describe('POST /auth/forgot-password (forgotPassword)', () => {
    it('should trigger recovery email flow', async () => {
      const res = await controller.forgotPassword({ email: 'test@hms.org' }, mockReq);
      expect(mockAuthService.forgotPassword).toHaveBeenCalledWith({ email: 'test@hms.org' }, '127.0.0.1', 'Jest-Agent');
      expect(res.success).toBe(true);
    });
  });

  describe('GET /auth/verify-reset-token (verifyResetToken)', () => {
    it('should verify token from query string', async () => {
      const res = await controller.verifyResetToken('valid-token-123', mockReq);
      expect(mockAuthService.verifyResetToken).toHaveBeenCalledWith({ token: 'valid-token-123' }, '127.0.0.1');
      expect(res.success).toBe(true);
    });
  });

  describe('POST /auth/verify-reset-token (verifyResetTokenPost)', () => {
    it('should verify token from request body', async () => {
      const res = await controller.verifyResetTokenPost({ token: 'valid-token-123' }, mockReq);
      expect(mockAuthService.verifyResetToken).toHaveBeenCalledWith({ token: 'valid-token-123' }, '127.0.0.1');
      expect(res.success).toBe(true);
    });
  });

  describe('POST /auth/reset-password (resetPassword)', () => {
    it('should reset password with verified token', async () => {
      const dto: any = { token: 'valid-token', newPassword: 'NewPassword123!' };
      const res = await controller.resetPassword(dto, mockReq);
      expect(mockAuthService.resetPassword).toHaveBeenCalledWith(dto, '127.0.0.1', 'Jest-Agent');
      expect(res.success).toBe(true);
    });
  });

  describe('POST /auth/change-password (changePassword)', () => {
    it('should update password for authenticated user', async () => {
      const dto: any = { currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' };
      const res = await controller.changePassword(dto, mockReq);
      expect(mockAuthService.changePassword).toHaveBeenCalledWith('user-1', dto, '127.0.0.1', 'Jest-Agent');
      expect(res.success).toBe(true);
    });
  });
});

