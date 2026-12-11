import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import {
  MINIMUM_CLAIM_ALLOWED_PATIENT_FIELDS,
  RoleScope,
} from '../constants/scopes.constants';

@Injectable()
export class OwnershipService {
  private readonly logger = new Logger(OwnershipService.name);

  /**
   * Helper to normalize an identifier (string, or an object carrying `_id`) to a trimmed string.
   */
  private normalizeId(id: unknown): string {
    if (!id) return '';
    if (typeof id === 'object' && '_id' in (id as any)) {
      return (id as any)._id?.toString() || '';
    }
    return String(id).trim();
  }

  /**
   * Verifies that a patient user is strictly accessing their own records (OWN scope).
   * Returns true for non-patient staff roles (who are evaluated under separate scopes).
   */
  verifyPatientOwnership(
    authenticatedUser: any,
    targetPatientIdOrCode: unknown,
  ): boolean {
    if (!authenticatedUser) return false;

    // Non-patient users have their access evaluated via role permissions / assignment
    if (authenticatedUser.role !== 'patient') {
      return true;
    }

    if (!targetPatientIdOrCode) {
      // If no specific patient target was requested, allow own scope context
      return true;
    }

    const targetStr = this.normalizeId(targetPatientIdOrCode);

    // Patient user's legitimate identity bindings
    const userPatientId = this.normalizeId(authenticatedUser.patientId);
    const userPatientCode = this.normalizeId(authenticatedUser.patientCode);
    const userId = this.normalizeId(authenticatedUser.id || authenticatedUser._id);

    // Verify against all valid representations of the patient's identity
    const isOwner =
      (userPatientId !== '' && targetStr === userPatientId) ||
      (userPatientCode !== '' && targetStr.toLowerCase() === userPatientCode.toLowerCase()) ||
      (userId !== '' && targetStr === userId);

    return isOwner;
  }

  /**
   * Enforces patient data isolation invariant.
   * Throws 403 Forbidden without leaking resource existence if ownership check fails.
   */
  enforcePatientIsolation(
    authenticatedUser: any,
    targetPatientIdOrCode: unknown,
  ): void {
    if (!this.verifyPatientOwnership(authenticatedUser, targetPatientIdOrCode)) {
      this.logger.warn(
        `Patient isolation violation attempted by user ${authenticatedUser?.id || 'unknown'} (code: ${authenticatedUser?.patientCode}) targeting patient ${String(targetPatientIdOrCode)}`,
      );
      throw new ForbiddenException(
        'Access denied: You do not have permission to access or modify records of another patient.',
      );
    }
  }

  /**
   * Verifies multi-hospital tenant isolation.
   * Super Admin has global access; facility users are strictly bounded to their assigned hospital.
   */
  verifyHospitalIsolation(
    authenticatedUser: any,
    resourceHospitalId: unknown,
  ): boolean {
    if (!authenticatedUser) return false;

    // Super Admin has unrestricted cross-hospital oversight
    if (authenticatedUser.role === 'super_admin') {
      return true;
    }

    // Fail closed: a facility user can only reach resources of their own hospital, so an
    // unassigned user, or a resource whose hospital is unknown, cannot be verified and is denied.
    const userHospId = this.normalizeId(authenticatedUser.hospitalId);
    const resHospId = this.normalizeId(resourceHospitalId);
    if (!userHospId || !resHospId) {
      return false;
    }

    return userHospId === resHospId;
  }

  /**
   * Enforces hospital isolation invariant.
   */
  enforceHospitalIsolation(
    authenticatedUser: any,
    resourceHospitalId: unknown,
  ): void {
    if (!this.verifyHospitalIsolation(authenticatedUser, resourceHospitalId)) {
      this.logger.warn(
        `Cross-hospital access violation by user ${authenticatedUser?.id} from hospital ${authenticatedUser?.hospitalId} targeting hospital ${String(resourceHospitalId)}`,
      );
      throw new ForbiddenException(
        'Access denied: Cross-hospital record access is strictly prohibited.',
      );
    }
  }

  /**
   * Verifies doctor clinical assignment.
   */
  verifyDoctorAssignment(
    authenticatedUser: any,
    resourceDoctorIdOrCode: unknown,
  ): boolean {
    if (!authenticatedUser) return false;
    if (authenticatedUser.role !== 'doctor') return true;

    if (!resourceDoctorIdOrCode) return true;

    const targetDoc = this.normalizeId(resourceDoctorIdOrCode);
    const userDocId = this.normalizeId(authenticatedUser.doctorId);
    const userDocCode = this.normalizeId(authenticatedUser.doctorCode);
    const userId = this.normalizeId(authenticatedUser.id || authenticatedUser._id);

    return (
      (userDocId !== '' && targetDoc === userDocId) ||
      (userDocCode !== '' && targetDoc.toLowerCase() === userDocCode.toLowerCase()) ||
      (userId !== '' && targetDoc === userId)
    );
  }

  /**
   * Enforces doctor assignment.
   */
  enforceDoctorAssignment(
    authenticatedUser: any,
    resourceDoctorIdOrCode: unknown,
  ): void {
    if (!this.verifyDoctorAssignment(authenticatedUser, resourceDoctorIdOrCode)) {
      throw new ForbiddenException(
        'Access denied: You are not the assigned clinical practitioner for this record.',
      );
    }
  }

  /**
   * Verifies nurse ward assignment.
   */
  verifyNurseWardAssignment(
    authenticatedUser: any,
    resourceWard: unknown,
  ): boolean {
    if (!authenticatedUser) return false;
    if (authenticatedUser.role !== 'nurse') return true;

    // No specific ward targeted: nothing to check.
    const targetWard = resourceWard ? String(resourceWard).trim().toLowerCase() : '';
    if (!targetWard) return true;

    // Fail closed: a nurse without an assigned ward cannot be verified for any specific ward.
    const userWard = authenticatedUser.assignedWard
      ? String(authenticatedUser.assignedWard).trim().toLowerCase()
      : '';
    if (!userWard) return false;

    return targetWard === userWard;
  }

  /**
   * Enforces nurse ward assignment.
   */
  enforceNurseWardAssignment(
    authenticatedUser: any,
    resourceWard: unknown,
  ): void {
    if (!this.verifyNurseWardAssignment(authenticatedUser, resourceWard)) {
      throw new ForbiddenException(
        'Access denied: You are not assigned to this inpatient care ward.',
      );
    }
  }

  /**
   * Sanitizes patient data for Insurance Staff under the MINIMUM_CLAIM principle.
   */
  sanitizeForMinimumClaim(patientData: Record<string, any>): Record<string, any> {
    if (!patientData || typeof patientData !== 'object') return {};

    const sanitized: Record<string, any> = {};
    for (const key of MINIMUM_CLAIM_ALLOWED_PATIENT_FIELDS) {
      if (key in patientData) {
        sanitized[key] = patientData[key];
      }
    }
    return sanitized;
  }
}
