import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../constants/roles.constants';
import { RbacService } from '../rbac.service';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbacService: RbacService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    // If no roles specified on endpoint, pass
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const tokenUser = request.user;

    if (!tokenUser || !tokenUser.id) {
      throw new UnauthorizedException('Authentication required to access this resource');
    }

    // Resolve live user from database to prevent stale JWT role elevation
    // 1. Check PostgreSQL as primary source of truth within tenant context
    let user: any = null;
    if (this.prisma && this.prisma.isAvailable) {
      try {
        user = await this.prisma.withTenantContext(
          {
            role: tokenUser.role,
            hospitalId: tokenUser.hospitalId,
            userId: tokenUser.id,
          },
          async (tx) => {
            return tx.user.findFirst({
              where: {
                OR: [
                  { id: tokenUser.id },
                  ...(tokenUser.email ? [{ email: tokenUser.email }] : []),
                ],
              },
            });
          },
        );
      } catch {
        // Lookup failure is treated as "user not found" below.
      }
    }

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

    // Check if live role is valid and authorized
    const isAuthorized = this.rbacService.hasRole(user.role, requiredRoles);
    if (!isAuthorized) {
      throw new ForbiddenException(
        `Access denied: requires one of the following role(s): [${requiredRoles.join(', ')}]`,
      );
    }

    return true;
  }
}
