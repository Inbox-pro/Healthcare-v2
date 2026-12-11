# Role-Based Access Control (RBAC) Specification & Audit: Inbox Health HMS
**System Document Version:** 2.4.0  
**Project:** Inbox Health HMS (Inbox Infotech Healthcare Management System)  
**Target Architecture:** React SPA + TypeScript + Vite + Tailwind CSS + Context API + LocalStorage  
**Verification Date:** September 2026  
**Document Purpose:** Complete institutional documentation of Current Implementation, Expected Implementation, Code Audits, Discrepancies, and Hardening Roadmap for Role-Based Access Control across all clinical, administrative, operational, and financial subsystems.

---

## Table of Contents
1. [RBAC Architecture](#1-rbac-architecture)
2. [Final Roles & Deprecation Audit](#2-final-roles--deprecation-audit)
3. [Complete Permission Matrix (33 Modules × 9 Roles)](#3-complete-permission-matrix)
4. [Role Specifications: Current vs Expected](#4-role-specifications-current-vs-expected)
5. [Patient Ownership & Clinical Isolation Security](#5-patient-ownership--clinical-isolation-security)
6. [Doctor Entity & Lifecycle CRUD Specification](#6-doctor-entity--lifecycle-crud-specification)
7. [Doctor Availability & Scheduling RBAC](#7-doctor-availability--scheduling-rbac)
8. [Sidebar Navigation, Routing & UI Access Control](#8-sidebar-navigation-routing--ui-access-control)
9. [Comprehensive Security & Vulnerability Audit](#9-comprehensive-security--vulnerability-audit)
10. [Discrepancy Ledger: Current vs Expected Mismatches](#10-discrepancy-ledger-current-vs-expected-mismatches)
11. [Final Phased Implementation Plan](#11-final-phased-implementation-plan)
12. [Final Acceptance Checklist & Role-by-Role Test Suite](#12-final-acceptance-checklist--role-by-role-test-suite)

---

## 1. RBAC Architecture

### 1.1 Authentication & Session Life Cycle
- **Identity Store:** Authenticated sessions are driven through `AuthContext.tsx`. Users authenticate via email/password credentials or quick-access persona switching via `RoleSwitcherModal.tsx`.
- **Session Attributes (`AuthUser`):**
  ```typescript
  interface AuthUser {
    id: string;              // Unique account ID (e.g., USR-001, USR-009)
    name: string;            // Legal or display name
    email: string;           // Login credential / institutional email
    role: UserRole;          // Active 1-of-9 UserRole enum value
    department?: string;     // Assigned clinical or operational department
    phone?: string;          // Direct contact number
    patientId?: string;      // Immutable patient master ID (e.g., P001) for role='patient'
    doctorId?: string;       // Linked doctor ID (e.g., DOC-201) for role='doctor'
    isLocked?: boolean;      // Inactivity lock state flag
    lastActivity?: number;   // Timestamp (epoch ms) of last user interaction
  }
  ```
- **Inactivity Timeout & Lockscreen:**
  - A strict 15-minute inactivity timer (`INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000`) is tracked via user event listeners (`mousedown`, `keydown`, `touchstart`, `scroll`).
  - When elapsed, `isLocked` is toggled to `true`.
  - The UI renders `SessionLockModal.tsx`, obscuring clinical data until unlocked with a password or credential string.
- **Persistence (`localStorage`):**
  - `inbox_hms_auth_user`: Active authenticated user object with lock status.
  - `inbox_hms_auth`: Boolean flag (`"true"` | `"false"`).
  - `inbox_hms_state_v2`: Main state serialization container for clinical records (patients, doctors, appointments, beds, etc.).
  - `inbox_hms_doctor_permissions`: Serialized custom module overrides for doctor role.

### 1.2 Multi-Layered Access Control Hierarchy
The HMS employs a 4-tier defense-in-depth security model:

```
[Tier 1: Navigation & Routing Guard] (Sidebar.tsx & App.tsx)
                  │
                  ▼
[Tier 2: Page & Module Gate] (canAccessModule() / isRoleAllowed() -> AccessDenied.tsx)
                  │
                  ▼
[Tier 3: View & Component/Button Guards] (canPerform(), canCreatePatientRecord(), hasPermission())
                  │
                  ▼
[Tier 4: State Mutation & Data Sandbox] (HMSContext Provider & patientIsolation.ts)
```

1. **Navigation Tier:** `Sidebar.tsx` evaluates `isRoleAllowed(item.id)` for each navigation item. Unauthorized modules are removed from DOM menus.
2. **Page/Routing Tier:** In `App.tsx`, `isRoleAllowed(activeModule)` is evaluated before mounting components. If unauthorized, the view renders `<AccessDenied requestedModule={activeModule} />` with zero sensitive data mounted.
3. **Action/Button Tier:** Modals, inline action buttons (e.g., "Add Patient", "Dispense from Pharmacy", "Delete Doctor"), and tabs verify role capabilities using `canPerform(currentUser, action, module)` or dedicated predicates (`canCreatePatientRecord`, `canDeletePatientRecord`).
4. **Context / Data Sandbox Tier:** In `HMSContext.tsx`, read operations automatically switch to `patientFiltered` data subsets if `isPatientUser` is active. Mutations enforce programmatic permission checks (`if (!canCreatePatientRecord(currentUser)) throw new Error(...)`).

### 1.3 Record Scoping Model
Access to individual entities is governed by four scoping principles:
- **`ALL`:** User can view all institutional records within their permitted modules (Super Admin, Hospital Admin, Receptionist, Accountant, Pharmacist).
- **`ASSIGNED`:** User can only access records specifically assigned to them, their department, or their ward (Doctor for consultations/patients; Nurse for ward beds/vitals).
- **`OWN`:** User can strictly and exclusively access records matching their personal identifier (Patient accessing records matching `patientId`).
- **`MINIMUM_CLAIM`:** Data access is restricted to the minimum necessary dataset required for administrative adjudication (Insurance Staff viewing policy, admission dates, and claim totals; clinical notes and diagnoses are minimized).

---

## 2. Final Roles & Deprecation Audit

### 2.1 The 9 Final Supported Roles
Defined in `FINAL_HMS_ROLES` (`src/utils/rbac.ts`) and `UserRole` (`src/types/hms.ts`):

| Role Identifier | UI Display Name | Category | Primary Focus & Domain | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `super_admin` | Super Admin | Administration | Root administrative, master configuration, user governance, audit compliance | `ALL` |
| `hospital_admin` | Hospital Admin | Administration | Full hospital operations: staffing, wards, doctors, billing, facility oversight | `ALL` |
| `doctor` | Doctor | Clinical | Outpatient care, inpatient visits, prescriptions, OT, diagnostic reviews | `ASSIGNED` |
| `nurse` | Nurse | Clinical | Inpatient ward care, bedside vitals charting, bed updates, patient intake | `ASSIGNED` |
| `receptionist` | Receptionist | Support | Front desk intake, scheduling, queue tokens, doctor lookup, basic billing | `ALL` |
| `pharmacist` | Pharmacist | Clinical / Support | Prescription fulfillment, medication inventory, batch/expiry alerts | `ALL` |
| `accountant` | Accountant | Financial | Billing settlements, payments, invoices, refunds, financial ledgers | `ALL` |
| `insurance_staff` | Insurance Staff | Financial | TPA claims adjudication, pre-auth, policy verification, settlement tracking | `MINIMUM_CLAIM` |
| `patient` | Patient | Portal | Self-service health records, appointments, personal prescriptions & bills | `OWN` |

### 2.2 Deprecated, Obsolete & Duplicate Roles Audit
- **`admin` (Deprecated):** Legacy alias replaced by `super_admin`. `AuthContext.tsx` contains an automated migration routine converting any stored `admin` role in `localStorage` to `super_admin`.
- **`ActiveUserRole` (Compatibility Alias):** Type alias pointing directly to `UserRole` (`export type ActiveUserRole = UserRole;`).
- **`doctor_admin` / `head_of_department` (Obsolete):** Not present in `FINAL_HMS_ROLES`. Custom doctor elevated privileges must be handled through granular matrices or Super Admin elevation, not pseudo-roles.
- **`hospital` & `documents` Module Keys (Decommissioned):** Legacy module keys explicitly blocked in `canAccessModule()` (`if (moduleId === 'hospital' || moduleId === 'documents') return false;`). Replaced by discrete `settings` and `records` modules.
- **Multiple Patient Accounts in RBAC Switcher (Resolved):** Previously, `P001` (Johnathan Doe) and `P002` (Jane Smith) were both in demo data. The RBAC Switcher now strictly isolates and displays ONLY Johnathan Doe (`P001`), excluding `P002` to prevent switcher bloat.

---

## 3. Complete Permission Matrix

The following matrix documents institutional permissions across all **33 modules** and all **9 roles**.  
**Legend:**
- **V:** View / Read
- **C:** Create / Add / Register
- **E:** Edit / Update
- **D:** Delete / Purge
- **A:** Approve / Verify / Dispense
- **X:** Cancel / Discharge / Block
- **Arc:** Archive / Deactivate
- **Exp:** Export / Print
- **Scope:** Record-level visibility boundary (`ALL`, `ASSIGNED`, `OWN`, `MIN_CLAIM`, `NONE`)

### 3.1 Global Permission Matrix Table

| Module | Super Admin | Hospital Admin | Doctor | Nurse | Receptionist | Pharmacist | Accountant | Insurance Staff | Patient |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Dashboard** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | V (ASSIGNED) | V (ASSIGNED) | V (ALL) | V (ALL) | V (ALL) | V (MIN_CLAIM) | V (OWN) |
| **2. Users** | V, C, E, D, Arc, Exp (ALL) | V, C, E, D, Arc, Exp (ALL) *[Note 1]* | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **3. Roles** | V, C, E, D, Arc, Exp (ALL) | V, C, E, D, Arc, Exp (ALL) *[Note 1]* | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **4. Permissions** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) *[Note 1]* | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **5. Patients** | V, C, E, D, Arc, Exp (ALL) | V, C, E, D, Arc, Exp (ALL) | NONE *[Note 2]* | V, C, E (ASSIGNED) | V, C, E (ALL) | NONE | NONE | V, E (MIN_CLAIM) *[Note 3]* | V, E (OWN) *[Note 4]* |
| **6. Doctors** | V, C, E, D, X, Exp (ALL) | V, C, E, D, X, Exp (ALL) | NONE | NONE | V (ALL) *[Note 5]* | NONE | NONE | NONE | NONE |
| **7. Appointments** | V, C, E, D, X, Exp (ALL) | V, C, E, D, X, Exp (ALL) | NONE *[Note 2]* | NONE | V, C, E, X (ALL) | NONE | NONE | NONE | V, C, E, X (OWN) |
| **8. OPD Queue** | V, C, E, D, X, Exp (ALL) | V, C, E, D, X, Exp (ALL) | NONE | NONE | V, C, E (ALL) | NONE | NONE | NONE | NONE |
| **9. IPD (Inpatient)** | V, C, E, D, X, Exp (ALL) | V, C, E, D, X, Exp (ALL) | V, C, E (ASSIGNED) | V, C, E (ASSIGNED) | V (ALL) | NONE | NONE | NONE | V (OWN) |
| **10. Emergency / Trauma** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V, C, E, A (ASSIGNED) | V, C, E (ASSIGNED) | V (ALL) | NONE | NONE | NONE | V (OWN) |
| **11. Beds & Rooms** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | V, E (ASSIGNED) | NONE | NONE | NONE | NONE | V (OWN) |
| **12. Nursing / Vitals** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | V, C, E (ASSIGNED) | NONE | NONE | NONE | NONE | V (OWN) |
| **13. Consultation** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | V, C, E, Exp (ASSIGNED) | NONE | NONE | NONE | NONE | NONE | V (OWN) |
| **14. Prescriptions (Rx)** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V, C, E, Exp (ASSIGNED) | V (ASSIGNED) | NONE | V, A (ALL) *[Note 6]* | NONE | NONE | V, Exp (OWN) |
| **15. Pharmacy** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V (ALL) *[Note 7]* | NONE | NONE | V, C, E, A, Exp (ALL) | NONE | NONE | NONE |
| **16. Inventory** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | NONE | NONE | V, C, E (ALL) | NONE | NONE | NONE |
| **17. Laboratory (LIS)** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V, C (ASSIGNED) | V (ASSIGNED) | NONE | NONE | NONE | NONE | V, Exp (OWN) |
| **18. Radiology (RIS)** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V, C (ASSIGNED) | V (ASSIGNED) | NONE | NONE | NONE | NONE | V, Exp (OWN) |
| **19. OT (Surgery)** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | V, C, E (ASSIGNED) | NONE | NONE | NONE | NONE | NONE | NONE |
| **20. Medical Records** | V, C, E, D, Arc, Exp (ALL) | V, C, E, D, Arc, Exp (ALL) | NONE | V, C (ASSIGNED) | NONE | V (MIN_CLAIM) | NONE | V (MIN_CLAIM) | V (OWN) |
| **21. Billing & Invoices** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | NONE | NONE | V, C (ALL) *[Note 8]* | NONE | V, C, E, A, Exp (ALL) | V, E (MIN_CLAIM) | V, Exp (OWN) |
| **22. Insurance / Claims** | V, C, E, D, A, Exp (ALL) | V, C, E, D, A, Exp (ALL) | NONE | NONE | NONE | NONE | V, E (ALL) | V, C, E, A, Exp (ALL) | V (OWN) |
| **23. Finance & Ledgers** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | NONE | NONE | NONE | V, C, E, Exp (ALL) | NONE | NONE |
| **24. Staff & HR** | V, C, E, D, Arc, Exp (ALL) | V, C, E, D, Arc, Exp (ALL) | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **25. Blood Bank** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | V, E (ASSIGNED) | NONE | NONE | NONE | NONE | NONE |
| **26. Ambulance Dispatch** | V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | NONE | NONE | V, C, E (ALL) | NONE | NONE | NONE | NONE |
| **27. Discharge Summaries**| V, C, E, D, Exp (ALL) | V, C, E, D, Exp (ALL) | V, C, E, Exp (ASSIGNED) | V (ASSIGNED) | NONE | NONE | NONE | NONE | V, Exp (OWN) |
| **28. Documents** | V, C, D, Exp (ALL) | V, C, D, Exp (ALL) | NONE | NONE | NONE | NONE | NONE | NONE | V, C, Exp (OWN) |
| **29. Reports & Analytics**| V, Exp (ALL) | V, Exp (ALL) | V, Exp (ASSIGNED) | V, Exp (ASSIGNED) | NONE | NONE | V, Exp (ALL) | V, Exp (MIN_CLAIM) | V, Exp (OWN) |
| **30. Audit Logs** | V, Exp (ALL) | V, Exp (ALL) | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **31. Hospital Settings** | V, E, Exp (ALL) | V, E, Exp (ALL) *[Note 1]* | NONE | NONE | NONE | NONE | NONE | NONE | NONE |
| **32. Doctor Availability**| V, C, E, D, X (ALL) | V, C, E, D, X (ALL) | V, E (OWN) *[Note 9]* | NONE | V (ALL) | NONE | NONE | NONE | V (ALL) |
| **33. Patient Portal** | V, E, Arc (ALL) | V, E, Arc (ALL) | NONE | NONE | NONE | NONE | NONE | NONE | V, C, E (OWN) |

#### Matrix Notes & Architectural Guardrails:
- **Note 1 (Hospital Admin vs Super Admin):** `canManageUsers` and `canManageRolesAndPermissions` in `src/utils/rbac.ts` currently grant both Super Admin and Hospital Admin full CRUD. In strict enterprise security, global Roles and Permissions definitions should remain Super Admin only (`NEEDS PROJECT DECISION`).
- **Note 2 (Doctor Patient/Appointment Restriction):** Per project rules, Doctors must NOT access the master Patients Directory or Appointments module. Clinical access to patient data occurs strictly inside `ConsultationModule`, `IPDModule`, and `EmergencyModule`.
- **Note 3 (Insurance Staff Patient Create Prohibited):** Insurance Staff can view patient demographic info relevant to policies, but `canCreatePatientRecord` strictly returns `false`.
- **Note 4 (Patient Demographic Self-Edit):** Patients can view their full master record, but can edit ONLY non-clinical contact fields (phone, address, emergency contact). Medical fields (blood group, allergies, chronic conditions) are immutable to patients.
- **Note 5 (Receptionist Doctor View):** Receptionists can VIEW doctor profiles, rooms, and availability schedules to book visits, but cannot add, edit, or delete doctors.
- **Note 6 (Pharmacist Prescription Modification Prohibited):** Pharmacists have View and Dispense permissions. They are strictly prohibited from altering doctor dosages, frequencies, or drug selections.
- **Note 7 (Doctor Pharmacy Catalog):** Doctors can browse the formulary/catalog to check medication stock and strength, but cannot modify pharmacy inventory or dispense drugs.
- **Note 8 (Receptionist Billing Access):** Receptionists can generate outpatient intake bills and appointment tokens, but cannot perform complex adjustments, write-offs, or refunds.
- **Note 9 (Doctor Availability Management):** Expected rule: Doctors manage own schedule and leave requests. Current implementation returns `false` for doctors in `canManageDoctorAvailability`. See Section 7.

---

## 4. Role Specifications: Current vs Expected

### 4.1 Super Admin (`super_admin`)
- **CURRENT IMPLEMENTATION:** Full root access across all 33 modules. Unrestricted capability across all actions (`VIEW`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`, `DISPENSE`, `BLOCK`, `CLAIM`, `ARCHIVE`, `EXPORT`). All permission gates return `true`.
- **EXPECTED IMPLEMENTATION:** Identical to current implementation. Root institutional oversight. Super Admin is the sole role authorized to alter system-wide RBAC structures, view master security audit trails, and restore system state.

### 4.2 Hospital Admin (`hospital_admin`)
- **CURRENT IMPLEMENTATION:** In `src/utils/rbac.ts`, `hasPermission()` and `canAccessModule()` treat `hospital_admin` identically to `super_admin` (`if (role === 'super_admin' || role === 'hospital_admin') return true`). Hospital Admin can edit roles and permissions in `SettingsModule.tsx`.
- **EXPECTED IMPLEMENTATION:** Hospital Admin controls operational hospital modules (staff schedules, doctor availability, patient admissions, billing disputes, inventory procurement, bed allocations). Global system RBAC (editing role permission matrices, system audit log tampering) should be restricted to Super Admin only.
- **STATUS:** `MISMATCH / NEEDS PROJECT DECISION` (Differentiate operational administration vs system-level RBAC).

### 4.3 Doctor (`doctor`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules in `ROLE_CONFIGS.doctor`: `dashboard`, `consultation`, `emergency`, `ipd`, `pharmacy`, `prescriptions`, `lab`, `laboratory`, `radiology`, `ot`, `reports`.
  - Restricted Modules: `patients`, `appointments`, `beds`, `nursing`, `billing`, `patient-portal`, `ambulance`, `staff`, `insurance`, `audit`, `settings`, `users`, `roles`, `permissions`.
  - `Sidebar.tsx` renders a specialized "Doctor Workstation" containing exactly the clinical modules.
- **EXPECTED IMPLEMENTATION:**
  - Doctor MUST access: Dashboard (View Only), Consultation (CRUD), Emergency / Trauma (CRUD), IPD (CRUD), Pharmacy (View Only catalog), Prescriptions (Create/Edit own), Laboratory (View results / Order), Radiology (View impressions / Order), OT (View / Schedule), Reports & Analytics (View).
  - Doctor MUST NOT access: Patients Directory, Appointments Manager, Beds & Rooms, Nursing / Vitals, Billing, Patient Portal Admin, Ambulance, Staff HR, Insurance, Audit, Settings.
- **STATUS:** `ALIGNED IN CONFIG`, with minor UI button-level omissions documented in Section 10.

### 4.4 Nurse (`nurse`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules: `dashboard`, `patients`, `ipd`, `nursing`, `beds`, `emergency`, `prescriptions`, `bloodbank`, `lab`, `radiology`, `records`, `reports`.
  - Patient Registration: `canCreatePatientRecord` explicitly permits `nurse` (`user.role === 'nurse'` returns `true`).
  - Prescription View: `prescriptions:view` is granted; `prescriptions:edit` and `dispense` are withheld.
- **EXPECTED IMPLEMENTATION:**
  - Clinical ward care, bed status changes, vital signs recording, triage intake, patient intake registration.
  - Must NOT prescribe medications or alter physician prescription records.
- **STATUS:** `ALIGNED`.

### 4.5 Receptionist (`receptionist`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules: `dashboard`, `patients`, `doctors`, `appointments`, `opd`, `billing`, `ambulance`, `doctor-availability`.
  - Patient Registration: `canCreatePatientRecord` returns `true`.
  - Doctor Directory: `doctors:view` and `doctor_availability:view` are granted.
- **EXPECTED IMPLEMENTATION:** Front-desk patient intake, appointment scheduling, OPD queue management, initial billing token creation, ambulance dispatch. Strictly prohibited from editing clinical notes, prescriptions, or laboratory results.
- **STATUS:** `ALIGNED IN PERMISSION CONFIG`, but `DoctorsModule.tsx` UI lacks button suppression for non-admin roles (receptionist sees Add/Edit buttons).

### 4.6 Pharmacist (`pharmacist`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules: `dashboard`, `pharmacy`, `prescriptions`, `inventory`, `records`.
  - Prescriptions: `prescriptions:view` only. `canEditPrescriptionRecord` returns `false`.
  - Dispensing: `canDispensePrescription` returns `true`.
- **EXPECTED IMPLEMENTATION:** Fulfillment of electronic prescriptions, stock deductions, batch/expiry alerts, inventory management. Strictly prohibited from editing medications or dosage prescribed by physicians.
- **STATUS:** `ALIGNED`.

### 4.7 Accountant (`accountant`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules: `dashboard`, `billing`, `finance`, `insurance`, `reports`.
  - Permissions: Full invoice settlement, ledger records, cash/card/UPI receipts.
- **EXPECTED IMPLEMENTATION:** Hospital billing, invoicing, payments, financial reports. Clinical access minimized to diagnostic billing items.
- **STATUS:** `ALIGNED`.

### 4.8 Insurance Staff (`insurance_staff`)
- **CURRENT IMPLEMENTATION:**
  - Allowed Modules: `dashboard`, `insurance`, `billing`, `reports`, `patients`.
  - Patient Create: `canCreatePatientRecord` explicitly returns `false`. `canPerform('insurance_staff', 'create', 'patients')` returns `false`.
  - Patient Edit: Limited to insurance policy fields.
- **EXPECTED IMPLEMENTATION:** TPA policy verification, claim creation, pre-authorizations, settlement audits. MUST NOT create patient records.
- **STATUS:** `ALIGNED`.

### 4.9 Patient (`patient`)
- **CURRENT IMPLEMENTATION:**
  - Identity: Linked via `currentUser.patientId` (e.g., `P001` Johnathan Doe).
  - Scope: `OWN` records only.
  - Routing: In `App.tsx`, selecting `#patients` triggers `<PersonalizedPatientView />`.
  - Master Records: `updatePatient` rejects patient role from changing core demographics.
- **EXPECTED IMPLEMENTATION:** Self-service portal: view personal consultations, appointments, prescriptions, bills, lab results, discharge summaries. Immutable patient ID. Cross-patient records strictly inaccessible.
- **STATUS:** `ALIGNED IN PORTAL`, but direct hash navigation to staff submodules requires hardening (Section 5 & 10).

---

## 5. Patient Ownership & Clinical Isolation Security

### 5.1 The Patient Isolation Invariant
**Rule:** An authenticated session with `role === 'patient'` and `patientId === 'P001'` must NEVER be capable of reading, querying, editing, or deleting data belonging to `P002`, `PAT-1002`, or any other patient.

### 5.2 Category-by-Category Isolation Audit

| Clinical Category | Filter Mechanism | Context Layer Sandbox | Direct URL Protection | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1. Profile / Demographics** | `p.id === patientId` in `PersonalizedPatientView` | `patientFiltered.patients` restricts context | Blocked via `requestedId !== currentPid` gate | **SECURE** |
| **2. Appointments** | `a.patientId === patientId` | `patientFiltered.appointments` restricts context | Invariant enforced at Context | **SECURE** |
| **3. Consultations** | `c.patientId === patientId` | Filtered via linked appointment patientId | Doctor notes scoped to own visits | **SECURE** |
| **4. Prescriptions (Rx)** | `rx.patientId === patientId` | `patientFiltered.prescriptions` restricts context | Blocked at Context layer | **SECURE** |
| **5. Laboratory Orders** | `l.patientId === patientId` | `patientFiltered.labOrders` restricts context | Blocked at Context layer | **SECURE** |
| **6. Radiology Orders** | `r.patientId === patientId` | `patientFiltered.radiologyOrders` restricts context| Blocked at Context layer | **SECURE** |
| **7. Inpatient (IPD)** | `adm.patientId === patientId` | `patientFiltered.admissions` restricts context | Blocked at Context layer | **SECURE** |
| **8. Emergency / Trauma** | `e.patientId === patientId` | `patientFiltered.emergencyCases` restricts context | Blocked at Context layer | **SECURE** |
| **9. Beds & Rooms** | `b.patientId === patientId` | `patientFiltered.beds` restricts context | Displays own bed assignment only | **SECURE** |
| **10. Billing & Invoices** | `inv.patientId === patientId` | `patientFiltered.invoices` restricts context | Blocked at Context layer | **SECURE** |
| **11. Insurance Claims** | `claim.patientId === patientId` | `patientFiltered.insuranceClaims` restricts context| Blocked at Context layer | **SECURE** |
| **12. Hospital Documents** | `doc.patientId === patientId` | `patientFiltered.documents` restricts context | Blocked at Context layer | **SECURE** |
| **13. Discharge Summaries**| `disc.patientId === patientId` | `patientFiltered.dischargeSummaries` restricts | Blocked at Context layer | **SECURE** |
| **14. Medical Reports** | Scoped to own order IDs | Inherited from Lab/Rad/Consultation | Blocked at Context layer | **SECURE** |

### 5.3 Direct URL, Query Parameter & Patient ID Manipulation Defense
1. **Immutable Session ID:** `getCurrentPatientId(currentUser)` derives `patientId` strictly from the authenticated JWT/session object (`currentUser.patientId`).
2. **URL Tampering Immunity:** If a patient attempts to access `?patientId=P002` or `#patients?id=P002`:
   - `PatientsModule.tsx` checks:
     ```typescript
     if (requestedId && currentPid && requestedId !== currentPid) {
       return <AccessDenied title="Access Denied" message="Unauthorized to view other patient records." />;
     }
     ```
3. **Data Layer Context Sandbox:** In `HMSContext.tsx`, `useHMS()` computes `patientFiltered`. Even if a component queries `appointments` without filtering, the array returned by `useHMS()` contains *only* `P001` records.

---

## 6. Doctor Entity & Lifecycle CRUD Specification

### 6.1 Doctor Model Full Field Lifecycle
To satisfy clinical directory and accreditation requirements, every doctor record must contain **all 21 standard fields** and survive the full lifecycle:
```
Add Form -> Validation -> Context Mutation -> localStorage -> Directory Listing -> Details Modal -> Edit Modal -> Persistence
```

### 6.2 The 21 Standard Doctor Fields

| # | Field Key | TypeScript Type | Description | Required | Form Validation |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `string` | Unique clinical identifier (e.g., `DOC-201`) | Yes | Auto-generated or custom `DOC-xxx` |
| 2 | `name` | `string` | Full legal practitioner name with title | Yes | Non-empty, min 3 chars |
| 3 | `title` | `string` | Clinical designation (e.g., "Consultant Specialist") | Yes | Non-empty |
| 4 | `specialization` | `string` | Primary medical specialty (e.g., "Cardiology") | Yes | Non-empty |
| 5 | `qualification` | `string` | Degrees/Fellowships (e.g., "MD, MBBS, FACC") | Yes | Non-empty |
| 6 | `department` | `string` | Assigned clinical department | Yes | Must match active Department |
| 7 | `experienceYears`| `number` | Post-specialization clinical experience in years | Yes | Positive integer >= 0 |
| 8 | `consultationFee`| `number` | Standard outpatient tariff in USD | Yes | Numeric >= 0 |
| 9 | `email` | `string` | Institutional email address | Yes | Valid email regex format |
| 10 | `phone` | `string` | Cabin or on-call telephone number | Yes | Min 7 digits |
| 11 | `roomNumber` | `string` | Assigned clinic consultation cabin/room | Yes | Room identifier |
| 12 | `isAvailable` | `boolean` | Live duty roster availability | Yes | Boolean toggle |
| 13 | `workingHours` | `string` | Duty shift timings (e.g., "09:00 AM - 05:00 PM") | Yes | String format |
| 14 | `scheduleDays` | `string[]` | Scheduled consultation weekdays | Yes | Array of day names |
| 15 | `opdTimings` | `string` | Designated outpatient consultation hours | Yes | Shift hours |
| 16 | `opdDays` | `string[]` | Specific OPD clinic consultation days | Yes | Array of day names |
| 17 | `avatar` | `string` | Profile photo URL or placeholder SVG | No | Valid image URL/asset path |
| 18 | `rating` | `number` | Aggregated patient review rating (0.0 - 5.0) | Yes | Floating point number |
| 19 | `totalConsultations`| `number`| Cumulative patient visits conducted | Yes | Integer >= 0 |
| 20 | `isBlocked` | `boolean` | Administrative hold pausing bookings | Yes | Boolean toggle |
| 21 | `blockReason` | `string` | Administrative justification for account hold | Conditional | Required if `isBlocked === true` |

### 6.3 Doctor Lifecycle Operations & Role Permissions

| Operation | Super Admin | Hospital Admin | Doctor | Receptionist | Patient | Context Method |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Add Doctor** | Allowed | Allowed | Denied | Denied | Denied | `addDoctor(doctorData)` |
| **View Doctor** | Full | Full | Self/Assigned | View Directory | View Availability | `doctors` array query |
| **Edit Doctor** | Allowed | Allowed | Self profile *[Note]* | Denied | Denied | `updateDoctor(id, updates)` |
| **Delete Doctor** | Allowed | Allowed | Denied | Denied | Denied | `deleteDoctor(id)` |
| **Block / Unblock** | Allowed | Allowed | Denied | Denied | Denied | `updateDoctor(id, { isBlocked })` |
| **Edit Permissions**| Allowed | Allowed *[Note]* | Denied | Denied | Denied | `saveDoctorPermissions(modules)` |

*[Note]*: Doctor self-profile editing and Hospital Admin RBAC permission edits are subject to project decision guidelines.

---

## 7. Doctor Availability & Scheduling RBAC

### 7.1 Multi-Constraint Slot Calculation Engine
Doctor availability is computed through a 7-factor engine implemented in `calculateDoctorSlots()` (`src/utils/rbac.ts`):
1. **Duty Status Check:** If `doctor.isAvailable === false`, availability is 0.
2. **Administrative Block Check:** If `doctor.isBlocked === true`, appointments are paused.
3. **Working Days Check:** Compares requested date day-of-week against `doctor.scheduleDays`.
4. **Leave / Holiday Check:** Verifies date against `DoctorLeave[]` schedule records.
5. **Operating Hours & Break Interval:** Generates slots starting at `startTime`, ending at `endTime`, automatically stripping slots overlapping `breakStartTime` to `breakEndTime`.
6. **Capacity Exhaustion Check:** Rejects scheduling if `existingAppointments.length >= schedule.appointmentCapacity`.
7. **Collision Detection:** Filters out slots already booked by another non-cancelled patient.

### 7.2 Doctor Availability Permission Matrix

| Action | Super Admin | Hospital Admin | Doctor | Receptionist | Patient | Other Roles |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **View Availability & Slots** | Allowed | Allowed | Allowed (Own) | Allowed (All) | Allowed (All) | Ward planning only |
| **Create Schedule / Slots** | Allowed | Allowed | Allowed (Own) *[Expected]* | Denied | Denied | Denied |
| **Edit Working Hours / Days** | Allowed | Allowed | Allowed (Own) *[Expected]* | Denied | Denied | Denied |
| **Apply / Record Leaves** | Allowed | Allowed | Allowed (Own) *[Expected]* | Denied | Denied | Denied |
| **Administrative Block / Hold**| Allowed | Allowed | Denied | Denied | Denied | Denied |
| **Override Capacity Limit** | Allowed | Allowed | Denied | Denied | Denied | Denied |

*Code Discrepancy Note:* In `src/utils/rbac.ts` lines 526-528, `canManageDoctorAvailability` currently returns `false` for `user.role === 'doctor'`. Expected rule: Doctors should manage own availability. See Discrepancy Ledger.

---

## 8. Sidebar Navigation, Routing & UI Access Control

### 8.1 Sidebar Navigation Dynamic Assembly
`Sidebar.tsx` dynamically groups and renders navigation links based on user role:

1. **Doctor Workstation (`role === 'doctor'`):**
   - Renders 11 clinical items: Dashboard, Consultation, Emergency / Trauma, IPD, Pharmacy, Prescriptions, Laboratory, Radiology, Blood Bank, OT, Reports & Analytics.
   - Note: Blood Bank is filtered out if not in `allowedModules`.
2. **Personal Health Portal (`role === 'patient'`):**
   - Renders personalized tabs: Dashboard, My Profile, My Appointments, My Consultations, My Prescriptions, My Laboratory, My Radiology, My IPD, My Emergency, My Bed Information, My Billing, My Insurance, My Reports.
3. **Staff Subsystems (`super_admin`, `hospital_admin`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`):**
   - Overview & Front Desk (Dashboard, Patients, Appointments, OPD Queue)
   - Clinical & Inpatient (Doctors, Consultation, Prescriptions, Nursing, Emergency, IPD, Beds, OT)
   - Diagnostics & Pharmacy (Laboratory, Radiology, Pharmacy)
   - Finance & Insurance (Billing, Insurance Claims)
   - Services & Operations (Blood Bank, Ambulance, Staff HR, Patient Portal, Audit Logs, Reports, Hospital Settings)

### 8.2 Routing & Route Guards
- Module routing is driven by URL hash (`#module-name`), query param (`?module=module-name`), or pathname (`/module-name`).
- In `App.tsx`:
  ```typescript
  {!isRoleAllowed(activeModule) ? (
    <AccessDenied
      requestedModule={activeModule}
      onNavigateHome={() => setActiveModule(role === 'patient' ? 'patients' : 'dashboard')}
      onOpenRoleSwitcher={() => setIsRoleModalOpen(true)}
    />
  ) : (
    /* Render Permitted Module */
  )}
  ```
- **Page Guards:** If a user manually changes the URL hash to `#settings` while logged in as a Doctor, `isRoleAllowed('settings')` returns `false`, immediately unmounting the component and rendering `<AccessDenied />`.

---

## 9. Comprehensive Security & Vulnerability Audit

### 9.1 Vulnerability Matrix & Findings

| # | Vulnerability Class | Location | Description | Severity | Risk Impact |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-01** | UI-Only Button Suppression | `DoctorsModule.tsx` | "Add Doctor" and "Edit" buttons lack `canPerform('doctors', 'create')` checks. Receptionist can see add/edit buttons if module is opened. | **HIGH** | Unauthorized staff could trigger mutation modals. |
| **SEC-02** | Context Mutation Missing Gate | `HMSContext.tsx` (`deleteDoctor`) | `deleteDoctor` does not verify `currentUser.role`. Unlike `deletePatient`, anyone calling `deleteDoctor` can delete records. | **HIGH** | Malicious script or component could invoke delete. |
| **SEC-03** | Stale Permissions Persistence | `localStorage` (`inbox_hms_doctor_permissions`) | Custom doctor permissions in `localStorage` override codebase rules on reload without validation. | **MEDIUM** | Role privilege escalation via client-side storage edit. |
| **SEC-04** | Dual Permission Structure | `ROLE_CONFIGS` vs `ROLE_PERMISSIONS` | Two parallel permission definitions exist in `AuthContext.tsx` and `rbac.ts`. Risk of configuration drift. | **MEDIUM** | Inconsistent permission evaluations across components. |
| **SEC-05** | Doctor Availability Block for Doctors | `src/utils/rbac.ts` | `canManageDoctorAvailability` denies doctor role from managing own schedule, conflicting with design specs. | **LOW** | Doctors cannot set own leave or clinic hours. |
| **SEC-06** | Patient Direct Hash Route Bleed | `App.tsx` & Submodules | When a patient navigates directly to `#appointments` (not via portal), `AppointmentsModule` renders. `HMSContext` sandbox prevents data leakage, but staff layout is displayed. | **MEDIUM** | Inconsistent UX; patient sees staff appointment interface. |

---

## 10. Discrepancy Ledger: Current vs Expected Mismatches

| ID | Role | Module | Current Permission | Expected Permission | Problem | Root Cause | File | Component / Function | Required Change | Priority | Test Case |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **DISC-01** | `receptionist` | `doctors` | Can view Add/Edit modals | View Only | Receptionist sees "Add Doctor" and "Edit" action buttons | Missing permission guard in component | `src/components/modules/DoctorsModule.tsx` | `DoctorsModule` (render) | Wrap Add/Edit buttons in `canPerform(currentUser, 'create', 'doctors')` | **P1 (High)** | Log in as Receptionist -> Visit Doctors -> Confirm Add/Edit buttons are absent. |
| **DISC-02** | `doctor` | `doctor_availability` | Denied (`false`) | Edit Own Schedule | Doctor cannot configure clinic break times or leave | Hardcoded `if (role === 'doctor') return false` | `src/utils/rbac.ts` | `canManageDoctorAvailability` | Allow doctors to edit availability when `targetDoctorId === user.doctorId` | **P2 (Med)** | Log in as Doctor -> Navigate to schedule -> Update slot duration -> Verify success. |
| **DISC-03** | Any Role | `doctors` (Delete) | Unchecked | Super Admin & Hosp Admin only | `deleteDoctor` in `HMSContext.tsx` lacks role check | Omission of role validation guard | `src/context/HMSContext.tsx` | `deleteDoctor` | Add `if (currentUser.role !== 'super_admin' && currentUser.role !== 'hospital_admin') return;` | **P1 (High)** | Call `deleteDoctor` as Nurse -> Verify operation is blocked with console warning. |
| **DISC-04** | `hospital_admin` | `roles` / `permissions` | Full Access (`true`) | Operational only (`NEEDS PROJECT DECISION`) | Hospital Admin can modify global role definitions | `canManageRolesAndPermissions` permits `hospital_admin` | `src/utils/rbac.ts` | `canManageRolesAndPermissions` | Restrict RBAC schema editing to `super_admin` only | **P2 (Med)** | Log in as Hospital Admin -> Check Roles tab -> Confirm read-only view of role permissions. |
| **DISC-05** | `patient` | `appointments` | Renders staff module | Redirect to `PersonalizedPatientView` | Navigating to `#appointments` renders staff management table | `App.tsx` routes directly to `AppointmentsModule` | `src/App.tsx` | `App.tsx` routing switch | Redirect patient to `patient-portal` or render `PersonalizedPatientView` | **P2 (Med)** | Log in as Patient -> Type `#appointments` in URL -> Verify user remains in personalized portal view. |

---

## 11. Final Phased Implementation Plan

### Phase 1: RBAC Foundation & Type Unification
- Unify `ROLE_PERMISSIONS` and `ROLE_CONFIGS` into a single canonical source of truth in `src/utils/rbac.ts`.
- Ensure all module identifiers match the 33 approved modules across all configurations.

### Phase 2: Security Hardening & Context Mutation Guards
- Add strict role validations to all mutative methods in `HMSContext.tsx`:
  - `addDoctor`, `updateDoctor`, `deleteDoctor` -> Guard with `super_admin` / `hospital_admin`.
  - `dispensePrescription` -> Guard with `canDispensePrescription()`.
  - `addVital` -> Guard with `nurse` / `doctor` / `super_admin`.
- Ensure immutable patient ID enforcement across all record creation flows.

### Phase 3: Role Permissions & Doctor Availability Alignment
- Update `canManageDoctorAvailability` in `src/utils/rbac.ts` to allow doctors to manage their own schedule and leaves (`targetDoctorId === currentUser.doctorId`).
- Clarify Hospital Admin operational scope vs Super Admin root governance.

### Phase 4: Sidebar Navigation & Route Redirection
- Update `App.tsx` to automatically route patient role to `PersonalizedPatientView` for any patient-linked submodule route (`#appointments`, `#prescriptions`, `#lab`, etc.).
- Ensure `Sidebar.tsx` strictly mirrors permitted modules without orphaned items.

### Phase 5: Component & Button-Level CRUD Guards
- Audit and wrap all action buttons (`Add Doctor`, `Edit Doctor`, `Delete Doctor`, `Register Patient`, `Dispense`) in `canPerform()` checks.
- Prevent non-permitted roles from opening action modals.

### Phase 6: Workflow & Data Isolation Validation
- Verify cross-patient data isolation across all 14 clinical categories.
- Ensure Doctor Workstation displays assigned patients without access to master patient registry.

### Phase 7: Automated Testing & Acceptance Verification
- Execute test cases defined in Section 12.
- Verify zero regression in TypeScript compilation and linter validation.

---

## 12. Final Acceptance Checklist & Role-by-Role Test Suite

### 12.1 Security Invariants Verification
- [ ] **Invariant 1 (Super Admin Authority):** Super Admin has unrestricted access to all 33 modules and can edit settings, roles, users, and audit logs.
- [ ] **Invariant 2 (Hospital Admin Operations):** Hospital Admin has full operational oversight across patients, doctors, beds, and billing.
- [ ] **Invariant 3 (Doctor Workstation Boundary):** Doctor has access ONLY to Dashboard, Consultation, Emergency, IPD, Pharmacy, Prescriptions, Lab, Radiology, OT, Reports. Prohibited from Patients Directory, Appointments, Beds, Nursing, Billing, Settings.
- [ ] **Invariant 4 (Nurse Patient Intake):** Nurse can create/add patient records (`canCreatePatientRecord === true`).
- [ ] **Invariant 5 (Insurance Staff Patient Create Prohibition):** Insurance Staff CANNOT create patient records (`canCreatePatientRecord === false`).
- [ ] **Invariant 6 (Pharmacist Prescription Immunity):** Pharmacist can view and dispense prescriptions, but cannot modify clinical prescriptions.
- [ ] **Invariant 7 (Patient Sandbox):** Patient `P001` (Johnathan Doe) can view ONLY records where `patientId === 'P001'`. Access to `P002` data is completely blocked.
- [ ] **Invariant 8 (Doctor CRUD 21 Fields):** Adding, editing, and viewing a doctor persists all 21 fields across Context and LocalStorage.

### 12.2 Role-by-Role Acceptance Test Suite

#### Test Suite 1: Super Admin (`admin@demo.com`)
1. Log in as Super Admin (`admin@demo.com` / `demo123`).
2. Verify all sidebar sections are visible (Overview, Clinical, Diagnostics, Finance, Operations).
3. Navigate to `#settings` -> Verify "Roles / Role Management", "Hospital Profile", and "Database & Recovery" tabs are accessible.
4. Navigate to `#audit` -> Verify audit log ledger is populated and printable.
5. Create, edit, and deactivate a Doctor record -> Verify all 21 fields persist.

#### Test Suite 2: Hospital Admin (`hospadmin@demo.com`)
1. Log in as Hospital Admin (`hospadmin@demo.com` / `demo123`).
2. Verify operational modules (Patients, Doctors, IPD, Beds, Billing, Staff) are accessible.
3. Verify ability to admit a patient to a bed and manage bed maintenance status.
4. Verify doctor availability toggle works.

#### Test Suite 3: Doctor (`doctor@demo.com`)
1. Log in as Doctor (`doctor@demo.com` / `demo123`).
2. Verify sidebar contains ONLY "Doctor Workstation" with 11 permitted items.
3. Verify Patients Directory, Appointments, Beds, Nursing, Billing, Staff, Settings are ABSENT from sidebar.
4. Manually navigate to `#patients` in URL -> Verify `<AccessDenied />` is rendered.
5. Manually navigate to `#billing` in URL -> Verify `<AccessDenied />` is rendered.
6. Open Consultation -> Create e-prescription -> Verify Rx appears in Prescriptions ledger.

#### Test Suite 4: Nurse (`nurse@demo.com`)
1. Log in as Nurse (`nurse@demo.com` / `demo123`).
2. Verify sidebar contains Patients, IPD, Nursing & Vitals, Beds & Rooms, Emergency, Prescriptions.
3. Open Patients Directory -> Verify "Register Patient" button IS visible and functional.
4. Register new patient -> Verify patient is created and assigned ID.
5. Open Prescriptions -> Verify "Dispense" button is NOT accessible.
6. Open Nursing -> Record bedside vitals for inpatient -> Verify vitals graph updates.

#### Test Suite 5: Receptionist (`reception@demo.com`)
1. Log in as Receptionist (`reception@demo.com` / `demo123`).
2. Verify Patients, Doctors, Appointments, OPD, Billing, Ambulance are accessible.
3. Open Patients Directory -> Verify "Register Patient" button IS visible and functional.
4. Open Doctors -> Verify doctor profiles and availability are visible for booking.
5. Verify "Add Doctor" and "Delete Doctor" buttons are NOT present or executable.
6. Book appointment for patient -> Verify slot booking validations pass.

#### Test Suite 6: Pharmacist (`pharmacy@demo.com`)
1. Log in as Pharmacist (`pharmacy@demo.com` / `demo123`).
2. Verify sidebar contains Pharmacy Dispensary, Prescriptions, Inventory.
3. Open Prescriptions -> Verify prescriptions are listed with status.
4. Click "Dispense from Pharmacy" on active prescription -> Verify medication stock auto-deducts.
5. Verify clinical diagnosis and medication lines CANNOT be edited by pharmacist.

#### Test Suite 7: Accountant (`accountant@demo.com`)
1. Log in as Accountant (`accountant@demo.com` / `demo123`).
2. Verify sidebar contains Billing & Invoices, Finance & Ledgers, Reports.
3. Open Billing -> Record invoice payment (Cash / Card / UPI) -> Verify receipt generation.
4. Attempt to navigate to `#consultation` or `#prescriptions` -> Verify `<AccessDenied />` is rendered.

#### Test Suite 8: Insurance Staff (`insurance@demo.com`)
1. Log in as Insurance Staff (`insurance@demo.com` / `demo123`).
2. Verify sidebar contains Insurance Claims, Billing, Reports, Patients.
3. Open Patients Directory -> Verify "Register Patient" button is ABSENT.
4. Attempt programmatic patient creation -> Verify `canCreatePatientRecord` returns `false`.
5. Open Insurance Claims -> Review submitted claim -> Approve claim with adjudication remarks.

#### Test Suite 9: Patient (`patient@demo.com`)
1. Log in as Patient (`patient@demo.com` / `demo123`).
2. Verify user is recognized as `P001` (Johnathan Doe).
3. Verify sidebar contains "Personal Health Portal" items only.
4. Open "My Profile" -> Verify personal details match Johnathan Doe.
5. Check Appointments, Prescriptions, Lab Reports, Billing -> Verify ZERO records belonging to `P002` or other patients appear.
6. Attempt to edit medical history or allergies -> Verify non-editable.
7. Update phone number and address -> Verify personal contact details update successfully.
8. Switch role via RBAC Switcher -> Verify only ONE Patient option (`P001` Johnathan Doe) exists in switcher.
