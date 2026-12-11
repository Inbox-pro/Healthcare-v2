import { User, AuthUser, UserRole, PermissionString, Doctor, DoctorSchedule, Appointment } from '../types/hms';

/**
 * The final 9 roles strictly supported across the entire HMS
 */
export const FINAL_HMS_ROLES: UserRole[] = [
  'super_admin',
  'hospital_admin',
  'doctor',
  'nurse',
  'receptionist',
  'pharmacist',
  'accountant',
  'insurance_staff',
  'patient',
];

export interface RoleConfig {
  role: UserRole;
  label: string;
  category: 'Administration' | 'Operations' | 'Clinical' | 'Support' | 'Financial' | 'Portal';
  scope: 'ALL' | 'ASSIGNED' | 'OWN' | 'MINIMUM_CLAIM';
  description: string;
  allowedModules: string[];
  permissions: PermissionString[];
  actions: ('VIEW' | 'CREATE' | 'EDIT' | 'DELETE' | 'APPROVE' | 'DISPENSE' | 'BLOCK' | 'CLAIM')[];
}

export const ROLE_CONFIGS: Record<UserRole, RoleConfig> = {
  super_admin: {
    role: 'super_admin',
    label: 'Super Admin',
    category: 'Administration',
    scope: 'ALL',
    description: 'Full root access across all hospital operations, clinical modules, user accounts, system-level RBAC, and global configuration.',
    allowedModules: [
      'dashboard', 'patients', 'doctors', 'departments', 'appointments', 'opd', 'ipd', 'emergency',
      'beds', 'nursing', 'consultation', 'prescriptions', 'pharmacy', 'inventory',
      'lab', 'laboratory', 'radiology', 'records', 'billing', 'insurance', 'finance',
      'staff', 'bloodbank', 'ambulance', 'ot', 'discharge', 'reports',
      'audit', 'settings', 'patient-portal', 'doctor-availability', 'users', 'roles', 'permissions',
      'edit-role', 'edit-user', 'edit-doctor'
    ],
    permissions: [
      'patients:view', 'patients:create', 'patients:edit', 'patients:delete',
      'doctors:view', 'doctors:create', 'doctors:edit', 'doctors:delete',
      'doctor_availability:view', 'doctor_availability:create', 'doctor_availability:edit', 'doctor_availability:delete', 'doctor_availability:block', 'doctor_availability:unblock',
      'appointments:view', 'appointments:create', 'appointments:edit', 'appointments:cancel',
      'opd:view', 'opd:create', 'opd:register', 'opd:edit',
      'consultation:view', 'consultation:create', 'consultation:edit',
      'prescriptions:view', 'prescriptions:create', 'prescriptions:edit',
      'pharmacy:view', 'pharmacy:create', 'pharmacy:edit', 'pharmacy:dispense',
      'inventory:view', 'inventory:create', 'inventory:edit',
      'ipd:view', 'ipd:create', 'ipd:edit', 'ipd:register',
      'emergency:view', 'emergency:create', 'emergency:edit', 'emergency:register',
      'beds:view', 'beds:create', 'beds:edit', 'beds:delete',
      'nursing:view', 'nursing:create', 'nursing:edit',
      'lab:view', 'lab:create', 'lab:edit', 'lab:verify',
      'radiology:view', 'radiology:create', 'radiology:edit',
      'records:view', 'records:create', 'records:edit',
      'ot:view', 'ot:create', 'ot:edit',
      'discharge:view', 'discharge:create', 'discharge:edit',
      'billing:view', 'billing:create', 'billing:edit',
      'finance:view', 'finance:create', 'finance:edit',
      'insurance:view', 'insurance:create', 'insurance:edit', 'insurance:claim_process',
      'staff:view', 'staff:create', 'staff:edit',
      'bloodbank:view', 'bloodbank:edit',
      'ambulance:view', 'ambulance:create', 'ambulance:edit',
      'reports:view', 'audit:view',
      'settings:view', 'settings:edit',
      'users:view', 'users:create', 'users:edit', 'users:delete',
      'roles:view', 'roles:create', 'roles:edit', 'roles:delete',
      'permissions:view', 'permissions:create', 'permissions:edit', 'permissions:delete',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'BLOCK', 'CLAIM'],
  },

  hospital_admin: {
    role: 'hospital_admin',
    label: 'Hospital Admin',
    category: 'Administration',
    scope: 'ALL',
    description: 'Full administrator access across all hospital operations, clinical departments, patients, appointments, billing, inventory, staffing, and global settings.',
    allowedModules: [
      'dashboard', 'patients', 'doctors', 'departments', 'appointments', 'opd', 'ipd', 'emergency',
      'beds', 'nursing', 'consultation', 'prescriptions', 'pharmacy', 'inventory',
      'lab', 'laboratory', 'radiology', 'records', 'billing', 'insurance', 'finance',
      'staff', 'bloodbank', 'ambulance', 'ot', 'discharge', 'reports',
      'audit', 'settings', 'patient-portal', 'doctor-availability', 'users', 'roles', 'permissions',
      'edit-role', 'edit-user', 'edit-doctor'
    ],
    permissions: [
      'patients:view', 'patients:create', 'patients:edit', 'patients:delete',
      'doctors:view', 'doctors:create', 'doctors:edit', 'doctors:delete',
      'doctor_availability:view', 'doctor_availability:create', 'doctor_availability:edit', 'doctor_availability:delete', 'doctor_availability:block', 'doctor_availability:unblock',
      'appointments:view', 'appointments:create', 'appointments:edit', 'appointments:cancel',
      'opd:view', 'opd:create', 'opd:register', 'opd:edit',
      'consultation:view', 'consultation:create', 'consultation:edit',
      'prescriptions:view', 'prescriptions:create', 'prescriptions:edit',
      'pharmacy:view', 'pharmacy:create', 'pharmacy:edit', 'pharmacy:dispense',
      'inventory:view', 'inventory:create', 'inventory:edit',
      'ipd:view', 'ipd:create', 'ipd:edit', 'ipd:register',
      'emergency:view', 'emergency:create', 'emergency:edit', 'emergency:register',
      'beds:view', 'beds:create', 'beds:edit', 'beds:delete',
      'nursing:view', 'nursing:create', 'nursing:edit',
      'lab:view', 'lab:create', 'lab:edit', 'lab:verify',
      'radiology:view', 'radiology:create', 'radiology:edit',
      'records:view', 'records:create', 'records:edit',
      'ot:view', 'ot:create', 'ot:edit',
      'discharge:view', 'discharge:create', 'discharge:edit',
      'billing:view', 'billing:create', 'billing:edit',
      'finance:view', 'finance:create', 'finance:edit',
      'insurance:view', 'insurance:create', 'insurance:edit', 'insurance:claim_process',
      'staff:view', 'staff:create', 'staff:edit',
      'bloodbank:view', 'bloodbank:edit',
      'ambulance:view', 'ambulance:create', 'ambulance:edit',
      'reports:view', 'audit:view',
      'settings:view', 'settings:edit',
      'users:view', 'users:create', 'users:edit', 'users:delete',
      'roles:view', 'roles:create', 'roles:edit', 'roles:delete',
      'permissions:view', 'permissions:create', 'permissions:edit', 'permissions:delete',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'BLOCK', 'CLAIM'],
  },

  doctor: {
    role: 'doctor',
    label: 'Doctor',
    category: 'Clinical',
    scope: 'ASSIGNED',
    description: 'Clinical care workstation: Consultation, Emergency / Trauma, IPD, Pharmacy catalog, Prescriptions, Laboratory, Radiology, OT, and Reports & Analytics. Dashboard is strictly View Only.',
    allowedModules: [
      'dashboard',
      'consultation',
      'emergency',
      'ipd',
      'pharmacy',
      'prescriptions',
      'lab',
      'laboratory',
      'radiology',
      'ot',
      'reports'
    ],
    permissions: [
      'consultation:view', 'consultation:create', 'consultation:edit',
      'emergency:view', 'emergency:create', 'emergency:edit',
      'ipd:view', 'ipd:create', 'ipd:edit',
      'pharmacy:view',
      'prescriptions:view', 'prescriptions:create', 'prescriptions:edit',
      'lab:view',
      'radiology:view',
      'ot:view', 'ot:create', 'ot:edit',
      'reports:view',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT'],
  },

  nurse: {
    role: 'nurse',
    label: 'Nurse',
    category: 'Clinical',
    scope: 'ASSIGNED',
    description: 'Inpatient ward rounds, bedside hemodynamics charting, nursing care, bed updates, emergency triage, prescription viewing, and patient registration.',
    allowedModules: [
      'dashboard', 'patients', 'ipd', 'nursing', 'beds', 'emergency',
      'prescriptions', 'bloodbank', 'lab', 'laboratory', 'radiology', 'records', 'reports'
    ],
    permissions: [
      'patients:view', 'patients:create', 'patients:edit',
      'ipd:view', 'ipd:create', 'ipd:edit',
      'nursing:view', 'nursing:create', 'nursing:edit',
      'beds:view', 'beds:edit',
      'emergency:view', 'emergency:create', 'emergency:edit',
      'prescriptions:view', // VIEW ONLY
      'lab:view',
      'radiology:view',
      'records:view', 'records:create',
      'bloodbank:view', 'bloodbank:edit',
      'reports:view',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT'],
  },

  receptionist: {
    role: 'receptionist',
    label: 'Receptionist',
    category: 'Support',
    scope: 'ALL',
    description: 'Patient admissions, outpatient registrations, appointments scheduling, doctor availability lookup, ambulance dispatch, and basic billing.',
    allowedModules: [
      'dashboard', 'patients', 'doctors', 'appointments', 'opd',
      'billing', 'ambulance', 'doctor-availability'
    ],
    permissions: [
      'patients:view', 'patients:create', 'patients:edit',
      'doctors:view',
      'doctor_availability:view', // view availability and slots only
      'appointments:view', 'appointments:create', 'appointments:edit', 'appointments:cancel',
      'opd:view', 'opd:create', 'opd:register',
      'ipd:view', 'ipd:register',
      'emergency:view', 'emergency:register',
      'billing:view', 'billing:create', // basic billing operations
      'ambulance:view', 'ambulance:create', 'ambulance:edit',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT'],
  },

  pharmacist: {
    role: 'pharmacist',
    label: 'Pharmacist',
    category: 'Clinical',
    scope: 'ALL',
    description: 'Pharmacy dispensary, prescription fulfillment with inventory stock deductions, stock alerts, and medication records. Strictly prohibited from editing clinical prescriptions.',
    allowedModules: [
      'dashboard', 'pharmacy', 'prescriptions', 'inventory', 'records'
    ],
    permissions: [
      'pharmacy:view', 'pharmacy:create', 'pharmacy:edit', 'pharmacy:dispense',
      'prescriptions:view', // VIEW ONLY: cannot modify doctor's Rx!
      'inventory:view', 'inventory:create', 'inventory:edit',
      'records:view',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT', 'DISPENSE'],
  },

  accountant: {
    role: 'accountant',
    label: 'Accountant',
    category: 'Financial',
    scope: 'ALL',
    description: 'Billing invoice settlements, cashier deposits, insurance billing reconciliations, revenue ledgers, and financial reports.',
    allowedModules: [
      'dashboard', 'billing', 'finance', 'insurance', 'reports'
    ],
    permissions: [
      'billing:view', 'billing:create', 'billing:edit',
      'finance:view', 'finance:create', 'finance:edit',
      'insurance:view', 'insurance:edit',
      'reports:view',
    ],
    actions: ['VIEW', 'CREATE', 'EDIT'],
  },

  insurance_staff: {
    role: 'insurance_staff',
    label: 'Insurance Staff',
    category: 'Financial',
    scope: 'MINIMUM_CLAIM',
    description: 'TPA coverage validation, insurance claims creation, pre-authorizations, settlement audits, and claim verification. Access strictly limited to minimum clinical data necessary for claims. Patient creation prohibited.',
    allowedModules: [
      'dashboard', 'insurance', 'billing', 'reports', 'patients'
    ],
    permissions: [
      'insurance:view', 'insurance:create', 'insurance:edit', 'insurance:claim_process',
      'billing:view', 'billing:edit',
      'patients:view', // insurance-related minimum info only
      'patients:edit', // insurance-related policy fields only
      'records:view', // claim-related info
      'reports:view',
    ],
    actions: ['VIEW', 'EDIT', 'CLAIM'],
  },

  patient: {
    role: 'patient',
    label: 'Patient',
    category: 'Portal',
    scope: 'OWN',
    description: 'Patient self-service portal: view own appointments, clinical notes, prescriptions, lab/radiology reports, bills, and insurance.',
    allowedModules: [
      'dashboard', 'patient-portal', 'patients', 'appointments', 'consultation',
      'prescriptions', 'lab', 'laboratory', 'radiology', 'ipd', 'emergency',
      'beds', 'billing', 'insurance', 'reports', 'discharge'
    ],
    permissions: [
      'patients:view', 'patients:edit', // own profile allowed fields only
      'appointments:view', 'appointments:create', 'appointments:edit', 'appointments:cancel', // own only
      'consultation:view', // own consultations only
      'prescriptions:view', // own only
      'lab:view', // own only
      'radiology:view', // own only
      'billing:view', // own invoices/payments only
      'insurance:view', // own insurance info only
      'ipd:view', // own admission only
      'emergency:view', // own emergency only
      'beds:view', // own bed info only
      'discharge:view', // own discharge summary only
      'reports:view', // own personal reports only
    ],
    actions: ['VIEW', 'CREATE', 'EDIT'],
  },
};

/**
 * Checks if a user has a specific granular permission
 */
export function hasPermission(
  user: AuthUser | User | null | undefined,
  permission: PermissionString
): boolean {
  if (!user || !user.role) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin') return true;
  const config = ROLE_CONFIGS[user.role];
  if (!config) return false;
  return config.permissions.includes(permission);
}

/**
 * Checks if a user has access to a particular module
 */
export function canAccessModule(
  user: AuthUser | User | null | undefined,
  moduleId: string
): boolean {
  if (!user || !user.role) return false;
  // Hospital / documents page has been removed from the application
  if (moduleId === 'hospital' || moduleId === 'documents') return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin') return true;

  const normalized = moduleId === 'lab' ? 'laboratory' : moduleId === 'laboratory' ? 'lab' : moduleId;
  const config = ROLE_CONFIGS[user.role];
  if (!config) return false;

  return config.allowedModules.includes(moduleId) || config.allowedModules.includes(normalized);
}

/**
 * Action-level and Granular Permission Checking Helper
 * Supports multiple invocation patterns:
 * - canPerform(user, 'create', 'patients')
 * - canPerform(user, 'patients:create')
 * - canPerform('insurance_staff', 'create', 'patients')
 *
 * Strict policy:
 * - Insurance Staff:
 *   Patient View: ✅ Allowed for insurance/claim purposes
 *   Patient Create: ❌ NOT ALLOWED (strictly prohibited)
 *   Patient Edit: ✅ Only insurance/claim-related fields
 *   Patient Delete: ❌ NOT ALLOWED
 */
export function canPerform(
  userOrRole: AuthUser | User | UserRole | string | null | undefined,
  action: string,
  moduleId?: string
): boolean {
  if (!userOrRole) return false;
  const role: UserRole = (typeof userOrRole === 'string'
    ? (userOrRole.includes('@') ? 'insurance_staff' : userOrRole)
    : (userOrRole as any).role) as UserRole;
  const user: AuthUser | User = typeof userOrRole === 'string'
    ? ({ role: role as UserRole, name: '', email: '', id: '' } as any)
    : userOrRole as AuthUser;

  let act = (action || '').toLowerCase().trim();
  let mod = (moduleId || '').toLowerCase().trim();

  if (act.includes(':')) {
    const parts = act.split(':');
    mod = parts[0].trim();
    act = parts[1].trim();
  }

  // Super Admin & Hospital Admin have unrestricted authority on valid modules
  if (role === 'super_admin' || role === 'hospital_admin') {
    if (mod === 'hospital' || mod === 'documents') return false;
    return true;
  }

  // Action-level check for Patient module
  if (mod === 'patients' || mod === 'patient') {
    if (act === 'create' || act === 'add' || act === 'register' || act === 'new') {
      return canCreatePatientRecord(user);
    }
    if (act === 'delete' || act === 'archive' || act === 'purge') {
      return canDeletePatientRecord(user);
    }
    if (act === 'edit' || act === 'update') {
      const targetPatientId = user.role === 'patient' ? (user.patientId || user.patientCode || '') : '';
      return canEditPatientRecord(user, targetPatientId);
    }
    if (act === 'view' || act === 'read') {
      return canAccessModule(user, 'patients');
    }
  }

  const config = ROLE_CONFIGS[role];
  if (!config) return false;

  // No module: a role-wide question ("can this role ever CREATE?"), answered by its actions.
  if (!mod) {
    return config.actions.includes(act.toUpperCase() as any);
  }

  // Module ids that appear in allowedModules under another spelling than in permissions.
  const permMod = MODULE_PERMISSION_ALIASES[mod] ?? mod;
  if (!config.allowedModules.includes(mod) && !config.allowedModules.includes(permMod)) {
    return false;
  }

  // With a module, the module's own permissions decide; the role-wide actions list must not
  // grant e.g. CREATE on a module the role may only view.
  if (config.permissions.includes(`${permMod}:${act}` as any)) {
    return true;
  }

  // A module the role may open but that has no permission entries (dashboard, patient
  // portal) is a read-only screen: viewing it is allowed, nothing else.
  const hasModulePermissions = config.permissions.some((p) => String(p).startsWith(`${permMod}:`));
  return !hasModulePermissions && (act === 'view' || act === 'read');
}

const MODULE_PERMISSION_ALIASES: Record<string, string> = {
  laboratory: 'lab',
  'doctor-availability': 'doctor_availability',
};

/**
 * Record-Level Access Check: Patient Record
 */
export function canAccessPatientRecord(
  user: AuthUser | User | null | undefined,
  patientId: string,
  _assignedDoctorId?: string
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin' || user.role === 'receptionist') {
    return true;
  }
  if (user.role === 'patient') {
    const userPatientId = user.patientId || user.patientCode;
    if (!userPatientId) return false;
    return patientId === userPatientId;
  }
  if (user.role === 'doctor') {
    // Section 8: Doctor | ❌ No Access | ❌ No | ❌ No (Cannot view patient directory records)
    return false;
  }
  if (user.role === 'nurse' || user.role === 'pharmacist' || user.role === 'accountant' || user.role === 'insurance_staff') {
    return true;
  }
  return false;
}

/**
 * Record-Level Access Check: Can Create Patient Record
 * Permitted: Super Admin, Hospital Admin, Nurse, Receptionist
 * Prohibited: Doctor, Insurance Staff, Patient, Pharmacist, Accountant
 */
export function canCreatePatientRecord(user: AuthUser | User | null | undefined): boolean {
  if (!user || !user.role) return false;
  return (
    user.role === 'super_admin' ||
    user.role === 'hospital_admin' ||
    user.role === 'nurse' ||
    user.role === 'receptionist'
  );
}

/**
 * Record-Level Access Check: Can Edit Patient Profile / Clinical Record
 */
export function canEditPatientRecord(
  user: AuthUser | User | null | undefined,
  patientId: string
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin' || user.role === 'receptionist') {
    return true;
  }
  if (user.role === 'patient') {
    // Patient can only edit own contact/emergency details
    const userPatientId = user.patientId || user.patientCode;
    if (!userPatientId) return false;
    return patientId === userPatientId;
  }
  if (user.role === 'doctor') {
    // Doctor cannot add/edit/delete/archive patient master records
    return false;
  }
  if (user.role === 'nurse') {
    return true; // Clinical and nursing records
  }
  if (user.role === 'insurance_staff') {
    return true; // Insurance-related fields only
  }
  return false;
}

/**
 * Record-Level Access Check: Can Delete Patient Record
 * Medical record safety: Only super_admin & hospital_admin can purge records.
 */
export function canDeletePatientRecord(user: AuthUser | User | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'hospital_admin';
}

/**
 * Record-Level Access Check: Appointment Record
 */
export function canAccessAppointmentRecord(
  user: AuthUser | User | null | undefined,
  appt: { patientId: string; doctorId: string }
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin' || user.role === 'receptionist') {
    return true;
  }
  if (user.role === 'patient') {
    const userPatientId = user.patientId || user.patientCode;
    return appt.patientId === userPatientId;
  }
  if (user.role === 'doctor') {
    return !user.doctorId || appt.doctorId === user.doctorId;
  }
  return false;
}

/**
 * Record-Level Access Check: Doctor Availability Management
 * super_admin & hospital_admin: all doctors
 * doctor: own availability only
 * receptionist & patient: view only
 */
export function canManageDoctorAvailability(
  user: AuthUser | User | null | undefined,
  targetDoctorId?: string,
  action: 'view' | 'create' | 'edit' | 'delete' | 'block' | 'unblock' = 'edit'
): boolean {
  if (!user) return false;

  // Root & Hospital Admin can manage all doctors
  if (user.role === 'super_admin' || user.role === 'hospital_admin') {
    return true;
  }

  // Doctor cannot manage schedules/appointments under updated RBAC rules
  if (user.role === 'doctor') {
    return false;
  }

  // Receptionist and Patient can only VIEW availability
  if ((user.role === 'receptionist' || user.role === 'patient') && action === 'view') {
    return true;
  }

  return false;
}

/**
 * Record-Level Access Check: Prescription Record
 * Doctors: view, create, edit own
 * Pharmacists: view only & dispense (strictly cannot modify clinical prescription)
 * Nurses: view only
 * Patients: view own only
 */
export function canAccessPrescriptionRecord(
  user: AuthUser | User | null | undefined,
  rx: { patientId: string; doctorId?: string }
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin') return true;
  if (user.role === 'patient') {
    const userPatientId = user.patientId || user.patientCode;
    return rx.patientId === userPatientId;
  }
  if (user.role === 'doctor') return true;
  if (user.role === 'pharmacist' || user.role === 'nurse') return true;
  return false;
}

export function canEditPrescriptionRecord(
  user: AuthUser | User | null | undefined,
  rx: { doctorId?: string }
): boolean {
  if (!user) return false;
  if (user.role === 'super_admin' || user.role === 'hospital_admin') return true;
  if (user.role === 'doctor') {
    if (!rx.doctorId || !user.doctorId) return true;
    return rx.doctorId === user.doctorId;
  }
  // Pharmacists, nurses, receptionists, patients CANNOT edit doctor prescriptions
  return false;
}

export function canDispensePrescription(user: AuthUser | User | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'hospital_admin' || user.role === 'pharmacist';
}

/**
 * Record-Level Access Check: User Management
 * super_admin & hospital_admin: all users, roles, permissions
 */
export function canManageUsers(user: AuthUser | User | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'hospital_admin';
}

export function canManageRolesAndPermissions(user: AuthUser | User | null | undefined): boolean {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'hospital_admin';
}

// Days of week helper
export const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * Helper to compute day name from date string 'YYYY-MM-DD'
 */
/** Weekday name for a YYYY-MM-DD date; 'Monday' for anything that is not a real calendar date. */
export function getDayName(dateStr: string): string {
  const [year, month, day] = String(dateStr ?? '').split('-').map(Number);
  const d = new Date(year, month - 1, day);
  // NaN parts give an Invalid Date; out-of-range parts (e.g. 2026-02-31) roll over to another day.
  if (Number.isNaN(d.getTime()) || d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return 'Monday';
  }
  return DAYS_OF_WEEK[d.getDay()];
}

/**
 * Doctor Availability Slot Calculation
 * Integrates:
 * 1. Working days
 * 2. Leaves & Holidays
 * 3. Working Hours (start/end)
 * 4. Break Times
 * 5. Existing booked appointments
 * 6. Appointment Capacity
 * 7. Active & Block status
 */
export function calculateDoctorSlots(
  doctor: Doctor,
  schedule: DoctorSchedule | undefined,
  dateStr: string,
  existingAppointments: Appointment[]
): {
  availableSlots: string[];
  allSlots: string[];
  isWorkingDay: boolean;
  isOnLeave: boolean;
  isBlocked: boolean;
  isAtCapacity: boolean;
  reason?: string;
} {
  // If doctor is inactive or blocked
  if (!doctor.isAvailable) {
    return {
      availableSlots: [],
      allSlots: [],
      isWorkingDay: false,
      isOnLeave: false,
      isBlocked: false,
      isAtCapacity: false,
      reason: `${doctor.name} is currently marked off-duty.`,
    };
  }

  if (doctor.isBlocked || schedule?.isBlocked) {
    return {
      availableSlots: [],
      allSlots: [],
      isWorkingDay: false,
      isOnLeave: false,
      isBlocked: true,
      isAtCapacity: false,
      reason: `${doctor.name} is currently blocked from scheduling (${schedule?.blockReason || doctor.blockReason || 'Administrative hold'}).`,
    };
  }

  // Working days check
  const dayName = getDayName(dateStr);
  const workingDays = schedule?.workingDays || doctor.scheduleDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const isWorkingDay = workingDays.includes(dayName);

  if (!isWorkingDay) {
    return {
      availableSlots: [],
      allSlots: [],
      isWorkingDay: false,
      isOnLeave: false,
      isBlocked: false,
      isAtCapacity: false,
      reason: `${doctor.name} does not have OPD clinic on ${dayName}s.`,
    };
  }

  // Leave / Holiday check
  const leaves = schedule?.leaves || [];
  const activeLeave = leaves.find((l) => dateStr >= l.startDate && dateStr <= l.endDate);
  if (activeLeave) {
    return {
      availableSlots: [],
      allSlots: [],
      isWorkingDay: true,
      isOnLeave: true,
      isBlocked: false,
      isAtCapacity: false,
      reason: `${doctor.name} is on scheduled ${activeLeave.type.toLowerCase()} (${activeLeave.reason}).`,
    };
  }

  // Appointments on this date for this doctor
  const appointmentsOnDate = existingAppointments.filter(
    (a) => a.doctorId === doctor.id && a.date === dateStr && a.status !== 'Cancelled'
  );

  const capacity = schedule?.appointmentCapacity || 15;
  if (appointmentsOnDate.length >= capacity) {
    return {
      availableSlots: [],
      allSlots: [],
      isWorkingDay: true,
      isOnLeave: false,
      isBlocked: false,
      isAtCapacity: true,
      reason: `Daily appointment capacity limit (${capacity} patients) reached for ${doctor.name}.`,
    };
  }

  // Generate slots from start time to end time skipping break time
  const startHour = schedule?.startTime ? parseInt(schedule.startTime.split(':')[0], 10) : 9;
  const startMin = schedule?.startTime ? parseInt(schedule.startTime.split(':')[1], 10) : 0;
  const endHour = schedule?.endTime ? parseInt(schedule.endTime.split(':')[0], 10) : 17;
  const endMin = schedule?.endTime ? parseInt(schedule.endTime.split(':')[1], 10) : 0;

  const breakStart = schedule?.breakStartTime || '13:00';
  const breakEnd = schedule?.breakEndTime || '14:00';
  // A zero, negative, fractional-below-1 or non-numeric duration would never advance the loop
  // below (or advance it backwards forever), so anything but a whole number of minutes >= 1
  // falls back to the 30-minute default.
  const configuredSlot = Math.floor(Number(schedule?.slotDurationMinutes));
  const slotMinutes = Number.isFinite(configuredSlot) && configuredSlot >= 1 ? configuredSlot : 30;

  const allSlots: string[] = [];
  let currentTotalMinutes = startHour * 60 + startMin;
  const endTotalMinutes = endHour * 60 + endMin;

  const [bSHour, bSMin] = breakStart.split(':').map(Number);
  const [bEHour, bEMin] = breakEnd.split(':').map(Number);
  const breakStartTotal = bSHour * 60 + bSMin;
  const breakEndTotal = bEHour * 60 + bEMin;

  while (currentTotalMinutes + slotMinutes <= endTotalMinutes) {
    // Check if slot falls in break time
    const slotEndMinutes = currentTotalMinutes + slotMinutes;
    const isDuringBreak =
      (currentTotalMinutes >= breakStartTotal && currentTotalMinutes < breakEndTotal) ||
      (slotEndMinutes > breakStartTotal && slotEndMinutes <= breakEndTotal);

    if (!isDuringBreak) {
      const h = Math.floor(currentTotalMinutes / 60);
      const m = currentTotalMinutes % 60;
      const period = h >= 12 ? 'PM' : 'AM';
      const displayH = h % 12 === 0 ? 12 : h % 12;
      const displayM = m.toString().padStart(2, '0');
      allSlots.push(`${displayH}:${displayM} ${period}`);
    }

    currentTotalMinutes += slotMinutes;
  }

  // Filter out slots already booked
  const bookedTimeSlots = new Set(appointmentsOnDate.map((a) => a.time));
  const availableSlots = allSlots.filter((slot) => !bookedTimeSlots.has(slot));

  return {
    availableSlots,
    allSlots,
    isWorkingDay: true,
    isOnLeave: false,
    isBlocked: false,
    isAtCapacity: false,
  };
}

/**
 * 10-Step Appointment Booking Verification
 * 1. Check doctor exists
 * 2. Check doctor is active
 * 3. Check doctor availability
 * 4. Check working day
 * 5. Check leave/holiday
 * 6. Check working hours
 * 7. Check break time
 * 8. Check existing appointment conflict
 * 9. Check appointment capacity
 * 10. Confirm booking validity
 */
export function validateAppointmentBookingRules(
  doctor: Doctor | undefined,
  schedule: DoctorSchedule | undefined,
  dateStr: string,
  timeStr: string,
  existingAppointments: Appointment[]
): { valid: boolean; reason?: string } {
  // 1. Check doctor exists
  if (!doctor) {
    return { valid: false, reason: 'Selected doctor does not exist in hospital directory.' };
  }

  // 2. Check doctor active
  if (!doctor.isAvailable) {
    return { valid: false, reason: `Dr. ${doctor.name} is currently marked inactive/off-duty.` };
  }

  // 3. Check doctor availability / blocked
  if (doctor.isBlocked || schedule?.isBlocked) {
    return { valid: false, reason: `Dr. ${doctor.name} is currently blocked from accepting new visits.` };
  }

  // 4. Check working day
  const dayName = getDayName(dateStr);
  const workingDays = schedule?.workingDays || doctor.scheduleDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  if (!workingDays.includes(dayName)) {
    return { valid: false, reason: `Dr. ${doctor.name} does not hold OPD consultations on ${dayName}s.` };
  }

  // 5. Check leave / holiday
  const leaves = schedule?.leaves || [];
  const activeLeave = leaves.find((l) => dateStr >= l.startDate && dateStr <= l.endDate);
  if (activeLeave) {
    return { valid: false, reason: `Dr. ${doctor.name} is on scheduled ${activeLeave.type.toLowerCase()} on this date.` };
  }

  // 6. Check working hours & 7. Check break time
  const { allSlots, isAtCapacity } = calculateDoctorSlots(doctor, schedule, dateStr, existingAppointments);
  if (!allSlots.includes(timeStr)) {
    return { valid: false, reason: `Selected time slot (${timeStr}) is outside Dr. ${doctor.name}'s clinic hours or falls during lunch break.` };
  }

  // 8. Check existing appointment conflict
  const isConflict = existingAppointments.some(
    (a) => a.doctorId === doctor.id && a.date === dateStr && a.time === timeStr && a.status !== 'Cancelled'
  );
  if (isConflict) {
    return { valid: false, reason: `Time slot ${timeStr} on ${dateStr} is already booked for another patient.` };
  }

  // 9. Check capacity
  if (isAtCapacity) {
    return { valid: false, reason: `Daily appointment capacity limit has been reached for Dr. ${doctor.name} on ${dateStr}.` };
  }

  // 10. All checks passed
  return { valid: true };
}

/**
 * Institutional Doctor Permission Matrix (Detailed Granular Specification)
 */
export interface DoctorPermissionModuleConfig {
  moduleId: string;
  name: string;
  access: 'View Only' | 'Access' | 'View' | 'No Access' | 'Full Access';
  isAllowed: boolean;
  view: boolean;
  create: boolean;
  edit: boolean;
  delete: boolean;
  archive: boolean;
  approve: boolean;
  export: boolean;
  description: string;
}

export const DOCTOR_DEFAULT_PERMISSION_MATRIX: DoctorPermissionModuleConfig[] = [
  { moduleId: 'dashboard', name: 'Dashboard', access: 'View Only', isAllowed: true, view: true, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Clinical dashboard and institutional statistics strictly in view-only mode.' },
  { moduleId: 'patients', name: 'Patients', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Patient directory and demographics master records.' },
  { moduleId: 'appointments', name: 'Appointments', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Appointment bookings, calendars, and front-desk schedule manager.' },
  { moduleId: 'consultation', name: 'Consultation', access: 'Access', isAllowed: true, view: true, create: true, edit: true, delete: false, archive: false, approve: false, export: false, description: 'Doctor consultation workstation, clinical notes, diagnosis, and care plans.' },
  { moduleId: 'emergency', name: 'Emergency / Trauma', access: 'Access', isAllowed: true, view: true, create: true, edit: true, delete: false, archive: false, approve: false, export: false, description: 'Emergency triage queue, trauma cases, and critical resuscitation records.' },
  { moduleId: 'ipd', name: 'IPD', access: 'Access', isAllowed: true, view: true, create: true, edit: true, delete: false, archive: false, approve: false, export: false, description: 'Inpatient ward rounds, admissions, and inpatient progress monitoring.' },
  { moduleId: 'beds', name: 'Beds & Rooms', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Bed matrix, room allocations, oxygen ports, and ward occupancy management.' },
  { moduleId: 'nursing', name: 'Nursing / Vitals', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Bedside hemodynamics, nurse charts, and vital signs records.' },
  { moduleId: 'pharmacy', name: 'Pharmacy', access: 'Access', isAllowed: true, view: true, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Pharmacy formulary, medication lookup, and drug catalog stock view.' },
  { moduleId: 'prescriptions', name: 'Prescriptions', access: 'Access', isAllowed: true, view: true, create: true, edit: true, delete: false, archive: false, approve: false, export: false, description: 'Electronic prescriptions (Rx), dosages, frequencies, and doctor clinical advice.' },
  { moduleId: 'lab', name: 'Laboratory', access: 'Access', isAllowed: true, view: true, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Laboratory investigation orders and diagnostic test results.' },
  { moduleId: 'radiology', name: 'Radiology', access: 'Access', isAllowed: true, view: true, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Radiology imaging requests, PACS scans, and clinical imaging impressions.' },
  { moduleId: 'ot', name: 'OT', access: 'Access', isAllowed: true, view: true, create: true, edit: true, delete: false, archive: false, approve: false, export: false, description: 'Operation theatre scheduling, surgical notes, and operative rosters.' },
  { moduleId: 'billing', name: 'Billing', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Patient invoices, billing tokens, payment collections, and settlement records.' },
  { moduleId: 'patient-portal', name: 'Patient Portal', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Self-service patient web portal and external patient accounts.' },
  { moduleId: 'reports', name: 'Reports & Analytics', access: 'View', isAllowed: true, view: true, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Hospital operational analytics and clinical throughput reports.' },
  { moduleId: 'ambulance', name: 'Ambulance', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Emergency ambulance dispatch, GPS tracking, and fleet records.' },
  { moduleId: 'staff', name: 'Staff & HR', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Hospital human resources, employee directories, and staffing assignments.' },
  { moduleId: 'insurance', name: 'Insurance Claims', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Third-party payer claims, pre-authorizations, and coverage policies.' },
  { moduleId: 'audit', name: 'Audit Logs', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'Central compliance logs, security trail, and access attempt audits.' },
  { moduleId: 'settings', name: 'Hospital Settings', access: 'No Access', isAllowed: false, view: false, create: false, edit: false, delete: false, archive: false, approve: false, export: false, description: 'System parameters, institution profile, and RBAC governance configuration.' },
];

/**
 * Returns the complete 21-module permission matrix for any role.
 * Super Admin & Hospital Admin: Full Access on all 21 modules with all 7 actions enabled.
 * Doctor: exact institutional doctor permissions (unchanged).
 */
export function getRolePermissionMatrix(
  role: UserRole,
  doctorModulesOverride?: string[] | null
): DoctorPermissionModuleConfig[] {
  if (role === 'super_admin' || role === 'hospital_admin') {
    return DOCTOR_DEFAULT_PERMISSION_MATRIX.map((item) => ({
      ...item,
      access: 'Full Access',
      isAllowed: true,
      view: true,
      create: true,
      edit: true,
      delete: true,
      archive: true,
      approve: true,
      export: true,
      description: `Full access: View, Create, Edit, Delete, Archive, Approve, and Export permissions for ${item.name}.`,
    }));
  }

  // Doctor permissions remain exactly as configured unless overridden for the current session
  if (role === 'doctor') {
    const currentAllowed = doctorModulesOverride ?? ROLE_CONFIGS.doctor.allowedModules;
    return DOCTOR_DEFAULT_PERMISSION_MATRIX.map((item) => ({
      ...item,
      isAllowed: currentAllowed.includes(item.moduleId),
    }));
  }

  // Fallback for other roles according to their configuration
  const config = ROLE_CONFIGS[role];
  const allowed = config?.allowedModules || [];
  return DOCTOR_DEFAULT_PERMISSION_MATRIX.map((item) => ({
    ...item,
    isAllowed: allowed.includes(item.moduleId),
    view: allowed.includes(item.moduleId),
    create: allowed.includes(item.moduleId) && (config?.actions.includes('CREATE') ?? false),
    edit: allowed.includes(item.moduleId) && (config?.actions.includes('EDIT') ?? false),
    delete: false,
    archive: false,
    approve: false,
    export: false,
    access: allowed.includes(item.moduleId) ? 'Access' : 'No Access',
  }));
}

// Purge any stale legacy localStorage permission overrides to prevent client-side elevation
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('inbox_hms_doctor_permissions');
  } catch {
    // Ignore environments where localStorage is restricted
  }
}
