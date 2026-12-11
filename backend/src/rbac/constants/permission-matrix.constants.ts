import { UserRole } from './roles.constants';
import { HmsModule, PermissionAction } from './permissions.constants';

/**
 * Full Canonical Permission Matrix (33 Modules × 9 Roles)
 * Grounded directly in RBAC.md Section 3.1.
 *
 * Each module maps each role to the authorized set of PermissionActions.
 */
export const PERMISSION_MATRIX: Record<
  HmsModule,
  Record<UserRole, readonly PermissionAction[]>
> = {
  // 1. Dashboard
  dashboard: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: ['VIEW'],
    nurse: ['VIEW'],
    receptionist: ['VIEW'],
    pharmacist: ['VIEW'],
    accountant: ['VIEW'],
    insurance_staff: ['VIEW'],
    patient: ['VIEW'],
  },

  // 2. Users
  users: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 3. Roles (Global system RBAC definitions restricted to Super Admin only)
  roles: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    hospital_admin: [],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 4. Permissions (Global system RBAC definitions restricted to Super Admin only)
  permissions: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: [],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 5. Patients
  patients: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    doctor: ['VIEW'], // Note 2: Scoped strictly to ASSIGNED patients only
    nurse: ['VIEW', 'CREATE', 'EDIT'],
    receptionist: ['VIEW', 'CREATE', 'EDIT'],
    pharmacist: [],
    accountant: [],
    insurance_staff: ['VIEW', 'EDIT'], // Note 3: CREATE is strictly prohibited
    patient: ['VIEW', 'EDIT'], // Note 4: Non-clinical contact info only
  },

  // 6. Doctors
  doctors: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'BLOCK', 'UNBLOCK', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'BLOCK', 'UNBLOCK', 'EXPORT'],
    doctor: ['VIEW'],
    nurse: ['VIEW'],
    receptionist: ['VIEW'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 7. Appointments
  appointments: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'CANCEL', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'CANCEL', 'EXPORT'],
    doctor: ['VIEW', 'EDIT', 'CANCEL'], // Scoped to ASSIGNED appointments
    nurse: [],
    receptionist: ['VIEW', 'CREATE', 'EDIT', 'CANCEL'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'CREATE', 'EDIT', 'CANCEL'],
  },

  // 8. OPD Queue
  opd: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'CANCEL', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'CANCEL', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: ['VIEW', 'CREATE', 'EDIT'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 9. IPD (Inpatient)
  ipd: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'CANCEL', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'CANCEL', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
    nurse: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    receptionist: ['VIEW', 'CREATE'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'EXPORT'],
  },

  // 10. Emergency / Trauma
  emergency: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'APPROVE'],
    nurse: ['VIEW', 'CREATE', 'EDIT'],
    receptionist: ['VIEW'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 11. Beds & Rooms
  beds: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: ['VIEW', 'EDIT'],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 12. Nursing / Vitals
  nursing: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: ['VIEW', 'CREATE', 'EDIT'],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 13. Consultation
  consultation: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 14. Prescriptions
  prescriptions: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    nurse: ['VIEW'],
    receptionist: [],
    pharmacist: ['VIEW', 'DISPENSE', 'APPROVE'], // Note 6: Cannot modify doctor prescription!
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'EXPORT'],
  },

  // 15. Pharmacy
  pharmacy: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'DISPENSE', 'EXPORT'],
    doctor: ['VIEW'], // Note 7: View formulary catalog only
    nurse: [],
    receptionist: [],
    pharmacist: ['VIEW', 'CREATE', 'EDIT', 'DISPENSE', 'APPROVE', 'EXPORT'],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 16. Inventory
  inventory: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: ['VIEW', 'CREATE', 'EDIT'],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 17. Laboratory
  laboratory: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
    nurse: ['VIEW', 'EXPORT'],
    receptionist: ['VIEW', 'EXPORT'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'EXPORT'],
  },

  // 18. Radiology
  radiology: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
    nurse: ['VIEW', 'EXPORT'],
    receptionist: ['VIEW', 'EXPORT'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'EXPORT'],
  },

  // 19. OT (Surgery)
  ot: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT'],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 20. Medical Records
  records: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    doctor: [],
    nurse: ['VIEW', 'CREATE'],
    receptionist: [],
    pharmacist: ['VIEW'],
    accountant: [],
    insurance_staff: ['VIEW'],
    patient: ['VIEW'],
  },

  // 21. Billing & Invoices
  billing: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: ['VIEW', 'CREATE'], // Note 8: Intake billing
    pharmacist: [],
    accountant: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT'],
    insurance_staff: ['VIEW', 'EDIT'],
    patient: ['VIEW', 'EXPORT'],
  },

  // 22. Insurance / Claims
  insurance: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'CLAIM', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'CLAIM', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: ['VIEW', 'EDIT'],
    insurance_staff: ['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'CLAIM', 'EXPORT'],
    patient: ['VIEW'],
  },

  // 23. Finance & Ledgers
  finance: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    insurance_staff: [],
    patient: [],
  },

  // 24. Staff & HR
  staff: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'ARCHIVE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 25. Blood Bank
  bloodbank: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: ['VIEW', 'EDIT'],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 26. Ambulance
  ambulance: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: ['VIEW', 'CREATE', 'EDIT'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 27. Discharge Summaries
  discharge: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'EXPORT'],
    nurse: ['VIEW'],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'EXPORT'],
  },

  // 28. Documents
  documents: {
    super_admin: ['VIEW', 'CREATE', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'DELETE', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'CREATE', 'EXPORT'],
  },

  // 29. Reports & Analytics
  reports: {
    super_admin: ['VIEW', 'EXPORT'],
    hospital_admin: ['VIEW', 'EXPORT'],
    doctor: ['VIEW', 'EXPORT'],
    nurse: ['VIEW', 'EXPORT'],
    receptionist: [],
    pharmacist: [],
    accountant: ['VIEW', 'EXPORT'],
    insurance_staff: ['VIEW', 'EXPORT'],
    patient: ['VIEW', 'EXPORT'],
  },

  // 30. Audit Logs
  audit: {
    super_admin: ['VIEW', 'EXPORT'],
    hospital_admin: ['VIEW', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 31. Hospital Settings
  settings: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'EDIT', 'EXPORT'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: [],
  },

  // 32. Doctor Availability
  doctor_availability: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'BLOCK', 'UNBLOCK'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'BLOCK', 'UNBLOCK'],
    doctor: ['VIEW', 'EDIT'], // Note 9: View and manage own schedule/leave
    nurse: [],
    receptionist: ['VIEW'],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW'],
  },

  // 33. Patient Portal
  patient_portal: {
    super_admin: ['VIEW', 'EDIT', 'ARCHIVE'],
    hospital_admin: ['VIEW', 'EDIT', 'ARCHIVE'],
    doctor: [],
    nurse: [],
    receptionist: [],
    pharmacist: [],
    accountant: [],
    insurance_staff: [],
    patient: ['VIEW', 'CREATE', 'EDIT'],
  },

  // 34. Notifications
  notifications: {
    super_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE', 'EXPORT'],
    hospital_admin: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    doctor: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    nurse: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    receptionist: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    pharmacist: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    accountant: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    insurance_staff: ['VIEW', 'CREATE', 'EDIT', 'DELETE'],
    patient: ['VIEW', 'EDIT', 'DELETE'],
  },
};

