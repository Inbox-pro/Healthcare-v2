import { SetMetadata } from '@nestjs/common';
import { PermissionAction } from '../constants/permissions.constants';
import { PermissionRequirement } from '../interfaces/rbac.interface';

export const PERMISSIONS_KEY = 'rbac_permissions';

/**
 * Decorator enforcing that an endpoint requires a specific module + action permission.
 * Example: @RequirePermission('patients', 'CREATE')
 */
export const RequirePermission = (module: string, action: PermissionAction) =>
  SetMetadata(PERMISSIONS_KEY, [{ module, action }] as PermissionRequirement[]);

/**
 * Decorator enforcing that an endpoint requires multiple module + action permissions.
 * Example: @RequirePermissions({ module: 'patients', action: 'VIEW' }, { module: 'vitals', action: 'CREATE' })
 */
export const RequirePermissions = (...requirements: PermissionRequirement[]) =>
  SetMetadata(PERMISSIONS_KEY, requirements);
