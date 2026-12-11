import { ForbiddenException } from '@nestjs/common';

/**
 * Hospital (tenant) isolation helpers. Both fail closed: a non-super-admin caller with no
 * hospital gets nothing, never every hospital's records. Super Admin is never restricted here.
 */

const asId = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/**
 * Throws Forbidden unless a non-super-admin caller and the record belong to the same hospital.
 * A caller or record without a hospital is refused too.
 */
export function assertSameHospital(
  currentUser: { role?: string; hospitalId?: unknown } | null | undefined,
  recordHospitalId: unknown,
  message = 'Access denied: record belongs to another hospital',
): void {
  if (currentUser?.role === 'super_admin') return;
  const userHosp = asId(currentUser?.hospitalId);
  const recordHosp = asId(recordHospitalId);
  if (!userHosp || !recordHosp || userHosp !== recordHosp) {
    throw new ForbiddenException(message);
  }
}

/**
 * Hospital filter for list queries:
 * - undefined: no filter (Super Admin);
 * - { hospitalId }: the caller's hospital;
 * - null: the caller has no hospital, so the query must return nothing.
 */
export function hospitalScope(
  currentUser: { role?: string; hospitalId?: unknown } | null | undefined,
): { hospitalId: string } | null | undefined {
  if (currentUser?.role === 'super_admin') return undefined;
  const hospitalId = asId(currentUser?.hospitalId);
  return hospitalId ? { hospitalId } : null;
}

/**
 * Where clause for a reference that may be a record id or a typed-in code (doctor, nurse and
 * staff codes, bed codes, ambulance vehicle numbers). Codes are unique only within a hospital,
 * so the code branches match inside `hospitalId` alone; the id branch is a UUID and matches
 * anywhere (callers still check the record's hospital). With no hospital (Super Admin) a code
 * matches across hospitals.
 *
 * @example idOrCodeWhere('DOC-001', 'h1') // { OR: [{ id }, { customId, hospitalId: 'h1' }] }
 */
export function idOrCodeWhere(
  ref: string,
  hospitalId: unknown,
  codeFields: string[] = ['customId'],
): { OR: Record<string, unknown>[] } {
  const hosp = asId(hospitalId);
  return {
    OR: [
      { id: ref },
      ...codeFields.map((field) => (hosp ? { [field]: ref, hospitalId: hosp } : { [field]: ref })),
    ],
  };
}

/**
 * The hospital a code lookup should be held to: the caller's own, or none for Super Admin.
 * A non-super-admin caller with no hospital gets an id no hospital has, so codes match nothing.
 */
export function codeLookupHospital(
  currentUser: { role?: string; hospitalId?: unknown } | null | undefined,
): string | null {
  if (currentUser?.role === 'super_admin') return asId(currentUser?.hospitalId) || null;
  return asId(currentUser?.hospitalId) || '__no_hospital__';
}
