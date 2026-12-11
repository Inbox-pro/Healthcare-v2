import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from '../../backend/src/rbac/guards/roles.guard';
import { RbacService } from '../../backend/src/rbac/rbac.service';
import { createMockPrismaService } from '../test-mocks';

describe('RolesGuard (Unit)', () => {
  let guard: RolesGuard;
  let mockReflector: Partial<Reflector>;
  let mockRbacService: Partial<RbacService>;
  let mockPrisma: any;

  beforeEach(() => {
    mockReflector = {
      getAllAndOverride: jest.fn(),
    };
    mockRbacService = {
      hasRole: jest.fn(),
    };
    mockPrisma = createMockPrismaService();

    guard = new RolesGuard(
      mockReflector as Reflector,
      mockRbacService as RbacService,
      mockPrisma,
    );
  });

  const createMockContext = (user?: any): ExecutionContext => {
    const request = { user };
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  };

  it('should allow access if no roles are required on endpoint', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(undefined);
    const context = createMockContext();

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should throw UnauthorizedException if request has no authenticated user', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['doctor']);
    const context = createMockContext(undefined);

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException if user record is not found in database', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['doctor']);
    const context = createMockContext({ id: 'usr-404', role: 'doctor' });

    mockPrisma.user.findFirst.mockResolvedValue(null);

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw ForbiddenException if user account is inactive', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['doctor']);
    const context = createMockContext({ id: 'usr-1', role: 'doctor' });

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'usr-1',
      role: 'doctor',
      isActive: false,
      status: 'Inactive',
    });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should throw ForbiddenException if user role is not authorized', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['super_admin']);
    const context = createMockContext({ id: 'usr-1', role: 'patient' });

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'usr-1',
      role: 'patient',
      isActive: true,
      status: 'Active',
    });
    (mockRbacService.hasRole as jest.Mock).mockReturnValue(false);

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should allow access if user has the required role', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['doctor', 'super_admin']);
    const context = createMockContext({ id: 'usr-1', role: 'doctor' });

    mockPrisma.user.findFirst.mockResolvedValue({
      id: 'usr-1',
      role: 'doctor',
      isActive: true,
      status: 'Active',
    });
    (mockRbacService.hasRole as jest.Mock).mockReturnValue(true);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});

