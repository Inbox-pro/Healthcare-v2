import { FINAL_HMS_ROLES, UserRole } from '../../database/constants/hms.constants';

export { FINAL_HMS_ROLES };
export type { UserRole };

/**
 * Legacy, deprecated, or obsolete roles that MUST NOT be recognized as valid roles
 * or granted any system access privileges.
 */
export const OBSOLETE_ROLES = [
  'admin',
  'host_admin',
  'lab_technician',
  'radiology_technician',
  'hr_staff',
  'doctor_admin',
  'head_of_department',
] as const;

export type ObsoleteRole = (typeof OBSOLETE_ROLES)[number];

/**
 * Validates whether a candidate string is one of the 9 canonical HMS roles.
 */
export function isValidRole(role: unknown): role is UserRole {
  return typeof role === 'string' && (FINAL_HMS_ROLES as readonly string[]).includes(role);
}

/**
 * Checks whether a candidate role identifier is an obsolete or decommissioned role.
 */
export function isObsoleteRole(role: unknown): boolean {
  return typeof role === 'string' && (OBSOLETE_ROLES as readonly string[]).includes(role);
}
