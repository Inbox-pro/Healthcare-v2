import { UserRole } from '../constants/roles.constants';
import { HmsModule, PermissionAction } from '../constants/permissions.constants';

export interface PermissionRequirement {
  module: HmsModule | string;
  action: PermissionAction;
}

export interface AuthorizationContext {
  userId: string;
  role: UserRole;
  hospitalId?: string;
  patientId?: string;
  doctorId?: string;
  isLocked: boolean;
  isActive: boolean;
  status: string;
}

export interface RoleSeedData {
  code: UserRole;
  label: string;
  category: 'Administration' | 'Operations' | 'Clinical' | 'Support' | 'Financial' | 'Portal';
  scope: 'ALL' | 'ASSIGNED' | 'OWN' | 'MINIMUM_CLAIM';
  description: string;
}
