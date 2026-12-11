/**
 * Test Data Generator and Lifecycle Fixtures for k6
 * Generates synthetic, tagged, non-destructive test records.
 */

// Prefix used across all synthetic data for easy identification and cleanup
export const TEST_DATA_PREFIX = 'LOAD_TEST_';

/**
 * Generate a pseudo-random unique ID suffix
 */
export function uniqueId() {
  return `${Date.now()}_${Math.floor(Math.random() * 100000)}`;
}

/**
 * Synthetic Patient Payload
 */
export function createSyntheticPatient(suffix = uniqueId()) {
  return {
    firstName: `LoadTestFirst_${suffix}`,
    lastName: `LoadTestLast_${suffix}`,
    email: `loadtest_${suffix}@test-hms.local`,
    phone: `+1555${Math.floor(1000000 + Math.random() * 9000000)}`,
    gender: 'Other',
    dateOfBirth: '1990-01-01',
    address: '100 Load Testing Blvd',
    bloodGroup: 'O+',
    status: 'ACTIVE',
  };
}

/**
 * Synthetic Appointment Payload
 */
export function createSyntheticAppointment(patientId, doctorId, suffix = uniqueId()) {
  const futureDate = new Date(Date.now() + 86400000 * 2).toISOString();
  return {
    patientId: patientId || `patient_${suffix}`,
    doctorId: doctorId || `doctor_${suffix}`,
    appointmentDate: futureDate,
    type: 'General',
    status: 'SCHEDULED',
    reason: `Automated Load Test Consultation #${suffix}`,
    priority: 'Normal',
  };
}

/**
 * Synthetic Clinical Vitals Payload
 */
export function createSyntheticVitals(patientId, suffix = uniqueId()) {
  return {
    patientId: patientId || `patient_${suffix}`,
    bloodPressureSystolic: 120,
    bloodPressureDiastolic: 80,
    heartRate: 72,
    temperature: 98.6,
    respiratoryRate: 16,
    oxygenSaturation: 99,
    notes: `Load test vitals record #${suffix}`,
  };
}

/**
 * Synthetic Department Payload
 */
export function createSyntheticDepartment(suffix = uniqueId()) {
  return {
    name: `Dept_${TEST_DATA_PREFIX}${suffix}`,
    code: `D${suffix.slice(-4)}`,
    description: 'Synthetic department for performance benchmark',
    isClinical: true,
    status: 'ACTIVE',
  };
}

/**
 * Synthetic Billing Invoice Payload
 */
export function createSyntheticInvoice(patientId, suffix = uniqueId()) {
  return {
    patientId: patientId || `patient_${suffix}`,
    dueDate: new Date(Date.now() + 86400000 * 7).toISOString(),
    items: [
      {
        description: `Load Test Service #${suffix}`,
        quantity: 1,
        unitPrice: 150.0,
      },
    ],
    taxRatePercent: 8.5,
    notes: 'Load testing generated invoice',
  };
}

