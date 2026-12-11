import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../../backend/src/rbac/guards/permissions.guard';
import { RbacService } from '../../backend/src/rbac/rbac.service';
import { createMockPrismaService } from '../test-mocks';

describe('PermissionsGuard (Unit)', () => {
  let guard: PermissionsGuard;
  let mockReflector: Reflector;
  let mockRbacService: RbacService;
  let mockPrisma: any;

  beforeEach(() => {
    mockReflector = {
      getAllAndOverride: jest.fn(),
    } as unknown as Reflector;

    mockRbacService = {
      hasPermission: jest.fn().mockReturnValue(true),
    } as unknown as RbacService;

    mockPrisma = createMockPrismaService();

    guard = new PermissionsGuard(mockReflector, mockRbacService, mockPrisma);
  });

  const createMockContext = (user: any): ExecutionContext => {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
    } as unknown as ExecutionContext;
  };

  it('should allow access when no permission metadata is set', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(undefined);
    const context = createMockContext(null);

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });

  it('should throw UnauthorizedException when request lacks authenticated user', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue([{ module: 'patients', action: 'VIEW' }]);
    const context = createMockContext(null);

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException when user account no longer exists in database', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue([{ module: 'patients', action: 'VIEW' }]);
    mockPrisma.withTenantContext.mockResolvedValueOnce(null);

    const context = createMockContext({ id: 'user-1', email: 'test@hms.org', role: 'doctor' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      new UnauthorizedException('User account no longer exists'),
    );
  });

  it('should throw ForbiddenException when user account is inactive', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue([{ module: 'patients', action: 'VIEW' }]);
    mockPrisma.withTenantContext.mockResolvedValueOnce({
      id: 'user-1',
      isActive: false,
      status: 'Inactive',
      role: 'doctor',
    });

    const context = createMockContext({ id: 'user-1', role: 'doctor' });

    await expect(guard.canActivate(context)).rejects.toThrow(
      new ForbiddenException('Account is inactive. Access denied.'),
    );
  });

  it('should throw ForbiddenException when user lacks required permission', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue([{ module: 'patients', action: 'DELETE' }]);
    mockPrisma.withTenantContext.mockResolvedValueOnce({
      id: 'user-1',
      isActive: true,
      status: 'Active',
      role: 'nurse',
    });
    (mockRbacService.hasPermission as jest.Mock).mockReturnValueOnce(false);

    const context = createMockContext({ id: 'user-1', role: 'nurse' });

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('should grant access when user holds required permission', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue([{ module: 'patients', action: 'VIEW' }]);
    mockPrisma.withTenantContext.mockResolvedValueOnce({
      id: 'user-1',
      isActive: true,
      status: 'Active',
      role: 'doctor',
    });
    (mockRbacService.hasPermission as jest.Mock).mockReturnValueOnce(true);

    const context = createMockContext({ id: 'user-1', role: 'doctor' });

    const result = await guard.canActivate(context);
    expect(result).toBe(true);
  });
});

