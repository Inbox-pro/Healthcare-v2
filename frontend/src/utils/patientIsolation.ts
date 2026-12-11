import { User, AuthUser } from '../types/hms';

/**
 * Fallback default demo patient ID if not explicitly specified on the user record.
 */
export const DEFAULT_DEMO_PATIENT_ID = 'P001';

/**
 * Reusable helper to safely derive the active patient ID from the authenticated user.
 * Never trusts a patient-selected patient ID or external query parameter if role is 'patient'.
 */
export function getCurrentPatientId(currentUser?: User | AuthUser | null): string | null {
  if (!currentUser || currentUser.role !== 'patient') {
    return null;
  }
  if (currentUser.patientId) {
    return currentUser.patientId;
  }
  if (currentUser.patientCode) {
    return currentUser.patientCode;
  }
  return null;
}

/**
 * Checks if the current session belongs to a patient role.
 */
export function isPatientUser(currentUser?: User | AuthUser | null): boolean {
  return currentUser?.role === 'patient';
}

/**
 * Checks if a specific record belongs to the currently logged in patient.
 * Enforces ownership by currentUser.patientId first, falling back to authenticated user's email only when patientId is absent.
 */
export function isRecordOwnedByPatient(
  recordPatientId?: string | null,
  recordPatientEmail?: string | null,
  currentUser?: User | AuthUser | null
): boolean {
  if (!currentUser || currentUser.role !== 'patient') {
    return true; // Staff access controlled by module RBAC
  }
  const currentPid = currentUser.patientId;
  if (currentPid) {
    return Boolean(recordPatientId && recordPatientId === currentPid);
  }
  // Fallback ownership matching may use the authenticated user's email only when patientId is unavailable
  if (currentUser.email && recordPatientEmail) {
    return recordPatientEmail.toLowerCase() === currentUser.email.toLowerCase();
  }
  return false;
}

/**
 * Filters any collection of patient-linked records for the currently authenticated user.
 * If user is 'patient', returns ONLY records matching current user's patientId (or email fallback).
 * If user is not 'patient', returns all records untouched (preserving staff RBAC).
 */
export function filterDataForCurrentUser<T extends { patientId?: string; email?: string; patientEmail?: string }>(
  records: T[],
  currentUser?: User | AuthUser | null
): T[] {
  if (!isPatientUser(currentUser)) {
    return records;
  }
  const currentPid = currentUser?.patientId;
  const currentEmail = currentUser?.email?.toLowerCase();

  return records.filter((r) => {
    if (currentPid) {
      return Boolean(r.patientId && r.patientId === currentPid);
    }
    if (currentEmail) {
      const pEmail = (r.email || r.patientEmail || '').toLowerCase();
      return Boolean(pEmail && pEmail === currentEmail);
    }
    return false;
  });
}

/**
 * Resolves the effective patient ID safely:
 * - If current user is a patient, ALWAYS returns the authenticated user's patientId.
 * - If current user is medical staff, allows the selected/requested patientId.
 */
export function getEffectivePatientId(
  currentUser: User | AuthUser | null | undefined,
  requestedPatientId?: string | null
): string | null {
  if (isPatientUser(currentUser)) {
    return getCurrentPatientId(currentUser);
  }
  return requestedPatientId || null;
}
