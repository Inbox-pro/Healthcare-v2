import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../constants/roles.constants';

export const ROLES_KEY = 'rbac_roles';

/**
 * Decorator enforcing that an endpoint can only be accessed by one of the specified roles.
 * Example: @RequireRoles('super_admin', 'hospital_admin')
 */
export const RequireRoles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/**
 * Convenience decorator for a single required role.
 * Example: @RequireRole('super_admin')
 */
export const RequireRole = (role: UserRole) => SetMetadata(ROLES_KEY, [role]);
