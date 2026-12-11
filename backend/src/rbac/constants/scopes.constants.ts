import { UserRole } from './roles.constants';

/**
 * Standard scope boundaries supported by Inbox Health HMS RBAC.
 * Conforms to RBAC.md Section 1.3 and Section 2.1.
 */
export const ROLE_SCOPES = [
  'ALL',
  'HOSPITAL_WIDE',
  'ASSIGNED',
  'OWN',
  'MINIMUM_CLAIM',
  'NONE',
] as const;

export type RoleScope = (typeof ROLE_SCOPES)[number];

/**
 * Default record-level scoping assigned to each of the 9 canonical HMS roles.
 */
export const DEFAULT_ROLE_SCOPES: Record<UserRole, RoleScope> = {
  super_admin: 'ALL',
  hospital_admin: 'HOSPITAL_WIDE',
  doctor: 'ASSIGNED',
  nurse: 'ASSIGNED',
  receptionist: 'HOSPITAL_WIDE',
  pharmacist: 'HOSPITAL_WIDE',
  accountant: 'HOSPITAL_WIDE',
  insurance_staff: 'MINIMUM_CLAIM',
  patient: 'OWN',
};

/**
 * Minimum claim allowed patient fields for Insurance Staff (HIPAA / Data Minimization principle).
 * Only demographic and policy fields needed for adjudication are exposed.
 */
export const MINIMUM_CLAIM_ALLOWED_PATIENT_FIELDS = [
  'id',
  'customId',
  'firstName',
  'lastName',
  'dateOfBirth',
  'gender',
  'insurance',
  'hospitalId',
  'status',
] as const;

/**
 * The record-level scope a request user is held to. Taken from DEFAULT_ROLE_SCOPES, which is
 * defined in code: the roles table's own "scope" column defaults to 'ALL' and is not a safe
 * source. A user object without a scope (one built before this was attached to request.user,
 * or a hand-built test user) gets its role's default; an unknown role gets 'NONE'. It never
 * defaults to 'ALL', so a missing value cannot widen access.
 */
export function resolveRoleScope(user: { role?: string | null; scope?: string | null } | null | undefined): RoleScope {
  if (user?.scope && (ROLE_SCOPES as readonly string[]).includes(user.scope)) {
    return user.scope as RoleScope;
  }
  const role = user?.role as UserRole | undefined;
  return (role && DEFAULT_ROLE_SCOPES[role]) || 'NONE';
}
