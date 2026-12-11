import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';
import { findLiveUser } from '../../auth/live-user-lookup';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PermissionRequirement } from '../interfaces/rbac.interface';
import { RbacService } from '../rbac.service';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirements = this.reflector.getAllAndOverride<
      PermissionRequirement[]
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);

    // If no permission metadata is attached to the route, allow access
    if (!requirements || requirements.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const tokenUser = request.user;

    if (!tokenUser || !tokenUser.id) {
      throw new UnauthorizedException('Authentication required to access this resource');
    }

    // Resolve live user from database to prevent stale JWT role elevation
    // 1. Check PostgreSQL as primary source of truth within tenant context
    // Same query as before; reused from earlier in this request only if identical.
    // Lookup failure is treated as "user not found" below.
    const user: any = await findLiveUser(
      this.prisma,
      request,
      {
        OR: [
          { id: tokenUser.id },
          ...(tokenUser.email ? [{ email: tokenUser.email }] : []),
        ],
      },
      {
        role: tokenUser.role,
        hospitalId: tokenUser.hospitalId,
        userId: tokenUser.id,
      },
    );

    if (!user) {
      throw new UnauthorizedException('User account no longer exists');
    }

    // Account status verification
    if (!user.isActive || user.status === 'Inactive') {
      throw new ForbiddenException('Account is inactive. Access denied.');
    }
    if (user.isLocked || user.status === 'Locked') {
      throw new ForbiddenException('Account is locked. Access denied.');
    }
    if (user.status === 'Suspended') {
      throw new ForbiddenException('Account is suspended. Access denied.');
    }

    // Sync live role to request.user
    request.user.role = user.role;

    // Check all required permissions
    for (const req of requirements) {
      const hasPerm = this.rbacService.hasPermission(
        user.role,
        req.module,
        req.action,
      );

      if (!hasPerm) {
        throw new ForbiddenException(
          `Access denied: role '${user.role}' lacks '${req.action}' permission on module '${req.module}'`,
        );
      }
    }

    return true;
  }
}
