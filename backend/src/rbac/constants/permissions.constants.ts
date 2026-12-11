import {
  PERMISSION_ACTIONS,
  PermissionAction,
} from '../../database/constants/hms.constants';

export { PERMISSION_ACTIONS };
export type { PermissionAction };

/**
 * Canonical 33 HMS Module Identifiers matching the complete institutional specification in RBAC.md.
 */
export const HMS_MODULES = [
  'dashboard',
  'users',
  'roles',
  'permissions',
  'patients',
  'doctors',
  'appointments',
  'opd',
  'ipd',
  'emergency',
  'beds',
  'nursing',
  'consultation',
  'prescriptions',
  'pharmacy',
  'inventory',
  'laboratory',
  'radiology',
  'ot',
  'records',
  'billing',
  'insurance',
  'finance',
  'staff',
  'bloodbank',
  'ambulance',
  'discharge',
  'documents',
  'reports',
  'audit',
  'settings',
  'doctor_availability',
  'patient_portal',
  'notifications',
] as const;

export type HmsModule = (typeof HMS_MODULES)[number];

/**
 * Mapping of legacy or frontend module aliases to canonical HMS backend module keys.
 */
export const MODULE_ALIASES: Record<string, HmsModule> = {
  notification: 'notifications',
  notifications: 'notifications',
  alerts: 'notifications',
  alert: 'notifications',
  lab: 'laboratory',
  rooms: 'beds',
  vitals: 'nursing',
  opd_queue: 'opd',
  'doctor-availability': 'doctor_availability',
  'patient-portal': 'patient_portal',
  portal: 'patient_portal',
  blood_bank: 'bloodbank',
  discharge_summaries: 'discharge',
  medical_records: 'records',
  audit_logs: 'audit',
  hospital_settings: 'settings',
  departments: 'staff',
  department: 'staff',
  nurses: 'staff',
  nurse: 'staff',
  availability: 'doctor_availability',
  doctor_availabilities: 'doctor_availability',
  appointment: 'appointments',
  consultations: 'consultation',
  prescription: 'prescriptions',
  medicines: 'pharmacy',
  medicine: 'pharmacy',
  labs: 'laboratory',
  lab_tests: 'laboratory',
  imaging: 'radiology',
  xray: 'radiology',
  radiology_orders: 'radiology',
  radiology_reports: 'radiology',
  imaging_tests: 'radiology',
  inpatient: 'ipd',
  admissions: 'ipd',
  admission: 'ipd',
};

/**
 * Normalizes any module key or alias to its canonical HMS module identifier.
 */
export function normalizeModule(moduleName: string): string {
  if (!moduleName) return '';
  const lower = moduleName.toLowerCase().trim();
  return MODULE_ALIASES[lower] || lower;
}
