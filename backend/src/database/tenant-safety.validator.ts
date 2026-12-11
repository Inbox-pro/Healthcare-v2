import { ForbiddenException, BadRequestException } from '@nestjs/common';

/**
 * Enterprise Multi-Tenant Relationship Safety Validator.
 *
 * Enforces strict relational tenant boundary integrity across all hospital entities.
 * Prevents cross-hospital entity injection, orphan references, and cross-facility booking.
 */
export class TenantSafetyValidator {
  /**
   * Validates that an appointment's hospitalId strictly matches the patient,
   * doctor, and department facilities.
   */
  static validateAppointmentTenantConsistency(params: {
    tenantHospitalId: string;
    patientHospitalId?: string | null;
    doctorHospitalId?: string | null;
    departmentHospitalId?: string | null;
  }): void {
    const { tenantHospitalId, patientHospitalId, doctorHospitalId, departmentHospitalId } = params;

    if (!tenantHospitalId) {
      throw new BadRequestException('Tenant context hospitalId is required for appointment validation');
    }

    if (patientHospitalId && patientHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Patient belongs to hospital '${patientHospitalId}', but appointment target is hospital '${tenantHospitalId}'`,
      );
    }

    if (doctorHospitalId && doctorHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Doctor belongs to hospital '${doctorHospitalId}', but appointment target is hospital '${tenantHospitalId}'`,
      );
    }

    if (departmentHospitalId && departmentHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Department belongs to hospital '${departmentHospitalId}', but appointment target is hospital '${tenantHospitalId}'`,
      );
    }
  }

  /**
   * Validates that a doctor's department belongs to the same hospital facility.
   */
  static validateDoctorDepartmentConsistency(params: {
    doctorHospitalId: string;
    departmentHospitalId: string;
  }): void {
    if (params.doctorHospitalId.toString() !== params.departmentHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Doctor hospital '${params.doctorHospitalId}' does not match Department hospital '${params.departmentHospitalId}'`,
      );
    }
  }

  /**
   * Validates that a medicine's category belongs to the exact same hospital tenant.
   */
  static validateMedicineCategoryConsistency(params: {
    medicineHospitalId: string;
    categoryHospitalId: string;
  }): void {
    if (params.medicineHospitalId.toString() !== params.categoryHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Category hospital '${params.categoryHospitalId}' does not match Medicine hospital '${params.medicineHospitalId}'`,
      );
    }
  }

  /**
   * Validates that a prescription's hospital matches patient, doctor, and prescribed medicine.
   */
  static validatePrescriptionConsistency(params: {
    tenantHospitalId: string;
    patientHospitalId?: string | null;
    doctorHospitalId?: string | null;
    medicineHospitalId?: string | null;
  }): void {
    const { tenantHospitalId, patientHospitalId, doctorHospitalId, medicineHospitalId } = params;

    if (!tenantHospitalId) {
      throw new BadRequestException('Tenant hospitalId is required for prescription validation');
    }

    if (patientHospitalId && patientHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Patient belongs to hospital '${patientHospitalId}', but prescription belongs to '${tenantHospitalId}'`,
      );
    }

    if (doctorHospitalId && doctorHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Doctor belongs to hospital '${doctorHospitalId}', but prescription belongs to '${tenantHospitalId}'`,
      );
    }

    if (medicineHospitalId && medicineHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Medicine belongs to hospital '${medicineHospitalId}', but prescription belongs to '${tenantHospitalId}'`,
      );
    }
  }

  /**
   * Validates that a medicine batch belongs to the same hospital as its parent medicine.
   */
  static validateBatchConsistency(params: {
    batchHospitalId: string;
    medicineHospitalId: string;
  }): void {
    if (params.batchHospitalId.toString() !== params.medicineHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Medicine batch hospital '${params.batchHospitalId}' does not match Medicine hospital '${params.medicineHospitalId}'`,
      );
    }
  }

  /**
   * Validates cross-tenant boundaries for Laboratory Orders.
   * Ensures patient, doctor, and lab tests all belong strictly to the tenant hospital.
   */
  static validateLabOrderConsistency(params: {
    tenantHospitalId: string;
    patientHospitalId?: string;
    doctorHospitalId?: string;
    testHospitalId?: string;
  }): void {
    const { tenantHospitalId, patientHospitalId, doctorHospitalId, testHospitalId } = params;

    if (patientHospitalId && patientHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Patient belongs to hospital '${patientHospitalId}', but lab order belongs to '${tenantHospitalId}'`,
      );
    }

    if (doctorHospitalId && doctorHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Doctor belongs to hospital '${doctorHospitalId}', but lab order belongs to '${tenantHospitalId}'`,
      );
    }

    if (testHospitalId && testHospitalId.toString() !== tenantHospitalId.toString()) {
      throw new ForbiddenException(
        `Cross-tenant violation: Lab test belongs to hospital '${testHospitalId}', but lab order belongs to '${tenantHospitalId}'`,
      );
    }
  }

  /**
   * Validates that a lab test category belongs to the same hospital as the test.
   */
  static validateLabTestConsistency(params: {
    testHospitalId: string;
    categoryHospitalId?: string;
  }): void {
    if (
      params.categoryHospitalId &&
      params.categoryHospitalId.toString() !== params.testHospitalId.toString()
    ) {
      throw new ForbiddenException(
        `Cross-tenant violation: Category hospital '${params.categoryHospitalId}' does not match Lab test hospital '${params.testHospitalId}'`,
      );
    }
  }
}

