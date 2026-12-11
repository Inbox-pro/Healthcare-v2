export const FINAL_HMS_ROLES = [
  'super_admin',
  'hospital_admin',
  'doctor',
  'nurse',
  'receptionist',
  'pharmacist',
  'accountant',
  'insurance_staff',
  'patient',
] as const;

export type UserRole = (typeof FINAL_HMS_ROLES)[number];

/**
 * Roles a Staff (HR) record may carry: every facility employee role. Excludes the platform
 * super_admin and patients, who are not hospital staff.
 */
export const STAFF_RECORD_ROLES = [
  'hospital_admin',
  'doctor',
  'nurse',
  'receptionist',
  'pharmacist',
  'accountant',
  'insurance_staff',
] as const satisfies readonly UserRole[];

export type StaffRecordRole = (typeof STAFF_RECORD_ROLES)[number];

export const USER_STATUSES = [
  'Active',
  'Inactive',
  'Locked',
  'Suspended',
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const GENDERS = ['Male', 'Female', 'Other'] as const;
export type Gender = (typeof GENDERS)[number];

export const BLOOD_GROUPS = [
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'O+',
  'O-',
] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export const PATIENT_STATUSES = [
  'Active',
  'Inpatient',
  'Discharged',
  'Critical',
] as const;
export type PatientStatus = (typeof PATIENT_STATUSES)[number];

export const APPOINTMENT_STATUSES = [
  'Scheduled',
  'Confirmed',
  'Checked-in',
  'In Consultation',
  'Completed',
  'Cancelled',
  'No-show',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_TYPES = [
  'General',
  'Follow-up',
  'Emergency',
  'Routine Checkup',
  'Telehealth',
] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const INPATIENT_STATUSES = [
  'Admitted',
  'Bed Assigned',
  'Under Treatment',
  'Under Observation',
  'Transferred',
  'Ready for Discharge',
  'Discharged',
  'Cancelled',
] as const;
export type InpatientStatus = (typeof INPATIENT_STATUSES)[number];

export const ADMISSION_TYPES = [
  'Emergency',
  'Planned',
  'Referral',
  'Transfer',
] as const;
export type AdmissionType = (typeof ADMISSION_TYPES)[number];

export const ROOM_STATUSES = [
  'Available',
  'Occupied',
  'Cleaning',
  'Maintenance',
] as const;
export type RoomStatus = (typeof ROOM_STATUSES)[number];

export const BED_STATUSES = [
  'Available',
  'Occupied',
  'Reserved',
  'Cleaning',
  'Maintenance',
] as const;
export type BedStatus = (typeof BED_STATUSES)[number];

export const WARD_TYPES = [
  'ICU',
  'General Ward',
  'Private Room',
  'Semi-Private',
  'Emergency',
  'Pediatrics',
  'Maternity',
] as const;
export type WardType = (typeof WARD_TYPES)[number];

export const TRIAGE_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;
export type TriagePriority = (typeof TRIAGE_PRIORITIES)[number];

export const EMERGENCY_STATUSES = [
  'Triage',
  'Treating',
  'Stabilized',
  'Admitted',
  'Admitted to ICU',
  'Discharged',
  'In Treatment',
  'Transferred',
] as const;
export type EmergencyStatus = (typeof EMERGENCY_STATUSES)[number];

/** Statuses a user may set directly; 'Transferred' is only set by the transfer endpoint. */
export const EMERGENCY_SETTABLE_STATUSES = EMERGENCY_STATUSES.filter((s) => s !== 'Transferred');

export const EMERGENCY_TRANSFER_DESTINATIONS = ['IPD', 'ICU', 'OT', 'External'] as const;

export const PRESCRIPTION_STATUSES = [
  'Draft',
  'Active',
  'Issued',
  'Completed',
  'Cancelled',
  'Dispensed',
] as const;
export type PrescriptionStatus = (typeof PRESCRIPTION_STATUSES)[number];

export const MEDICINE_CATEGORIES = [
  'Antibiotics',
  'Analgesics',
  'Antihypertensive',
  'Antihypertensives',
  'Antidiabetic',
  'Antidiabetics',
  'Lipid Lowering',
  'Antiviral',
  'Supplements',
  'Respiratory',
  'GI',
  'Emergency',
  'Cardiovascular',
  'Gastrointestinal',
  'Psychiatric',
  'Vitamins & Supplements',
] as const;
export type MedicineCategory = (typeof MEDICINE_CATEGORIES)[number];

export const INVENTORY_CATEGORIES = [
  'Medical Equipment',
  'Consumables',
  'Surgical Items',
  'Laboratory Supplies',
  'Office Supplies',
] as const;
export type InventoryCategory = (typeof INVENTORY_CATEGORIES)[number];

export const INVENTORY_STATUSES = ['In Stock', 'Low Stock', 'Out of Stock'] as const;
export type InventoryStatus = (typeof INVENTORY_STATUSES)[number];

export const LAB_ORDER_STATUSES = [
  'Ordered',
  'Sample Pending',
  'Sample Collected',
  'Processing',
  'Result Ready',
  'Reviewed',
  'Verified',
  'Completed',
  'Cancelled',
  'In Analysis',
] as const;
export type LabOrderStatus = (typeof LAB_ORDER_STATUSES)[number];

export const RADIOLOGY_STATUSES = [
  'Ordered',
  'Scheduled',
  'In Progress',
  'Completed',
  'Scan Completed',
  'Report Pending',
  'Report Ready',
  'Reported',
  'Verified',
  'Reviewed',
  'Cancelled',
] as const;
export type RadiologyStatus = (typeof RADIOLOGY_STATUSES)[number];

export const RADIOLOGY_MODALITIES = [
  'X-Ray',
  'CT Scan',
  'CT',
  'MRI',
  'Ultrasound',
  'Mammography',
  'PET',
  'Other',
] as const;
export type RadiologyModality = (typeof RADIOLOGY_MODALITIES)[number];

export const PAYMENT_STATUSES = [
  'Paid',
  'Partial',
  'Pending',
  'Refunded',
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = [
  'Cash',
  'Credit Card',
  'Credit/Debit Card',
  'Debit Card',
  'UPI',
  'Bank Transfer',
  'Insurance',
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const CLAIM_STATUSES = [
  'Draft',
  'Submitted',
  'Under Review',
  'Approved',
  'Rejected',
  'Settled',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const AMBULANCE_STATUSES = [
  'Available',
  'On Trip',
  'Maintenance',
  'Emergency Dispatched',
] as const;
export type AmbulanceStatus = (typeof AMBULANCE_STATUSES)[number];

export const AMBULANCE_EQUIPMENT_LEVELS = [
  'Basic Life Support (BLS)',
  'Advanced Cardiac Life Support (ACLS)',
  'Neonatal Transport',
] as const;
export type AmbulanceEquipmentLevel = (typeof AMBULANCE_EQUIPMENT_LEVELS)[number];

export const STAFF_SHIFTS = [
  'Morning (08:00 - 16:00)',
  'Evening (16:00 - 00:00)',
  'Night (00:00 - 08:00)',
  'General (09:00 - 17:00)',
] as const;
export type StaffShift = (typeof STAFF_SHIFTS)[number];

export const STAFF_STATUSES = ['Active', 'On Leave', 'Terminated'] as const;
export type StaffStatus = (typeof STAFF_STATUSES)[number];

export const DISCHARGE_TYPES = [
  'Normal',
  'LAMA',
  'Transferred',
  'Expired',
] as const;
export type DischargeType = (typeof DISCHARGE_TYPES)[number];

export const PERMISSION_ACTIONS = [
  'VIEW',
  'CREATE',
  'EDIT',
  'DELETE',
  'APPROVE',
  'CANCEL',
  'BLOCK',
  'UNBLOCK',
  'ARCHIVE',
  'EXPORT',
  'DISPENSE',
  'PROCESS',
  'CLAIM',
  'SIGN_OFF',
] as const;
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export const PERMISSION_SCOPES = [
  'OWN',
  'ASSIGNED',
  'WARD',
  'HOSPITAL_WIDE',
  'ALL',
] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const DOCUMENT_CATEGORIES = [
  'Medical Report',
  'Lab Report',
  'Radiology',
  'Prescription',
  'Insurance',
  'ID Proof',
  'Discharge Summary',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const NOTIFICATION_TYPES = [
  'info',
  'warning',
  'emergency',
  'success',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const LAB_ABNORMAL_FLAGS = [
  'Normal',
  'Low',
  'High',
  'Critical',
  'Abnormal',
  'Not Applicable',
] as const;
export type LabAbnormalFlag = (typeof LAB_ABNORMAL_FLAGS)[number];
