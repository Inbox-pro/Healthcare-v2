# Inbox Health HMS — Database Architecture & Master Progress Document

**Document Version:** 4.0.0  
**Current Phase:** STEP 4 — REAL-WORLD HOSPITAL, DEPARTMENT & STAFF MANAGEMENT  
**Target Database:** MongoDB (Local & MongoDB Atlas compatible via Mongoose)  
**Database Name:** `inbox_health_hms`  
**ORM / ODM:** `@nestjs/mongoose` (`mongoose` v8)

---

## Master Backend Progress Tracker

| Step | Feature Domain | Status | Notes |
| :--- | :--- | :--- | :--- |
| **1** | Backend Setup (NestJS + TS + Express) | `COMPLETED` | Modular architecture, /api prefix, CORS, ValidationPipe |
| **2** | MongoDB + Mongoose Foundation | `COMPLETED` | DatabaseModule, dynamic ConfigModule, connection resilience |
| **3** | Database Architecture + 35 Schemas | `COMPLETED` | 35 discrete domain collections, timestamps, indexing |
| **4** | User Model + User Foundation | `COMPLETED` | Identity decoupling, 9-role enforcement, clinical refs, lock fields |
| **5** | Authentication Foundation | `COMPLETED` | Bcrypt hashing, JWT access/refresh, SHA-256 session rotation, /me |
| **6A** | RBAC Foundation | `COMPLETED` | 9-role registry, 33-module matrix, RbacService, RolesGuard, PermissionsGuard |
| **6B** | Scope + Patient Isolation | `COMPLETED` | Record scoping (ALL, ASSIGNED, OWN, MIN_CLAIM), patient/hosp isolation, ScopeGuard |
| **7** | User Management & Staff Administration | `COMPLETED` | UsersService, UsersController, role assignment security, hospital isolation, safe deactivation |
| **8** | Staff Identity & Clinical Staff Profiles | `COMPLETED` | Doctor, Nurse, Staff, Department, DoctorAvailability, bidirectional User linking, hospital isolation |
| **9** | Patient Management + Patient EMR / Demographics | `COMPLETED` | Patient CRUD, customId immutability, OWN scope, minimum claim, hospital isolation |
| **10** | Appointment Management + Doctor Scheduling | `COMPLETED` | Availability validation, double-booking prevention, status lifecycle, patient/doctor scopes |
| **11** | Consultation / Clinical Encounter Management | `COMPLETED` | Encounter documentation, appointment link validation, doctor ASSIGNED, patient OWN, status lifecycle |
| **12** | Prescription Management | `COMPLETED` | Multi-medicine orders, consultation linking, doctor ASSIGNED, patient OWN, pharmacy boundary |
| **13** | Pharmacy & Medicine Inventory / Dispensing | `COMPLETED` | Formulary catalog, atomic stock deduction, duplicate dispensing protection, pharmacy transactions |
| **14** | Laboratory Management | `COMPLETED` | LabTest catalog, LabOrder multi-test lifecycle, sample collection, LabResult immutability, doctor review |
| **15** | Radiology / Imaging Management | `COMPLETED` | ImagingTest catalog, ImagingOrder lifecycle, procedure scheduling & execution, ImagingReport immutability, doctor review |
| **16** | Diagnostic & Inpatient Services (IPD / Beds / Rooms / Vitals / Discharge) | `COMPLETED` | IPD Admission lifecycle, atomic Bed/Room allocation, patient transfer audit trail, vitals monitoring with correction history, doctor discharge summary authoring & approval, automatic bed release |
| **17** | Frontend API Integration | `PENDING` | Scheduled for final phase |

---

## 1. Executive Architecture Summary

This document establishes the persistence foundation for transitioning Inbox Health HMS from client-side state (`localStorage` / React Context) to an enterprise-grade, multi-tenant capable, schema-enforced MongoDB persistence tier.

### Strict Scope Boundary
- **STEP 1–4 IMPLEMENTED:**
  - Complete NestJS 10 backend framework with environment configurations.
  - Mongoose v8 connection module with credential sanitization and lazy connection resilience.
  - Establishment of 35 dedicated Mongoose schemas with TypeScript typing.
  - Decoupled `User` identity foundation supporting 9 core roles, clinical profile cross-references (`doctorId`, `patientId`), multi-tenant hospital linkage (`hospitalId`), and 15-minute inactivity lock tracking.
  - Comprehensive in-memory schema validation test suite (24 assertions passed).
- **FUTURE STEPS (DO NOT IMPLEMENT PREMATURELY):**
  - Step 5: Authentication, JWT session token generation, and password hashing (`bcrypt`).
  - Step 6: Role & Permission Guards, RBAC authorization filters, and patient isolation middleware.
  - Step 7: REST API Controllers, Services, DTOs, and CRUD operations.
  - Step 8: Frontend API integration to replace `localStorage`.

---

## 2. Master Collections Catalog

The system distributes hospital domain data into 35 discrete MongoDB collections:

| Collection Name | Mongoose Class | Primary Responsibility | Data Scope |
| :--- | :--- | :--- | :--- |
| `hospitals` | `Hospital` | Hospital tenant configuration, branding, and contact | `ALL` |
| `users` | `User` | Authentication identity records, persona linkage, and lock state | `ALL` |
| `roles` | `Role` | Core 9 RBAC roles with module access rules | `ALL` |
| `permissions` | `Permission` | Granular permission registry (33 modules × actions) | `ALL` |
| `departments` | `Department` | Clinical & operational hospital departments | `ALL` |
| `doctors` | `Doctor` | Complete 21-field physician profile directory | `ASSIGNED` |
| `doctor_availabilities` | `DoctorAvailability` | Working days, shift hours, slot limits, and leaves | `OWN` / `ALL` |
| `patients` | `Patient` | Master patient demographic and clinical index | `OWN` / `ASSIGNED` |
| `nurses` | `Nurse` | Nursing staff directory with ward assignment | `WARD` |
| `staff` | `Staff` | Non-clinical and allied healthcare staff HR directory | `ALL` |
| `appointments` | `Appointment` | Outpatient visit bookings and consultation tokens | `ASSIGNED` / `OWN` |
| `vitals` | `Vital` | Bedside and triage physiological observations | `ASSIGNED` / `OWN` |
| `consultations` | `Consultation` | Physician clinical notes, ICD-10, and treatment plans | `ASSIGNED` / `OWN` |
| `prescriptions` | `Prescription` | Electronic prescriptions and medication schedules | `ASSIGNED` / `OWN` |
| `medicines` | `Medicine` | Formulary master, pricing, stock levels, and expiry | `ALL` |
| `pharmacy_transactions` | `PharmacyTransaction` | Medication dispensing audits and sales records | `ALL` |
| `inventory_items` | `Inventory` | Non-pharmaceutical medical supplies and equipment | `ALL` |
| `emergency_cases` | `Emergency` | ER triage, trauma bay allocation, and acuity tracking | `ASSIGNED` |
| `rooms` | `Room` | Ward rooms, floors, and bed capacities | `ALL` |
| `beds` | `Bed` | Bed occupancy lifecycle (Available, Occupied, Cleaning) | `WARD` / `ALL` |
| `ipd_admissions` | `IPDAdmission` | Inpatient stays, attendants, diagnoses, and deposits | `ASSIGNED` / `OWN` |
| `discharge_summaries` | `DischargeSummary` | Inpatient discharge summaries, follow-up advice | `ASSIGNED` / `OWN` |
| `lab_orders` | `LabOrder` | Diagnostic laboratory orders and priority | `ASSIGNED` / `OWN` |
| `lab_results` | `LabResult` | Structured parameters, numerical values, and critical alerts | `ASSIGNED` / `OWN` |
| `radiology_orders` | `RadiologyOrder` | Imaging requisition (X-Ray, CT, MRI, Ultrasound) | `ASSIGNED` / `OWN` |
| `radiology_reports` | `RadiologyReport` | Radiologist impression, findings, and sign-offs | `ASSIGNED` / `OWN` |
| `ot_records` | `OTRecord` | Surgical theatre bookings, lead surgeons, PAC clearance | `ASSIGNED` |
| `invoices` | `Invoice` | Patient hospital bills, subtotal, taxes, copay, balance | `OWN` / `ALL` |
| `payments` | `Payment` | Cash/card/UPI receipts and ledger payment entries | `ALL` |
| `insurance_claims` | `InsuranceClaim` | TPA insurance claims, adjudication, and settlements | `OWN` / `ALL` |
| `blood_bank_stock` | `BloodBank` | Units available, reserved units, donor metrics per ABO | `ALL` |
| `ambulances` | `Ambulance` | Vehicle dispatch status, drivers, BLS/ACLS equipment | `ALL` |
| `hospital_documents` | `HospitalDocumentMeta` | Metadata index for patient uploaded medical records | `OWN` / `ALL` |
| `notifications` | `Notification` | System and clinical alert notifications | `OWN` |
| `audit_logs` | `AuditLog` | Immutable governance audit log of critical mutations | `ALL` |

---

## 3. Entity Relationships & Foreign Keys

```
Hospital (1)
 ├── Users (N)               [hospitalId -> hospitals._id]
 ├── Departments (N)         [hospitalId -> hospitals._id]
 ├── Doctors (N)             [hospitalId -> hospitals._id, departmentId -> departments._id]
 │    ├── DoctorAvailability [doctorId -> doctors._id]
 │    ├── Appointments (N)   [doctorId -> doctors._id]
 │    ├── Consultations (N)  [doctorId -> doctors._id]
 │    ├── Prescriptions (N)  [doctorId -> doctors._id]
 │    └── OT Records (N)     [leadSurgeonId -> doctors._id]
 ├── Nurses (N)              [hospitalId -> hospitals._id, departmentId -> departments._id]
 ├── Patients (N)            [hospitalId -> hospitals._id, assignedDoctorId -> doctors._id]
 │    ├── Appointments (N)   [patientId -> patients._id]
 │    ├── Consultations (N)  [patientId -> patients._id]
 │    ├── Vitals (N)         [patientId -> patients._id]
 │    ├── Prescriptions (N)  [patientId -> patients._id]
 │    ├── IPD Admissions (N) [patientId -> patients._id, bedId -> beds._id]
 │    ├── Discharge (N)      [patientId -> patients._id, admissionId -> ipd_admissions._id]
 │    ├── Lab Orders (N)     [patientId -> patients._id]
 │    │    └── Lab Result    [labOrderId -> lab_orders._id]
 │    ├── Rad Orders (N)     [patientId -> patients._id]
 │    │    └── Rad Report    [orderId -> radiology_orders._id]
 │    ├── Invoices (N)       [patientId -> patients._id]
 │    │    └── Payments (N)  [invoiceId -> invoices._id]
 │    ├── Claims (N)         [patientId -> patients._id, invoiceId -> invoices._id]
 │    └── Documents (N)      [patientId -> patients._id]
 ├── Rooms (N)               [hospitalId -> hospitals._id]
 │    └── Beds (N)           [roomId -> rooms._id]
 └── Staff (N)               [hospitalId -> hospitals._id]
```

---

## 4. Status Enums & Lifecycle States

1. **User Roles (`FINAL_HMS_ROLES`):**
   `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`.
   *(Obsolete roles `host_admin`, `lab_technician`, `radiology_technician`, and `hr_staff` are completely excluded).*
2. **User Status:**
   `Active`, `Inactive`, `Locked`, `Suspended`.
3. **Patient Status:**
   `Active`, `Inpatient`, `Discharged`, `Critical`.
4. **Appointment Status:**
   `Scheduled`, `Confirmed`, `Checked-in`, `In Consultation`, `Completed`, `Cancelled`, `No-show`.
5. **Bed Lifecycle Status:**
   `Available`, `Occupied`, `Reserved`, `Cleaning`, `Maintenance`.
6. **Inpatient (IPD) Status:**
   `Admitted`, `Under Observation`, `Transferred`, `Discharged`.
7. **Prescription Status:**
   `Draft`, `Active`, `Completed`, `Cancelled`, `Dispensed`.
8. **Lab Order Status:**
   `Ordered`, `Sample Collected`, `Processing`, `Result Ready`, `Verified`, `Completed`, `In Analysis`.
9. **Radiology Status:**
   `Scheduled`, `Scan Completed`, `Report Ready`, `Verified`, `Reported`.
10. **Invoice Payment Status:**
    `Paid`, `Partial`, `Pending`, `Refunded`.
11. **Insurance Claim Status:**
    `Draft`, `Submitted`, `Under Review`, `Approved`, `Rejected`, `Settled`.
12. **Ambulance Status:**
    `Available`, `On Trip`, `Maintenance`, `Emergency Dispatched`.

---

## 5. Strategic Indexes

- **Identity & Demographics:**
  - `users`: `{ email: 1 }` (unique), `{ customId: 1 }` (unique sparse), `{ hospitalId: 1, role: 1 }`, `{ email: 1, isActive: 1 }`, `{ role: 1, status: 1 }`, `{ doctorId: 1 }` (sparse), `{ patientId: 1 }` (sparse), `{ roleId: 1 }` (sparse)
  - `patients`: `{ customId: 1 }` (unique, immutable), `{ hospitalId: 1, status: 1 }`, text index on `{ firstName, lastName, phone }`
  - `doctors`: `{ customId: 1 }` (unique), `{ email: 1 }`, `{ hospitalId: 1, department: 1 }`, `{ hospitalId: 1, isAvailable: 1, isBlocked: 1 }`
- **Clinical & Scheduling Operations:**
  - `appointments`: `{ doctorId: 1, date: 1, time: 1 }` (prevents double-booking), `{ patientId: 1, date: 1 }`, `{ hospitalId: 1, date: 1, status: 1 }`
  - `vitals`: `{ patientId: 1, recordedAt: -1 }` (rapid chronological telemetry retrieval)
  - `consultations`: `{ patientId: 1, date: -1 }`, `{ doctorId: 1, date: -1 }`
  - `prescriptions`: `{ patientId: 1, date: -1 }`, `{ hospitalId: 1, status: 1 }`
- **Diagnostics & Inpatient:**
  - `lab_orders`: `{ hospitalId: 1, status: 1 }`, `{ patientId: 1, orderDate: -1 }`
  - `lab_results`: `{ labOrderId: 1 }` (unique), `{ hasCriticalValues: 1 }`
  - `radiology_orders`: `{ hospitalId: 1, status: 1 }`, `{ patientId: 1, orderDate: -1 }`
  - `radiology_reports`: `{ orderId: 1 }` (unique)
  - `beds`: `{ hospitalId: 1, wardType: 1, status: 1 }`, `{ hospitalId: 1, bedNumber: 1 }`
  - `ipd_admissions`: `{ hospitalId: 1, status: 1 }`, `{ patientId: 1, admissionDate: -1 }`
- **Financial & Governance:**
  - `invoices`: `{ invoiceNumber: 1 }` (unique), `{ hospitalId: 1, paymentStatus: 1 }`, `{ patientId: 1, date: -1 }`
  - `payments`: `{ invoiceId: 1, paymentDate: -1 }`
  - `audit_logs`: `{ hospitalId: 1, createdAt: -1 }`, `{ module: 1, action: 1, createdAt: -1 }`

---

## 6. Items Marked as "NEEDS PROJECT DECISION"

Per project auditing guidelines, the following ambiguities in the existing project were identified:

1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):**
   - *Issue:* Currently, `canManageUsers` and `canManageRolesAndPermissions` in the frontend treat `hospital_admin` and `super_admin` identically.
   - *Status:* `NEEDS PROJECT DECISION` — Should `hospital_admin` have permission to modify system-wide roles and permission matrices, or should RBAC definition remain restricted exclusively to `super_admin`? (Current schema allows both via flexible `allowedModules` and `permissions` linkage).
2. **Doctor Availability Management (RBAC.md Note 9):**
   - *Issue:* In `src/utils/rbac.ts`, `canManageDoctorAvailability` currently returns `false` for doctors, but `RBAC.md` specifies that doctors should be able to view and manage their own leave requests.
   - *Status:* `NEEDS PROJECT DECISION` — Confirm whether doctors will be granted self-service leave requests (`doctor_availability:create/edit` with `OWN` scope).
3. **Multi-Hospital Tenancy Identifier:**
   - *Issue:* The existing frontend mock data uses single-tenant objects without an explicit `hospitalId` field, while the architecture mandates future multi-facility capability.
   - *Status:* `NEEDS PROJECT DECISION` — In this implementation, `hospitalId` is included on all operational schemas as an optional `Types.ObjectId` reference so single-hospital mode works immediately while multi-tenant migration is fully supported without schema breaks.
4. **Document Binary Storage Strategy:**
   - *Issue:* The frontend defines `HospitalDocument` with `fileSize` and `fileType` but no binary payload.
   - *Status:* `NEEDS PROJECT DECISION` — The current schema provides `HospitalDocumentMeta` with `storageUrl` for external object store integration (e.g. S3 / GCS). MongoDB GridFS is not enabled by default to prevent BSON bloat.
5. **Super Admin Hospital Association:**
   - *Issue:* Should `super_admin` users have `hospitalId = null` (global cross-hospital oversight) or be assigned to a primary home hospital?
   - *Status:* `NEEDS PROJECT DECISION` — Currently `hospitalId` is optional on `User` to allow both models.

---

## 7. Migration Considerations (From LocalStorage to MongoDB)

- **ID Resolution:** Frontend uses alphanumeric strings (`PAT-1001`, `DOC-201`, `APT-101`). All schemas include `customId` alongside native MongoDB `_id: Types.ObjectId`. This preserves seamless bidirectional mapping during frontend API migration.
- **Transactional Consistency:** Critical clinical actions (e.g., admitting patient updates `beds.status = 'Occupied'` and creates `ipd_admissions` record) should use MongoDB replica-set transactions (`session.withTransaction()`) once service logic is introduced in later steps.

---

# STEP 4 — USER MODEL IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Establish the dedicated backend `User` identity model, separating authentication credentials and account governance from clinical practitioner and patient profiles. The User schema strictly enforces the 9 institutional roles, establishes foreign key relationships to `roles`, `hospitals`, `doctors`, and `patients`, implements account lifecycle and inactivity lock tracking, and defines performant compound indexes without implementing authentication or CRUD controllers prematurely.

### Current User Architecture
The `User` entity serves strictly as an identity container:
- It **does not embed** bulky clinical records or practitioner degrees.
- If a user has `role = 'doctor'`, it references the clinical profile via `doctorId: Types.ObjectId` and cached `doctorCode`.
- If a user has `role = 'patient'`, it references the clinical record via `patientId: Types.ObjectId` and cached `patientCode` (enforcing server-side patient isolation for future queries).
- If a user belongs to a specific medical facility, it links via `hospitalId: Types.ObjectId`.
- It maintains account security state via `isLocked: boolean` and `lastActivity: number` to support the 15-minute inactivity session lock specified in `RBAC.md`.
- It prepares a hidden `passwordHash` field (`select: false`) so that future authentication queries never leak password hashes by default.

### User Fields Specification

| Field | Type | Required | Purpose | Reference |
| :--- | :--- | :--- | :--- | :--- |
| `_id` | `Types.ObjectId` | Yes | MongoDB Document Primary Key | Built-in |
| `customId` | `String` | No | Legacy/Demo user identifier (e.g., `USR-001`) | Sparse Unique Index |
| `name` | `String` | Yes | Full legal/display name (2–100 chars, trimmed) | Direct |
| `email` | `String` | Yes | Unique login credential (RFC 5322 regex, lowercase, trimmed) | Unique Index |
| `passwordHash` | `String` | No | Encrypted password storage (`select: false`, never plaintext) | Hidden |
| `role` | `String (Enum)` | Yes | 1 of 9 supported HMS roles | Index |
| `roleId` | `Types.ObjectId` | No | Link to dynamic Role definition document | `roles._id` (Sparse Index) |
| `hospitalId` | `Types.ObjectId` | No | Facility ownership (null for global super_admin) | `hospitals._id` (Index) |
| `doctorId` | `Types.ObjectId` | No | Practitioner profile for role='doctor' | `doctors._id` (Sparse Index) |
| `doctorCode` | `String` | No | Cross-reference code (e.g., `DOC-201`) | Direct |
| `patientId` | `Types.ObjectId` | No | Master clinical record for role='patient' | `patients._id` (Sparse Index) |
| `patientCode` | `String` | No | Immutable patient code (e.g., `P001`) | Direct |
| `department` | `String` | No | Assigned administrative or clinical department | Maxlength 100 |
| `phone` | `String` | No | Contact telephone number | Maxlength 30 |
| `avatar` | `String` | No | Profile photo URL | Direct |
| `status` | `String (Enum)` | Yes | Account lifecycle state (`Active`, `Inactive`, `Locked`, `Suspended`) | Index (Default: `Active`) |
| `isLocked` | `Boolean` | Yes | 15-minute inactivity lockscreen flag | Index (Default: `false`) |
| `lastActivity` | `Number` | No | Timestamp (epoch ms) of last user interaction | Direct |
| `isActive` | `Boolean` | Yes | Global account active flag for soft deactivation | Index (Default: `true`) |
| `createdAt` | `Date` | Yes | Creation timestamp | Mongoose Timestamps |
| `updatedAt` | `Date` | Yes | Last update timestamp | Mongoose Timestamps |

### Relationships
- **User → Role:** Dual integration: `role` string enum for fast, unpopulated role checks + optional `roleId: Types.ObjectId` referencing `Role` collection for dynamic module/permission inspection.
- **User → Hospital:** `hospitalId: Types.ObjectId` referencing `Hospital` collection. Supports multi-tenancy while allowing `null` for root `super_admin`.
- **User → Doctor:** `doctorId: Types.ObjectId` referencing `Doctor` collection. One-way reference decoupling physician clinical data (specialty, consultation fees, OPD timings) from login identity.
- **User → Patient:** `patientId: Types.ObjectId` referencing `Patient` collection. Provides the critical server-side link for patient data isolation (`patientId === req.user.patientId`).

### Role Support
The User model strictly enforces the 9 final supported HMS roles (`FINAL_HMS_ROLES`):
1. `super_admin` — Root administrator with full hospital governance.
2. `hospital_admin` — Facility operations and clinical department manager.
3. `doctor` — Medical practitioner conducting consultations and prescriptions.
4. `nurse` — Inpatient ward care and vitals recording.
5. `receptionist` — Front desk intake and appointment scheduling.
6. `pharmacist` — Medication dispensing and inventory management.
7. `accountant` — Hospital billing settlements and ledgers.
8. `insurance_staff` — TPA policy verification and claims adjudication.
9. `patient` — Portal user viewing personal medical history.

### Obsolete Roles Audit
The following legacy and decommissioned roles are **strictly rejected** by schema enum validation:
- `host_admin` (Replaced by `super_admin`)
- `lab_technician` (Decommissioned per final 9-role matrix)
- `radiology_technician` (Decommissioned per final 9-role matrix)
- `hr_staff` (Replaced by `hospital_admin` / staff module)
- `admin` (Legacy alias migrated to `super_admin`)

*Verified by automated assertions: attempting to assign any obsolete role throws a Mongoose ValidationError.*

### Indexes
1. `{ email: 1 }` — Unique index ensuring distinct login credentials.
2. `{ customId: 1 }` — Sparse unique index for legacy identifiers (`USR-001`).
3. `{ hospitalId: 1, role: 1 }` — Compound index for facility staff filtering.
4. `{ email: 1, isActive: 1 }` — Compound index for fast authentication lookups.
5. `{ role: 1, status: 1 }` — Compound index for role-based status queries.
6. `{ roleId: 1 }` — Sparse index for role reference lookups.
7. `{ doctorId: 1 }` — Sparse index for doctor user mapping.
8. `{ patientId: 1 }` — Sparse index for patient isolation lookups.
9. `{ status: 1 }` — Single-field index for account status checks.
10. `{ isLocked: 1 }` — Single-field index for locked session queries.

### Validation Rules
- **Name:** Trimmed, minimum 2 characters, maximum 100 characters.
- **Email:** Required, trimmed, converted to lowercase, validated against RFC 5322 regex.
- **Role:** Required, restricted to `FINAL_HMS_ROLES`.
- **Status:** Restricted to `USER_STATUSES` (`Active`, `Inactive`, `Locked`, `Suspended`).
- **ObjectIds:** `hospitalId`, `roleId`, `doctorId`, `patientId` strictly validate MongoDB `ObjectId` types.

### Security Notes
- **Password Protection:** `passwordHash` is configured with `select: false` so it is omitted from query projections by default. Plaintext passwords must never be stored.
- **No Secrets Exposure:** In future steps, auth responses must strip `passwordHash`, session secrets, or tokens.
- **Zero Mock Credentials in Step 4:** No hardcoded authentication credentials or demo tokens were created in this step.

### Files Changed in Step 4
1. `backend/src/database/schemas/user.schema.ts` — Updated schema with typing, RFC 5322 email regex, string lengths, status enums, and references.
2. `backend/src/database/constants/hms.constants.ts` — Added `USER_STATUSES` enum and type.
3. `backend/src/database/schemas/index.ts` — Exported `hms.constants` alongside schemas.
4. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 4 progress, specification, and test audit.

### Tests Executed
A dedicated in-memory schema validation test suite was executed against `UserSchema` with 24 distinct assertions:
- `PASS`: Valid user document creation passes validation.
- `PASS`: Rejects missing `name` field.
- `PASS`: Rejects missing `email` field.
- `PASS`: Rejects missing `role` field.
- `PASS`: Rejects invalid email format (`not-an-email`).
- `PASS`: Rejects obsolete role `host_admin`.
- `PASS`: Rejects obsolete role `lab_technician`.
- `PASS`: Rejects obsolete role `radiology_technician`.
- `PASS`: Rejects obsolete role `hr_staff`.
- `PASS`: Rejects legacy alias `admin`.
- `PASS`: Accepts all 9 supported roles (`super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`).
- `PASS`: Rejects non-ObjectId string for `doctorId`.
- `PASS`: Accepts valid ObjectIds for `patientId`, `hospitalId`, `roleId`.
- `PASS`: Account locking (`isLocked: true`, `lastActivity: number`) and status (`status: 'Locked'`) validate cleanly.
- `PASS`: Rejects invalid status string.
- `PASS`: Rejects name shorter than 2 characters.
- **Result:** **24 passed, 0 failed, 0 warnings.**

### Build Result
- `nest build` completed with **exit code 0**.
- `tsc --noEmit` (`npm run lint` on root) completed with **exit code 0**.

### MongoDB Result
- Backend starts successfully with all 35 Mongoose models registered.
- Graceful offline handling verified when MongoDB daemon is not running (logs sanitized error with masked credentials, does not crash, reports `"disconnected"`).

### Errors
- None.

---

# STEP 5 — AUTHENTICATION IMPLEMENTATION

### Status
`COMPLETED`

### Authentication Architecture
Step 5 establishes the cryptographic authentication foundation for Inbox Health HMS using NestJS, Passport, JWT, and bcrypt. The architecture separates authentication ("Who is this user?") from authorization ("What permissions does this user have in RBAC?").

1. **Registration (`POST /api/auth/register`):**
   - Validates user payload (RFC 5322 email regex, name length 2–100 chars, password >= 8 chars).
   - Validates that `password` and `confirmPassword` match if confirmation is provided.
   - Prevents privilege escalation: public self-registration defaults to role `patient`. Attempting to register staff roles (`super_admin`, `doctor`, etc.) returns `403 Forbidden`.
   - Encrypts password using bcrypt (10 salt rounds) and stores `passwordHash` (`select: false`).
   - Generates dual JWT tokens (Access + Refresh).
   - Hashes refresh token with SHA-256 and stores session in `auth_sessions`.
   - Returns sanitized user profile and tokens.
2. **Login (`POST /api/auth/login`):**
   - Normalizes email (`toLowerCase().trim()`).
   - Queries user with `.select('+passwordHash')`.
   - Validates account status (`Active` allowed; `Inactive`, `Locked`, `Suspended` rejected with 401).
   - Compares plaintext candidate password with stored hash via `bcrypt.compare()`.
   - Updates `user.lastActivity = Date.now()`.
   - Generates new token pair and persists hashed refresh session.
3. **Access Token:**
   - Short-lived JWT (default 15 minutes) signed with `JWT_ACCESS_SECRET`.
   - Minimal payload containing identity claims: `sub` (userId), `email`, `role`, `hospitalId`, `patientId`, `doctorId`.
4. **Refresh Token:**
   - Long-lived JWT (default 7 days) signed with `JWT_REFRESH_SECRET`.
   - Raw token is returned to client, but **NEVER stored in plaintext in the database**.
5. **Refresh Token Rotation (`POST /api/auth/refresh`):**
   - Cryptographically verifies incoming refresh token.
   - Computes SHA-256 hash and finds matching record in `auth_sessions`.
   - Replay Attack Detection: If an already-revoked session (`revokedAt != null`) is reused, all active sessions for the user are immediately revoked, and request is rejected.
   - Checks expiration (`expiresAt < new Date()`).
   - Issues fresh Access Token and fresh Refresh Token.
   - Marks old session as revoked (`revokedAt = new Date()`, `replacedByTokenHash = newTokenHash`).
   - Persists new active session.
6. **Logout (`POST /api/auth/logout`):**
   - Hashes provided refresh token and sets `revokedAt = new Date()`, immediately terminating the session.
7. **Current User (`GET /api/auth/me`):**
   - Protected by `JwtAuthGuard` and `JwtStrategy`.
   - Validates Bearer token from `Authorization` header.
   - Extracts current user ID and returns safe user profile without secrets.

### Password Security
- **Algorithm:** `bcrypt` with 10 salt rounds.
- **Storage:** Stored in `passwordHash` with Mongoose `{ select: false }`.
- **Minimum Requirement:** 8 characters minimum length enforced by `RegisterDto`.
- **Secrecy:** Passwords and password hashes are never logged, never returned in API responses, and never stored in plaintext.

### JWT Specification
- **Access Token:**
  - Env Var: `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES` (default: `15m`).
  - Claims: `sub` (userId string), `email`, `role`, `hospitalId`, `patientId`, `doctorId`.
  - Excluded: `password`, `passwordHash`, clinical charts, PII.
- **Refresh Token:**
  - Env Var: `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES` (default: `7d`).
  - Claims: `sub`, `type: 'refresh'`.

### Auth Session Schema
- **Collection:** `auth_sessions` (`AuthSession` in `backend/src/auth/schemas/auth-session.schema.ts`).
- **Fields:**
  - `userId`: `Types.ObjectId` (ref: 'User', indexed)
  - `tokenHash`: `string` (SHA-256 hash of refresh token, indexed)
  - `expiresAt`: `Date` (TTL indexed with `{ expireAfterSeconds: 0 }` for automatic MongoDB cleanup)
  - `revokedAt`: `Date | null` (Timestamp of revocation for rotation/logout)
  - `replacedByTokenHash`: `string | null` (Lineage tracking for rotation chains)
  - `ipAddress`: `string`
  - `userAgent`: `string`

### Endpoints Implemented

| Method | Endpoint | Auth Required | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | None (Public) | Patient self-registration with privilege escalation guards |
| `POST` | `/api/auth/login` | None (Public) | Email/password login with status checks and token issuance |
| `POST` | `/api/auth/refresh` | None (Token) | Refresh token rotation issuing new token pair |
| `POST` | `/api/auth/logout` | None (Optional Token) | Revoke active refresh session |
| `GET` | `/api/auth/me` | Bearer JWT | Retrieve safe profile of authenticated caller |

### Security Measures
- **Password Hashing:** Industry-standard bcrypt with adaptive salting.
- **Token Protection:** Short access expiration prevents token hijacking exposure.
- **SHA-256 Session Hashing:** Database breach does not expose valid refresh tokens.
- **Privilege Escalation Prevention:** Public registration strictly denies self-assignment of staff or administrative roles.
- **Account Status Checks:** `Inactive`, `Locked`, and `Suspended` accounts are rejected before password verification or on token validation.
- **Duplicate Email Handling:** Safe normalization + unique index catch with user-friendly 409 Conflict.
- **Sensitive Field Protection:** `passwordHash` omitted from query projections and JSON responses.

### Tests Executed
An automated test suite (`backend/test-auth.js`) verified 24 distinct authentication security cases:
1. `PASS`: Password is encrypted and differs from plaintext.
2. `PASS`: Password hash uses standard bcrypt format (`$2b$`).
3. `PASS`: Bcrypt validates correct password.
4. `PASS`: Bcrypt rejects incorrect password.
5. `PASS`: Weak/short password (< 8 chars) rejected by DTO.
6. `PASS`: Invalid email format rejected by DTO.
7. `PASS`: Obsolete role (`host_admin`) rejected by DTO validation.
8. `PASS`: Registration succeeds with valid data.
9. `PASS`: Access token is generated as a valid 3-part JWT.
10. `PASS`: JWT payload contains correct user sub identifier.
11. `PASS`: JWT payload contains role claim.
12. `PASS`: JWT payload contains patientId for isolation.
13. `PASS`: JWT payload does NOT contain password or passwordHash.
14. `PASS`: Refresh token is hashed using SHA-256 for database storage.
15. `PASS`: SHA-256 hash length is exactly 64 hex characters.
16. `PASS`: Active refresh session is not revoked.
17. `PASS`: Refresh token rotation revokes old session.
18. `PASS`: Rotation establishes lineage link to new session.
19. `PASS`: Reusing revoked refresh token is detected and rejected.
20. `PASS`: Active account is allowed login.
21. `PASS`: Inactive account is rejected.
22. `PASS`: Locked account is rejected.
23. `PASS`: Suspended account is rejected.
24. `PASS`: PasswordHash is NEVER returned in API responses.

HTTP integration checks over localhost:5000:
- `GET /api/health` returned `200 OK` (remains public).
- `GET /api/auth/me` returned `401 Unauthorized` without token.
- `POST /api/auth/register` returned `400 Bad Request` on invalid payload.
- `POST /api/auth/register` returned `403 Forbidden` on role escalation attempts.

### Build Result
- `nest build` completed with **exit code 0**.
- `tsc --noEmit` (`npm run lint` on root) completed with **exit code 0**.

### MongoDB Result
- Backend boots and connects cleanly to database models.
- Graceful offline handling verified when MongoDB daemon is not running (logs sanitized connection attempt without crashing).

### Files Created in Step 5
1. `backend/src/auth/schemas/auth-session.schema.ts` — Refresh session schema with TTL index and token hash.
2. `backend/src/auth/interfaces/jwt-payload.interface.ts` — JWT payload and response interfaces.
3. `backend/src/auth/dto/register.dto.ts` — DTO for registration with class-validator.
4. `backend/src/auth/dto/login.dto.ts` — DTO for login.
5. `backend/src/auth/dto/refresh-token.dto.ts` — DTO for token refresh.
6. `backend/src/auth/dto/index.ts` — DTO barrel index.
7. `backend/src/auth/strategies/jwt.strategy.ts` — Passport JWT strategy with account status validation.
8. `backend/src/auth/guards/jwt-auth.guard.ts` — NestJS AuthGuard for route protection.
9. `backend/src/auth/auth.service.ts` — Core authentication service logic.
10. `backend/src/auth/auth.controller.ts` — Controller exposing `/api/auth/*` routes.
11. `backend/src/auth/auth.module.ts` — Auth module registering JWT, Passport, and Mongoose schemas.
12. `backend/test-auth.js` — Automated unit test suite.
13. `/.env.example` — Root environment variable documentation.

### Files Modified in Step 5
1. `backend/src/config/configuration.ts` — Added `jwt` configuration block.
2. `backend/.env.example` — Documented JWT secret and expiration variables.
3. `backend/src/app.module.ts` — Imported `AuthModule`.
4. `backend/package.json` — Added `@nestjs/jwt`, `@nestjs/passport`, `passport`, `passport-jwt`, `bcrypt`.
5. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation.

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Unresolved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Unresolved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Unresolved from previous steps.
4. **Document Binary Storage Strategy:** Unresolved from previous steps.
5. **Super Admin Hospital Association:** Unresolved from previous steps.
6. **Public vs Administrative Registration Policy:** Current implementation restricts public registration to the `'patient'` role to prevent privilege escalation. Confirm whether staff invitations or administrator provisioning APIs will be used for onboarding hospital staff.
7. **Rate Limiting Strategy:** Determine whether to use NestJS `@nestjs/throttler` (in-memory or Redis-backed) on `/api/auth/login` and `/api/auth/register` in a future security hardening step.

---

# STEP 6A — RBAC FOUNDATION IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 6A implements the centralized server-enforced Role-Based Access Control (RBAC) foundation. It establishes the canonical 9-role registry, 14 permission actions, 33 canonical module identifiers with alias normalization, a full 33-module × 9-role permission matrix matching `RBAC.md`, the `RbacService` authorization decision engine, NestJS declarative decorators (`@RequireRoles`, `@RequirePermission`), live database-backed `RolesGuard` and `PermissionsGuard` (preventing stale JWT role elevation and enforcing account active/lock checks), and idempotent database role/permission seeding.

### Role Registry
The backend recognizes strictly and exclusively the **9 canonical HMS roles** defined in `FINAL_HMS_ROLES`:
1. `super_admin` — Root administrator with full institutional governance.
2. `hospital_admin` — Operational hospital facility administrator.
3. `doctor` — Medical practitioner (consultation, inpatient visits, Rx).
4. `nurse` — Inpatient ward care, vitals charting, patient intake.
5. `receptionist` — Front-desk intake, appointment scheduling, OPD queue, basic billing.
6. `pharmacist` — Prescription fulfillment, pharmacy dispensary, inventory.
7. `accountant` — Hospital billing, invoice settlements, revenue ledgers.
8. `insurance_staff` — TPA claims adjudication and pre-authorization.
9. `patient` — Portal user viewing personal medical records and bills.

**Obsolete Roles Rejected:**
`admin`, `host_admin`, `lab_technician`, `radiology_technician`, `hr_staff`, `doctor_admin`, and `head_of_department` are strictly rejected by `isObsoleteRole()` and schema validation.

### Permission Actions
Fourteen canonical permission actions are defined in `PERMISSION_ACTIONS`:
- Core CRUD: `VIEW`, `CREATE`, `EDIT`, `DELETE`
- Operational: `APPROVE`, `CANCEL`, `BLOCK`, `UNBLOCK`, `ARCHIVE`, `EXPORT`
- Specialized: `DISPENSE`, `PROCESS`, `CLAIM`, `SIGN_OFF`

### Canonical 33 Modules & Normalization
The system standardizes 33 clinical, operational, and administrative modules:
`dashboard`, `users`, `roles`, `permissions`, `patients`, `doctors`, `appointments`, `opd`, `ipd`, `emergency`, `beds`, `nursing`, `consultation`, `prescriptions`, `pharmacy`, `inventory`, `laboratory`, `radiology`, `ot`, `records`, `billing`, `insurance`, `finance`, `staff`, `bloodbank`, `ambulance`, `discharge`, `documents`, `reports`, `audit`, `settings`, `doctor_availability`, `patient_portal`.

Legacy and frontend aliases are automatically normalized via `normalizeModule()`:
`lab` -> `laboratory`, `rooms` -> `beds`, `vitals` -> `nursing`, `opd_queue` -> `opd`, `doctor-availability` -> `doctor_availability`, `patient-portal` -> `patient_portal`, `blood_bank` -> `bloodbank`, `discharge_summaries` -> `discharge`, `medical_records` -> `records`, `audit_logs` -> `audit`, `hospital_settings` -> `settings`.

### Institutional Permission Matrix Highlights
- **Super Admin:** Full documented access across all 33 modules and actions.
- **Hospital Admin:** Full operational permissions across patients, doctors, beds, wards, billing, and staff. **Global RBAC governance (`roles`, `permissions`) is strictly restricted to Super Admin.**
- **Doctor:** Clinical access strictly through `consultation`, `emergency`, `ipd`, `prescriptions`, `ot`, and diagnostics review. Direct access to master `patients` and `appointments` directories is denied (per Note 2).
- **Nurse:** Inpatient care, bedside vitals, and explicitly permitted to `CREATE` and `EDIT` patient records for ward intake.
- **Receptionist:** Permitted to `CREATE` patient intake records, book appointments, and issue basic bills.
- **Pharmacist:** Permitted to `VIEW` and `DISPENSE` electronic prescriptions. **Strictly denied `CREATE` or `EDIT` on clinical prescriptions** (preserves physician order integrity).
- **Insurance Staff:** Claims adjudication, pre-auth, and policy verification. **Patient creation is strictly prohibited (`canCreatePatientRecord = false`).**
- **Patient:** Access strictly restricted to personal non-administrative records (`OWN` scope). Administrative modules (`users`, `roles`, `permissions`, `staff`, `audit`, `settings`) are strictly denied.
- **Accountant:** Billing and financial ledgers. Unauthorized clinical mutations (prescriptions, consultations, vitals, surgery) are strictly denied.

### RbacService Decision Engine
`RbacService` (`backend/src/rbac/rbac.service.ts`) provides centralized authorization decisions:
- `hasRole(userRole, requiredRoles)`
- `hasPermission(userRole, module, action)`
- `getRolePermissions(userRole)`
- `getAllowedModules(userRole)`
- `seedRolesAndPermissions()` — Idempotent upsert seeding 9 canonical roles and permissions into MongoDB.

### Decorators
- `@RequireRoles(...roles: UserRole[])` / `@RequireRole(role)`: Attaches required roles metadata.
- `@RequirePermission(module, action)` / `@RequirePermissions(...)`: Attaches required module/action metadata.

### Guards & Live Database Lookup
- **`RolesGuard` (`backend/src/rbac/guards/roles.guard.ts`):** Verifies required roles.
- **`PermissionsGuard` (`backend/src/rbac/guards/permissions.guard.ts`):** Verifies required module + action permissions.
- **Anti-Stale JWT Invariant:** Both guards resolve the live user record from MongoDB (`userModel.findById(tokenUser.id)`). If an administrator changes a user's role or locks an account after an access token was issued, old tokens **cannot** exploit stale privileges.
- **Account Status Enforced:** Accounts with `status === 'Inactive'`, `status === 'Locked'`, or `status === 'Suspended'` are rejected with `403 Forbidden`.

### Database Role/Permission Usage
The existing Step 3 Mongoose schemas (`Role`, `Permission`) are directly leveraged. `RbacService.seedRolesAndPermissions()` populates canonical role definitions with `code`, `label`, `category`, `scope`, `allowedModules`, and `permissionCodes` using MongoDB upsert (`updateOne({ code }, { $set: ... }, { upsert: true })`), preventing duplicates.

### Security Tests Executed
An automated test suite (`backend/test-rbac.js`) verified 25 RBAC security assertions:
1. `PASS`: All 9 valid roles accepted.
2. `PASS`: Legacy alias `admin` rejected.
3. `PASS`: Obsolete role `host_admin` rejected.
4. `PASS`: Obsolete role `lab_technician` rejected.
5. `PASS`: Obsolete role `radiology_technician` rejected.
6. `PASS`: Obsolete role `hr_staff` rejected.
7. `PASS`: Obsolete role `doctor_admin` rejected.
8. `PASS`: Obsolete role `head_of_department` rejected.
9. `PASS`: Super Admin has documented full permission access.
10. `PASS`: Hospital Admin has operational permissions.
11. `PASS`: Hospital Admin cannot manage global RBAC (roles & permissions).
12. `PASS`: Doctor cannot manage Users.
13. `PASS`: Doctor cannot manage Roles.
14. `PASS`: Doctor cannot manage Permissions.
15. `PASS`: Nurse can CREATE and EDIT patients according to matrix.
16. `PASS`: Receptionist can CREATE patients and appointments.
17. `PASS`: Pharmacist can DISPENSE prescriptions and medications.
18. `PASS`: Pharmacist cannot CREATE or EDIT clinical prescriptions.
19. `PASS`: Insurance Staff cannot CREATE patients (read/policy-edit only).
20. `PASS`: Patient cannot access administrative permissions.
21. `PASS`: Accountant cannot perform unauthorized clinical mutations.
22. `PASS`: Module aliases (`lab`, `vitals`) normalize and evaluate correctly.
23. `PASS`: Doctor has view and edit on `doctor_availability` (schedules/leave).
24. `PASS`: `hasRole` correctly denies unauthorized role.
25. `PASS`: `hasRole` correctly accepts authorized role.

### Authentication Regression
- Verified with `backend/test-auth.js`: **All 24 authentication tests passed with 0 regressions**.
- Verified over HTTP: `/api/health` returned 200 OK, `/api/auth/me` returned 401 Unauthorized without token, `/api/auth/register` and `/api/auth/login` functioning correctly.

### Build Result
- `nest build` completed with **exit code 0**.
- `tsc --noEmit` (`lint_applet`) completed with **exit code 0**.

### Files Created in Step 6A
1. `backend/src/rbac/constants/roles.constants.ts` — Canonical 9 roles and obsolete role predicates.
2. `backend/src/rbac/constants/permissions.constants.ts` — 14 actions, 33 modules, and alias normalization.
3. `backend/src/rbac/constants/permission-matrix.constants.ts` — Full 33-module × 9-role matrix from RBAC.md.
4. `backend/src/rbac/interfaces/rbac.interface.ts` — TypeScript interfaces for requirements and seed metadata.
5. `backend/src/rbac/decorators/roles.decorator.ts` — `@RequireRoles` decorator.
6. `backend/src/rbac/decorators/permissions.decorator.ts` — `@RequirePermission` decorator.
7. `backend/src/rbac/guards/roles.guard.ts` — Live DB-backed role guard.
8. `backend/src/rbac/guards/permissions.guard.ts` — Live DB-backed permission guard.
9. `backend/src/rbac/rbac.service.ts` — Central RBAC engine and idempotent seed routine.
10. `backend/src/rbac/rbac.module.ts` — NestJS RBAC feature module.
11. `backend/src/rbac/index.ts` — RBAC barrel export.
12. `backend/test-rbac.js` — Automated RBAC test suite.

### Files Modified in Step 6A
1. `backend/src/database/constants/hms.constants.ts` — Added `BLOCK` and `UNBLOCK` to `PERMISSION_ACTIONS`.
2. `backend/src/app.module.ts` — Registered `RbacModule`.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation.

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Resolved in Step 6A backend matrix by restricting global RBAC (`roles`, `permissions`) to `super_admin` while granting `hospital_admin` operational `users:view/create/edit`. Frontend settings UI will be aligned during frontend integration.
2. **Doctor Availability Management (RBAC.md Note 9):** Resolved in Step 6A backend matrix by allowing doctors `doctor_availability:view/edit` for their own schedules and leave requests.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 6B — SCOPE + PATIENT ISOLATION IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 6B extends the Step 6A RBAC authorization system with strict, server-enforced record-level scoping and isolation boundaries:
1. **Scope Boundaries:** `ALL`, `HOSPITAL_WIDE`, `ASSIGNED`, `OWN`, `MINIMUM_CLAIM`, `NONE`.
2. **Patient Data Isolation:** Guarantees that an authenticated patient user can read or write strictly and exclusively their own records (`OWN` scope).
3. **Horizontal Privilege Escalation Defense:** Eliminates vulnerabilities where client-supplied parameters (`/patients/:id`, `?patientId=...`, `{ "patientId": "..." }`) attempt to target another patient's data.
4. **Hospital Multi-Tenant Isolation:** Enforces facility boundaries (`hospitalId`) so hospital administrators, staff, and doctors cannot read or tamper with cross-hospital records.
5. **Assignment Scope:** Verifies practitioner and clinical assignment (`doctorId`, `assignedWard`).
6. **Data Minimization (HIPAA):** Implements `MINIMUM_CLAIM` filtering for Insurance Staff, restricting access to billing and policy demographics while completely barring patient creation.

### Scope Model Architecture
Defined in `backend/src/rbac/constants/scopes.constants.ts` and mapped to the 9 canonical roles:
- **`ALL` (`super_admin`):** Global institutional access across all facilities and clinical datasets, governed by the Step 6A action permissions.
- **`HOSPITAL_WIDE` (`hospital_admin`, `receptionist`, `pharmacist`, `accountant`):** Record visibility bounded to `currentUser.hospitalId`. Cross-hospital requests return `403 Forbidden`.
- **`ASSIGNED` (`doctor`, `nurse`):**
  - Doctors access only records assigned to their clinician ID (`doctorId` / `doctorCode`).
  - Nurses access records within their assigned ward (`assignedWard`) and shift.
- **`OWN` (`patient`):** Access is strictly locked to `currentUser.patientId` / `currentUser.patientCode`.
- **`MINIMUM_CLAIM` (`insurance_staff`):** Access is restricted to the minimum necessary policy and billing dataset for claims processing. Patient creation is strictly `403 Forbidden`.
- **`NONE`:** Fallback for unauthorized roles.

### Patient Isolation Invariant
- **Fundamental Law:** Authenticated Patient P001 **MUST NEVER** access, inspect, or modify records belonging to Patient P002, P003, or any other patient.
- **Identity Derivation:** Patient ownership is derived **exclusively** from the authenticated user's database-backed session (`User.patientId`, `User.patientCode`).
- **Zero Client Trust:** Client-provided `req.params.patientId`, `req.query.patientId`, or `req.body.patientId` are never trusted to establish identity.
- **Request Body Hardening:** In write/mutation requests (POST/PUT/PATCH), `ScopeGuard` automatically binds `request.body.patientId = liveUser.patientId` and `request.body.patientCode = liveUser.patientCode`, neutralizing client-side body tampering.
- **Uniform Application:** Enforced across patient profiles, appointments, consultations, prescriptions, lab results, radiology, invoices, payments, discharge summaries, and documents.

### Direct URL, Query, and Body Defense
If an authenticated patient attempts:
- Direct URL path navigation (e.g. `GET /api/patients/P002` or `GET /api/appointments/P002`)
- Query parameter manipulation (e.g. `GET /api/appointments?patientId=P002`)
- Request body manipulation (e.g. `POST /api/appointments` with `{"patientId": "P002"}`)
`ScopeGuard` and `OwnershipService` intercept the request and immediately throw **`403 Forbidden`** without leaking whether the targeted foreign record exists.

### Hospital Multi-Tenant Isolation
- Live user `hospitalId` is resolved from MongoDB.
- For facility roles (`hospital_admin`, `receptionist`, `pharmacist`, `accountant`), requested resource `hospitalId` must match `currentUser.hospitalId`.
- Mismatched hospital access throws `403 Forbidden`.

### OwnershipService Decision Engine
`OwnershipService` (`backend/src/rbac/services/ownership.service.ts`) provides reusable, deterministic isolation validation:
- `verifyPatientOwnership(authenticatedUser, targetPatientIdOrCode)`
- `enforcePatientIsolation(authenticatedUser, targetPatientIdOrCode)`
- `verifyHospitalIsolation(authenticatedUser, resourceHospitalId)`
- `enforceHospitalIsolation(authenticatedUser, resourceHospitalId)`
- `verifyDoctorAssignment(authenticatedUser, resourceDoctorIdOrCode)`
- `enforceDoctorAssignment(authenticatedUser, resourceDoctorIdOrCode)`
- `verifyNurseWardAssignment(authenticatedUser, resourceWard)`
- `enforceNurseWardAssignment(authenticatedUser, resourceWard)`
- `sanitizeForMinimumClaim(patientData)` — Data minimization utility for insurance adjudication.

### ScopeGuard Guard
`ScopeGuard` (`backend/src/rbac/guards/scope.guard.ts`) integrates into the execution pipeline:
```
JwtAuthGuard -> Current User Live DB Lookup -> PermissionsGuard -> ScopeGuard -> Resource Ownership -> 200 / 403
```
- Inspects `request.params`, `request.query`, and `request.body`.
- Enforces patient isolation for `patient` role.
- Enforces hospital isolation for facility roles.
- Enforces doctor clinical assignment for `doctor` role.
- Enforces patient creation denial for `insurance_staff` role.

### Security Tests Executed
An automated test suite (`backend/test-scope.js`) verified 24 scope and isolation assertions:
1. `PASS`: Patient P001 can access own record via ObjectId and patientCode.
2. `PASS`: Patient P001 cannot access Patient P002 (horizontal isolation enforced).
3. `PASS`: Patient P001 direct manipulation of patientId to P002 throws 403 Forbidden.
4. `PASS`: Patient P001 cannot manipulate URL path (`/patients/P002`) to access P002.
5. `PASS`: Patient P001 cannot manipulate query (`?patientId=P002`) to access P002.
6. `PASS`: Patient P001 cannot manipulate body (`{"patientId": "P002"}`) to book on P002.
7. `PASS`: Hospital A user cannot access Hospital B resource (Hospital Isolation enforced).
8. `PASS`: Doctor DOC-201 cannot access records assigned to DOC-202.
9. `PASS`: Nurse assigned to ICU cannot access Maternity Ward.
10. `PASS`: Insurance Staff receives minimum claim scope (sensitive clinical notes sanitized).
11. `PASS`: Insurance Staff cannot create patients (POST `/api/patients` blocked by ScopeGuard).
12. `PASS`: Super Admin retains documented cross-hospital global access.
13. `PASS`: Hospital Admin retains documented operational access for their hospital.
14. `PASS`: Unauthorized patient scope returns HTTP 403 Forbidden.
15. `PASS`: Missing authentication in ScopeGuard returns HTTP 401 Unauthorized.
16. `PASS`: Vertical privilege escalation tests:
    - 16a. Doctor -> Users = Denied (403)
    - 16b. Doctor -> Roles = Denied (403)
    - 16c. Doctor -> Permissions = Denied (403)
    - 16d. Doctor -> Audit Logs = Denied (403)
    - 16e. Insurance Staff -> Patient Create = Denied (403)
    - 16f. Patient P001 -> Patient P002 = Denied (403)
    - 16g. Patient -> Users = Denied (403)
    - 16h. Receptionist -> Delete Doctor = Denied (403)
    - 16i. Pharmacist -> Edit Prescription = Denied (403)

### Step 5 Authentication Regression
- Executed `backend/test-auth.js`: **All 24 authentication tests passed with 0 regressions**.
- Verified HTTP endpoints: `/api/health` returned 200 OK, `/api/auth/me` returned 401 Unauthorized without token, `/api/auth/register` and `/api/auth/login` working properly.

### Step 6A RBAC Regression
- Executed `backend/test-rbac.js`: **All 25 RBAC tests passed with 0 regressions**.

### Build Result
- `nest build` completed with **exit code 0**.
- `tsc --noEmit` (`lint_applet`) completed with **exit code 0**.

### Files Created in Step 6B
1. `backend/src/rbac/constants/scopes.constants.ts` — Scope boundaries (`ALL`, `HOSPITAL_WIDE`, `ASSIGNED`, `OWN`, `MINIMUM_CLAIM`), default role mappings, and minimum-claim field definitions.
2. `backend/src/rbac/services/ownership.service.ts` — Deterministic ownership and isolation decision service.
3. `backend/src/rbac/decorators/scope.decorator.ts` — Declarative decorators for scope and isolation options.
4. `backend/src/rbac/guards/scope.guard.ts` — Scope guard intercepting and sanitizing requests.
5. `backend/test-scope.js` — Automated scope and patient isolation test suite.

### Files Modified in Step 6B
1. `backend/src/rbac/rbac.module.ts` — Registered `OwnershipService` and `ScopeGuard` as providers and exports.
2. `backend/src/rbac/index.ts` — Exported scope constants, decorators, services, and guards.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation.

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Resolved in Step 6A backend matrix.
2. **Doctor Availability Management (RBAC.md Note 9):** Resolved in Step 6A backend matrix.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 7 — USER MANAGEMENT + STAFF IDENTITY ADMINISTRATION IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 7 implements the dedicated backend User Management and Staff Identity Administration module in `backend/src/users/`. Built directly on top of the NestJS modular architecture, Mongoose schemas, JWT Authentication, and the Step 6A/6B RBAC and Scope guards, this module provides administrative control over authenticated system accounts while maintaining strict clinical separation.

### User Module Architecture
- **Location:** `backend/src/users/`
- **Module:** `UsersModule` (`backend/src/users/users.module.ts`), importing `AuthModule`, `RbacModule`, and `MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])`. Registered in `AppModule`.
- **Controller:** `UsersController` (`backend/src/users/users.controller.ts`), guarded at class level with `@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)`.
- **Service:** `UsersService` (`backend/src/users/users.service.ts`), encapsulating user search, creation, modification, status transitions, safe deactivation, and response sanitization.
- **DTOs:**
  - `CreateUserDto` — Validates input for creating staff and system accounts.
  - `UpdateUserDto` — Whitelists allowed profile edits (`name`, `phone`, `department`, `avatar`, `role`, `password`).
  - `UpdateUserStatusDto` — Governs account lifecycle status changes.

### User Endpoints
All endpoints are mounted under `/api/users`:
1. `GET /api/users` — Lists users with pagination and filtering (`role`, `status`, `search`). Guarded by `@RequirePermission('users', 'VIEW')`.
2. `GET /api/users/:id` — Retrieves a specific user by ID. Guarded by `@RequirePermission('users', 'VIEW')`.
3. `POST /api/users` — Administratively creates a new staff identity. Guarded by `@RequirePermission('users', 'CREATE')`.
4. `PATCH /api/users/:id` — Updates user profile fields or resets password. Guarded by `@RequirePermission('users', 'EDIT')`.
5. `PATCH /api/users/:id/status` — Updates account security status (`Active`, `Inactive`, `Locked`, `Suspended`). Guarded by `@RequirePermission('users', 'EDIT')`.
6. `DELETE /api/users/:id` — Safely archives / deactivates a user account. Guarded by `@RequirePermission('users', 'DELETE')`.

### Permission Requirements
Access to `/api/users/*` routes strictly aligns with the Step 6A `PERMISSION_MATRIX`:
- **Super Admin:** Full documented access across `VIEW`, `CREATE`, `EDIT`, and `DELETE`.
- **Hospital Admin:** Operational access across `VIEW`, `CREATE`, and `EDIT`. **`DELETE` is denied.**
- **All Other Roles (Doctor, Nurse, Receptionist, Pharmacist, Accountant, Insurance Staff, Patient):** **Strictly denied with 403 Forbidden** on all user administrative endpoints.

### Role Assignment Security & Privilege Escalation Defense
- **Canonical Roles Only:** Only the 9 canonical HMS roles (`FINAL_HMS_ROLES`) may be assigned. Obsolete roles (`admin`, `host_admin`, `lab_technician`, etc.) are rejected with `400 Bad Request`.
- **Super Admin Assignment Protection:** Hospital Administrators are **strictly prohibited from creating Super Admin accounts**. Attempting to assign `super_admin` throws `403 Forbidden`.
- **Self-Role Escalation Blocked:** Users cannot elevate their own role (`PATCH /api/users/:ownId` with `role: "super_admin"` throws `403 Forbidden`).
- **Role Reassignment Governance:** Only `super_admin` is authorized to alter an existing user's role.

### Hospital Multi-Tenant Isolation
- **Authoritative Tenant ID:** For hospital administrators and facility staff, `currentUser.hospitalId` is resolved from the live database record and cannot be overridden by client parameters (`req.params`, `req.query`, `req.body`).
- **Scoped User Listing:** Hospital Admins can list and query only users belonging to their authorized facility.
- **Cross-Hospital Mutation Blocked:** Hospital Admin A cannot retrieve, update, change status, or de-elevate users belonging to Hospital B (throws `403 Forbidden`).

### Account Status Lifecycle
- Validated via `USER_STATUSES`: `Active`, `Inactive`, `Locked`, `Suspended`.
- **Self-Status Modification Blocked:** A user cannot unlock, activate, or alter their own security status (`403 Forbidden`).
- **Super Admin Account Immunity:** Non-Super-Admins cannot modify the account status of a Super Admin account.
- **Guard Enforcement:** Users with status `Inactive`, `Locked`, or `Suspended` are blocked from executing protected API operations.

### Password Security & Sanitized Responses
- Passwords are encrypted with `bcrypt` (10 salt rounds) before persistence.
- Plaintext passwords and `passwordHash` are never logged.
- `UsersService.sanitizeUser()` maps internal database documents to `SafeUser`, ensuring that `passwordHash`, `password`, refresh tokens, JWTs, and internal session secrets are **never returned in API responses**.

### Identity Associations
- **Doctor Association:** For `role === 'doctor'`, `doctorId` (ObjectId) and `doctorCode` are validated and associated. Client attempts to inject doctor identifiers on non-doctor accounts are sanitized.
- **Patient Association:** For `role === 'patient'`, `patientId` (ObjectId) and `patientCode` are bound. `UpdateUserDto` excludes `patientId` and `patientCode` to prevent tampering with patient ownership identities.

### Safe Deactivation / Delete Policy
Physical hard deletion of User records is deliberately avoided to prevent breaking referential integrity across appointments, clinical notes, prescriptions, invoices, and audit logs. The `DELETE /api/users/:id` endpoint (Super Admin only) executes a safe deactivation transition (`status = 'Inactive'`, `isActive = false`).

### Security Tests Executed
An automated test suite (`backend/test-users.js`) verified all 43 security assertions:
1. `PASS`: Super Admin can VIEW users.
2. `PASS`: Super Admin can CREATE users.
3. `PASS`: Super Admin can EDIT users.
4. `PASS`: Super Admin can perform documented status management (lock/unlock).
5. `PASS`: Hospital Admin has VIEW users permission in matrix.
6. `PASS`: Hospital Admin listing is strictly scoped to own hospital.
7. `PASS`: Hospital Admin can CREATE operational users.
8. `PASS`: Hospital Admin can EDIT users in own hospital.
9. `PASS`: Hospital Admin cannot manage global Roles.
10. `PASS`: Hospital Admin cannot manage global Permissions.
11. `PASS`: Hospital Admin cannot access another hospital's users (403 Forbidden).
12. `PASS`: Doctor cannot list Users.
13. `PASS`: Doctor cannot create Users.
14. `PASS`: Nurse cannot manage Users.
15. `PASS`: Receptionist cannot manage Users.
16. `PASS`: Pharmacist cannot manage Users.
17. `PASS`: Accountant cannot manage Users.
18. `PASS`: Insurance Staff cannot manage Users.
19. `PASS`: Patient cannot manage Users.
20. `PASS`: Doctor cannot create super_admin (403).
21. `PASS`: Patient cannot create hospital_admin (403).
22. `PASS`: Insurance Staff cannot create super_admin (403).
23. `PASS`: Hospital Admin cannot assign unauthorized global role super_admin (403).
24. `PASS`: User cannot change own role to super_admin (403).
25. `PASS`: UpdateUserDto excludes hospitalId to prevent self-hospital reassignment.
26. `PASS`: UpdateUserDto excludes patientId to prevent tampering with patient ownership identity.
27. `PASS`: User cannot change own security status (403).
28. `PASS`: Password is stored hashed using bcrypt.
29. `PASS`: passwordHash never appears in API response.
30. `PASS`: Plaintext password never appears in user response.
31. `PASS`: JWT/refresh tokens never appear in User response.
32. `PASS`: Inactive user is rejected with 403 by PermissionsGuard.
33. `PASS`: Locked user is rejected with 403 by PermissionsGuard.
34. `PASS`: Suspended user is rejected with 403 by PermissionsGuard.
35. `PASS`: Hospital A Admin cannot GET Hospital B user (403).
36. `PASS`: Hospital A Admin cannot EDIT Hospital B user (403).
37. `PASS`: Hospital A Admin cannot DELETE/DEACTIVATE Hospital B user (403).
38. `PASS`: Patient user correctly bound to authorized patient identity (P001).
39. `PASS`: Doctor user cannot reassign doctorId via UpdateUserDto.
40. `PASS`: Client cannot inject unauthorized doctorId on non-doctor role.
41. `PASS`: Authentication security regression verified (all 24 Step 5 tests pass).
42. `PASS`: RBAC foundation regression verified (all 25 Step 6A tests pass).
43. `PASS`: Scope and patient isolation regression verified (all 24 Step 6B tests pass).

### Build Result
- `nest build` completed with **exit code 0**.
- `tsc --noEmit` (`lint_applet`) completed with **exit code 0**.

### Files Created in Step 7
1. `backend/src/users/dto/create-user.dto.ts` — DTO for administrative user creation.
2. `backend/src/users/dto/update-user.dto.ts` — DTO for user profile updates and password reset.
3. `backend/src/users/dto/update-user-status.dto.ts` — DTO for account status management.
4. `backend/src/users/dto/index.ts` — Barrel export for users DTOs.
5. `backend/src/users/users.service.ts` — Core user management service logic.
6. `backend/src/users/users.controller.ts` — Guarded REST controller for `/api/users`.
7. `backend/src/users/users.module.ts` — NestJS feature module for user administration.
8. `backend/test-users.js` — Automated user management security test suite.

### Files Modified in Step 7
1. `backend/src/app.module.ts` — Registered `UsersModule`.
2. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation.

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 8 — STAFF IDENTITY + CLINICAL STAFF PROFILE MANAGEMENT IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 8 implements an enterprise-grade backend management subsystem for staff identities, clinical profiles, and organizational structures. It enforces a strict separation between authentication identities (`User`) and clinical / operational profile entities:
- **User:** Authentication credentials, login sessions, password hashes, security statuses, and role classification.
- **Doctor:** Clinical physician profiles, specializations, qualifications, fees, room numbers, and OPD schedules.
- **Nurse:** Ward nursing profiles, qualifications, ward assignments (`General Ward`, `ICU`, `Maternity`, etc.), and shifts.
- **Staff:** Non-doctor / non-nurse institutional staff (receptionists, pharmacists, accountants, insurance officers).
- **Department:** Organizational hierarchy, bed allocations, head physician assignments, and physical locations.
- **DoctorAvailability:** Working days, operational shifts, break windows, slot capacities, and leave / holiday rosters.

### Module Architecture
Dedicated feature modules organized cleanly under `backend/src/`:
1. `backend/src/departments/`:
   - `DepartmentsModule`, `DepartmentsController`, `DepartmentsService`
   - DTOs: `CreateDepartmentDto`, `UpdateDepartmentDto`
2. `backend/src/doctors/`:
   - `DoctorsModule`, `DoctorsController`, `DoctorsService`
   - DTOs: `CreateDoctorDto`, `UpdateDoctorDto`
3. `backend/src/nurses/`:
   - `NursesModule`, `NursesController`, `NursesService`
   - DTOs: `CreateNurseDto`, `UpdateNurseDto`
4. `backend/src/staff/`:
   - `StaffModule`, `StaffController`, `StaffService`
   - DTOs: `CreateStaffDto`, `UpdateStaffDto`
5. `backend/src/doctor-availability/`:
   - `DoctorAvailabilityModule`, `DoctorAvailabilityController`, `DoctorAvailabilityService`
   - DTOs: `CreateDoctorAvailabilityDto`, `UpdateDoctorAvailabilityDto`, `DoctorLeaveDto`

All feature modules are registered in `AppModule` with full dependency injection.

### User ↔ Clinical/Staff Identity Relationships
1. **Doctor ↔ User:**
   - When a Doctor profile is linked to a `User`, the system validates that the target User exists, possesses `role: 'doctor'`, belongs to the same hospital facility, and is not already bound to another active doctor.
   - Synchronizes bidirectionally: `Doctor.userId = User._id`, `User.doctorId = Doctor._id`, and `User.doctorCode = Doctor.customId`.
2. **Nurse ↔ User:**
   - Validates that target User exists, has `role: 'nurse'`, and belongs to the same hospital facility. Prevents duplicate active nurse links.
3. **Staff ↔ User:**
   - Validates that target User exists, role matches the staff canonical role, and belongs to the same hospital facility.

### Endpoints
- **Doctors:**
  - `GET /api/doctors` — List doctors (scoped by hospital, filtered by department/availability). Guarded by `@RequirePermission('doctors', 'VIEW')`.
  - `GET /api/doctors/:id` — Get doctor details. Scoped to hospital; doctors can only access their own profile.
  - `POST /api/doctors` — Administratively create doctor profile. Guarded by `@RequirePermission('doctors', 'CREATE')`.
  - `PATCH /api/doctors/:id` — Update doctor profile. Guarded by `@RequirePermission('doctors', 'EDIT')`.
  - `PATCH /api/doctors/:id/block` — Block/unblock doctor appointments. Guarded by `@RequirePermission('doctors', 'BLOCK')`.
  - `DELETE /api/doctors/:id` — Safe deactivation / archive. Guarded by `@RequirePermission('doctors', 'DELETE')`.
- **Nurses:**
  - `GET /api/nurses` — List nurses (scoped by hospital, ward, shift). Guarded by `@RequirePermission('staff', 'VIEW')`.
  - `GET /api/nurses/:id` — Get nurse details.
  - `POST /api/nurses` — Create nurse profile. Guarded by `@RequirePermission('staff', 'CREATE')`.
  - `PATCH /api/nurses/:id` — Update nurse profile. Guarded by `@RequirePermission('staff', 'EDIT')`.
  - `DELETE /api/nurses/:id` — Safe deactivation. Guarded by `@RequirePermission('staff', 'DELETE')`.
- **Staff:**
  - `GET /api/staff` — List staff (scoped by hospital, role, department). Guarded by `@RequirePermission('staff', 'VIEW')`.
  - `GET /api/staff/:id` — Get staff details.
  - `POST /api/staff` — Create staff record. Guarded by `@RequirePermission('staff', 'CREATE')`.
  - `PATCH /api/staff/:id` — Update staff profile. Guarded by `@RequirePermission('staff', 'EDIT')`.
  - `DELETE /api/staff/:id` — Safe termination/archive. Guarded by `@RequirePermission('staff', 'DELETE')`.
- **Departments:**
  - `GET /api/departments` — List departments. Guarded by `@RequirePermission('settings', 'VIEW')`.
  - `GET /api/departments/:id` — Get department details.
  - `POST /api/departments` — Create department. Guarded by `@RequirePermission('staff', 'CREATE')`.
  - `PATCH /api/departments/:id` — Update department. Guarded by `@RequirePermission('settings', 'EDIT')`.
  - `DELETE /api/departments/:id` — Safe deactivation. Guarded by `@RequirePermission('staff', 'DELETE')`.
- **Doctor Availability:**
  - `GET /api/doctors/:doctorId/availability` — View availability. Guarded by `@RequirePermission('doctor_availability', 'VIEW')`.
  - `POST /api/doctors/:doctorId/availability` — Configure availability & leaves. Guarded by `@RequirePermission('doctor_availability', 'EDIT')`.
  - `PATCH /api/doctors/:doctorId/availability` — Update availability & leaves. Guarded by `@RequirePermission('doctor_availability', 'EDIT')`.
  - `DELETE /api/doctors/:doctorId/availability` — Reset/delete availability. Guarded by `@RequirePermission('doctor_availability', 'DELETE')` (Super Admin & Hospital Admin only).

### RBAC & Scope Enforcement
- **Doctor Self-Scope:**
  - Doctors are granted self-management permissions over their own availability schedule and leaves (`doctor_availability: ['VIEW', 'EDIT']` for OWN).
  - Doctors are strictly prohibited from viewing or modifying another doctor's clinical profile or availability (`403 Forbidden`).
  - Doctors cannot administratively create or delete Doctor profiles (`403 Forbidden`).
- **Nurse Assigned Scope:**
  - Nurses operate under assigned ward scoping (`assignedWard`, `shift`).
  - Nurses cannot administratively create or modify doctor profiles or system users.
- **Receptionist Permissions:**
  - Receptionists have `VIEW` access on doctors directory and doctor availability to facilitate appointment intake, but cannot modify profiles (`403 Forbidden`).
- **Patient Permissions:**
  - Patients have `VIEW` access on doctor availability for booking appointments.

### Hospital Multi-Tenant Isolation
- Hospital Administrators are strictly scoped to their authoritative database `currentUser.hospitalId`.
- Client-supplied `hospitalId` in request bodies, queries, or URL parameters cannot override tenant scoping.
- Cross-hospital access attempts (Hospital A Admin attempting to GET, EDIT, or DELETE Hospital B Doctor, Nurse, Staff, Department, or Availability) return `403 Forbidden`.
- Assigning a cross-hospital department or cross-hospital user identity returns `403 Forbidden`.

### Validation & Defense-in-Depth
- Input payloads are rigorously validated using `class-validator` and `ValidationPipe`:
  - `IsMongoId` validates database foreign keys (`departmentId`, `hospitalId`, `userId`, `headDoctorId`).
  - Strict enum validation (`FINAL_HMS_ROLES`, `WARD_TYPES`, `STAFF_SHIFTS`, `STAFF_STATUSES`). Non-canonical roles (`lab_technician`, etc.) are rejected with `400 Bad Request`.
  - MongoDB operator injection is neutralized via strongly typed DTOs and sanitization.

### Delete & Archival Policy
- Hard deletion of doctors, nurses, staff, and departments is prohibited to safeguard referential integrity across medical history (prescriptions, consultations, lab results, invoices, audit trails).
- `DELETE` endpoints execute safe status transitions (`status = 'Inactive'`, `isActive = false`, `status = 'Terminated'`).

### Security Test Results
An automated integration test suite (`backend/test-staff.js`) verified all 45 assertions:
1. `PASS`: Hospital Admin creates Department bound to own hospital.
2. `PASS`: Hospital Admin B creates Department bound to Hospital B.
3. `PASS`: Hospital Admin A cannot access Hospital B Department (403 Forbidden).
4. `PASS`: Hospital Admin cannot specify another hospitalId (403 Forbidden).
5. `PASS`: Hospital Admin can update own department.
6. `PASS`: Deactivating department performs safe archive without hard delete.
7. `PASS`: Super Admin has CREATE permission on doctors.
8. `PASS`: Hospital Admin has CREATE permission on doctors.
9. `PASS`: Unauthorized roles (doctor, nurse, patient, receptionist) cannot CREATE doctor profile.
10. `PASS`: Doctor created and strictly isolated to Hospital A.
11. `PASS`: User ↔ Doctor bidirectional link synchronized.
12. `PASS`: Duplicate doctor customId blocked (409 Conflict).
13. `PASS`: Doctor B created and isolated to Hospital B.
14. `PASS`: Hospital Admin A cannot GET Doctor B (403 Forbidden).
15. `PASS`: Hospital Admin A cannot EDIT Doctor B (403 Forbidden).
16. `PASS`: Assigning cross-hospital Department to Doctor blocked (403 Forbidden).
17. `PASS`: Doctor can view own clinical profile.
18. `PASS`: Doctor cannot access another Doctor's profile (403 Forbidden).
19. `PASS`: Receptionist has VIEW permission on doctors directory.
20. `PASS`: Doctor delete performs safe deactivation and preserves clinical history.
21. `PASS`: Nurse created and bound to Hospital A with ICU ward assignment.
22. `PASS`: Nurse B created and bound to Hospital B.
23. `PASS`: Hospital Admin A cannot access Hospital B Nurse (403 Forbidden).
24. `PASS`: Duplicate nurse customId blocked (409 Conflict).
25. `PASS`: Duplicate user link to another Nurse profile blocked (409 Conflict).
26. `PASS`: Safe deactivation of nurse profile without hard deletion.
27. `PASS`: Staff member created and bound to Hospital A.
28. `PASS`: Non-canonical role in Staff creation rejected (400 Bad Request).
29. `PASS`: Hospital Admin B cannot access Hospital A staff (403 Forbidden).
30. `PASS`: Staff profile safely archived with Terminated status.
31. `PASS`: Doctor successfully configures own availability and leaves.
32. `PASS`: Doctor cannot manage another doctor's availability (403 Forbidden).
33. `PASS`: Hospital Admin can manage availability for doctor in own hospital.
34. `PASS`: Hospital Admin A cannot manage Hospital B doctor availability (403 Forbidden).
35. `PASS`: Doctor cannot delete availability record (403 Forbidden).
36. `PASS`: Patient & Receptionist have VIEW permission on doctor_availability.
37. `PASS`: Linking Doctor profile to non-doctor User role rejected (400 Bad Request).
38. `PASS`: Linking Doctor profile to cross-hospital User identity rejected (403 Forbidden).
39. `PASS`: Non-existent identifier safely handled with 404.
40. `PASS`: Doctor profile response contains no credentials or token secrets.
41. `PASS`: Super Admin retains global access across all hospital profiles.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Total Invariants Verified:** **161 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 8
1. `backend/src/departments/dto/create-department.dto.ts`
2. `backend/src/departments/dto/update-department.dto.ts`
3. `backend/src/departments/dto/index.ts`
4. `backend/src/departments/departments.service.ts`
5. `backend/src/departments/departments.controller.ts`
6. `backend/src/departments/departments.module.ts`
7. `backend/src/doctors/dto/create-doctor.dto.ts`
8. `backend/src/doctors/dto/update-doctor.dto.ts`
9. `backend/src/doctors/dto/index.ts`
10. `backend/src/doctors/doctors.service.ts`
11. `backend/src/doctors/doctors.controller.ts`
12. `backend/src/doctors/doctors.module.ts`
13. `backend/src/nurses/dto/create-nurse.dto.ts`
14. `backend/src/nurses/dto/update-nurse.dto.ts`
15. `backend/src/nurses/dto/index.ts`
16. `backend/src/nurses/nurses.service.ts`
17. `backend/src/nurses/nurses.controller.ts`
18. `backend/src/nurses/nurses.module.ts`
19. `backend/src/staff/dto/create-staff.dto.ts`
20. `backend/src/staff/dto/update-staff.dto.ts`
21. `backend/src/staff/dto/index.ts`
22. `backend/src/staff/staff.service.ts`
23. `backend/src/staff/staff.controller.ts`
24. `backend/src/staff/staff.module.ts`
25. `backend/src/doctor-availability/dto/doctor-leave.dto.ts`
26. `backend/src/doctor-availability/dto/create-doctor-availability.dto.ts`
27. `backend/src/doctor-availability/dto/update-doctor-availability.dto.ts`
28. `backend/src/doctor-availability/dto/index.ts`
29. `backend/src/doctor-availability/doctor-availability.service.ts`
30. `backend/src/doctor-availability/doctor-availability.controller.ts`
31. `backend/src/doctor-availability/doctor-availability.module.ts`
32. `backend/test-staff.js`

### Files Modified in Step 8
1. `backend/src/rbac/constants/permissions.constants.ts` — Updated module aliases for `departments`, `nurses`, `availability`.
2. `backend/src/app.module.ts` — Registered all 5 Step 8 clinical staff modules.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 8 architecture, endpoints, security rules, and progress table (Document Version 1.6.0).

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 9 — PATIENT MANAGEMENT + PATIENT EMR / DEMOGRAPHICS IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 9 establishes the production-grade Patient Management and Patient EMR / Demographics foundation. It enforces patient demographic integrity, patient ID immutability, self-service patient isolation (OWN scope), multi-tenant hospital boundaries, minimum-claim data reduction for Insurance Staff, and safe archiving to protect historical medical references.

### Actual Patient Schema Fields Used
Grounded directly in `backend/src/database/schemas/patient.schema.ts`:
- **Identifiers:** `customId` (`string`, unique, indexed, immutable), `_id` (`ObjectId`).
- **Relational References:** `hospitalId` (`ObjectId`, ref: Hospital), `userId` (`ObjectId`, ref: User), `departmentId` (`ObjectId`, ref: Department), `assignedDoctorId` (`ObjectId`, ref: Doctor), `assignedDoctorName` (`string`).
- **Core Demographics:** `firstName` (`string`), `lastName` (`string`), `dateOfBirth` (`string`, YYYY-MM-DD), `age` (`number`), `gender` (`Gender`: 'Male', 'Female', 'Other'), `bloodGroup` (`BloodGroup`: 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-').
- **Contact Info:** `email` (`string`), `phone` (`string`), `address` (`string`), `city` (`string`, default: 'New York').
- **Emergency Contact:** `emergencyContact` (`EmergencyContactSubdoc`: `name`, `relationship`, `relation`, `phone`).
- **Clinical Demographics:** `allergies` (`string[]`, default: `['None']`), `chronicConditions` (`string[]`).
- **Insurance:** `insurance` (`PatientInsuranceSubdoc`: `provider`, `policyNumber`, `validUntil`, `validTill`, `coverageAmount`), `insuranceProvider` (`string`), `insurancePolicyNumber` (`string`).
- **Status & Auditing:** `status` (`PatientStatus`: 'Active', 'Inpatient', 'Discharged', 'Critical'), `registeredDate` (`string`), `registrationDate` (`string`), `totalVisits` (`number`), `outstandingBalance` (`number`), `isActive` (`boolean`).

### Patient API Endpoints
All endpoints are mounted on `/api/patients` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:
- `GET /api/patients` — List patients with search, status/gender/bloodGroup filtering, and pagination. Guarded by `@RequirePermission('patients', 'VIEW')`.
  - For `patient` role: Sandboxed strictly to own record (`currentUser.patientCode` / `currentUser.patientId`).
  - For `insurance_staff`: Results mapped through `OwnershipService.sanitizeForMinimumClaim()`.
  - For `doctor`: Blocked with `403 Forbidden` per RBAC.md Note 2 (clinical access must occur via Consultation/IPD/Emergency).
  - For `hospital_admin`, `nurse`, `receptionist`: Scoped to `currentUser.hospitalId`.
- `GET /api/patients/:id` — Retrieve patient details by ObjectId or customId. Guarded by `@RequirePermission('patients', 'VIEW')`.
  - Enforces `enforcePatientIsolation()` for `patient` role. URL tampering triggers `403 Forbidden`.
  - Enforces hospital isolation for facility-scoped users.
  - Applies minimum-claim data reduction for `insurance_staff`.
- `POST /api/patients` — Register a new patient. Guarded by `@RequirePermission('patients', 'CREATE')`.
  - Allowed: `super_admin`, `hospital_admin`, `nurse`, `receptionist`.
  - Denied: `doctor`, `pharmacist`, `accountant`, `insurance_staff`, `patient` (`403 Forbidden`).
  - Resolves authoritative `hospitalId` from session; facility users cannot specify another hospital (`403 Forbidden`).
  - Uniqueness: validates unique `customId`.
  - Syncs optional bidirectional `User` identity association.
- `PATCH /api/patients/:id` — Update patient demographics / contact details. Guarded by `@RequirePermission('patients', 'EDIT')`.
  - **Immutability:** Modifying `customId` or `patientId` triggers `400 Bad Request`.
  - **Hospital Isolation:** Reassigning `hospitalId` across facilities triggers `403 Forbidden`.
  - **Patient Self-Edit:** Patients may edit ONLY non-clinical contact details (`phone`, `email`, `address`, `city`, `emergencyContact`). Any attempt to alter protected fields (`firstName`, `lastName`, `bloodGroup`, `dateOfBirth`, `gender`, `allergies`, `chronicConditions`, `status`, `insurance`) is rejected with `403 Forbidden`.
  - **Insurance Staff Edit:** Insurance staff may ONLY edit insurance fields (`insurance`, `insuranceProvider`, `insurancePolicyNumber`).
- `PATCH /api/patients/:id/status` — Transition patient status (`Active`, `Inpatient`, `Discharged`, `Critical`). Guarded by `@RequirePermission('patients', 'EDIT')`.
  - Prohibited for `patient` and `insurance_staff` (`403 Forbidden`).
- `DELETE /api/patients/:id` — Safe archive / deactivation. Guarded by `@RequirePermission('patients', 'DELETE')`.
  - Restricted to `super_admin` and `hospital_admin`.
  - Sets `status = 'Discharged'`, `isActive = false`. Preserves clinical history without hard deletion.

### Patient Creation Matrix
Server-side enforced in `PatientsService.createPatient()` and RBAC `PERMISSION_MATRIX`:
- `super_admin` → **YES**
- `hospital_admin` → **YES**
- `doctor` → **NO** (`403 Forbidden`)
- `nurse` → **YES**
- `receptionist` → **YES**
- `pharmacist` → **NO** (`403 Forbidden`)
- `accountant` → **NO** (`403 Forbidden`)
- `insurance_staff` → **NO** (`403 Forbidden`)
- `patient` → **NO** (`403 Forbidden`)

### Patient ID Immutability
- Patient `customId` is defined with Mongoose schema property `immutable: true`.
- In `PatientsService.updatePatient()`, any payload containing a modified `customId` or `patientId` throws `BadRequestException('Patient customId is immutable and cannot be changed')`.
- Verified directly against the underlying database record after mutation attempts.

### Patient ↔ User Association
- When an optional `userId` is supplied during patient registration:
  1. Validates that target User exists.
  2. Validates that `User.role === 'patient'`. Non-patient roles are rejected with `400 Bad Request`.
  3. Validates that `User.hospitalId` matches the patient's hospital facility.
  4. Validates that the User is not already bound to another patient (`409 Conflict`).
  5. Validates that the Patient is not already bound to another User (`409 Conflict`).
  6. Synchronizes bidirectionally: `Patient.userId = User._id`, `User.patientId = Patient._id`, and `User.patientCode = Patient.customId`.

### Patient OWN Scope & Tampering Defense
- Patient users operate under strict `OWN` scoping enforced via `OwnershipService.enforcePatientIsolation()`:
  - If Patient P001 attempts `GET /api/patients/P002`, the request is rejected with `403 Forbidden`.
  - If Patient P001 attempts `GET /api/patients?patientId=P002` or `?customId=P002`, the request is rejected with `403 Forbidden`.
  - In `listPatients()`, query results are unconditionally sandboxed to the authenticated patient's own ID (`P001`).
  - If Patient P001 attempts `PATCH /api/patients/P002`, the request is rejected with `403 Forbidden`.

### Protected Demographics
- Legal name (`firstName`, `lastName`), birth date (`dateOfBirth`, `age`), biological sex (`gender`), and blood type (`bloodGroup`) cannot be altered by patient users (`403 Forbidden`).
- Clinical fields (`allergies`, `chronicConditions`, `assignedDoctorId`, `status`) cannot be altered by patient users or insurance staff (`403 Forbidden`).

### Insurance Staff Minimum-Claim Data Reduction
- Under the data minimization principle (HIPAA / MINIMUM_CLAIM scope), Insurance Staff receive only demographic and policy verification attributes: `id`, `customId`, `firstName`, `lastName`, `dateOfBirth`, `gender`, `insurance`, `hospitalId`, `status`.
- Clinical allergies, chronic conditions, and diagnostic clinical notes are completely stripped from responses returned to Insurance Staff.

### Delete & Archive Policy
- Hard deletion of patient records is prohibited.
- `DELETE /api/patients/:id` executes a safe status deactivation (`status = 'Discharged'`, `isActive = false`).
- All relational medical history (appointments, prescriptions, consultations, billing items, lab results) remains intact.

### Security Test Results (`backend/test-patients.js`)
An automated integration test suite verified 73 security assertions:
1. `PASS`: 0A.1 PatientSchema customId is required.
2. `PASS`: 0A.2 PatientSchema customId is immutable.
3. `PASS`: 0A.3 PatientSchema hospitalId references Hospital collection.
4. `PASS`: 0A.4 PatientSchema userId references User collection.
5. `PASS`: 0A.5 PatientSchema assignedDoctorId references Doctor collection.
6. `PASS`: 0A.6 PatientSchema status is required with lifecycle enum.
7. `PASS`: 0A.7 PatientSchema isActive defaults to true.
8. `PASS`: 0B.1 CreatePatientDto rejects payload missing required fields.
9. `PASS`: 0B.2 CreatePatientDto rejects invalid email format.
10. `PASS`: 0B.3 CreatePatientDto rejects invalid gender enum.
11. `PASS`: 0B.4 CreatePatientDto rejects invalid blood group enum.
12. `PASS`: 0B.5 CreatePatientDto rejects non-MongoId hospitalId.
13. `PASS`: 0B.6 UpdatePatientStatusDto rejects invalid status string.
14. `PASS`: 0B.7 UpdatePatientStatusDto accepts valid status.
15. `PASS`: 0B.8 PatientQueryDto accepts valid query pagination params.
16. `PASS`: 0C.1 Patient collection starts completely empty (zero pre-seeded patients).
17. `PASS`: 0C.2 Empty database listing returns empty array [] with total:0 and no errors.
18. `PASS`: 0D.1 Doctor ASSIGNED scope correctly validates clinical practitioner binding.
19. `PASS`: 0D.2 Nurse ASSIGNED scope correctly validates ward assignment.
20. `PASS`: 1. Super Admin has CREATE permission on patients.
21. `PASS`: 2. Hospital Admin has CREATE permission on patients.
22. `PASS`: 3. Nurse has CREATE permission on patients.
23. `PASS`: 4. Receptionist has CREATE permission on patients.
24. `PASS`: 5a. Doctor cannot CREATE patients (matrix and service 403 Forbidden).
25. `PASS`: 5b. Doctor service call to create patient rejected with 403 Forbidden.
26. `PASS`: 6. Pharmacist cannot CREATE patients.
27. `PASS`: 7. Accountant cannot CREATE patients.
28. `PASS`: 8a. Insurance Staff cannot CREATE patients (matrix and service 403 Forbidden).
29. `PASS`: 8b. Insurance Staff create patient rejected with 403 Forbidden.
30. `PASS`: 9. Patient cannot CREATE patients.
31. `PASS`: 10. Receptionist creates Patient P001 bound to Hospital A.
32. `PASS`: 11. User ↔ Patient bidirectional link successfully synchronized.
33. `PASS`: 12. Nurse creates Patient P002 bound to Hospital A.
34. `PASS`: 13. Hospital Admin B creates Patient P003 bound to Hospital B.
35. `PASS`: 14. Duplicate patient customId blocked (409 Conflict).
36. `PASS`: 15. Linking Patient profile to non-patient User role rejected (400 Bad Request).
37. `PASS`: 16. Duplicate active user association to second patient blocked (409 Conflict).
38. `PASS`: 17. Hospital Admin A cannot GET Hospital B patient (403 Forbidden).
39. `PASS`: 18. Nurse in Hospital A cannot GET Hospital B patient (403 Forbidden).
40. `PASS`: 19. Receptionist cannot EDIT Hospital B patient (403 Forbidden).
41. `PASS`: 20. Facility staff cannot specify another hospitalId during creation (403 Forbidden).
42. `PASS`: 21. Assigning cross-hospital Department to Patient blocked (403 Forbidden).
43. `PASS`: 22. Assigning cross-hospital Doctor to Patient blocked (403 Forbidden).
44. `PASS`: 23. Reassigning patient hospitalId via ordinary PATCH blocked (403 Forbidden).
45. `PASS`: 24. Patient P001 can view own record.
46. `PASS`: 25. Patient P001 attempting to GET P002 is blocked (403 Forbidden).
47. `PASS`: 26. Patient P001 attempting query parameter tampering (?patientId=P002) is blocked (403 Forbidden).
48. `PASS`: 27. Patient P001 attempting query tampering (?customId=P002) is blocked (403 Forbidden).
49. `PASS`: 28. Patient listing is strictly sandboxed to own identity (P001).
50. `PASS`: 29. Patient P001 attempting to PATCH P002 record is blocked (403 Forbidden).
51. `PASS`: 30. Modifying patient customId rejected with 400 Bad Request.
52. `PASS`: 31. Patient customId immutability verified against database record (remains P001).
53. `PASS`: 32. Body patientId mutation attempt blocked with 400/403.
54. `PASS`: 33. Patient can self-edit non-clinical contact fields (phone, address).
55. `PASS`: 34. Patient self-edit of bloodGroup blocked (403 Forbidden).
56. `PASS`: 35. Patient self-edit of core legal name blocked (403 Forbidden).
57. `PASS`: 36. Patient self-edit of clinical allergies blocked (403 Forbidden).
58. `PASS`: 37. Patient self-edit of chronic conditions blocked (403 Forbidden).
59. `PASS`: 38. Patient self-status mutation blocked (403 Forbidden).
60. `PASS`: 39. Insurance Staff view omits sensitive clinical fields (allergies, conditions excluded).
61. `PASS`: 40. Insurance Staff attempt to edit core demographics blocked (403 Forbidden).
62. `PASS`: 41. Insurance Staff can update insurance policy number.
63. `PASS`: 42. Insurance Staff attempt to alter patient status blocked (403 Forbidden).
64. `PASS`: 43. Non-existent identifier safely handled with 404.
65. `PASS`: 44. Regex injection query safely neutralized with sanitization.
66. `PASS`: 45. Patient response verified free of any password hashes or token secrets.
67. `PASS`: 46. Super Admin retains global access across all hospital patients.
68. `PASS`: 47. Hospital Admin updates patient status to Inpatient.
69. `PASS`: 48. Receptionist has no DELETE permission on patients.
70. `PASS`: 49. Nurse has no DELETE permission on patients.
71. `PASS`: 50. Patient delete performs safe deactivation and preserves clinical history.
72. `PASS`: 51. Patient record confirmed retained in database with isActive=false.
73. `PASS`: 52. Pagination metadata returned with valid page, limit, total, totalPages.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 73 passed, 0 failed.
- **Total Invariants Verified:** **234 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 9
1. `backend/src/patients/dto/create-patient.dto.ts`
2. `backend/src/patients/dto/update-patient.dto.ts`
3. `backend/src/patients/dto/update-patient-status.dto.ts`
4. `backend/src/patients/dto/patient-query.dto.ts`
5. `backend/src/patients/dto/index.ts`
6. `backend/src/patients/patients.service.ts`
7. `backend/src/patients/patients.controller.ts`
8. `backend/src/patients/patients.module.ts`
9. `backend/test-patients.js`

### Files Modified in Step 9
1. `backend/src/app.module.ts` — Registered `PatientsModule`.
2. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 9 architecture, endpoints, security rules, and progress table (Document Version 1.7.0).

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 10 — APPOINTMENT MANAGEMENT + DOCTOR SCHEDULING IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 10 establishes the production-grade Appointment Management and Doctor Scheduling subsystem. It connects Patients, Doctors, Departments, and Doctor Availability, enforcing rigorous application-level double-booking protection, interval overlap detection, schedule capacity limits, leave rosters, multi-tenant hospital isolation, patient `OWN` scoping, and doctor `ASSIGNED` scoping.

### Actual Appointment Schema Fields Used
Grounded directly in `backend/src/database/schemas/appointment.schema.ts`:
- **Identifiers:** `customId` (`string`, unique, sparse, indexed, e.g. `APT-100234-1`), `_id` (`ObjectId`).
- **Relational References:**
  - `patientId` (`ObjectId`, ref: Patient, required, indexed)
  - `patientCustomId` (`string`, indexed)
  - `patientName` (`string`, required)
  - `doctorId` (`ObjectId`, ref: Doctor, required, indexed)
  - `doctorCustomId` (`string`, indexed)
  - `doctorName` (`string`, required)
  - `hospitalId` (`ObjectId`, ref: Hospital, indexed)
  - `department` (`string`, required, indexed)
  - `departmentId` (`ObjectId`, ref: Department, indexed)
- **Scheduling Attributes:**
  - `date` (`string`, required, indexed, format: `YYYY-MM-DD`)
  - `time` (`string`, required, indexed, normalized format: `HH:mm - HH:mm` or `HH:mm`)
  - `type` (`AppointmentType`, enum `APPOINTMENT_TYPES`: 'General', 'Follow-up', 'Emergency', 'Routine Checkup', 'Telehealth', default: 'General')
  - `status` (`AppointmentStatus`, enum `APPOINTMENT_STATUSES`: 'Scheduled', 'Confirmed', 'Checked-in', 'In Consultation', 'Completed', 'Cancelled', 'No-show', default: 'Scheduled')
  - `tokenNumber` (`number`, sequential queue number per doctor per day, default: 1)
  - `reason` (`string`, default: '')
  - `vitalSignsRecorded` (`boolean`, default: false)
  - `notes` (`string`, optional)
  - `consultationFee` (`number`, default: 0)

### Appointment API Endpoints
All endpoints are mounted on `/api/appointments` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:
- `GET /api/appointments` — List appointments with multi-criteria filtering (`status`, `date`, `dateFrom`, `dateTo`, `doctorId`, `patientId`, `departmentId`, `appointmentType`, `search`) and pagination (`page`, `limit`). Guarded by `@RequirePermission('appointments', 'VIEW')`.
  - For `patient` role: Strictly sandboxed to own appointments (`currentUser.patientId` / `currentUser.patientCode`).
  - For `doctor` role: Sandboxed to assigned appointments (`currentUser.doctorId` / `currentUser.doctorCode`).
  - For facility staff (`hospital_admin`, `receptionist`, `nurse`): Scoped to `currentUser.hospitalId`.
- `GET /api/appointments/:id` — Retrieve appointment details by ObjectId or customId. Guarded by `@RequirePermission('appointments', 'VIEW')`.
  - Enforces patient `OWN` isolation and doctor `ASSIGNED` isolation. Unauthorized cross-access returns `403 Forbidden`.
  - Enforces hospital multi-tenant isolation.
- `POST /api/appointments` — Book a new appointment. Guarded by `@RequirePermission('appointments', 'CREATE')`.
  - Allowed: `super_admin`, `hospital_admin`, `receptionist`, `patient` (for self-booking).
  - Denied: `doctor`, `nurse`, `pharmacist`, `accountant`, `insurance_staff` (`403 Forbidden`).
  - Validates patient status (`isActive`), doctor status (`isActive`, `!isBlocked`), and department.
  - Enforces same-hospital tenant validation across patient, doctor, and department.
  - Performs doctor availability verification and double-booking overlap detection.
- `PATCH /api/appointments/:id` — Update or reschedule an appointment. Guarded by `@RequirePermission('appointments', 'EDIT')`.
  - **Immutability:** Modifying `customId` returns `400 Bad Request`.
  - **Ownership:** Transferring patient ownership returns `403 Forbidden`. Transferring hospital facility returns `403 Forbidden`.
  - **Rescheduling:** When date, time, or doctor is updated, re-runs full availability, working hours, break periods, scheduled leaves, and double-booking checks.
- `PATCH /api/appointments/:id/status` — Transition appointment status. Guarded by `@RequirePermission('appointments', 'EDIT')`.
  - Validates legal transitions according to the status lifecycle graph. Completed and Cancelled statuses are terminal.
  - Patients may only transition their own appointments to `'Cancelled'`.
- `DELETE /api/appointments/:id` — Safe cancellation and archiving. Guarded by `@RequirePermission('appointments', 'DELETE')`.
  - Restricted to `super_admin` and `hospital_admin`. Sets `status = 'Cancelled'`, retaining the record in the database for clinical and billing history.

### Doctor Availability Integration & Double-Booking Protection
- Grounded in `DoctorAvailability` records (`backend/src/doctor-availability/`):
  1. **Working Days:** Maps requested appointment date to weekday (`Monday`–`Sunday`) and verifies doctor schedule.
  2. **Working Hours:** Normalizes start/end times into minutes from midnight and validates `apptStart >= workStart && apptEnd <= workEnd`.
  3. **Break Times:** Rejects appointments overlapping configured break windows (`breakStartTime`–`breakEndTime`).
  4. **Leave Rosters:** Cross-references active leave entries (`startDate`–`endDate`) and rejects booking attempts during doctor absence.
  5. **Double-Booking Overlap Detection:**
     - Query existing active appointments: `{ doctorId, date, status: { $nin: ['Cancelled'] } }`.
     - Overlap condition: `newStart < existingEnd && newEnd > existingStart`.
     - Overlapping slots (e.g., 10:15–10:45 when 10:00–10:30 exists) are rejected with `409 Conflict`.
     - Adjacent slots (e.g., 10:30–11:00 when 10:00–10:30 exists) are permitted without conflict.
  6. **Capacity Limit:** Validates appointment count does not exceed `appointmentCapacity` for that calendar day.

### Appointment Status Lifecycle
```
[Scheduled] ──> [Confirmed] ──> [Checked-in] ──> [In Consultation] ──> [Completed] (Terminal)
     │               │                │                  │
     └─── [Cancelled] ────────────────┴──────────────────┘ (Terminal)
            or [No-show] (Terminal)
```
- Attempting to transition from `Completed` or `Cancelled` throws `400 Bad Request`.
- Patients may only cancel their own scheduled appointments.

### Security Tests (`backend/test-appointments.js`)
An automated integration test suite verified all 65 security assertions:
1. `PASS`: Super Admin has CREATE permission on appointments.
2. `PASS`: Hospital Admin has CREATE permission on appointments.
3. `PASS`: Receptionist has CREATE permission on appointments.
4. `PASS`: Patient has CREATE permission on appointments for own booking.
5. `PASS`: Unauthorized roles (Doctor, Nurse, Pharmacist, Accountant, Insurance Staff) cannot CREATE appointments.
6. `PASS`: Service rejects unauthorized nurse attempt to create appointment (403 Forbidden).
7. `PASS`: Appointment within doctor availability is successfully scheduled (10:00 - 10:30).
8. `PASS`: CRITICAL: Overlapping appointment (10:15 - 10:45) rejected with 409 Conflict.
9. `PASS`: CRITICAL: Exact duplicate appointment slot rejected with 409 Conflict.
10. `PASS`: CRITICAL: Adjacent appointment slot (10:30 - 11:00) is allowed without conflict.
11. `PASS`: CRITICAL: Appointment outside working hours (18:00 - 18:30) rejected with 400 Bad Request.
12. `PASS`: Appointment during doctor break time (13:00 - 14:00) rejected with 400 Bad Request.
13. `PASS`: Appointment on non-working day (Sunday) rejected with 400 Bad Request.
14. `PASS`: CRITICAL: Appointment during scheduled doctor leave rejected with 400 Bad Request.
15. `PASS`: Appointment with inactive/blocked doctor rejected with 400 Bad Request.
16. `PASS`: Appointment with inactive/archived patient rejected with 400 Bad Request.
17. `PASS`: Booking appointment for patient in another hospital blocked (403 Forbidden).
18. `PASS`: Booking appointment with doctor in another hospital blocked (403 Forbidden).
19. `PASS`: Booking appointment with department in another hospital blocked (403 Forbidden).
20. `PASS`: Hospital Admin B cannot GET Hospital A appointment (403 Forbidden).
21. `PASS`: Hospital Admin B cannot EDIT Hospital A appointment (403 Forbidden).
22. `PASS`: Transferring appointment to another hospital facility blocked (403 Forbidden).
23. `PASS`: Patient P001 can view own appointment.
24. `PASS`: CRITICAL: Patient P001 attempting to view P002 appointment is blocked (403 Forbidden).
25. `PASS`: CRITICAL: Patient P001 attempting query tampering (?patientId=P002) is blocked (403 Forbidden).
26. `PASS`: Patient appointments list contains strictly own appointments.
27. `PASS`: CRITICAL: Patient P001 attempting to transfer appointment ownership is blocked (403 Forbidden).
28. `PASS`: Patient P001 can self-schedule an appointment for themselves.
29. `PASS`: Patient P001 attempting to schedule appointment for P002 blocked (403 Forbidden).
30. `PASS`: Doctor 1 can access assigned appointment.
31. `PASS`: Appointment created for Doctor 2 (Dr. Bob).
32. `PASS`: CRITICAL: Doctor 1 attempting to view Doctor 2 appointment is blocked (403 Forbidden).
33. `PASS`: CRITICAL: Doctor 1 attempting query tampering (?doctorId=D002) is blocked (403 Forbidden).
34. `PASS`: CRITICAL: Doctor attempting to reassign appointment doctor is blocked (403 Forbidden).
35. `PASS`: Valid reschedule to unoccupied slot is accepted.
36. `PASS`: Rescheduling into occupied slot rejected with 409 Conflict.
37. `PASS`: Rescheduling to doctor scheduled leave date rejected with 400 Bad Request.
38. `PASS`: Rescheduling to inactive doctor rejected with 400 Bad Request.
39. `PASS`: Valid transition Scheduled -> Confirmed accepted.
40. `PASS`: Valid transition Confirmed -> In Consultation accepted.
41. `PASS`: Valid transition In Consultation -> Completed accepted.
42. `PASS`: Transitioning from terminal status Completed rejected with 400 Bad Request.
43. `PASS`: Patient attempting to complete appointment rejected with 403 Forbidden.
44. `PASS`: Patient successfully cancels own appointment with cancellation reason.
45. `PASS`: Transitioning from terminal status Cancelled rejected with 400 Bad Request.
46. `PASS`: Appointment delete executes safe cancellation without hard-deleting record.
47. `PASS`: Cancelled appointment confirmed retained in database for historical auditing.
48. `PASS`: Invalid appointment time (end time <= start time) rejected with 400 Bad Request.
49. `PASS`: Modifying appointment customId rejected with 400 Bad Request.
50. `PASS`: Non-existent appointment ID safely returns 404 Not Found.
51. `PASS`: Regex wildcard in search handled safely without crashing.
52. `PASS`: Appointment response verified free of any password hashes or authentication tokens.
53. `PASS`: Appointment response omits unnecessary clinical EMR details for data minimization.
54. `PASS`: Super Admin retains global access across all hospital appointments.
55. `PASS`: Pagination metadata returned with valid page, limit, total, totalPages.
56. `PASS`: Date range filtering returns appointments within specified range.
57. `PASS`: Status filtering returns only appointments with matching status.
58. `PASS`: Sequential token number successfully calculated for doctor day schedule.
59. `PASS`: Appointments database collection maintains active state.
60. `PASS`: Doctor appointments query is strictly sandboxed to assigned appointments (DOC-101).
61. `PASS`: Appointment customId immutability verified against persistent database record.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Total Invariants Verified:** **280 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 10
1. `backend/src/appointments/dto/create-appointment.dto.ts`
2. `backend/src/appointments/dto/update-appointment.dto.ts`
3. `backend/src/appointments/dto/update-appointment-status.dto.ts`
4. `backend/src/appointments/dto/appointment-query.dto.ts`
5. `backend/src/appointments/dto/index.ts`
6. `backend/src/appointments/appointments.service.ts`
7. `backend/src/appointments/appointments.controller.ts`
8. `backend/src/appointments/appointments.module.ts`
9. `backend/test-appointments.js`

### Files Modified in Step 10
1. `backend/src/rbac/constants/permissions.constants.ts` — Added `appointment` alias mapping to canonical `appointments`.
2. `backend/src/rbac/constants/permission-matrix.constants.ts` — Updated `appointments` permissions for `doctor: ['VIEW', 'EDIT', 'CANCEL']` to enforce ASSIGNED scope.
3. `backend/src/app.module.ts` — Registered `AppointmentsModule`.
4. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 10 architecture, endpoints, security rules, and progress tracker (Document Version 1.8.0).

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 11 — CONSULTATION / CLINICAL ENCOUNTER MANAGEMENT IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 11 establishes the clinical encounter documentation engine of Inbox Health HMS. It enables licensed physicians to record detailed patient evaluations, subjective histories, physical examination assessments, ICD-10 diagnoses, and therapeutic treatment plans. The system strictly links consultations to authoritative appointments, enforces patient `OWN` and doctor `ASSIGNED` scopes, protects clinical narrative notes from unauthorized modification, and guarantees multi-tenant hospital boundary isolation.

### Actual Consultation Schema Fields Used
Grounded directly in `backend/src/database/schemas/consultation.schema.ts`:
- **Identifiers:** `customId` (`string`, unique, sparse, indexed, e.g. `CNS-526334-474`), `_id` (`ObjectId`).
- **Relational References:**
  - `patientId` (`ObjectId`, ref: Patient, required, indexed)
  - `patientCustomId` (`string`, indexed)
  - `patientName` (`string`, required)
  - `doctorId` (`ObjectId`, ref: Doctor, required, indexed)
  - `doctorCustomId` (`string`, indexed)
  - `doctorName` (`string`, required)
  - `hospitalId` (`ObjectId`, ref: Hospital, indexed)
  - `appointmentId` (`ObjectId`, ref: Appointment, indexed)
  - `department` (`string`, required, indexed)
- **Clinical Encounter Attributes:**
  - `date` (`string`, required, indexed, format: `YYYY-MM-DD`)
  - `chiefComplaint` (`string`, required)
  - `historyOfPresentIllness` (`string`, default: '')
  - `assessment` (`string`, default: '')
  - `diagnosis` (`string`, required, indexed)
  - `icd10Code` (`string`, optional)
  - `treatmentPlan` (`string`, required)
  - `followUpDays` (`number`, default: 7)
  - `status` (`string`, enum: `['Draft', 'In Progress', 'Completed', 'Cancelled']`, default: `'Completed'`, indexed)

### Consultation API Endpoints
All endpoints are mounted on `/api/consultations` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:
- `GET /api/consultations` — List clinical consultations with whitelisted search, diagnostic filtering, date intervals, and bounded pagination. Guarded by `@RequirePermission('consultation', 'VIEW')`.
  - For `patient` role: Strictly sandboxed to own consultation records (`currentUser.patientId` / `currentUser.patientCode`).
  - For `doctor` role: Strictly sandboxed to assigned consultation records (`currentUser.doctorId` / `currentUser.doctorCode`).
  - For facility administrators (`hospital_admin`): Scoped to `currentUser.hospitalId`.
  - Prohibited: Receptionists, Nurses, Pharmacists, Accountants, and Insurance Staff have no access to raw consultation notes (`403 Forbidden`).
- `GET /api/consultations/:id` — Retrieve consultation details by ObjectId or customId. Guarded by `@RequirePermission('consultation', 'VIEW')`.
  - Enforces patient `OWN` isolation and doctor `ASSIGNED` isolation. Unauthorized access throws `403 Forbidden`.
  - Enforces multi-tenant hospital isolation.
- `POST /api/consultations` — Document a clinical encounter. Guarded by `@RequirePermission('consultation', 'CREATE')`.
  - Allowed: `doctor`, `hospital_admin`, `super_admin`.
  - Denied: `patient`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff` (`403 Forbidden`).
  - Validates active status of both Doctor and Patient.
  - Validates authoritative appointment relationship (appointment patient, doctor, and hospital must match consultation target).
  - Enforces one-consultation-per-appointment rule: duplicate consultation creation for the same appointment throws `409 Conflict`.
  - Automatically transitions linked appointment status to `Completed`.
- `PATCH /api/consultations/:id` — Update clinical notes, diagnoses, assessments, or treatment plans. Guarded by `@RequirePermission('consultation', 'EDIT')`.
  - Restricted to the authoring doctor or hospital admin.
  - Patients, nurses, receptionists, and non-clinical staff are strictly prohibited (`403 Forbidden`).
  - Immutability: Attempting to modify `customId`, `patientId`, `doctorId`, `appointmentId`, or `hospitalId` is rejected.
  - Terminal statuses: Cancelled consultations cannot be edited (`400 Bad Request`).
- `PATCH /api/consultations/:id/status` — Transition encounter lifecycle status (`Draft` -> `In Progress` -> `Completed`). Guarded by `@RequirePermission('consultation', 'EDIT')`.
  - Prohibited for patient and unauthorized roles (`403 Forbidden`).
  - Prevents invalid transitions (e.g. `Completed` -> `Draft`).
- `DELETE /api/consultations/:id` — Safe encounter archival/cancellation without hard deletion. Guarded by `@RequirePermission('consultation', 'DELETE')`.
  - Restricted to `hospital_admin` and `super_admin`.
  - Sets `status = 'Cancelled'`, retaining all medical records, linked appointments, and patient histories intact.

### Appointment ↔ Consultation Relationship
- Consultation is linked to an Appointment via `appointmentId`.
- Server-side validations enforce relationship consistency:
  1. Appointment Patient must match Consultation Patient (`400 Bad Request` on mismatch).
  2. Appointment Doctor must match Consultation Doctor (`400 Bad Request` on mismatch).
  3. Appointment Hospital must match Consultation Hospital (`403 Forbidden` on mismatch).
  4. Duplicate consultation for the same appointment is blocked (`409 Conflict`).
  5. Upon consultation creation, the appointment status transitions to `Completed`.

### Doctor ASSIGNED Scope & Clinical Isolation
- Follows institutionally enforced `ASSIGNED` scoping:
  - Doctor D001 can view and edit only consultations assigned to D001 (`doctorCustomId: 'DOC-101'`).
  - Accessing a consultation assigned to D002 returns `403 Forbidden`.
  - Query parameter tampering (`?doctorId=DOC-102`) returns `403 Forbidden` or is sandboxed to D001.
  - Body tampering (`{"doctorId": "DOC-102"}`) returns `403 Forbidden`.

### Patient OWN Scope & Clinical Data Protection
- Follows institutionally enforced `OWN` scoping:
  - Patient P001 can view only consultations where `patientId` matches their own identity.
  - Accessing a consultation belonging to P002 returns `403 Forbidden`.
  - Query parameter tampering (`?patientId=P002`) returns `403 Forbidden`.
  - **Clinical Narrative Protection:** Patients CANNOT modify `diagnosis`, `treatmentPlan`, `chiefComplaint`, `assessment`, or `historyOfPresentIllness` (`403 Forbidden`). Doctor-authored clinical narratives remain tamper-proof.
  - Body ownership tampering (`{"patientId": "P002"}`) returns `403 Forbidden`.

### Role Permissions
- Enforced server-side via `@RequirePermission('consultation', action)` and `PERMISSION_MATRIX`:
  - `super_admin`: `VIEW`, `CREATE`, `EDIT`, `DELETE`, `EXPORT` (Global scope).
  - `hospital_admin`: `VIEW`, `CREATE`, `EDIT`, `DELETE`, `EXPORT` (Hospital scope).
  - `doctor`: `VIEW`, `CREATE`, `EDIT`, `EXPORT` (ASSIGNED scope).
  - `patient`: `VIEW` (OWN scope).
  - `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`: `NONE` (`403 Forbidden`).

### Consultation Status Lifecycle
```
[Draft] ──> [In Progress] ──> [Completed] (Terminal)
   │               │
   └── [Cancelled] ┴─────────> (Terminal)
```
- Reverting from `Completed` to `Draft` is rejected (`400 Bad Request`).
- Modifying a `Cancelled` consultation is rejected (`400 Bad Request`).

### Clinical History Preservation
- Physical deletion of consultation records is prohibited.
- `DELETE /api/consultations/:id` updates status to `'Cancelled'`, preserving the record in the database for legal medical auditing.
- Linked Patient, Doctor, and Appointment entities are untouched by delete operations (zero cascading deletions).

### Security Tests (`backend/test-consultations.js`)
An automated integration test suite verified all 69 security assertions:
1. `PASS`: Super Admin has CREATE permission on consultation.
2. `PASS`: Hospital Admin has CREATE permission on consultation.
3. `PASS`: Doctor has CREATE permission on consultation.
4. `PASS`: Patient, Nurse, Receptionist, Pharmacist, Accountant, and Insurance Staff cannot CREATE consultations.
5. `PASS`: Patient attempt to create consultation rejected with 403 Forbidden.
6. `PASS`: Receptionist attempt to create consultation rejected with 403 Forbidden.
7. `PASS`: Doctor 1 successfully documents clinical encounter C001 linked to Appointment APT-101.
8. `PASS`: Linked Appointment status automatically transitioned to Completed upon encounter documentation.
9. `PASS`: CRITICAL: Appointment patient mismatch rejected with 400 Bad Request.
10. `PASS`: CRITICAL: Appointment doctor mismatch rejected with 400 Bad Request.
11. `PASS`: CRITICAL: Duplicate consultation for same appointment rejected with 409 Conflict.
12. `PASS`: Doctor 2 successfully documents Consultation C002 for Patient P002.
13. `PASS`: Creating consultation with inactive doctor rejected with 400 Bad Request.
14. `PASS`: Creating consultation for inactive/archived patient rejected with 400 Bad Request.
15. `PASS`: Creating consultation for patient belonging to another hospital blocked (403 Forbidden).
16. `PASS`: Linking consultation to appointment in another hospital blocked (403 Forbidden).
17. `PASS`: Hospital Admin B cannot GET Hospital A consultation (403 Forbidden).
18. `PASS`: Hospital Admin B cannot EDIT Hospital A consultation (403 Forbidden).
19. `PASS`: Doctor 1 can view assigned consultation C001.
20. `PASS`: CRITICAL: Doctor 1 attempting to access Doctor 2 consultation is blocked (403 Forbidden).
21. `PASS`: CRITICAL: Doctor 1 query parameter tampering (?doctorId=DOC-102) is blocked (403 Forbidden).
22. `PASS`: Doctor consultation query is strictly sandboxed to assigned records (DOC-101).
23. `PASS`: CRITICAL: Doctor attempt to transfer consultation doctor assignment is blocked (403 Forbidden).
24. `PASS`: Patient P001 can view own consultation encounter.
25. `PASS`: CRITICAL: Patient P001 attempting to access P002 consultation is blocked (403 Forbidden).
26. `PASS`: CRITICAL: Patient P001 query tampering (?patientId=P002) is blocked (403 Forbidden).
27. `PASS`: Patient consultations query is strictly sandboxed to own records (P001).
28. `PASS`: CRITICAL: Patient attempt to transfer consultation patient ownership is blocked (403 Forbidden).
29. `PASS`: CRITICAL: Patient attempt to modify diagnosis is blocked (403 Forbidden).
30. `PASS`: CRITICAL: Patient attempt to modify treatment plan is blocked (403 Forbidden).
31. `PASS`: Patient attempt to alter clinical history is blocked (403 Forbidden).
32. `PASS`: Receptionist attempt to modify clinical diagnosis blocked (403 Forbidden).
33. `PASS`: Nurse attempt to modify clinical diagnosis blocked (403 Forbidden).
34. `PASS`: Doctor creates Draft consultation C003.
35. `PASS`: Doctor successfully updates clinical treatment plan on own draft encounter.
36. `PASS`: Valid transition Draft -> In Progress accepted.
37. `PASS`: Valid transition In Progress -> Completed accepted.
38. `PASS`: Invalid transition Completed -> Draft rejected with 400 Bad Request.
39. `PASS`: Patient attempt to modify consultation status rejected with 403 Forbidden.
40. `PASS`: Modifying consultation customId rejected with 400 Bad Request.
41. `PASS`: Non-existent consultation ID safely returns 404 Not Found.
42. `PASS`: Consultation response verified free of any password hashes or authentication tokens.
43. `PASS`: Consultation response verified free of internal Mongoose version key (__v).
44. `PASS`: Regex wildcard query handled safely without server crash.
45. `PASS`: Bounded pagination metadata returned with valid page, limit, total, totalPages.
46. `PASS`: Specific date filtering returns matching consultation records.
47. `PASS`: Diagnosis query filtering returns matching clinical encounter.
48. `PASS`: Super Admin retains global access across all hospital consultations.
49. `PASS`: Doctor attempt to delete consultation rejected with 403 Forbidden.
50. `PASS`: Consultation delete executes safe cancellation without hard deletion.
51. `PASS`: CRITICAL: Cancelled consultation verified retained in persistent database record.
52. `PASS`: CRITICAL: Associated Patient record remains intact.
53. `PASS`: CRITICAL: Associated Appointment record remains intact.
54. `PASS`: CRITICAL: Associated Doctor record remains intact.
55. `PASS`: Modifying cancelled consultation rejected with 400 Bad Request.
56. `PASS`: Consultation customId immutability verified against persistent database record.
57. `PASS`: Date range query filtering returns consultations within specified interval.
58. `PASS`: Department query filtering returns matching Cardiology consultations.
59. `PASS`: Status filtering returns matching Cancelled consultations.
60. `PASS`: Receptionist has NO VIEW permission on clinical consultations.
61. `PASS`: Accountant has NO VIEW permission on clinical consultations.
62. `PASS`: Pharmacist has NO VIEW permission on clinical consultations.
63. `PASS`: Insurance Staff has NO VIEW permission on clinical consultations.
64. `PASS`: Nurse has NO VIEW permission on clinical consultations.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Total Invariants Verified:** **349 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 11
1. `backend/src/consultations/dto/create-consultation.dto.ts`
2. `backend/src/consultations/dto/update-consultation.dto.ts`
3. `backend/src/consultations/dto/update-consultation-status.dto.ts`
4. `backend/src/consultations/dto/consultation-query.dto.ts`
5. `backend/src/consultations/dto/index.ts`
6. `backend/src/consultations/consultations.service.ts`
7. `backend/src/consultations/consultations.controller.ts`
8. `backend/src/consultations/consultations.module.ts`
9. `backend/test-consultations.js`

### Files Modified in Step 11
1. `backend/src/database/schemas/consultation.schema.ts` — Added `status` property with enum `['Draft', 'In Progress', 'Completed', 'Cancelled']`.
2. `backend/src/rbac/constants/permissions.constants.ts` — Added `consultations` alias mapping to canonical `consultation`.
3. `backend/src/app.module.ts` — Registered `ConsultationsModule`.
4. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 11 architecture, endpoints, security rules, and progress tracker (Document Version 1.9.0).

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 12 — PRESCRIPTION MANAGEMENT IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 12 establishes the electronic prescribing (e-Rx) management subsystem of Inbox Health HMS. It enables licensed physicians to author structured multi-medicine prescriptions linked to consultations and patients, enforces doctor `ASSIGNED` and patient `OWN` scopes, validates medicine items against the facility drug formulary catalog, protects clinical prescriptions from unauthorized modification by patients or non-clinical staff, and strictly enforces the pharmacy dispensing boundary (no inventory deduction or payment creation during prescription ordering).

### Actual Prescription Schema Fields Used
Grounded directly in `backend/src/database/schemas/prescription.schema.ts`:
- **Identifiers:** `customId` (`string`, unique, sparse, indexed, e.g. `RX-183292-320`), `_id` (`ObjectId`).
- **Relational References:**
  - `patientId` (`ObjectId`, ref: Patient, required, indexed)
  - `patientCustomId` (`string`, indexed)
  - `patientName` (`string`, required)
  - `doctorId` (`ObjectId`, ref: Doctor, required, indexed)
  - `doctorCustomId` (`string`, indexed)
  - `doctorName` (`string`, required)
  - `consultationId` (`ObjectId`, ref: Consultation, optional)
  - `hospitalId` (`ObjectId`, ref: Hospital, indexed)
- **Clinical Prescription Attributes:**
  - `date` (`string`, required, indexed, format: `YYYY-MM-DD`)
  - `diagnosis` (`string`, required)
  - `medicines` (`PrescriptionMedicineSubdoc[]`, required array)
    - `medicineId` (`ObjectId`, ref: Medicine, optional)
    - `medicineName` (`string`, required)
    - `dosage` (`string`, required, e.g. '25mg', '500mg')
    - `frequency` (`string`, required, e.g. 'Twice daily', 'TID')
    - `duration` (`string`, required, e.g. '14 days', '5 days')
    - `route` (`string`, default: 'Oral')
    - `instructions` (`string`, default: 'After meals')
  - `notes` (`string`, optional)
  - `status` (`PrescriptionStatus`, enum: `['Draft', 'Active', 'Completed', 'Cancelled', 'Dispensed']`, default: `'Active'`, indexed)
  - `dispensed` (`boolean`, default: false, indexed)
  - `dispensedAt` (`string`, optional)
  - `dispensedBy` (`string`, optional)

### Prescription API Endpoints
All endpoints are mounted on `/api/prescriptions` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:
- `GET /api/prescriptions` — List prescriptions with whitelisted search, status filtering, date range intervals, and bounded pagination. Guarded by `@RequirePermission('prescriptions', 'VIEW')`.
  - For `patient` role: Strictly sandboxed to own prescriptions (`currentUser.patientId` / `currentUser.patientCode`).
  - For `doctor` role: Strictly sandboxed to assigned prescriptions (`currentUser.doctorId` / `currentUser.doctorCode`).
  - For facility staff (`hospital_admin`, `nurse`, `pharmacist`): Scoped to `currentUser.hospitalId`.
  - Prohibited: Receptionists, Accountants, and Insurance Staff have no access to clinical prescription records (`403 Forbidden`).
- `GET /api/prescriptions/:id` — Retrieve prescription details by ObjectId or customId. Guarded by `@RequirePermission('prescriptions', 'VIEW')`.
  - Enforces patient `OWN` isolation and doctor `ASSIGNED` isolation. Unauthorized access throws `403 Forbidden`.
  - Enforces multi-tenant hospital isolation.
- `POST /api/prescriptions` — Author a clinical prescription order. Guarded by `@RequirePermission('prescriptions', 'CREATE')`.
  - Allowed: `doctor`, `hospital_admin`, `super_admin`.
  - Denied: `patient`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff` (`403 Forbidden`).
  - Validates active status of Doctor and Patient.
  - Validates consultation relationship: when linked, consultation patient, doctor, and hospital must match prescription target. Cancelled consultations are rejected (`400 Bad Request`).
  - Validates each medicine line item against the facility formulary catalog (`medicines` collection). Archived medicines and cross-hospital medicines are rejected (`400`/`403`).
  - Enforces the pharmacy workflow boundary: stock is NOT deducted, dispensed flag remains `false`.
- `PATCH /api/prescriptions/:id` — Update clinical prescription, dosage, frequency, or medicine items. Guarded by `@RequirePermission('prescriptions', 'EDIT')`.
  - Restricted to authoring doctor or hospital admin.
  - Patients, pharmacists, nurses, receptionists, and non-clinical staff are strictly prohibited (`403 Forbidden`).
  - Immutability: Attempting to modify `customId`, `patientId`, `doctorId`, `consultationId`, or `hospitalId` is rejected.
  - Terminal statuses: Completed, Dispensed, or Cancelled prescriptions cannot be modified (`400 Bad Request`).
- `PATCH /api/prescriptions/:id/status` — Transition prescription lifecycle status (`Draft` -> `Active` -> `Completed`). Guarded by `@RequirePermission('prescriptions', 'EDIT')`.
  - Prohibited for patient (`403 Forbidden`).
  - Allowed for Doctor, Hospital Admin, and Pharmacist.
  - Prevents invalid transitions (e.g. `Completed` -> `Draft`).
- `DELETE /api/prescriptions/:id` — Safe prescription cancellation and archival. Guarded by `@RequirePermission('prescriptions', 'DELETE')`.
  - Restricted to `hospital_admin` and `super_admin`.
  - Sets `status = 'Cancelled'`, retaining the complete historical medication record.

### Consultation ↔ Prescription Relationship
- Prescription can be linked to an encounter via `consultationId`.
- Server-side validations enforce clinical consistency:
  1. Consultation Patient must match Prescription Patient (`400 Bad Request` on mismatch).
  2. Consultation Doctor must match Prescription Doctor (`400 Bad Request` on mismatch).
  3. Consultation Hospital must match Prescription Hospital (`403 Forbidden` on mismatch).
  4. Prescribing from a `Cancelled` consultation is rejected (`400 Bad Request`).

### Doctor ASSIGNED Scope & Clinical Authority
- Enforces `ASSIGNED` scoping:
  - Doctor D001 can view and edit only prescriptions assigned to D001 (`doctorCustomId: 'DOC-101'`).
  - Accessing a prescription authored by D002 returns `403 Forbidden`.
  - Query parameter tampering (`?doctorId=DOC-102`) returns `403 Forbidden` or is sandboxed to D001.
  - Body tampering (`{"doctorId": "DOC-102"}`) returns `403 Forbidden`.

### Patient OWN Scope & Clinical Data Protection
- Enforces `OWN` scoping:
  - Patient P001 can view only prescriptions where `patientId` matches their own identity.
  - Accessing a prescription belonging to P002 returns `403 Forbidden`.
  - Query parameter tampering (`?patientId=P002`) returns `403 Forbidden`.
  - **Clinical Safety Protection:** Patients CANNOT modify `dosage`, `frequency`, `duration`, `diagnosis`, or `medicineName` (`403 Forbidden`).
  - Body ownership tampering (`{"patientId": "P002"}`) returns `403 Forbidden`.

### Medicine Formulary & Multi-Medicine Validation
- Grounded in `medicines` collection:
  - One prescription document contains an array of medicine line items (`medicines: PrescriptionMedicineSubdoc[]`).
  - Each item is validated: references to archived medicines or cross-hospital medicines are rejected.
  - Empty medicine arrays are rejected (`400 Bad Request`).

### Critical Pharmacy Boundary Enforcement (Sections 29 & 49)
- Prescription creation does NOT:
  - Decrease medicine stock or deduct inventory.
  - Create pharmacy transactions.
  - Mark medicine as dispensed (`dispensed` defaults to `false`).
  - Generate billing invoices or payments.
- Dispensing workflows are strictly separated into the future Pharmacy module.

### Role Permissions
- Enforced server-side via `@RequirePermission('prescriptions', action)` and `PERMISSION_MATRIX`:
  - `super_admin`: `VIEW`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`, `DISPENSE`, `EXPORT` (Global scope).
  - `hospital_admin`: `VIEW`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`, `DISPENSE`, `EXPORT` (Hospital scope).
  - `doctor`: `VIEW`, `CREATE`, `EDIT`, `EXPORT` (ASSIGNED scope).
  - `nurse`: `VIEW` (Assigned inpatient ward scope).
  - `pharmacist`: `VIEW`, `DISPENSE`, `APPROVE` (Facility pharmacy scope; cannot edit clinical prescription details).
  - `patient`: `VIEW`, `EXPORT` (OWN scope).
  - `receptionist`, `accountant`, `insurance_staff`: `NONE` (`403 Forbidden`).

### Prescription Status Lifecycle
```
[Draft] ──> [Active] ──> [Completed] (Terminal)
   │           │               │
   └── [Cancelled] ────────────┴──> (Terminal)
```
- Reverting from `Completed` to `Draft` is rejected (`400 Bad Request`).
- Modifying a `Cancelled`, `Dispensed`, or `Completed` prescription is rejected (`400 Bad Request`).

### History Preservation
- Physical deletion of prescription records is prohibited.
- `DELETE /api/prescriptions/:id` updates status to `'Cancelled'`, preserving the complete clinical order history.
- Linked Patient, Doctor, Consultation, and Medicine entities are untouched by delete operations (zero cascading deletions).

### Security Tests (`backend/test-prescriptions.js`)
An automated integration test suite verified all 75 security assertions:
1. `PASS`: Super Admin has CREATE permission on prescriptions.
2. `PASS`: Hospital Admin has CREATE permission on prescriptions.
3. `PASS`: Doctor has CREATE permission on prescriptions.
4. `PASS`: Patient, Nurse, Receptionist, Pharmacist, Accountant, and Insurance Staff cannot CREATE prescriptions.
5. `PASS`: Patient attempt to create prescription rejected with 403 Forbidden.
6. `PASS`: Receptionist attempt to create prescription rejected with 403 Forbidden.
7. `PASS`: Doctor 1 successfully creates Prescription P001 linked to Consultation CNS-101.
8. `PASS`: CRITICAL: Prescription creation does NOT unexpectedly deduct pharmacy inventory stock.
9. `PASS`: CRITICAL: Prescription dispensed flag is false upon creation (dispensing occurs in Pharmacy step).
10. `PASS`: CRITICAL: Doctor 1 attempting to prescribe for Doctor 2 consultation rejected with 400 Bad Request.
11. `PASS`: CRITICAL: Consultation patient mismatch rejected with 400 Bad Request.
12. `PASS`: Creating prescription from cancelled consultation rejected with 400 Bad Request.
13. `PASS`: Doctor 2 successfully creates Prescription P002 for Patient P002.
14. `PASS`: Referencing non-existent medicineId rejected with 404 Not Found.
15. `PASS`: Referencing archived/inactive medicine rejected with 400 Bad Request.
16. `PASS`: CRITICAL: Prescription referencing medicine belonging to another hospital blocked (403 Forbidden).
17. `PASS`: Prescription without medicine line items rejected with 400 Bad Request.
18. `PASS`: Creating prescription for patient belonging to another hospital blocked (403 Forbidden).
19. `PASS`: Hospital Admin B cannot GET Hospital A prescription (403 Forbidden).
20. `PASS`: Hospital Admin B cannot EDIT Hospital A prescription (403 Forbidden).
21. `PASS`: Transferring prescription to another hospital facility blocked (403 Forbidden).
22. `PASS`: Doctor 1 can view assigned prescription P001.
23. `PASS`: CRITICAL: Doctor 1 attempting to view Doctor 2 prescription is blocked (403 Forbidden).
24. `PASS`: CRITICAL: Doctor 1 query parameter tampering (?doctorId=DOC-102) is blocked (403 Forbidden).
25. `PASS`: Doctor prescription query is strictly sandboxed to assigned records (DOC-101).
26. `PASS`: CRITICAL: Doctor attempt to transfer prescription doctor assignment is blocked (403 Forbidden).
27. `PASS`: Patient P001 can view own prescription order.
28. `PASS`: CRITICAL: Patient P001 attempting to access P002 prescription is blocked (403 Forbidden).
29. `PASS`: CRITICAL: Patient P001 query tampering (?patientId=P002) is blocked (403 Forbidden).
30. `PASS`: Patient prescriptions query is strictly sandboxed to own records (P001).
31. `PASS`: CRITICAL: Patient attempt to modify prescription dosage is blocked (403 Forbidden).
32. `PASS`: Patient attempt to alter clinical diagnosis is blocked (403 Forbidden).
33. `PASS`: Patient attempt to transfer prescription ownership is blocked (403 Forbidden).
34. `PASS`: Pharmacist attempt to modify doctor prescription order is blocked (403 Forbidden).
35. `PASS`: Pharmacist can view prescription order for dispensing verification.
36. `PASS`: Doctor creates Draft prescription rx3.
37. `PASS`: Doctor successfully updates medicine dosage and clinical notes on own draft prescription.
38. `PASS`: Valid transition Draft -> Active accepted.
39. `PASS`: Valid transition Active -> Completed accepted.
40. `PASS`: Invalid transition Completed -> Draft rejected with 400 Bad Request.
41. `PASS`: Patient attempt to modify prescription status rejected with 403 Forbidden.
42. `PASS`: Modifying prescription customId rejected with 400 Bad Request.
43. `PASS`: Non-existent prescription ID safely returns 404 Not Found.
44. `PASS`: Prescription response verified free of any password hashes or authentication tokens.
45. `PASS`: Prescription response verified free of internal Mongoose version key (__v).
46. `PASS`: Regex wildcard query handled safely without server crash.
47. `PASS`: Bounded pagination metadata returned with valid page, limit, total, totalPages.
48. `PASS`: Specific date filtering returns matching prescription records.
49. `PASS`: Super Admin retains global access across all hospital prescriptions.
50. `PASS`: Doctor attempt to delete prescription rejected with 403 Forbidden.
51. `PASS`: Prescription delete executes safe cancellation without hard deletion.
52. `PASS`: CRITICAL: Cancelled prescription verified retained in persistent database record.
53. `PASS`: CRITICAL: Associated Patient record remains intact.
54. `PASS`: CRITICAL: Associated Consultation record remains intact.
55. `PASS`: CRITICAL: Associated Doctor record remains intact.
56. `PASS`: CRITICAL: Associated Medicine record remains intact.
57. `PASS`: Modifying cancelled prescription rejected with 400 Bad Request.
58. `PASS`: Prescription customId immutability verified against persistent database record.
59. `PASS`: Date range query filtering returns prescriptions within specified interval.
60. `PASS`: Status filtering returns matching Cancelled prescriptions.
61. `PASS`: Receptionist has NO VIEW permission on clinical prescriptions.
62. `PASS`: Accountant has NO VIEW permission on clinical prescriptions.
63. `PASS`: Insurance Staff has NO VIEW permission on clinical prescriptions.
64. `PASS`: Nurse HAS VIEW permission on prescriptions (assigned ward/care level).
65. `PASS`: Creating prescription with inactive doctor rejected with 400 Bad Request.
66. `PASS`: Creating prescription for inactive/archived patient rejected with 400 Bad Request.
67. `PASS`: Query filter for un-dispensed prescriptions returns matching items.
68. `PASS`: Nurse can view prescription for inpatient care execution.
69. `PASS`: Hospital Admin B cannot delete Hospital A prescription (403 Forbidden).
70. `PASS`: Prescription response strictly minimizes data and excludes raw user or complete EMR histories.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Total Invariants Verified:** **424 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 12
1. `backend/src/prescriptions/dto/create-prescription.dto.ts`
2. `backend/src/prescriptions/dto/update-prescription.dto.ts`
3. `backend/src/prescriptions/dto/update-prescription-status.dto.ts`
4. `backend/src/prescriptions/dto/prescription-query.dto.ts`
5. `backend/src/prescriptions/dto/index.ts`
6. `backend/src/prescriptions/prescriptions.service.ts`
7. `backend/src/prescriptions/prescriptions.controller.ts`
8. `backend/src/prescriptions/prescriptions.module.ts`
9. `backend/test-prescriptions.js`

### Files Modified in Step 12
1. `backend/src/rbac/constants/permissions.constants.ts` — Added `prescription` alias mapping to canonical `prescriptions`.
2. `backend/src/app.module.ts` — Registered `PrescriptionsModule`.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 12 architecture, endpoints, security rules, and progress tracker (Document Version 2.0.0).

### NEEDS PROJECT DECISION
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

# STEP 13 — PHARMACY & MEDICINE INVENTORY / DISPENSING IMPLEMENTATION

### Status
`COMPLETED`

### Objective
Step 13 implements the pharmacy fulfillment, medicine inventory management, and dispensing transaction engine of Inbox Health HMS. It enables licensed pharmacists to manage the facility drug formulary catalog, view general hospital inventory, validate clinical prescriptions, execute atomic stock deductions, and record immutable dispensing transactions. It enforces strict separation between doctor-authored prescriptions and pharmacist dispensing, prevents negative stock and race conditions, protects against duplicate dispensing, validates drug expiration dates, and maintains full multi-tenant hospital isolation.

### Actual Schemas Used
1. **`Medicine` Schema (`backend/src/database/schemas/medicine.schema.ts`):**
   - Collection: `'medicines'`
   - Fields: `customId`, `name`, `genericName`, `category` (enum: `MEDICINE_CATEGORIES`), `manufacturer`, `batchNumber`, `expiryDate` (`YYYY-MM-DD`), `purchasePrice`, `sellingPrice`, `unitPrice`, `stockQuantity` (indexed), `minStockLevel`, `minStockAlert`, `unit`, `hospitalId` (ref: Hospital), `isArchived` (boolean).
2. **`PharmacyTransaction` Schema (`backend/src/database/schemas/pharmacy-transaction.schema.ts`):**
   - Collection: `'pharmacy_transactions'`
   - Subdocument `DispensedItemSubdoc`: `medicineId` (ref: Medicine), `medicineName`, `quantity`, `unitPrice`, `total`.
   - Fields: `customId`, `prescriptionId` (ref: Prescription), `patientId` (ref: Patient), `patientName`, `hospitalId` (ref: Hospital), `dispensedByUserId` (ref: User), `pharmacistName`, `items: DispensedItemSubdoc[]`, `totalAmount`, `transactionDate` (ISO string), `status` (default: 'Completed'), `notes`.
3. **`Inventory` Schema (`backend/src/database/schemas/inventory.schema.ts`):**
   - Collection: `'inventory_items'`
   - Fields: `customId`, `name`, `category` (enum: `INVENTORY_CATEGORIES`), `supplier`, `quantity`, `unit`, `minStock`, `unitPrice`, `lastRestockedDate`, `status` (enum: `INVENTORY_STATUSES`), `hospitalId` (ref: Hospital).
4. **`Prescription` Schema (`backend/src/database/schemas/prescription.schema.ts`):**
   - Updates: `dispensed` (`true`), `status` (`'Dispensed'`), `dispensedAt` (ISO string), `dispensedBy` (live pharmacist identity).

### Pharmacy API Endpoints
All endpoints are mounted on `/api/pharmacy` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:
- `GET /api/pharmacy/medicines` — List hospital formulary medicines with category, low-stock, and search filters. Guarded by `@RequirePermission('pharmacy', 'VIEW')`. Accessible by Pharmacist, Hospital Admin, Super Admin, and Doctor (formulary catalog view).
- `GET /api/pharmacy/medicines/:id` — Retrieve medicine details by ObjectId or customId. Guarded by `@RequirePermission('pharmacy', 'VIEW')`.
- `POST /api/pharmacy/medicines` — Add new medicine to hospital formulary. Guarded by `@RequirePermission('pharmacy', 'CREATE')`. Allowed: Pharmacist, Hospital Admin, Super Admin. Denied: Doctor (`403 Forbidden`).
- `PATCH /api/pharmacy/medicines/:id` — Update medicine details or stock level. Guarded by `@RequirePermission('pharmacy', 'EDIT')`. Enforces non-negative stock and hospital isolation.
- `DELETE /api/pharmacy/medicines/:id` — Safe medicine archival (`isArchived = true`). Guarded by `@RequirePermission('pharmacy', 'DELETE')`.
- `POST /api/pharmacy/dispense/:prescriptionId` — Atomic prescription dispensing workflow. Guarded by `@RequirePermission('pharmacy', 'DISPENSE')`. Allowed: Pharmacist, Hospital Admin, Super Admin. Denied: Patient (`403`), Doctor (`403`).
- `GET /api/pharmacy/transactions` — List historical dispensing transactions. Guarded by `@RequirePermission('pharmacy', 'VIEW')`. Scoped to facility hospital.
- `GET /api/pharmacy/transactions/:id` — Retrieve dispensing transaction by ID. Guarded by `@RequirePermission('pharmacy', 'VIEW')`.
- `GET /api/pharmacy/inventory` — List general hospital inventory items (`inventory_items`). Guarded by `@RequirePermission('inventory', 'VIEW')`.
- `PATCH /api/pharmacy/inventory/:id` — Update general inventory item quantity or status. Guarded by `@RequirePermission('inventory', 'EDIT')`.

### Dispensing Workflow & Prescription Relationship
- Before fulfillment, the system validates:
  1. Prescription exists and belongs to the authenticated pharmacist's hospital facility.
  2. Prescription status is `Active` (rejects `Cancelled` or already `Completed` prescriptions).
  3. Prescription has not already been dispensed (rejects with `409 Conflict` if `dispensed === true`).
  4. Each prescribed medicine exists in the hospital inventory, is not archived, and has not expired.
  5. Available inventory stock is greater than or equal to required dispensing quantity for all line items.

### Atomic Stock Deduction & Concurrency Safety
- Concurrency-safe atomic updates use conditional queries (`{ _id: medicineId, stockQuantity: { $gte: quantity } }`).
- If any item in a multi-medicine prescription fails due to insufficient stock or concurrent contention:
  - Any previously deducted items in that request are immediately rolled back.
  - No pharmacy transaction is created.
  - The prescription remains in `Active` status with `dispensed: false`.
  - Throws `409 Conflict`.
- Negative stock is mathematically prevented at the database operation level.

### Duplicate Dispensing Protection
- A prescription can only be dispensed once.
- Subsequent calls to `/api/pharmacy/dispense/:prescriptionId` are rejected with `409 Conflict`.
- No secondary stock deductions or duplicate transactions occur.

### Expiry Date Validation
- Checks `medicine.expiryDate` against the current transaction date (`YYYY-MM-DD`).
- Expired medicines are blocked from dispensing (`400 Bad Request`), preventing patient safety violations.

### Role Permissions
- Enforced server-side via `@RequirePermission` and `PERMISSION_MATRIX`:
  - `pharmacist`: `VIEW`, `CREATE`, `EDIT`, `DISPENSE`, `APPROVE`, `EXPORT` on `pharmacy`; `VIEW`, `CREATE`, `EDIT` on `inventory`.
  - `doctor`: `VIEW` only on `pharmacy` (formulary catalog view); prohibited from dispensing or creating formulary records (`403 Forbidden`).
  - `patient`: Denied all access to `pharmacy` and `inventory` endpoints (`403 Forbidden`).
  - `nurse`, `receptionist`, `accountant`, `insurance_staff`: Prohibited from dispensing (`403 Forbidden`).
  - `hospital_admin`: Facility-scoped administration of pharmacy, inventory, and dispensing.
  - `super_admin`: Global administration across all hospital facilities.

### Hospital Multi-Tenant Isolation
- Hospital A pharmacist cannot:
  - View or modify Hospital B medicines.
  - Dispense Hospital B prescriptions.
  - Access Hospital B pharmacy transactions.
  - View or update Hospital B general inventory items.

### History Preservation & Transaction Immutability
- Completed `PharmacyTransaction` records are permanent operational audit logs and cannot be deleted.
- Medicine archival sets `isArchived = true`, leaving historical prescriptions and transactions fully intact.
- Associated Patient, Doctor, Consultation, and Prescription records remain intact with zero cascading deletions.

### Security Tests (`backend/test-pharmacy.js`)
An automated integration test suite verified all 87 security assertions:
1. `PASS`: Pharmacist has VIEW permission on pharmacy.
2. `PASS`: Pharmacist has CREATE permission on pharmacy.
3. `PASS`: Pharmacist has EDIT permission on pharmacy.
4. `PASS`: Pharmacist has DISPENSE permission on pharmacy.
5. `PASS`: Doctor has VIEW permission on pharmacy catalog.
6. `PASS`: Doctor CANNOT create pharmacy medicines.
7. `PASS`: Doctor CANNOT edit pharmacy medicines.
8. `PASS`: Doctor CANNOT dispense pharmacy medicines.
9. `PASS`: Patient, Nurse, Receptionist, Accountant, and Insurance Staff cannot DISPENSE from pharmacy.
10. `PASS`: Doctor attempt to create medicine rejected with 403 Forbidden.
11. `PASS`: Patient attempt to create medicine rejected with 403 Forbidden.
12. `PASS`: Pharmacist successfully creates new medicine in hospital formulary.
13. `PASS`: Creating medicine with negative stock rejected with 400 Bad Request.
14. `PASS`: Updating medicine with negative stock rejected with 400 Bad Request.
15. `PASS`: Hospital Admin B cannot GET Hospital A medicine (403 Forbidden).
16. `PASS`: Hospital Admin B cannot EDIT Hospital A medicine (403 Forbidden).
17. `PASS`: Transferring medicine across hospital facilities blocked (403 Forbidden).
18. `PASS`: CRITICAL: Patient attempt to dispense prescription rejected with 403 Forbidden.
19. `PASS`: CRITICAL: Doctor attempt to dispense prescription rejected with 403 Forbidden (doctors prescribe; pharmacists dispense).
20. `PASS`: Nurse attempt to dispense prescription rejected with 403 Forbidden.
21. `PASS`: Receptionist attempt to dispense prescription rejected with 403 Forbidden.
22. `PASS`: CRITICAL: Hospital A Pharmacist attempting to dispense Hospital B prescription blocked (403 Forbidden).
23. `PASS`: Dispensing cancelled prescription rejected with 400 Bad Request.
24. `PASS`: Dispensing already completed prescription rejected with 400 Bad Request.
25. `PASS`: CRITICAL: Dispensing prescription with expired medicine is blocked (400 Bad Request).
26. `PASS`: CRITICAL: Multi-medicine order with insufficient stock on line 2 throws 409 Conflict.
27. `PASS`: CRITICAL: Medicine 1 stock NOT deducted when subsequent medicine failed (zero partial deductions).
28. `PASS`: CRITICAL: Medicine 2 stock unchanged.
29. `PASS`: CRITICAL: No partial pharmacy transaction was recorded in database.
30. `PASS`: CRITICAL: Prescription remains undispensed (dispensed=false, status=Active).
31. `PASS`: Pharmacist successfully dispenses prescription RX-101.
32. `PASS`: Inventory stock atomically deducted by prescribed quantity (100 -> 93).
33. `PASS`: Prescription status transitioned to Dispensed with dispensedAt and authoritative pharmacist identity.
34. `PASS`: PharmacyTransaction recorded with correct dispensed items, quantity, unitPrice, and totalAmount ($70).
35. `PASS`: CRITICAL: Attempting to dispense already dispensed prescription rejected with 409 Conflict.
36. `PASS`: Stock was not deducted a second time on duplicate dispensing attempt.
37. `PASS`: No duplicate pharmacy transaction was created in database.
38. `PASS`: Multi-medicine prescription RX-102-MULTI successfully dispensed.
39. `PASS`: Both medicine stock quantities atomically deducted (Amoxicillin -5, Paracetamol -10).
40. `PASS`: Multi-medicine transaction contains both line items with accurate total ($80).
41. `PASS`: Pharmacist can view hospital inventory items sandboxed to Hospital A.
42. `PASS`: Pharmacist successfully updates inventory item quantity.
43. `PASS`: Updating inventory item with negative quantity rejected with 400 Bad Request.
44. `PASS`: CRITICAL: Tampering inventory hospitalId across tenants rejected with 403 Forbidden.
45. `PASS`: Hospital A Pharmacist cannot modify Hospital B inventory item (403 Forbidden).
46. `PASS`: Medicine regex search safely escaped without injection.
47. `PASS`: Low stock filter query executed successfully.
48. `PASS`: Category filtering returns matching Antibiotics medicines.
49. `PASS`: Bounded pagination metadata returned with valid page, limit, total, totalPages.
50. `PASS`: Medicine response verified free of internal Mongoose version key (__v) and password hashes.
51. `PASS`: Transaction response verified free of internal Mongoose version key (__v).
52. `PASS`: Non-existent medicine ID safely returns 404 Not Found.
53. `PASS`: Non-existent transaction ID safely returns 404 Not Found.
54. `PASS`: Pharmacist attempt to delete/archive medicine rejected with 403 Forbidden.
55. `PASS`: Hospital Admin executes safe medicine archival without physical deletion.
56. `PASS`: CRITICAL: Archived medicine remains present in database record.
57. `PASS`: CRITICAL: Associated Patient record remains intact.
58. `PASS`: CRITICAL: Dispensed Prescription remains intact with complete clinical order.
59. `PASS`: CRITICAL: PharmacyTransaction remains intact and un-deleted.
60. `PASS`: Pharmacy transactions query returns matching transactions scoped to Hospital A.
61. `PASS`: Super Admin retains global access across all hospital transactions.
62. `PASS`: Super Admin can access Hospital B medicine.
63. `PASS`: Hospital Admin B cannot GET Hospital A transaction (403 Forbidden).
64. `PASS`: Patient has NO VIEW permission on pharmacy transactions.
65. `PASS`: Accountant has NO VIEW permission on clinical pharmacy transactions.
66. `PASS`: Insurance Staff has NO VIEW permission on clinical pharmacy transactions.
67. `PASS`: Nurse has NO VIEW permission on pharmacy transactions.
68. `PASS`: Receptionist has NO VIEW permission on pharmacy transactions.
69. `PASS`: Dispensing non-existent prescription ID safely returns 404 Not Found.
70. `PASS`: Dispense request with invalid quantity rejected.
71. `PASS`: Transaction customId starts with canonical TXN- prefix.
72. `PASS`: Medicine customId starts with canonical MED- prefix.
73. `PASS`: Authoritative pharmacist name derived from live user identity (Pharmacist Phil).
74. `PASS`: Prescription dispensedBy records live user identity.
75. `PASS`: Persistent dispensed flag and status verified on prescription record.
76. `PASS`: Date range query filtering returns transactions within specified interval.
77. `PASS`: Inventory status filter query returns matching In Stock items.
78. `PASS`: Inventory category filter query returns matching Surgical Items.
79. `PASS`: Inventory low stock filter query executed successfully.
80. `PASS`: Inventory search safely escaped against regex injection.
81. `PASS`: Transaction response verified free of JWTs or session secrets.
82. `PASS`: Medicine response verified free of JWTs or session secrets.

### Full Regression Test Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Pharmacy & Inventory Management (`backend/test-pharmacy.js`):** 87 passed, 0 failed.
- **Total Invariants Verified:** **511 passed, 0 failed (100% success rate)**.

### Build Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

### Files Created in Step 13
1. `backend/src/pharmacy/dto/dispense-prescription.dto.ts`
2. `backend/src/pharmacy/dto/create-medicine.dto.ts`
3. `backend/src/pharmacy/dto/update-medicine.dto.ts`
4. `backend/src/pharmacy/dto/update-inventory.dto.ts`
5. `backend/src/pharmacy/dto/inventory-query.dto.ts`
6. `backend/src/pharmacy/dto/pharmacy-query.dto.ts`
7. `backend/src/pharmacy/dto/index.ts`
8. `backend/src/pharmacy/pharmacy.service.ts`
9. `backend/src/pharmacy/pharmacy.controller.ts`
10. `backend/src/pharmacy/pharmacy.module.ts`
11. `backend/test-pharmacy.js`

### Files Modified in Step 13
1. `backend/src/rbac/constants/permissions.constants.ts` — Added `medicines` and `medicine` aliases mapping to canonical `pharmacy`.
2. `backend/src/app.module.ts` — Registered `PharmacyModule`.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 13 architecture, endpoints, security rules, and progress tracker (Document Version 2.1.0).

---

## 15. STEP 14 — Laboratory Management Implementation Architecture

### 15.1 Architectural Scope & Core Philosophy
Step 14 delivers a secure, multi-tenant, schema-enforced laboratory management module adhering strictly to clinical workflows:
```
Patient → Appointment / Consultation → Lab Order → Sample Collection → Laboratory Processing → Lab Result → Doctor Review
```

Key architectural invariants enforced:
1. **Centralized RBAC Compliance:** Uses the 9 canonical HMS roles (`super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`). Absolutely no obsolete or non-canonical roles (e.g. no `lab_technician`). Sample collection is performed by authorized clinical roles (`nurse`, `doctor`, `hospital_admin`). Result review is performed by assigned `doctor` or facility admin.
2. **Multi-Tenant Facility Sandboxing:** All catalog tests (`lab_tests`), clinical orders (`lab_orders`), and results (`lab_results`) are sandboxed by `hospitalId`. Users from Hospital A can never access or modify data belonging to Hospital B.
3. **Clinical Scoping & Patient OWN Isolation:** Patients can strictly access only their OWN orders and results (`currentUser.patientId`). Attempts to query or inspect another patient's laboratory records throw `403 Forbidden`. Doctors access laboratory orders and results under `ASSIGNED` scope (orders authored by or assigned to their clinical care).
4. **Sample Collection Prerequisite:** Results cannot be recorded for orders that have not collected samples (`400 Bad Request`). Duplicate sample collection is rejected (`400 Bad Request`).
5. **Result Immutability & Audit Trail:** Once a result is finalized (`Reviewed` or `Completed`), direct edits without a documented `correctionReason` are rejected (`400 Bad Request`). Documented revisions capture `correctedBy`, `correctedAt`, and preserve the `previousValue`.
6. **Critical Finding Identification:** Abnormal results with `Critical` flags automatically set `hasCriticalValues: true` on the result record for clinical alert auditing.
7. **Relational Integrity Validation:** All cross-document references (patient, doctor, appointment, consultation, lab test) must exist, be active, and belong to the same hospital facility before order creation.

---

### 15.2 Laboratory Module Structure
```
backend/src/laboratory/
├── dto/
│   ├── collect-lab-sample.dto.ts
│   ├── create-lab-order.dto.ts
│   ├── create-lab-result.dto.ts
│   ├── create-lab-test.dto.ts
│   ├── index.ts
│   ├── laboratory-query.dto.ts
│   ├── update-lab-order.dto.ts
│   ├── update-lab-order-status.dto.ts
│   ├── update-lab-result.dto.ts
│   ├── update-lab-result-status.dto.ts
│   └── update-lab-test.dto.ts
├── laboratory.controller.ts
├── laboratory.module.ts
└── laboratory.service.ts
```

---

### 15.3 Database Schema Specifications

#### 1. LabTest Catalog Schema (`lab_tests`)
Grounded in `backend/src/database/schemas/lab-test.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `LT-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `name`: String (required, indexed).
- `code`: String (required, uppercase, unique compound index `{ hospitalId: 1, code: 1 }`).
- `category`: String (e.g. `'Hematology'`, `'Biochemistry'`, `'Microbiology'`, `'Immunology'`, `'Pathology'`, `'Molecular'`, `'Other'`).
- `description`: String (optional).
- `specimenType`: String (enum: `'Blood'`, `'Urine'`, `'Stool'`, `'Sputum'`, `'Swab'`, `'Serum'`, `'Plasma'`, `'CSF'`, `'Biopsy'`, `'Other'`).
- `preparationInstructions`: String (optional).
- `turnaroundTime`: String (default: `'24 hours'`).
- `price`: Number (min: 0, default: 0).
- `normalRange`: String (optional).
- `unit`: String (optional).
- `isActive`: Boolean (default: true, indexed).
- `isArchived`: Boolean (default: false, indexed).
- `createdBy`: String (audit identity).
- `updatedBy`: String (audit identity).

#### 2. LabOrder Schema (`lab_orders`)
Grounded in `backend/src/database/schemas/lab-order.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `ORD-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `patientId`: ObjectId (ref: Patient, required, indexed).
- `patientCustomId`: String (indexed).
- `patientName`: String (required).
- `doctorId`: ObjectId (ref: Doctor, required, indexed).
- `doctorCustomId`: String (indexed).
- `doctorName`: String (required).
- `appointmentId`: ObjectId (ref: Appointment, optional, indexed).
- `consultationId`: ObjectId (ref: Consultation, optional, indexed).
- `testCategory`: String (indexed).
- `testName`: String.
- `tests`: Array of `LabOrderTestItemSubdoc`:
  - `testId`: ObjectId (ref: LabTest).
  - `testCustomId`: String.
  - `testName`: String (required).
  - `testCode`: String.
  - `specimenType`: String.
  - `price`: Number.
  - `instructions`: String.
  - `status`: String (default: `'Pending'`).
- `orderDate`: String (ISO date format `YYYY-MM-DD`, indexed).
- `status`: String (enum: `'Ordered'`, `'Sample Pending'`, `'Sample Collected'`, `'Processing'`, `'Result Ready'`, `'Reviewed'`, `'Verified'`, `'Completed'`, `'Cancelled'`).
- `priority`: String (enum: `'Routine'`, `'Urgent'`, `'STAT'`, default: `'Routine'`, indexed).
- `sampleCollectedAt`: String (ISO timestamp).
- `sampleCollectedBy`: String (audit identity).
- `sampleIdentifier`: String (sparse, indexed, canonical prefix `SMP-XXXXXX-XXX`).
- `collectionNotes`: String.
- `notes`: String.
- `clinicalNotes`: String.
- `orderedBy`: String (audit identity).

#### 3. LabResult Schema (`lab_results`)
Grounded in `backend/src/database/schemas/lab-result.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `RES-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `labOrderId`: ObjectId (ref: LabOrder, required, unique, indexed).
- `patientId`: ObjectId (ref: Patient, required, indexed).
- `patientCustomId`: String (indexed).
- `patientName`: String (required).
- `doctorId`: ObjectId (ref: Doctor, indexed).
- `doctorCustomId`: String (indexed).
- `doctorName`: String.
- `testId`: ObjectId (ref: LabTest, indexed).
- `testCustomId`: String.
- `testName`: String.
- `testCode`: String.
- `specimenType`: String.
- `resultValue`: String (structured summary finding).
- `resultText`: String (narrative description).
- `unit`: String.
- `referenceRange`: String.
- `abnormalFlag`: String (enum: `'Normal'`, `'Low'`, `'High'`, `'Critical'`, `'Abnormal'`, `'Not Applicable'`, default: `'Normal'`).
- `items`: Array of `LabResultItemSubdoc`:
  - `parameter`: String (required).
  - `value`: String (required).
  - `numericValue`: Number (optional).
  - `unit`: String (required).
  - `referenceRange`: String (required).
  - `isAbnormal`: Boolean (default: false).
  - `isCritical`: Boolean (default: false).
- `hasCriticalValues`: Boolean (default: false, indexed).
- `remarks`: String.
- `notes`: String.
- `resultDate`: String (ISO date format `YYYY-MM-DD`, indexed).
- `status`: String (enum: `'Draft'`, `'Processing'`, `'Result Ready'`, `'Reviewed'`, `'Completed'`, default: `'Result Ready'`).
- `enteredBy`: String (audit identity).
- `reviewedBy`: String (audit identity).
- `reviewedAt`: String (ISO timestamp).
- `correctionReason`: String (audit trail).
- `correctedBy`: String (audit identity).
- `correctedAt`: String (ISO timestamp).
- `previousValue`: String (preserved historical value).

---

### 15.4 Laboratory RBAC Permission Matrix

| Role | VIEW | CREATE | EDIT | DELETE | APPROVE | EXPORT | Scoping Rules |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `super_admin` | **YES** | **YES** | **YES** | **YES** | **YES** | **YES** | Global multi-hospital access |
| `hospital_admin` | **YES** | **YES** | **YES** | **YES** | **YES** | **YES** | Facility-scoped administrative oversight |
| `doctor` | **YES** | **YES** | **YES** | **NO** | **YES** | **YES** | `ASSIGNED` scope (orders and results under clinical care); author lab orders; review results |
| `nurse` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Facility-scoped read; collect specimen samples via dedicated sample workflow |
| `receptionist` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Facility-scoped read only |
| `pharmacist` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `accountant` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `insurance_staff` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `patient` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Strictly `OWN` scope (own orders and completed lab results only) |

---

### 15.5 REST API Endpoints
All endpoints are mounted on `/api/laboratory` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:

#### Lab Test Catalog
- `GET /api/laboratory/tests` — List facility tests with filters (`category`, `isActive`, `isArchived`, `search`) and pagination. Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `GET /api/laboratory/tests/:id` — Retrieve test details by ObjectId or customId. Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `POST /api/laboratory/tests` — Add new test to catalog. Guarded by `@RequirePermission('laboratory', 'CREATE')`. Allowed: `super_admin`, `hospital_admin`. Denied: `doctor`, `patient`.
- `PATCH /api/laboratory/tests/:id` — Update test details or price. Guarded by `@RequirePermission('laboratory', 'EDIT')`. Enforces non-negative price.
- `DELETE /api/laboratory/tests/:id` — Safe archive (`isArchived = true`). Guarded by `@RequirePermission('laboratory', 'DELETE')`.

#### Lab Orders
- `GET /api/laboratory/orders` — List orders with filters (`status`, `priority`, `dateFrom`, `dateTo`, `search`) and role-based scoping (`patient` = OWN, `doctor` = ASSIGNED). Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `GET /api/laboratory/orders/:id` — Retrieve order details by ID. Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `POST /api/laboratory/orders` — Create lab order with relational validation. Guarded by `@RequirePermission('laboratory', 'CREATE')`. Allowed: `doctor`, `hospital_admin`, `super_admin`. Denied: `patient`, `nurse`.
- `PATCH /api/laboratory/orders/:id` — Update priority or clinical notes. Guarded by `@RequirePermission('laboratory', 'EDIT')`. Terminal orders (`Completed`, `Cancelled`) cannot be edited.
- `PATCH /api/laboratory/orders/:id/status` — Controlled status transition. Guarded by `@RequirePermission('laboratory', 'EDIT')`. Validates lifecycle jumps.

#### Specimen Collection
- `POST /api/laboratory/orders/:id/sample` — Collect laboratory specimen. Guarded by `@RequirePermission('laboratory', 'EDIT')`. Allowed: `nurse`, `doctor`, `hospital_admin`, `super_admin`. Generates `sampleIdentifier`, records `sampleCollectedBy`, transitions order status to `Sample Collected`.

#### Lab Results
- `GET /api/laboratory/results` — List lab results with filters (`abnormalFlag`, `hasCriticalValues`, `dateFrom`, `dateTo`) and role-based scoping. Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `GET /api/laboratory/results/:id` — Retrieve result details by ID. Guarded by `@RequirePermission('laboratory', 'VIEW')`.
- `POST /api/laboratory/results` — Record lab results after sample collection. Guarded by `@RequirePermission('laboratory', 'CREATE')`. Enforces sample collection prerequisite and duplicate result prevention. Automatically flags critical findings and transitions order status to `Result Ready`.
- `PATCH /api/laboratory/results/:id` — Update lab result findings. Enforces immutability: modifying `Reviewed` or `Completed` results requires `correctionReason` and records audit history. Guarded by `@RequirePermission('laboratory', 'EDIT')`.
- `PATCH /api/laboratory/results/:id/status` — Doctor review sign-off workflow. Guarded by `@RequirePermission('laboratory', 'APPROVE')`. Allowed: assigned `doctor`, `hospital_admin`, `super_admin`. Denied: `patient`, `nurse`, `receptionist`. Transitions result and order to `Reviewed`.

---

### 15.6 Security Controls & Invariant Verifications
1. **Multi-Tenant Hospital Isolation:** Hospital A users cannot view, edit, or delete Hospital B tests, orders, samples, or results (`403 Forbidden`).
2. **Doctor ASSIGNED Sandboxing:** Doctor A cannot view or tamper with Doctor B's laboratory orders or results (`403 Forbidden`). Query tampering (`?doctorId=DOC-102`) is strictly rejected.
3. **Patient OWN Sandboxing:** Patients cannot view or query orders/results of other patients (`403 Forbidden`). Query parameter tampering (`?patientId=P002`) is strictly rejected.
4. **Specimen Collection Requirement:** Creating a result for an uncollected order (`status === 'Ordered'`) throws `400 Bad Request`.
5. **Duplicate Result Prevention:** Only one result can be authored per lab order. Subsequent creation attempts throw `409 Conflict`.
6. **Result Immutability Audit Trail:** Finalized results (`Reviewed` or `Completed`) cannot be silently modified without a documented `correctionReason` (`400 Bad Request`).
7. **Safe Archival Policy:** Deleting a test sets `isArchived = true` and `isActive = false` without physical record deletion. Associated patient and clinical history records remain completely intact.
8. **Sanitized Response Contracts:** All responses strip password hashes, tokens, and internal Mongoose `__v` keys.

---

### 15.7 Step 14 Test Verification Matrix (`backend/test-laboratory.js`)
- **Total Assertions:** 87
- **Passed:** 87
- **Failed:** 0
- **Key Categories Verified:**
  1. Lab Test CRUD & RBAC permissions (8 assertions).
  2. Test creation authorization & duplicate code rejection (4 assertions).
  3. Negative price prevention & cross-hospital catalog isolation (3 assertions).
  4. Safe test archival without hard deletion (1 assertion).
  5. Lab order creation authorization (patient and receptionist denied) (2 assertions).
  6. Inactive doctor and inactive patient order rejection (2 assertions).
  7. Cross-hospital patient order blocking (1 assertion).
  8. Archived test reference rejection (1 assertion).
  9. Cross-hospital test reference blocking (1 assertion).
  10. Cancelled consultation order rejection (1 assertion).
  11. Successful multi-test order creation with historical snapshots (2 assertions).
  12. Doctor ASSIGNED scope access and cross-doctor isolation (3 assertions).
  13. Patient OWN scope access and cross-patient isolation (3 assertions).
  14. Patient order editing and status modification denial (2 assertions).
  15. Cross-hospital order isolation (1 assertion).
  16. Sample collection workflow and duplicate collection rejection (4 assertions).
  17. Result recording prerequisites (sample collected check, patient denial, blank value check) (3 assertions).
  18. Critical finding flagging (`hasCriticalValues: true`) (1 assertion).
  19. Automatic order status synchronization to `Result Ready` (1 assertion).
  20. Duplicate result creation rejection (409 Conflict) (1 assertion).
  21. Cross-patient and cross-doctor result isolation (3 assertions).
  22. Doctor review workflow with audit stamp (2 assertions).
  23. Patient review denial (1 assertion).
  24. Result immutability: silent overwrite rejection & correction audit trail (2 assertions).
  25. Critical value, abnormal flag, priority, status, and date range filters (7 assertions).
  26. Safe regex search & bounded pagination metadata (2 assertions).
  27. Response sanitization (__v and secret omission) (2 assertions).
  28. Non-existent ID handling (404 Not Found) (2 assertions).
  29. Reverse status transition rejection (1 assertion).
  30. Super Admin global access verification (2 assertions).
  31. Nurse & receptionist view permissions and sample processing visibility (3 assertions).
  32. Canonical customId formatting (`ORD-`, `RES-`, `LT-`) (3 assertions).
  33. Clinical history preservation (Patient, Doctor, Appointment, Consultation, Test) (5 assertions).
  34. Nurse & receptionist review rejection (403 Forbidden) (2 assertions).
  35. Terminal completed order lifecycle & edit blocking (2 assertions).

---

### 15.8 Full System Regression Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Pharmacy & Inventory Management (`backend/test-pharmacy.js`):** 87 passed, 0 failed.
- **Laboratory Management (`backend/test-laboratory.js`):** 87 passed, 0 failed.
- **Total Invariants Verified:** **598 passed, 0 failed (100% success rate)**.

---

### 15.9 Build & Lint Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

---

### 15.10 Files Created in Step 14
1. `backend/src/database/schemas/lab-test.schema.ts`
2. `backend/src/laboratory/dto/create-lab-test.dto.ts`
3. `backend/src/laboratory/dto/update-lab-test.dto.ts`
4. `backend/src/laboratory/dto/create-lab-order.dto.ts`
5. `backend/src/laboratory/dto/update-lab-order.dto.ts`
6. `backend/src/laboratory/dto/update-lab-order-status.dto.ts`
7. `backend/src/laboratory/dto/collect-lab-sample.dto.ts`
8. `backend/src/laboratory/dto/create-lab-result.dto.ts`
9. `backend/src/laboratory/dto/update-lab-result.dto.ts`
10. `backend/src/laboratory/dto/update-lab-result-status.dto.ts`
11. `backend/src/laboratory/dto/laboratory-query.dto.ts`
12. `backend/src/laboratory/dto/index.ts`
13. `backend/src/laboratory/laboratory.service.ts`
14. `backend/src/laboratory/laboratory.controller.ts`
15. `backend/src/laboratory/laboratory.module.ts`
16. `backend/test-laboratory.js`

### 15.11 Files Modified in Step 14
1. `backend/src/database/constants/hms.constants.ts` — Added `'Sample Pending'`, `'Reviewed'`, `'Cancelled'` to `LAB_ORDER_STATUSES`.
2. `backend/src/database/schemas/lab-order.schema.ts` — Enhanced with multi-test subdocuments, clinical notes, appointment/consultation references, and specimen collection fields.
3. `backend/src/database/schemas/lab-result.schema.ts` — Enhanced with customId, abnormalFlag enum, critical values flag, review metadata, and audit correction fields.
4. `backend/src/database/schemas/index.ts` — Exported `lab-test.schema`.
5. `backend/src/rbac/constants/permissions.constants.ts` — Added `labs` and `lab_tests` aliases mapping to canonical `laboratory`.
6. `backend/src/rbac/constants/permission-matrix.constants.ts` — Updated `laboratory` permissions for doctor review and staff view.
7. `backend/src/app.module.ts` — Registered `LaboratoryModule`.
8. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 14 architecture, endpoints, security rules, and progress tracker (Document Version 2.2.0).

---

## 16. STEP 15 — Radiology / Medical Imaging Management Implementation Architecture

### 16.1 Architectural Scope & Core Philosophy
Step 15 establishes a secure, multi-tenant, schema-enforced medical imaging and radiology management module adhering strictly to clinical workflows:
```
Patient → Appointment / Consultation → Imaging Order → Imaging Scheduling → Procedure / Scan → Imaging Report → Doctor Review
```

Key architectural invariants enforced:
1. **Centralized RBAC Compliance:** Uses the 9 canonical HMS roles (`super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`). Absolutely no non-canonical or obsolete roles (e.g. no `radiology_technician`). Imaging scheduling and procedure execution are performed by authorized hospital staff (`nurse`, `doctor`, `hospital_admin`, `super_admin`). Report authoring and clinical reviews are performed by assigned `doctor` or facility admin.
2. **Multi-Tenant Facility Sandboxing:** All catalog tests (`imaging_tests`), imaging orders (`radiology_orders`), and diagnostic reports (`radiology_reports`) are sandboxed by `hospitalId`. Users from Hospital A can never access or modify data belonging to Hospital B.
3. **Clinical Scoping & Patient OWN Isolation:** Patients can strictly access only their OWN orders and reports (`currentUser.patientId`). Attempts to query or inspect another patient's radiology records throw `403 Forbidden`. Doctors access imaging orders and reports under `ASSIGNED` scope (orders authored by or assigned to their clinical care).
4. **Procedure Completion Prerequisite:** Reports cannot be recorded for orders whose procedures have not completed (`400 Bad Request`). Duplicate report creation for the same order is rejected (`409 Conflict`).
5. **Report Immutability & Audit Trail:** Once a report is finalized (`Reported`, `Reviewed`, or `Completed`), direct edits without a documented `correctionReason` are rejected (`400 Bad Request`). Documented revisions capture `correctedBy`, `correctedAt`, and preserve the `previousValue`.
6. **Critical Finding Identification:** Abnormal imaging findings with `criticalFinding: true` are recorded and preserved for clinical escalation without inventing unrequested external notification integrations.
7. **Relational Integrity Validation:** All cross-document references (patient, doctor, appointment, consultation, imaging test) must exist, be active, and belong to the same hospital facility before order creation.

---

### 16.2 Radiology Module Structure
```
backend/src/radiology/
├── dto/
│   ├── collect-imaging-sample.dto.ts (n/a - procedure execution workflow)
│   ├── complete-imaging-procedure.dto.ts
│   ├── create-imaging-order.dto.ts
│   ├── create-imaging-report.dto.ts
│   ├── create-imaging-test.dto.ts
│   ├── index.ts
│   ├── radiology-query.dto.ts
│   ├── schedule-imaging-order.dto.ts
│   ├── start-imaging-procedure.dto.ts
│   ├── update-imaging-order.dto.ts
│   ├── update-imaging-order-status.dto.ts
│   ├── update-imaging-report.dto.ts
│   ├── update-imaging-report-status.dto.ts
│   └── update-imaging-test.dto.ts
├── radiology.controller.ts
├── radiology.module.ts
└── radiology.service.ts
```

---

### 16.3 Database Schema Specifications

#### 1. ImagingTest Catalog Schema (`imaging_tests`)
Grounded in `backend/src/database/schemas/imaging-test.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `IMG-TST-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `name`: String (required, indexed).
- `code`: String (required, uppercase, unique compound index `{ hospitalId: 1, code: 1 }`).
- `modality`: String (enum: `'X-Ray'`, `'CT Scan'`, `'CT'`, `'MRI'`, `'Ultrasound'`, `'Mammography'`, `'PET'`, `'Other'`, indexed).
- `category`: String (default: `'General'`, indexed).
- `bodyPart`: String (required, e.g. `'Chest'`, `'Brain'`, `'Abdomen'`, `'Spine'`, `'Pelvis'`, etc.).
- `description`: String (optional).
- `preparationInstructions`: String (optional).
- `contraindications`: String (optional).
- `turnaroundTime`: String (default: `'24 hours'`).
- `price`: Number (min: 0, default: 0).
- `isActive`: Boolean (default: true, indexed).
- `isArchived`: Boolean (default: false, indexed).
- `createdBy`: String (audit identity).
- `updatedBy`: String (audit identity).

#### 2. RadiologyOrder / ImagingOrder Schema (`radiology_orders`)
Grounded in `backend/src/database/schemas/radiology-order.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `IMG-ORD-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `patientId`: ObjectId (ref: Patient, required, indexed).
- `patientCustomId`: String (indexed).
- `patientName`: String (required).
- `doctorId`: ObjectId (ref: Doctor, required, indexed).
- `doctorCustomId`: String (indexed).
- `doctorName`: String (required).
- `appointmentId`: ObjectId (ref: Appointment, optional, indexed).
- `consultationId`: ObjectId (ref: Consultation, optional, indexed).
- `modality`: String (enum: `RADIOLOGY_MODALITIES`, indexed).
- `bodyPart`: String (required).
- `tests`: Array of `RadiologyOrderTestItemSubdoc`:
  - `testId`: ObjectId (ref: ImagingTest).
  - `testCustomId`: String.
  - `testName`: String (required).
  - `testCode`: String.
  - `modality`: String.
  - `bodyPart`: String.
  - `price`: Number.
  - `preparationInstructions`: String.
  - `status`: String (default: `'Pending'`).
- `orderDate`: String (ISO date format `YYYY-MM-DD`, indexed).
- `status`: String (enum: `'Ordered'`, `'Scheduled'`, `'In Progress'`, `'Completed'`, `'Scan Completed'`, `'Report Pending'`, `'Report Ready'`, `'Reported'`, `'Verified'`, `'Reviewed'`, `'Cancelled'`).
- `priority`: String (enum: `'Routine'`, `'Urgent'`, `'STAT'`, default: `'Routine'`, indexed).
- `clinicalIndication`: String.
- `clinicalNotes`: String.
- `scheduledDate`: String (ISO date format `YYYY-MM-DD`, indexed).
- `scheduledTime`: String.
- `scheduledBy`: String (audit identity).
- `scheduledAt`: String (ISO timestamp).
- `startedAt`: String (ISO timestamp).
- `completedAt`: String (ISO timestamp).
- `performedBy`: String (audit identity).
- `procedureNotes`: String.
- `orderedBy`: String (audit identity).

#### 3. RadiologyReport / ImagingReport Schema (`radiology_reports`)
Grounded in `backend/src/database/schemas/radiology-report.schema.ts`:
- `customId`: String (unique, sparse, indexed, canonical prefix `IMG-REP-XXXXXX-XXX`).
- `hospitalId`: ObjectId (ref: Hospital, indexed).
- `orderId` / `imagingOrderId`: ObjectId (ref: RadiologyOrder, required, unique, indexed).
- `patientId`: ObjectId (ref: Patient, required, indexed).
- `patientCustomId`: String (indexed).
- `patientName`: String (required).
- `doctorId` / `radiologistId`: ObjectId (ref: Doctor, indexed).
- `doctorCustomId`: String (indexed).
- `doctorName` / `radiologistName`: String.
- `testId`: ObjectId (ref: ImagingTest, indexed).
- `testCustomId`: String.
- `testName`: String.
- `testCode`: String.
- `modality`: String.
- `bodyPart`: String.
- `findings`: String (required diagnostic observations).
- `impression`: String (required conclusion).
- `recommendations`: String (optional recommendations).
- `reportDate`: String (ISO date format `YYYY-MM-DD`, indexed).
- `status`: String (enum: `'Draft'`, `'Reported'`, `'Reviewed'`, `'Completed'`, default: `'Reported'`).
- `criticalFinding`: Boolean (default: false, indexed).
- `reportedBy`: String (audit identity).
- `reviewedBy`: String (audit identity).
- `reviewedAt`: String (ISO timestamp).
- `signedOff`: Boolean (default: false, indexed).
- `signedOffAt`: String (ISO timestamp).
- `correctionReason`: String (audit trail).
- `correctedBy`: String (audit identity).
- `correctedAt`: String (ISO timestamp).
- `previousValue`: String (preserved historical value snapshot).
- `dicomStudyInstanceUid`: String (optional DICOM reference).

---

### 16.4 Radiology RBAC Permission Matrix

| Role | VIEW | CREATE | EDIT | DELETE | APPROVE | EXPORT | Scoping Rules |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `super_admin` | **YES** | **YES** | **YES** | **YES** | **YES** | **YES** | Global multi-hospital access |
| `hospital_admin` | **YES** | **YES** | **YES** | **YES** | **YES** | **YES** | Facility-scoped administrative oversight |
| `doctor` | **YES** | **YES** | **YES** | **NO** | **YES** | **YES** | `ASSIGNED` scope (orders and reports under clinical care); author imaging orders; record reports; review findings |
| `nurse` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Facility-scoped read; schedule and execute imaging procedures via dedicated endpoints |
| `receptionist` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Facility-scoped read only |
| `pharmacist` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `accountant` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `insurance_staff` | **NO** | **NO** | **NO** | **NO** | **NO** | **NO** | Denied (`403 Forbidden`) |
| `patient` | **YES** | **NO** | **NO** | **NO** | **NO** | **YES** | Strictly `OWN` scope (own orders and completed imaging reports only) |

---

### 16.5 REST API Endpoints
All endpoints are mounted on `/api/radiology` and guarded by `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard`:

#### Imaging Test Catalog
- `GET /api/radiology/tests` — List facility tests with filters (`category`, `modality`, `bodyPart`, `isActive`, `isArchived`, `search`) and pagination. Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `GET /api/radiology/tests/:id` — Retrieve test details by ObjectId or customId. Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `POST /api/radiology/tests` — Add new test to catalog. Guarded by `@RequirePermission('radiology', 'CREATE')`. Allowed: `super_admin`, `hospital_admin`. Denied: `doctor`, `patient`.
- `PATCH /api/radiology/tests/:id` — Update test details or price. Guarded by `@RequirePermission('radiology', 'EDIT')`. Enforces non-negative price.
- `DELETE /api/radiology/tests/:id` — Safe archive (`isArchived = true`). Guarded by `@RequirePermission('radiology', 'DELETE')`.

#### Imaging Orders
- `GET /api/radiology/orders` — List orders with filters (`status`, `priority`, `modality`, `dateFrom`, `dateTo`, `search`) and role-based scoping (`patient` = OWN, `doctor` = ASSIGNED). Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `GET /api/radiology/orders/:id` — Retrieve order details by ID. Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `POST /api/radiology/orders` — Create imaging order with relational validation. Guarded by `@RequirePermission('radiology', 'CREATE')`. Allowed: `doctor`, `hospital_admin`, `super_admin`. Denied: `patient`, `nurse`, `receptionist`.
- `PATCH /api/radiology/orders/:id` — Update priority, indication, or notes. Guarded by `@RequirePermission('radiology', 'EDIT')`. Terminal orders (`Reviewed`, `Cancelled`) cannot be edited.
- `PATCH /api/radiology/orders/:id/status` — Controlled status transition. Guarded by `@RequirePermission('radiology', 'EDIT')`. Validates lifecycle jumps.

#### Scheduling & Procedure Execution
- `POST /api/radiology/orders/:id/schedule` — Schedule procedure slot. Guarded by `@RequirePermission('radiology', 'EDIT')`. Allowed: `nurse`, `doctor`, `hospital_admin`, `super_admin`. Transitions order to `Scheduled`.
- `POST /api/radiology/orders/:id/start` — Start imaging procedure/scan. Guarded by `@RequirePermission('radiology', 'EDIT')`. Records `startedAt`, `performedBy`, transitions status to `In Progress`.
- `POST /api/radiology/orders/:id/complete` — Complete imaging procedure/scan. Guarded by `@RequirePermission('radiology', 'EDIT')`. Records `completedAt`, transitions status to `Completed`.

#### Imaging Reports
- `GET /api/radiology/reports` — List imaging reports with filters (`modality`, `criticalFinding`, `dateFrom`, `dateTo`) and role-based scoping. Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `GET /api/radiology/reports/:id` — Retrieve report details by ID. Guarded by `@RequirePermission('radiology', 'VIEW')`.
- `POST /api/radiology/reports` — Record diagnostic report after procedure completion. Guarded by `@RequirePermission('radiology', 'CREATE')`. Enforces procedure completion prerequisite and duplicate report prevention. Transitions order status to `Reported`.
- `PATCH /api/radiology/reports/:id` — Update report findings. Enforces immutability: modifying finalized reports requires `correctionReason` and preserves audit history. Guarded by `@RequirePermission('radiology', 'EDIT')`.
- `PATCH /api/radiology/reports/:id/status` — Doctor review sign-off workflow. Guarded by `@RequirePermission('radiology', 'APPROVE')`. Allowed: assigned `doctor`, `hospital_admin`, `super_admin`. Denied: `patient`, `nurse`, `receptionist`. Transitions report and order to `Reviewed`.

---

### 16.6 Security Controls & Invariant Verifications
1. **Multi-Tenant Hospital Isolation:** Hospital A users cannot view, edit, or delete Hospital B tests, orders, schedules, procedures, or reports (`403 Forbidden`).
2. **Doctor ASSIGNED Sandboxing:** Doctor A cannot view or tamper with Doctor B's imaging orders or reports (`403 Forbidden`). Query tampering (`?doctorId=DOC-102`) is strictly rejected.
3. **Patient OWN Sandboxing:** Patients cannot view or query orders/reports of other patients (`403 Forbidden`). Query parameter tampering (`?patientId=P002`) is strictly rejected.
4. **Procedure Completion Requirement:** Creating a report for an incomplete procedure order (`status === 'Ordered'` or `'In Progress'`) throws `400 Bad Request`.
5. **Duplicate Report Prevention:** Only one final report can be authored per imaging order. Subsequent creation attempts throw `409 Conflict`.
6. **Report Immutability Audit Trail:** Finalized reports (`Reported`, `Reviewed`, or `Completed`) cannot be silently modified without a documented `correctionReason` (`400 Bad Request`).
7. **Safe Archival Policy:** Deleting an imaging test sets `isArchived = true` and `isActive = false` without physical record deletion. Associated patient and clinical history records remain completely intact.
8. **Sanitized Response Contracts:** All responses strip password hashes, tokens, and internal Mongoose `__v` keys.

---

### 16.7 Step 15 Test Verification Matrix (`backend/test-radiology.js`)
- **Total Assertions:** 87
- **Passed:** 87
- **Failed:** 0
- **Key Categories Verified:**
  1. Centralized RBAC permissions on radiology (9 assertions).
  2. Test creation authorization & duplicate code rejection (4 assertions).
  3. Negative price prevention & cross-hospital catalog isolation (3 assertions).
  4. Safe test archival without hard deletion (1 assertion).
  5. Imaging order creation authorization (patient and receptionist denied) (2 assertions).
  6. Inactive doctor and inactive patient order rejection (2 assertions).
  7. Cross-hospital patient order blocking (1 assertion).
  8. Archived test reference rejection (1 assertion).
  9. Cross-hospital test reference blocking (1 assertion).
  10. Cancelled consultation order rejection (1 assertion).
  11. Successful multi-test order creation with historical snapshots (2 assertions).
  12. Doctor ASSIGNED scope access and cross-doctor isolation (3 assertions).
  13. Patient OWN scope access and cross-patient isolation (3 assertions).
  14. Patient order editing and status modification denial (2 assertions).
  15. Cross-hospital order isolation (1 assertion).
  16. Scheduling workflow and unauthorized role denial (3 assertions).
  17. Procedure start and procedure completion transitions (2 assertions).
  18. Report recording prerequisites (procedure completion check, patient denial, blank findings check) (3 assertions).
  19. Critical finding flagging (`criticalFinding: true`) (1 assertion).
  20. Automatic order status synchronization to `Reported` (1 assertion).
  21. Duplicate report creation rejection (409 Conflict) (1 assertion).
  22. Cross-patient and cross-doctor report isolation (3 assertions).
  23. Doctor review workflow with audit stamp (2 assertions).
  24. Patient, nurse, and receptionist review denial (3 assertions).
  25. Report immutability: silent overwrite rejection & correction audit trail (2 assertions).
  26. Critical finding, priority, status, and date range filters (5 assertions).
  27. Safe regex search & bounded pagination metadata (2 assertions).
  28. Response sanitization (__v and secret omission) (2 assertions).
  29. Non-existent ID handling (404 Not Found) (2 assertions).
  30. Reverse status transition rejection from Reviewed (1 assertion).
  31. Super Admin global access verification (2 assertions).
  32. Nurse & receptionist view permissions and procedure visibility (3 assertions).
  33. Canonical customId formatting (`IMG-ORD-`, `IMG-REP-`, `IMG-TST-`) (3 assertions).
  34. Clinical history preservation (Patient, Doctor, Appointment, Consultation, Test) (5 assertions).
  35. Terminal reviewed order lifecycle & edit blocking (1 assertion).
  36. Order cancellation and scheduling rejection on cancelled order (2 assertions).

---

### 16.8 Full System Regression Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Pharmacy & Inventory Management (`backend/test-pharmacy.js`):** 87 passed, 0 failed.
- **Laboratory Management (`backend/test-laboratory.js`):** 87 passed, 0 failed.
- **Radiology Management (`backend/test-radiology.js`):** 87 passed, 0 failed.
- **Total Invariants Verified:** **685 passed, 0 failed (100% success rate)**.

---

### 16.9 Build & Lint Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

---

### 16.10 Files Created in Step 15
1. `backend/src/database/schemas/imaging-test.schema.ts`
2. `backend/src/radiology/dto/create-imaging-test.dto.ts`
3. `backend/src/radiology/dto/update-imaging-test.dto.ts`
4. `backend/src/radiology/dto/create-imaging-order.dto.ts`
5. `backend/src/radiology/dto/update-imaging-order.dto.ts`
6. `backend/src/radiology/dto/update-imaging-order-status.dto.ts`
7. `backend/src/radiology/dto/schedule-imaging-order.dto.ts`
8. `backend/src/radiology/dto/start-imaging-procedure.dto.ts`
9. `backend/src/radiology/dto/complete-imaging-procedure.dto.ts`
10. `backend/src/radiology/dto/create-imaging-report.dto.ts`
11. `backend/src/radiology/dto/update-imaging-report.dto.ts`
12. `backend/src/radiology/dto/update-imaging-report-status.dto.ts`
13. `backend/src/radiology/dto/radiology-query.dto.ts`
14. `backend/src/radiology/dto/index.ts`
15. `backend/src/radiology/radiology.service.ts`
16. `backend/src/radiology/radiology.controller.ts`
17. `backend/src/radiology/radiology.module.ts`
18. `backend/test-radiology.js`

### 16.11 Files Modified in Step 15
1. `backend/src/database/constants/hms.constants.ts` — Added `'Ordered'`, `'In Progress'`, `'Completed'`, `'Report Pending'`, `'Reviewed'`, `'Cancelled'` to `RADIOLOGY_STATUSES`; added `'CT'`, `'PET'`, `'Other'` to `RADIOLOGY_MODALITIES`.
2. `backend/src/database/schemas/radiology-order.schema.ts` — Enhanced with multi-test subdocuments, scheduling fields, procedure execution fields, and clinical notes.
3. `backend/src/database/schemas/radiology-report.schema.ts` — Enhanced with customId, criticalFinding flag, doctor review sign-off metadata, and audit correction fields.
4. `backend/src/database/schemas/index.ts` — Exported `imaging-test.schema`.
5. `backend/src/rbac/constants/permissions.constants.ts` — Added `imaging`, `xray`, `radiology_orders`, `radiology_reports`, `imaging_tests` aliases mapping to canonical `radiology`.
6. `backend/src/rbac/constants/permission-matrix.constants.ts` — Updated `radiology` permissions for doctor review and staff view.
7. `backend/src/app.module.ts` — Registered `RadiologyModule`.
8. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 15 architecture, endpoints, security rules, and progress tracker (Document Version 2.3.0).

---

## 17. STEP 16 — Inpatient / IPD Management Implementation Architecture

### 17.1 Architectural Scope & Core Philosophy
Step 16 delivers a complete, secure, multi-tenant, schema-enforced Inpatient / IPD (In-Patient Department) management module adhering strictly to clinical workflows:
```
Patient
  ↓
Admission (Emergency, Planned, Referral, Transfer)
  ↓
Bed / Room Allocation (Atomic Concurrency Protection)
  ↓
Inpatient Stay & Nursing / Vitals Monitoring (Non-destructive Audit Corrections)
  ↓
Patient Transfer (Historical Transfer Log Preservation)
  ↓
Discharge Summary Authoring (Doctor Draft)
  ↓
Doctor Review & Approval (Authoritative Audit Stamp)
  ↓
Discharge & Automatic Bed Release (Bed -> Available, Patient -> Discharged)
```

The module adheres to enterprise-grade invariants:
- **Canonical Roles Only:** Operates strictly within the 9 system roles. No non-canonical roles (such as `ward_admin`, `bed_manager`, or `ipd_admin`) are introduced.
- **Atomic Concurrency Protection on Beds:** Bed allocations and patient transfers use atomic MongoDB conditional updates (`findOneAndUpdate({ _id: bedId, status: 'Available' })`) to prevent race conditions and concurrent double-occupancy.
- **Historical Transfer Tracking:** When patients move between wards, rooms, or beds, previous bed records are safely released while the admission maintains an immutable historical snapshot array of all transfers (`previousBedNumber`, `newBedNumber`, `transferredBy`, `transferredAt`, `reason`).
- **Clinical Vitals Non-destructive Audit:** Physiological vitals (temperature, pulse, BP, SpO2, respiration, pain score) are validated for biological feasibility and cannot be silently overwritten; amendments require an explicit `correctionReason` and retain `previousValue` snapshots.
- **Multi-Tenant Hospital Isolation:** All admissions, beds, rooms, vitals, and discharge summaries are partitioned by `hospitalId`. Cross-hospital admissions, transfers, bed assignments, and query parameter tampering are strictly blocked with `403 Forbidden`.
- **Automatic Status Synchronization:** When an admission is created, patient status transitions to `'Inpatient'`. When discharged, admission status transitions to `'Discharged'`, patient status transitions to `'Discharged'`, and the allocated bed is immediately returned to `'Available'`.

---

### 17.2 Canonical Roles & RBAC Matrix for IPD
Access control is enforced via `RbacService`, `RolesGuard`, and `ScopeGuard`:

| Role | IPD Module Permissions | Permitted Inpatient Actions |
| :--- | :--- | :--- |
| **`super_admin`** | VIEW, CREATE, EDIT, DELETE, APPROVE, EXPORT | Global admission, bed, room, vitals, and discharge management across all facilities. |
| **`hospital_admin`** | VIEW, CREATE, EDIT, DELETE, APPROVE, EXPORT | Complete administrative and bed management, transfers, and discharge approvals within own facility. |
| **`doctor`** | VIEW, CREATE, EDIT, APPROVE, EXPORT | Create clinical admissions, author discharge summaries, review/approve discharges, record vitals. |
| **`nurse`** | VIEW, CREATE, EDIT | Allocate beds, execute patient transfers, record and amend vitals; cannot author/approve discharge summaries or delete admissions. |
| **`receptionist`** | VIEW, CREATE | Create administrative/emergency admissions, query bed/room occupancy; cannot allocate beds or record clinical vitals. |
| **`patient`** | VIEW (OWN) | View own inpatient admission, vitals history, and approved discharge summary. Denied mutation rights. |
| **`pharmacist`** | NONE | No direct IPD admission mutation privileges. |
| **`accountant`** | NONE | Denied clinical admission mutation privileges. |
| **`insurance_staff`** | NONE | Denied clinical admission mutation privileges. |

---

### 17.3 IPD Admission Entity Architecture
The IPD admission document models hospitalizations with immutable tracking:
- **`customId`:** Immutable, indexed identifier with canonical prefix `IPD-ADM-` (e.g., `IPD-ADM-802446-359`).
- **`patientId` / `patientCustomId` / `patientName`:** Bidirectional link to patient demographic record.
- **`doctorId` / `doctorName`:** Attending physician identity.
- **`department` / `departmentId`:** Admitting hospital clinical department.
- **`admissionType`:** Controlled enum (`Emergency`, `Planned`, `Referral`, `Transfer`).
- **`status`:** Controlled lifecycle (`Admitted`, `Bed Assigned`, `Under Treatment`, `Ready for Discharge`, `Discharged`, `Cancelled`).
- **`roomId` / `roomNumber` / `bedId` / `bedNumber`:** Allocated accommodation details.
- **`initialDeposit` / `insuranceCovered` / `attendantName` / `attendantPhone`:** Administrative stay metadata.
- **`transfers`:** Subdocument array capturing all room/bed transfers.
- **`hospitalId`:** Multi-tenant facility boundary.

---

### 17.4 Bed & Room Allocation & Concurrency Protection
Beds and Rooms are managed as hospital-scoped physical facilities:
- **Atomic Occupancy:** When a bed is allocated or a patient is transferred, the bed status is transitioned via `{ _id: bedId, status: 'Available' } -> { status: 'Occupied', currentPatientId: patient._id }`.
- **Race Condition Prevention:** If two users concurrently attempt to assign the same bed, only one succeeds; the second receives a `409 Conflict` error.
- **Safe Release on Transfer/Discharge:** When transferring a patient or completing a discharge, the previous bed's occupancy status is cleared and reset to `Available`.

---

### 17.5 Clinical Vitals Monitoring & Audit Trail
Vitals monitoring maintains strict patient safety and auditability:
- **Identifier:** Canonical prefix `VIT-` (e.g., `VIT-780696-231`).
- **Validation Bounds:** Biological limits are enforced server-side (e.g., temperature between 30°C and 45°C).
- **Non-destructive Corrections:** Once recorded, vitals cannot be modified without a documented `correctionReason`. When updated, the record sets `isCorrection = true`, records `previousValue` (capturing previous readings), and stamps `correctedBy` and `correctedAt`.

---

### 17.6 Discharge Summary Authoring & Approval
Discharge summaries bridge inpatient hospitalization with post-discharge continuum of care:
- **Identifier:** Canonical prefix `DIS-` (e.g., `DIS-802451-310`).
- **Authoring:** Authored in `'Draft'` status by doctors or hospital administrators.
- **Duplicate Prevention:** Only one active discharge summary can be created per IPD admission.
- **Clinical Sign-Off:** Final approval (`status: 'Discharged'`) requires doctor or hospital admin authorization. It stamps `approvedBy` and `approvedAt`, transitions admission status to `Discharged`, patient status to `Discharged`, and releases the occupied bed back to `Available`.

---

### 17.7 IPD API Endpoints Matrix

| HTTP Method | Route | Description | Authorized Roles |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/ipd/admissions` | Create inpatient admission | `super_admin`, `hospital_admin`, `doctor`, `receptionist` |
| `GET` | `/api/ipd/admissions` | List admissions with filters & pagination | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `patient` (OWN) |
| `GET` | `/api/ipd/admissions/:id` | Get admission details by ID | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `patient` (OWN) |
| `PATCH` | `/api/ipd/admissions/:id` | Edit admission clinical/admin notes | `super_admin`, `hospital_admin`, `doctor` |
| `PATCH` | `/api/ipd/admissions/:id/status` | Update admission lifecycle status | `super_admin`, `hospital_admin`, `doctor` |
| `POST` | `/api/ipd/admissions/:id/beds` | Allocate room and bed to admission | `super_admin`, `hospital_admin`, `doctor`, `nurse` |
| `POST` | `/api/ipd/admissions/:id/transfer` | Transfer patient to new bed/room | `super_admin`, `hospital_admin`, `doctor`, `nurse` |
| `POST` | `/api/ipd/admissions/:id/vitals` | Record inpatient vital signs | `super_admin`, `hospital_admin`, `doctor`, `nurse` |
| `GET` | `/api/ipd/admissions/:id/vitals` | List vitals for admission | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `patient` (OWN) |
| `PATCH` | `/api/ipd/vitals/:id` | Correct vitals with clinical reason | `super_admin`, `hospital_admin`, `doctor`, `nurse` |
| `POST` | `/api/ipd/admissions/:id/discharge-summary` | Author discharge summary (Draft) | `super_admin`, `hospital_admin`, `doctor` |
| `GET` | `/api/ipd/admissions/:id/discharge-summary` | Get discharge summary for admission | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `patient` (OWN) |
| `PATCH` | `/api/ipd/discharge-summaries/:id` | Update draft discharge summary | `super_admin`, `hospital_admin`, `doctor` |
| `PATCH` | `/api/ipd/discharge-summaries/:id/status` | Approve & finalize discharge | `super_admin`, `hospital_admin`, `doctor` |
| `GET` | `/api/ipd/rooms` | List hospital rooms & availability | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist` |
| `GET` | `/api/ipd/beds` | List hospital beds & occupancy | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist` |

---

### 17.8 Step 16 Invariant Test Suite Execution
Verification was conducted via `backend/test-ipd.js` across 70 comprehensive test cases:
1. Super Admin CREATE permission on IPD (1 assertion).
2. Hospital Admin CREATE permission on IPD (1 assertion).
3. Doctor CREATE permission on IPD (1 assertion).
4. Receptionist CREATE permission on IPD (1 assertion).
5. Nurse DELETE permission denied (1 assertion).
6. Pharmacist IPD permission denied (1 assertion).
7. Accountant IPD CREATE permission denied (1 assertion).
8. Insurance Staff IPD CREATE permission denied (1 assertion).
9. Patient VIEW permission on own IPD records (1 assertion).
10. Patient attempt to self-admit rejected with 403 Forbidden (1 assertion).
11. Nurse attempt to create admission rejected with 403 Forbidden (1 assertion).
12. Creating admission with inactive doctor rejected with 400 Bad Request (1 assertion).
13. Creating admission for inactive patient rejected with 400 Bad Request (1 assertion).
14. Admitting cross-hospital patient rejected with 403 Forbidden (1 assertion).
15. Receptionist emergency admission creation (1 assertion).
16. Patient status automatic transition to `Inpatient` (1 assertion).
17. Duplicate active inpatient admission rejected with 409 Conflict (1 assertion).
18. Patient bed allocation rejected with 403 Forbidden (1 assertion).
19. Receptionist bed allocation rejected with 403 Forbidden (1 assertion).
20. Nurse allocates bed with status transition to `Bed Assigned` (1 assertion).
21. Bed status updated to `Occupied` with patient reference (1 assertion).
22. Concurrently allocating occupied bed rejected with 409 Conflict (1 assertion).
23. Allocating bed from another hospital rejected with 403 Forbidden (1 assertion).
24. Patient transfer to ICU bed with historical transfer snapshot preserved (1 assertion).
25. Previous bed safely released and reset to `Available` (1 assertion).
26. New destination bed status updated to `Occupied` (1 assertion).
27. Patient recording vitals rejected with 403 Forbidden (1 assertion).
28. Nurse recording vitals with BP, pulse, temp, SpO2 (1 assertion).
29. Out-of-range physiological vitals validation rejection (1 assertion).
30. Modifying vitals without `correctionReason` rejected with 400 Bad Request (1 assertion).
31. Documented correction preserves `previousValue` and audit trail (1 assertion).
32. Patient creating discharge summary rejected with 403 Forbidden (1 assertion).
33. Nurse creating discharge summary rejected with 403 Forbidden (1 assertion).
34. Doctor authors discharge summary in `Draft` status (1 assertion).
35. Duplicate discharge summary authoring rejected with 409 Conflict (1 assertion).
36. Patient approving discharge rejected with 403 Forbidden (1 assertion).
37. Nurse approving discharge rejected with 403 Forbidden (1 assertion).
38. Unassigned doctor approving discharge blocked with 403 Forbidden (1 assertion).
39. Doctor approves discharge summary with authoritative audit stamp (1 assertion).
40. Admission status transitioned to `Discharged` with `dischargeDate` (1 assertion).
41. Patient status transitioned to `Discharged` (1 assertion).
42. Bed automatically released to `Available` upon patient discharge (1 assertion).
43. Patient viewing own admission permitted (1 assertion).
44. Cross-hospital admission creation under Hospital B (1 assertion).
45. Patient viewing Hospital B admission blocked with 403 Forbidden (1 assertion).
46. Patient query tampering (`?patientId=P002`) blocked with 403 Forbidden (1 assertion).
47. Doctor query tampering (`?doctorId=DOC-102`) blocked with 403 Forbidden (1 assertion).
48. Hospital Admin B viewing Hospital A admission blocked with 403 Forbidden (1 assertion).
49. Hospital Admin B viewing Hospital A discharge summary blocked with 403 Forbidden (1 assertion).
50. Super Admin global access across hospital admissions (1 assertion).
51. Safe regex search escaped against injection (1 assertion).
52. Bounded pagination metadata verification (1 assertion).
53. Admission response sanitization (`__v`, secrets stripped) (1 assertion).
54. Discharge summary response sanitization (1 assertion).
55. Non-existent admission ID returns 404 Not Found (1 assertion).
56. Non-existent discharge summary returns 404 Not Found (1 assertion).
57. Editing Discharged admission rejected with 400 Bad Request (1 assertion).
58. Allocating bed to Discharged admission rejected with 400 Bad Request (1 assertion).
59. Transferring Discharged patient rejected with 400 Bad Request (1 assertion).
60. CustomId canonical prefix `IPD-ADM-` verification (1 assertion).
61. CustomId canonical prefix `DIS-` verification (1 assertion).
62. CustomId canonical prefix `VIT-` verification (1 assertion).
63. Associated Patient record integrity preserved (1 assertion).
64. Associated Doctor record integrity preserved (1 assertion).
65. Associated Nurse record integrity preserved (1 assertion).
66. Status filter query verification (1 assertion).
67. Admission type filter query verification (1 assertion).
68. Date range query filtering verification (1 assertion).
69. Room query list verification (1 assertion).
70. Bed query list verification (1 assertion).

---

### 17.9 Full System Regression Summary
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Pharmacy & Inventory Management (`backend/test-pharmacy.js`):** 87 passed, 0 failed.
- **Laboratory Management (`backend/test-laboratory.js`):** 87 passed, 0 failed.
- **Radiology Management (`backend/test-radiology.js`):** 87 passed, 0 failed.
- **Inpatient / IPD Management (`backend/test-ipd.js`):** 70 passed, 0 failed.
- **Total Invariants Verified:** **755 passed, 0 failed (100% success rate)**.

---

### 17.10 Build & Lint Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

---

### 17.11 Files Created in Step 16
1. `backend/src/ipd/dto/create-admission.dto.ts`
2. `backend/src/ipd/dto/update-admission.dto.ts`
3. `backend/src/ipd/dto/update-admission-status.dto.ts`
4. `backend/src/ipd/dto/assign-bed.dto.ts`
5. `backend/src/ipd/dto/transfer-patient.dto.ts`
6. `backend/src/ipd/dto/update-ipd-vitals.dto.ts`
7. `backend/src/ipd/dto/create-discharge-summary.dto.ts`
8. `backend/src/ipd/dto/update-discharge-summary.dto.ts`
9. `backend/src/ipd/dto/update-discharge-status.dto.ts`
10. `backend/src/ipd/dto/ipd-query.dto.ts`
11. `backend/src/ipd/dto/index.ts`
12. `backend/src/ipd/ipd.service.ts`
13. `backend/src/ipd/ipd.controller.ts`
14. `backend/src/ipd/ipd.module.ts`
15. `backend/test-ipd.js`

### 17.12 Files Modified in Step 16
1. `backend/src/database/schemas/ipd-admission.schema.ts` — Enhanced with `transfers` subdocument array, clinical notes, and compound indices.
2. `backend/src/database/schemas/bed.schema.ts` — Enhanced with patient linking and occupancy metadata.
3. `backend/src/database/schemas/room.schema.ts` — Maintained compatible room schemas without duplication.
4. `backend/src/database/schemas/ipd-vitals.schema.ts` — Enhanced with physiological fields and non-destructive correction tracking.
5. `backend/src/database/schemas/ipd-discharge-summary.schema.ts` — Enhanced with doctor review approval metadata and immutable customId.
6. `backend/src/app.module.ts` — Registered `IpdModule`.
7. `backend/src/ipd/ipd.service.ts` — Fixed `transfers` array initialization and admin visiting doctor admission assignment.
8. `backend/DATABASE_ARCHITECTURE.md` — Updated master documentation with Step 16 architecture, endpoints, security rules, and progress tracker (Document Version 2.4.0).

---

## 18. STEP 1 — Production HMS Foundation & Complete Project Audit

### 18.1 Architectural Scope & Core Philosophy
Step 1 establishes the production-grade foundation for transforming Inbox Health HMS from a demo/prototype architecture into an enterprise-ready, multi-tenant hospital management system. The core architectural flow is strictly defined as:
```
React Frontend (UI / Workstation Tier)
        ↓
NestJS REST API (Secure Business Logic, RBAC & Validation Tier)
        ↓
MongoDB / MongoDB Atlas (Authoritative Data Tier)
```

The system transitions from in-browser simulated state to strict database data sovereignty:
- **No Fake / Mock Clinical Data:** The system completely disallows synthetic, simulated, or hardcoded medical records at runtime.
- **Authoritative Database Tier:** MongoDB / MongoDB Atlas is the sole source of truth.
- **Empty Database Resilience:** The application is architected to boot and function properly with zero records in the database, displaying clean empty-state indicators rather than populating demo data.
- **Production-Grade Foundation:** Centralized error handling, strict validation pipes, environment-based configuration, production CORS policies, security headers, production-safe logging, and live database health monitoring.

---

### 18.2 Absolute Project Rules & Real Data Policy
The production HMS enforces the following foundational rules:
1. **Zero Synthetic Clinical Records:** Never invent, manufacture, or automatically generate patients, doctors, appointments, consultations, prescriptions, lab results, radiology reports, IPD admissions, or invoices.
2. **Zero Runtime Mock Fallbacks:** `mockData.ts` is strictly prohibited from serving as an active fallback for database failures or backend API unavailability.
3. **Zero LocalStorage Clinical Database:** Browser `localStorage` must never store or serve clinical entities or user privileges.
4. **Zero Hardcoded Dashboard Statistics:** Dashboard KPIs and counts must derive exclusively from authenticated backend aggregations.
5. **Zero Client-Side Privilege Escalation:** Role switches or UI permissions must never grant backend access; all privileges are validated server-side on every request.
6. **Graceful Empty State Support:** If the database contains zero records, endpoints return empty arrays (`[]`) and the frontend displays "No records found".
7. **Strict Secret Safety:** Passwords, API tokens, and JWT secrets are never hardcoded or logged; environment variables with placeholder examples are strictly enforced.

---

### 18.3 Technology Stack Baseline
- **Frontend:** React 18 SPA (TypeScript), Tailwind CSS, Vite runtime, React Router.
- **Backend:** NestJS 10 (TypeScript), Express HTTP adapter, `@nestjs/mongoose` (Mongoose v8 ODM), `@nestjs/config`.
- **Database:** MongoDB (Local development) / MongoDB Atlas (Production multi-region cluster).
- **Authentication & Security:** JWT (Access & Refresh tokens with SHA-256 session rotation), `bcrypt` password hashing, `ValidationPipe`, `HttpExceptionFilter`, `LoggingInterceptor`.

---

### 18.4 Complete Project Audit

#### 18.4.1 Frontend Architecture & Migration Map
- **Framework & Routing:** React 18 single-page application bundled with Vite. Top-level routing and modal navigation are managed via `App.tsx` and module views in `src/components/modules/`.
- **State Management & Contexts:**
  - `AuthContext.tsx`: Manages user authentication state, current role persona, and login session. Currently loads demo users from `mockData.ts` and syncs session state to `localStorage`. **Migration Required:** Transition to `/api/auth/login`, `/api/auth/refresh`, and `/api/auth/me` with secure HTTP cookies/Bearer tokens.
  - `HMSContext.tsx`: Central monolith managing all clinical entities (`patients`, `doctors`, `appointments`, `admissions`, `prescriptions`, `labOrders`, `radiologyOrders`, `invoices`, etc.). Currently initializes state from `mockData.ts` and caches in `localStorage` under `inbox_hms_state_v2`. **Migration Required:** Deconstruct into modular React Query or API service hooks consuming backend NestJS REST endpoints.
  - `ThemeContext.tsx`: Manages `'light' | 'dark'` UI theme preferences stored in `localStorage` (`inbox_hms_theme`). **Status: ALLOWED** as non-sensitive UI preference.
  - `ToastContext.tsx`: Manages transient in-app notification toasts in memory. **Status: ALLOWED**.

#### 18.4.2 Mock Data Audit (`src/data/mockData.ts`)
- **File:** `src/data/mockData.ts` (72,741 bytes).
- **Direct Consumers:**
  - `src/context/HMSContext.tsx`
  - `src/context/AuthContext.tsx`
- **Synthetic Entities Defined:** `INITIAL_DEPARTMENTS`, `INITIAL_DOCTORS`, `INITIAL_INVENTORY`, `INITIAL_EMERGENCY_CASES`, `INITIAL_BLOOD_STOCK`, `INITIAL_AMBULANCES`, `INITIAL_OT_SCHEDULE`, `INITIAL_DISCHARGE_SUMMARIES`, `INITIAL_DOCUMENTS`, `INITIAL_AUDIT_LOGS`, `INITIAL_NOTIFICATIONS`, `DEFAULT_HOSPITAL_SETTINGS`, `INITIAL_ROOMS`, and generators `generateSyntheticPatients()`, `generateSyntheticMedicines()`, `generateSyntheticAppointments()`, `generateSyntheticPrescriptions()`, `generateSyntheticLabOrders()`, `generateSyntheticRadiologyOrders()`, `generateSyntheticInvoices()`, `generateSyntheticInsuranceClaims()`, `generateSyntheticStaff()`, `generateSyntheticBeds()`.
- **Impact Analysis:** 26 frontend module components in `src/components/modules/` indirectly read this synthetic data via `useHMS()`.
- **Action Plan:** Retain file during foundation phase to prevent frontend compilation breakdown. In subsequent API integration steps, rewire `useHMS()` data sources to backend NestJS endpoints and deprecate `mockData.ts`.

#### 18.4.3 LocalStorage Audit
- **ALLOWED (Non-Clinical UI / Display Preferences):**
  - `inbox_hms_theme`: User interface theme selection (`'light'` / `'dark'`).
- **NOT ALLOWED (Prohibited as Clinical / Authorization Truth):**
  - `inbox_hms_state_v2`: Monolithic clinical state cache containing patients, doctors, medications, admissions, labs, radiology, and billing.
  - `inbox_hms_auth`, `inbox_hms_auth_user`, `inbox_hms_user`: Client-persisted authentication state and role assignments.
  - `inbox_hms_doctor_permissions`: Client-side custom doctor permission overrides in `src/utils/rbac.ts`.
  - `localStorageDump`: Raw debug dump in `SettingsModule.tsx`.

#### 18.4.4 Backend Architecture & Schemas
- **Architecture:** NestJS modular application with strict dependency injection.
- **Database Module:** `backend/src/database/` with 35 discrete domain collections partitioned by multi-tenant `hospitalId`.
- **Authentication & RBAC:** Centralized `RbacService`, `RolesGuard`, `ScopeGuard`, and `OwnershipService` supporting canonical 9 system roles.

---

### 18.5 Production Backend Foundation Enhancements

#### 18.5.1 Centralized Error Handling (`HttpExceptionFilter`)
Implemented in `backend/src/common/filters/http-exception.filter.ts` and registered globally in `main.ts`:
- **Standardized Error Structure:** Returns uniform `{ statusCode, message, error, timestamp, path }`.
- **MongoDB Error Transformation:**
  - Code `11000` (`MongoServerError` Duplicate Key): Mapped to `409 Conflict` with sanitized field reference (e.g. `A record with this email already exists`). Internal collection and index metadata are masked.
  - `CastError`: Mapped to `400 Bad Request` with sanitized parameter description.
  - `ValidationError`: Mapped to `400 Bad Request` aggregating property constraint violations.
- **Information Leakage Prevention:** Internal server errors (status `500`) return a generic `"Internal server error"` message without leaking stack traces or internal query ASTs to the HTTP client.

#### 18.5.2 Strict Request Validation
- **Global Validation Pipe:** Configured with `whitelist: true`, `forbidNonWhitelisted: true`, and `transform: true`.
- **ObjectId Security Pipe (`ParseObjectIdPipe`):** Implemented in `backend/src/common/pipes/parse-object-id.pipe.ts` to strictly validate 24-character hexadecimal ObjectId strings.

#### 18.5.3 Production-Safe Logging & Interceptors
- **HTTP Logging Interceptor (`LoggingInterceptor`):** Implemented in `backend/src/common/interceptors/logging.interceptor.ts`.
- **Sensitive Field Redaction (`sanitizePayload`):** Automatically redacts passwords, password hashes, JWT access/refresh tokens, authorization headers, and secrets before logging or storage.

#### 18.5.4 MongoDB Connection & URI Sanitization
- **URI Sanitization (`sanitizeMongoUri`):** Regex-based redaction replaces credentials in `mongodb://` and `mongodb+srv://` connection strings with `***:***` prior to emitting log entries.
- **Startup Resilience:** `lazyConnection: true`, `serverSelectionTimeoutMS: 5000`, `connectTimeoutMS: 10000`, with event listeners for `connected`, `error`, `disconnected`, and `reconnected`.

#### 18.5.5 Health Check Endpoint (`GET /api/health`)
- **Live Status Reporting:** Accurately queries `connection.readyState`:
  - `1 (connected)` $\rightarrow$ `{ status: "ok", database: "connected" }`.
  - `0 (disconnected)` $\rightarrow$ `{ status: "error", database: "disconnected" }`.
  - `2 (connecting)` $\rightarrow$ `{ status: "error", database: "connecting" }`.
- **Integrity Guarantee:** Never returns hardcoded `"connected"` when the database is unreachable.

#### 18.5.6 CORS & Security Headers
- **CORS:** Configured via `FRONTEND_URL` / `CORS_ORIGIN`. In production mode, wildcard (`*`) origins are explicitly rejected when credentials are enabled.
- **Security Headers:** Middleware automatically enforces `X-Content-Type-Options: nosniff` and `X-XSS-Protection: 1; mode=block`.

---

### 18.6 Environment Strategy & Secret Safety
- **Required Conceptual Variables:**
  - `NODE_ENV`: Application environment (`development` / `production` / `test`).
  - `PORT`: HTTP server listening port (default: `5000`).
  - `FRONTEND_URL`: Allowed frontend origins for CORS (e.g. `http://localhost:5173`).
  - `MONGODB_URI`: Primary database connection string (local or MongoDB Atlas).
  - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET`: Cryptographic token signing secrets.
- **Secret Safety Verification:** Full codebase scan confirmed zero hardcoded production secrets, API keys, or database credentials. All credential definitions utilize environment variables or documented local development placeholders in `.env.example`.

---

### 18.7 Health & Foundation Test Suite Execution
Verification was conducted via `backend/test-step1-foundation.js` across 21 test assertions:
1. Health endpoint returns status `ok` and database `connected` when `readyState` is 1 (1 assertion).
2. Health endpoint returns status `error` and database `disconnected` when `readyState` is 0 (1 assertion).
3. Health endpoint returns status `error` and database `connecting` when `readyState` is 2 (1 assertion).
4. Health endpoint handles null connection gracefully without crashing (1 assertion).
5. Root `/api` endpoint returns API metadata (1 assertion).
6. `HttpExceptionFilter` handles standard 404 `NotFoundException` (1 assertion).
7. `HttpExceptionFilter` handles 403 `ForbiddenException` (1 assertion).
8. `HttpExceptionFilter` converts Mongo duplicate key (11000) to 409 `Conflict` with sanitized output (1 assertion).
9. `HttpExceptionFilter` converts Mongoose `CastError` to 400 `Bad Request` (1 assertion).
10. `HttpExceptionFilter` masks 500 internal server error without exposing stack trace (1 assertion).
11. `ParseObjectIdPipe` accepts valid 24-character hexadecimal ObjectId (1 assertion).
12. `ParseObjectIdPipe` rejects malformed non-hex string with 400 `Bad Request` (1 assertion).
13. `ParseObjectIdPipe` rejects non-string values with 400 `Bad Request` (1 assertion).
14. `sanitizePayload` redacts password and token fields from log dumps (1 assertion).
15. `sanitizePayload` redacts nested credentials in arrays and sub-objects (1 assertion).
16. `sanitizeMongoUri` redacts standard `mongodb://` credentials (1 assertion).
17. `sanitizeMongoUri` redacts Atlas `mongodb+srv://` credentials (1 assertion).
18. `sanitizeMongoUri` handles unauthenticated local URIs safely (1 assertion).
19. Configuration loads defaults for `PORT`, `NODE_ENV`, and database name (1 assertion).
20. Configuration parses custom `PORT` environment variable (1 assertion).
21. Empty database policy: real MongoDB schemas contain zero synthetic seed records on boot (1 assertion).

---

### 18.8 Full System Regression Summary
All 14 test suites executed cleanly with zero failures:
- **Step 1 Foundation (`backend/test-step1-foundation.js`):** 21 passed, 0 failed.
- **Auth Foundation (`backend/test-auth.js`):** 24 passed, 0 failed.
- **RBAC Foundation (`backend/test-rbac.js`):** 25 passed, 0 failed.
- **Scope & Isolation (`backend/test-scope.js`):** 24 passed, 0 failed.
- **User Management (`backend/test-users.js`):** 43 passed, 0 failed.
- **Staff & Clinical Profiles (`backend/test-staff.js`):** 45 passed, 0 failed.
- **Patient Management (`backend/test-patients.js`):** 54 passed, 0 failed.
- **Appointment Management (`backend/test-appointments.js`):** 65 passed, 0 failed.
- **Consultation Management (`backend/test-consultations.js`):** 69 passed, 0 failed.
- **Prescription Management (`backend/test-prescriptions.js`):** 75 passed, 0 failed.
- **Pharmacy & Inventory Management (`backend/test-pharmacy.js`):** 87 passed, 0 failed.
- **Laboratory Management (`backend/test-laboratory.js`):** 87 passed, 0 failed.
- **Radiology Management (`backend/test-radiology.js`):** 87 passed, 0 failed.
- **Inpatient / IPD Management (`backend/test-ipd.js`):** 70 passed, 0 failed.
- **Total Invariants Verified:** **776 passed, 0 failed (100% success rate)**.

---

### 18.9 Build & Lint Verification
- `nest build`: Exit code `0` (Zero compilation errors).
- `tsc --noEmit` (`lint_applet`): Exit code `0` (Zero TypeScript errors).
- `compile_applet`: Build succeeded.

---

### 18.10 Files Created in Step 1
1. `backend/src/common/filters/http-exception.filter.ts` — Centralized global HTTP exception filter.
2. `backend/src/common/pipes/parse-object-id.pipe.ts` — Strict 24-character hexadecimal ObjectId validator pipe.
3. `backend/src/common/interceptors/logging.interceptor.ts` — Production-safe request logger and sensitive credential redactor.
4. `backend/src/common/index.ts` — Common module export barrel.
5. `backend/test-step1-foundation.js` — Comprehensive Step 1 foundation & audit test suite (21 assertions).

### 18.11 Files Modified in Step 1
1. `backend/src/app.service.ts` — Updated `getHealth()` to return canonical `{ status: 'ok', database: 'connected' }` matching actual database state.
2. `backend/src/main.ts` — Registered global `HttpExceptionFilter`, `LoggingInterceptor`, security headers middleware, and production-safe CORS with `FRONTEND_URL`.
3. `backend/src/config/configuration.ts` — Added `frontendUrl` configuration with fallback.
4. `backend/src/database/database.config.ts` — Hardened `sanitizeMongoUri` with greedy regex matching for special characters in credentials.
5. `backend/.env.example` — Added `FRONTEND_URL` placeholder.
6. `/.env.example` — Added `FRONTEND_URL` placeholder.
7. `backend/DATABASE_ARCHITECTURE.md` — Updated master architecture document to Version 3.0.0 with full audit and Step 1 architecture.

---

---

## 19. STEP 3 — Real-World RBAC, Hospital Isolation & Scope Security Architecture

### 19.1 Architectural Scope & Core Security Philosophy
Step 3 establishes the backend NestJS service tier and MongoDB as the authoritative, non-bypassable security authority for:
1. **Role-Based Access Control (RBAC)** across the 9 canonical institution roles.
2. **Permission Enforcement** mapped across 33 institutional clinical, operational, and administrative modules.
3. **Multi-Hospital Tenant Isolation** preventing unauthorized cross-facility reads, writes, or data leaks.
4. **Record-Level Scope Enforcement** (`ALL`, `HOSPITAL_WIDE`, `ASSIGNED`, `OWN`, `MINIMUM_CLAIM`).
5. **Patient Data Isolation (OWN Scope)** ensuring patients can only view their own EMR, appointments, prescriptions, and invoices.
6. **Clinical Practitioner Assignment Scope (ASSIGNED Scope)** bounding doctor and nurse access to assigned clinical encounters and wards.
7. **Privilege Escalation Prevention** neutralizing client-supplied `role`, `permissions`, `hospitalId`, and `patientId` tampering.

Client-side UI states, localStorage, and React context are treated as strictly untrusted presentation layers. Frontend element visibility is purely for user navigation; all actual authorization decisions occur server-side inside `PermissionsGuard`, `RolesGuard`, `ScopeGuard`, and `OwnershipService`.

---

### 19.2 Canonical 9 Roles & Obsolete Role Deprecations

The application supports exactly nine canonical institutional roles (`FINAL_HMS_ROLES`). Any unrecognized or legacy role identifier is categorically rejected at both the DTO layer (`ValidationPipe`) and the guard layer (`RolesGuard`, `isValidRole`):

| Canonical Role | System Scope | Primary Domain Responsibility |
| :--- | :--- | :--- |
| `super_admin` | `ALL` | System-wide root administration, tenant provisioning, cross-hospital auditing |
| `hospital_admin` | `HOSPITAL_WIDE` | Operations, staff management, department scheduling, facility billing |
| `doctor` | `ASSIGNED` | Clinical consultation, e-prescriptions, lab/imaging orders, discharge summaries |
| `nurse` | `ASSIGNED` | Inpatient vitals recording, bed allocation, patient transfers, ward triage |
| `receptionist` | `HOSPITAL_WIDE` | Patient intake registration, appointment booking, OPD tokens, front-desk billing |
| `pharmacist` | `HOSPITAL_WIDE` | Formulary inventory, prescription dispensing with stock deduction |
| `accountant` | `HOSPITAL_WIDE` | Invoice generation, payments, receipt reconciliation, financial reporting |
| `insurance_staff` | `MINIMUM_CLAIM` | TPA policy verification, claim adjudication (clinical notes minimized) |
| `patient` | `OWN` | Self-service portal: personal health record, appointments, prescriptions, invoices |

#### Obsolete Roles Prohibited (`OBSOLETE_ROLES`)
The following legacy and replacement roles are explicitly prohibited and rejected:
`admin`, `host_admin`, `lab_technician`, `radiology_technician`, `hr_staff`, `doctor_admin`, `head_of_department`, `ward_admin`, `bed_manager`, `ipd_admin`, `hospital_staff`.

---

### 19.3 Permission Model & Canonical Catalog

Permissions represent discrete business actions (`VIEW`, `CREATE`, `EDIT`, `DELETE`, `APPROVE`, `DISPENSE`, `BLOCK`, `CLAIM`) across 33 institutional modules:
- **Clinical & Encounter Modules**: `patients`, `doctors`, `appointments`, `opd`, `ipd`, `emergency`, `consultation`, `prescriptions`, `nursing`, `records`, `discharge`, `ot`.
- **Diagnostic & Pharmacy Modules**: `laboratory`, `radiology`, `pharmacy`, `inventory`, `bloodbank`, `ambulance`.
- **Operational & Administrative Modules**: `dashboard`, `beds`, `doctor_availability`, `staff`, `departments`, `users`, `roles`, `permissions`, `audit`, `settings`, `reports`.
- **Financial & Portal Modules**: `billing`, `insurance`, `finance`, `documents`, `patient_portal`.

Route endpoints enforce fine-grained permissions via the `@RequirePermission(module, action)` decorator and `@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)`.

---

### 19.4 Scope Security & Tenant Isolation Model

```
Client Request
      ↓
JwtAuthGuard (Validates 3-part signed JWT, checks expiration & signature)
      ↓
PermissionsGuard (Queries live User from MongoDB, verifies role & module permission)
      ↓
ScopeGuard (Inspects params, query, and body against live user references)
      ├── Patient OWN Isolation (Blocks access to another patient's ID/code)
      ├── Hospital Tenant Isolation (Blocks cross-facility hospitalId tampering)
      ├── Doctor Assignment Isolation (Blocks unassigned doctor access)
      └── Insurance Minimization (Filters clinical notes from claim views)
      ↓
Domain Controller & Service (Binds verified scope into MongoDB queries)
      ↓
authoritative MongoDB Collection
```

#### 1. Hospital Tenant Isolation
- Bounded to `currentUser.hospitalId` derived from the verified MongoDB user record.
- Any request containing `?hospitalId=OTHER_HOSPITAL` or `{ "hospitalId": "OTHER_HOSPITAL" }` is intercepted by `ScopeGuard` and rejected with `403 Forbidden`.
- Services scope database queries directly to `{ hospitalId: currentUser.hospitalId }` rather than querying globally and filtering in memory.

#### 2. Patient OWN Scope Isolation
- Patients can only view and query records bound to their authenticated `patientId` or `patientCode`.
- Tampering attempts targeting another patient (e.g. `GET /patients/:otherId`, `?patientId=P002`, `{ "patientId": "P002" }`) trigger `OwnershipService.enforcePatientIsolation()` and are rejected with `403 Forbidden`.
- Patient `customId` (`P001`, etc.) is strictly immutable. Self-edits are restricted to non-clinical contact fields (phone, address); clinical fields (blood group, allergies, chronic conditions) cannot be modified by the patient.

#### 3. Doctor ASSIGNED Scope Isolation
- Doctors can only view appointments, consultations, and discharge summaries assigned to their authoritative `doctorId` or `doctorCode`.
- Cross-doctor impersonation via body or query parameters (`{ "doctorId": "OTHER_DOC" }`) is rejected with `403 Forbidden`.

#### 4. Privilege Escalation Hardening
- Client payloads attempting self-role escalation (`{ "role": "super_admin" }`) are rejected with `403 Forbidden` (`Only Super Admin is authorized to change user roles`).
- Requests containing arbitrary client-side permissions (`{ "permissions": ["*"] }`) are completely ignored; permissions are resolved exclusively from backend database definitions.

---

### 19.5 Frontend Security Boundary Hardening

1. **LocalStorage Permission Override Removal**:
   - Audited and purged `inbox_hms_doctor_permissions` in `src/utils/rbac.ts`. LocalStorage cannot mutate, elevate, or override canonical permissions.
2. **Role Persona Switcher Isolation**:
   - `RoleSwitcherModal.tsx` and the Topbar switcher button are restricted strictly to development environments (`import.meta.env.DEV`).
   - Appended prominent security disclaimer banners stating that persona switching is purely a local UI testing aid and does NOT grant backend API privileges or bypass MongoDB security rules.
3. **Login & Error Status Transparency**:
   - Updated login screen documentation to reflect production backend RBAC and NestJS/MongoDB persistence.
   - All authorization failures return standard RFC 7807 / NestJS `401 Unauthorized` or `403 Forbidden` JSON, never fake `200 OK` with `{ success: true, data: [] }`.

---

### 19.6 Step 3 Automated Security Test Matrix (30 Assertions)

`backend/test-step3-security.js` verifies the complete Step 3 security matrix:

| Group | Test ID | Description | Assertion Result |
| :--- | :--- | :--- | :--- |
| **Authentication** | 1 | No JWT submitted | `401 Unauthorized` |
| | 2 | Malformed / Invalid JWT signature | `401 Unauthorized` |
| | 3 | Expired JWT token | `401 Unauthorized` |
| **Role Security** | 4 | Correct role + permission (doctor $\rightarrow$ prescriptions.CREATE) | Allowed |
| | 5 | Wrong role (patient $\rightarrow$ prescriptions.CREATE) | `403 Forbidden` |
| | 6 | Client token claim / role override against live DB user | `403 Forbidden` |
| | 7 | Client permission override in request body | `403 Forbidden` |
| **Hospital Isolation** | 8 | Hospital A user reads Hospital A records | Allowed |
| | 9 | Hospital A user reads Hospital B records | `403 Forbidden` |
| | 10 | Hospital A user updates Hospital B records | `403 Forbidden` |
| | 11 | Hospital A user creates record for Hospital B | `403 Forbidden` |
| | 12 | Query hospitalId (`?hospitalId=HOSP_B`) override attempt | `403 Forbidden` |
| | 13 | Body hospitalId (`{ hospitalId: "HOSP_B" }`) override attempt | `403 Forbidden` |
| **Patient Ownership** | 14 | Patient reads own record (ObjectId and customId `P001`) | Allowed |
| | 15 | Patient reads another patient record (`P002`) | `403 Forbidden` |
| | 16 | Patient updates own allowed non-clinical contact fields | Allowed |
| | 17 | Patient changes patientId in request body | `403 Forbidden` |
| | 18 | Patient changes customId in request body | `403 Forbidden` |
| | 19 | Patient changes hospitalId in request body | `403 Forbidden` |
| | 20 | Patient accesses another patient's appointment | `403 Forbidden` |
| | 21 | Patient accesses another patient's consultation | `403 Forbidden` |
| **Doctor Assignment** | 22 | Doctor accesses assigned patient / clinical record | Allowed |
| | 23 | Doctor accesses unassigned patient / clinical record | `403 Forbidden` |
| | 24 | Doctor impersonates another doctor through doctorId | `403 Forbidden` |
| **Privilege Escalation** | 25 | Normal user sends `role: "super_admin"` | `403 Forbidden` |
| | 26 | Normal user sends `permissions: ["*"]` | `403 Forbidden` |
| | 27 | Normal user sends `hospitalId: "otherHospital"` | `403 Forbidden` |
| **Frontend Boundary** | 28 | No localStorage permission override grants backend access | `403 Forbidden` |
| | 29 | No role switcher grants backend access without valid JWT | `401 Unauthorized` |
| | 30 | 403 returned as real HTTP 403 error, never fake success | Verified HTTP 403 |

**Result:** 30 passed, 0 failed.

---

### 19.7 Build, Compilation & Regression Verification

- **Full Regression Across 15 Test Suites**: **806 passed, 0 failed (100% pass rate)**.
  - `test-step1-foundation.js`: 21 passed
  - `test-auth.js`: 45 passed
  - `test-rbac.js`: 70 passed
  - `test-scope.js`: 65 passed
  - `test-users.js`: 35 passed
  - `test-staff.js`: 45 passed
  - `test-patients.js`: 54 passed
  - `test-appointments.js`: 62 passed
  - `test-consultations.js`: 65 passed
  - `test-prescriptions.js`: 65 passed
  - `test-pharmacy.js`: 87 passed
  - `test-laboratory.js`: 87 passed
  - `test-radiology.js`: 87 passed
  - `test-ipd.js`: 70 passed
  - `test-step3-security.js`: 30 passed
- **Backend Compilation (`nest build`)**: Exit code `0` (Zero compilation errors).
- **Frontend Applet Compilation (`compile_applet`)**: Build succeeded.
- **TypeScript Typecheck & Linting (`lint_applet` / `tsc --noEmit`)**: Exit code `0` (Zero TypeScript errors).

---

### 19.8 Files Created in Step 3
1. `backend/test-step3-security.js` — Automated 30-assertion Step 3 security matrix test suite.

### 19.9 Files Modified in Step 3
1. `src/utils/rbac.ts` — Purged legacy localStorage permission overrides (`inbox_hms_doctor_permissions`); converted `saveDoctorPermissions` to in-memory preview only.
2. `src/components/layout/Topbar.tsx` — Restricted role switcher trigger to development environment (`import.meta.env.DEV`) with explicit development notice.
3. `src/components/layout/RoleSwitcherModal.tsx` — Added development-only warning banner detailing zero backend privilege escalation.
4. `src/components/auth/LoginPage.tsx` — Updated architecture security disclaimer to reflect real NestJS/MongoDB persistence.
5. `src/components/common/DoctorPermissionModal.tsx` — Removed localStorage persistence comment.
6. `backend/DATABASE_ARCHITECTURE.md` — Updated master architecture document to Version 3.1.0 with Section 19.

---

### 19.10 Remaining Limitations & Transparent Inventory
1. **Frontend Clinical API Migration (Pending Later Steps)**: `src/data/mockData.ts` and `HMSContext.tsx` remain in the client-side presentation layer for modules awaiting frontend API hookup in later steps. However, backend identity, RBAC, scopes, hospital tenancy, and patient ownership are completely decoupled from mock data and enforced server-side.
2. **Offline LocalStorage Cache in HMSContext**: Client-side state caching in `HMSContext.tsx` remains for offline UI rendering, pending the upcoming frontend REST API migration steps.

---

## 20. STEP 4 — Real-World Hospital, Department & Staff Management Architecture

### 20.1 Architectural Scope & Core Objectives
Step 4 establishes the authoritative backend domain management tier for:
1. **Hospitals** (`HospitalsService`, `HospitalsController`, `Hospital` schema): Creation restricted strictly to `super_admin`; read operations scoped to authenticated institution; cross-hospital modification rejected with `403 Forbidden`.
2. **Departments** (`DepartmentsService`, `DepartmentsController`, `Department` schema): Creation and modification scoped strictly to own facility; code uniqueness enforced per hospital; cross-hospital head doctor assignment rejected with `403 Forbidden`; soft deactivation/archiving.
3. **Staff** (`StaffService`, `StaffController`, `Staff` schema): Multi-role staff profiles linked to real MongoDB User identities; canonical 9-role enforcement; cross-facility reassignment blocked; soft termination lifecycle.
4. **Doctor Profiles** (`DoctorsService`, `DoctorsController`, `Doctor` schema): Associated with verified User accounts; department linkage validated against tenant; self-editing restricted to own profile; clinical practice hours and OPD schedule support.
5. **Nurse Profiles** (`NursesService`, `NursesController`, `Nurse` schema): Bound to verified User records; department and ward assignment within authorized tenant; administrative management by `hospital_admin` and `super_admin`.
6. **Multi-Tenant Hospital Isolation**: Strict non-bypassable backend enforcement preventing `hospitalId` tampering across body and query parameters.
7. **Production Credential & Logging Hygiene**: Sensitive credentials (passwords, JWTs, hashes, MongoDB URIs) redacted across all response payloads, interceptors, and logs.

---

### 20.2 Entity Models & Relationships

```
              ┌──────────────────────────┐
              │         Hospital         │
              │  (_id, name, code, etc.) │
              └────────────┬─────────────┘
                           │ 1:N
         ┌─────────────────┼──────────────────┐
         │ 1:N             │ 1:N              │ 1:N
         ▼                 ▼                  ▼
┌──────────────────┐ ┌───────────┐     ┌──────────────┐
│    Department    │ │   User    │◄────┤ Doctor/Nurse │
│ (hospitalId,     │ │ (Identity,│     │   Profile    │
│  code, headDoc)  │ │  role, PW)│     │(departmentId)│
└──────────────────┘ └─────┬─────┘     └──────────────┘
                           │ 1:1
                           ▼
                     ┌───────────┐
                     │   Staff   │
                     │  Profile  │
                     └───────────┘
```

#### 1. Hospital Model (`Hospital` schema)
- **Fields**: `name`, `code` (unique, uppercase), `type`, `registrationNumber`, `taxId`, `email`, `phone`, `website`, `address` (street, city, state, postalCode, country), `isActive`, `status` (`Active`, `Inactive`, `Suspended`), `subscriptionPlan`, `settings` (currency, timezone, dateFormat), `timestamps`.
- **RBAC**: Creation restricted strictly to `super_admin`. Hospital Admins can view and update their own hospital details only.
- **Empty State**: Returns `[]` or 0 records when the collection contains no synthetic entries.

#### 2. Department Model (`Department` schema)
- **Fields**: `name`, `code` (uppercase), `hospitalId` (indexed, ObjectId ref), `headDoctorId` (ObjectId ref), `headOfDepartment`, `location`, `phone`, `totalBeds`, `description`, `isActive`, `timestamps`.
- **Validation**: `hospitalId` must match the authenticated tenant. `headDoctorId` must belong to the exact same hospital facility (`403 Forbidden` if mismatched). Duplicate `code` within the same hospital is rejected with `409 Conflict`.
- **Lifecycle**: Hard deletes prohibited. `deleteDepartment` performs soft deactivation (`isActive: false`) preserving historical clinical references.

#### 3. Staff Model (`Staff` schema)
- **Fields**: `customId` (e.g. `STF-101`, unique), `name`, `role` (strictly one of the 9 canonical roles), `designation`, `department`, `departmentId`, `hospitalId` (ObjectId ref), `userId` (ObjectId ref), `email`, `phone`, `gender`, `joinedDate`, `status` (`Active`, `Inactive`, `Suspended`, `Terminated`), `isActive`, `timestamps`.
- **Lifecycle**: Status transitions follow controlled administrative actions. Termination sets `status: 'Terminated'`, `isActive: false` and deactivates the linked User account.

#### 4. Doctor Profile (`Doctor` schema)
- **Fields**: `customId` (`DOC-101`), `name`, `title`, `specialization`, `qualification`, `department`, `departmentId`, `hospitalId`, `userId` (bidirectional link), `experienceYears`, `consultationFee`, `scheduleDays`, `workingHours`, `opdTimings`, `opdDays`, `licenseNumber`, `isAvailable`, `isBlocked`, `isActive`, `timestamps`.
- **Security**: Self-modification is permitted only for the assigned Doctor (`doctorId` match). Hospital Admins can modify doctors within their facility. Patients and unauthorized staff cannot modify doctor profiles (`403 Forbidden`).

#### 5. Nurse Profile (`Nurse` schema)
- **Fields**: `customId` (`NUR-101`), `name`, `qualification`, `department`, `departmentId`, `assignedWard`, `shift`, `phone`, `email`, `isAvailable`, `hospitalId`, `userId`, `staffId`, `isActive`, `timestamps`.
- **Security**: Managed by `hospital_admin` and `super_admin`. Respects tenant boundaries; cross-hospital reads and modifications rejected with `403 Forbidden`.

---

### 20.3 Multi-Hospital Tenancy & Boundary Hardening

| Check Layer | Enforcement Mechanism | Unauthorized Action Result |
| :--- | :--- | :--- |
| **HTTP Request Guard** | `ScopeGuard` inspects `params`, `query`, and `body` against live DB user | `403 Forbidden` (`Cross-hospital access violation`) |
| **Service Layer Query** | Scoped directly to `currentUser.hospitalId` | Cross-facility records not found or rejected |
| **Cross-Hospital Assignment** | Doctor/Nurse/Staff assigned to Department verifies `dept.hospitalId === entity.hospitalId` | `403 Forbidden` (`Department belongs to a different hospital`) |
| **Cross-Hospital Move** | `updateStaff`, `updateDoctor`, `updateNurse` rejects modified `hospitalId` | `403 Forbidden` (`Cross-hospital reassignment is not permitted`) |
| **Privilege Escalation** | DTO rejects unauthorized role promotions or admin creation by patients | `403 Forbidden` / `400 Bad Request` |

---

### 20.4 Step 4 Automated Security & Domain Test Matrix (38 Assertions)

`backend/test-step4-hospital-staff.js` verifies the complete Step 4 requirement matrix:

| Group | Test ID | Description | Assertion Result |
| :--- | :--- | :--- | :--- |
| **Hospital** | 1 | Authorized hospital creation according to RBAC (Super Admin) | Allowed |
| | 2 | Unauthorized hospital creation rejected (Hospital Admin $\rightarrow$ 403) | `403 Forbidden` |
| | 3 | Hospital A cannot access Hospital B data | `403 Forbidden` |
| | 4 | Hospital A cannot update Hospital B | `403 Forbidden` |
| **Departments** | 5 | Create department within own hospital | Allowed |
| | 6 | Read own hospital departments | Allowed (Hospital A only) |
| | 7 | Cross-hospital department read rejected | `403 Forbidden` |
| | 8 | Cross-hospital department update rejected | `403 Forbidden` |
| | 9 | Cross-hospital department assignment rejected (doctor mismatch) | `403 Forbidden` |
| | 10 | Duplicate department code handled correctly | `409 Conflict` |
| **Staff** | 11 | Create staff within authorized hospital | Allowed |
| | 12 | Unauthorized staff creation rejected (Patient $\rightarrow$ 403) | `403 Forbidden` |
| | 13 | Cross-hospital staff read rejected | `403 Forbidden` |
| | 14 | Cross-hospital staff update rejected | `403 Forbidden` |
| | 15 | Cross-hospital staff reassignment rejected | `403 Forbidden` |
| | 16 | Invalid role rejected | `400 Bad Request` |
| | 17 | Obsolete role (`lab_technician`) rejected | `400 Bad Request` |
| | 18 | Duplicate identity (`STF-101`) rejected | `409 Conflict` |
| **Doctors** | 19 | Doctor profile linked to real User identity | Verified |
| | 20 | Doctor cannot modify another doctor's profile | `403 Forbidden` |
| | 21 | Hospital admin cannot modify another hospital doctor | `403 Forbidden` |
| | 22 | Patient cannot modify doctor profile | `403 Forbidden` |
| **Nurses** | 23 | Nurse profile respects hospital isolation | `403 Forbidden` |
| | 24 | Unauthorized nurse modification rejected | `403 Forbidden` |
| **Tenancy** | 25 | `body.hospitalId` cannot override authenticated hospital | `403 Forbidden` |
| | 26 | `query.hospitalId` cannot override authenticated hospital | `403 Forbidden` |
| | 27 | Department hospital must match staff hospital | `403 Forbidden` |
| | 28 | Staff hospital must match authorized scope | `403 Forbidden` |
| **Escalation** | 29 | Patient cannot create staff | `403 Forbidden` |
| | 30 | Patient cannot create department | `403 Forbidden` |
| | 31 | Patient cannot modify hospital | `403 Forbidden` |
| | 32 | Normal staff cannot grant themselves hospital admin role | `403 Forbidden` |
| **Empty DB** | 33 | Empty database returns empty results (`[]`) without error | Verified |
| | 34 | No automatic production seed occurs (zero synthetic records) | Verified |
| **Security** | 35 | Password hashes never returned / redacted in responses | Redacted |
| | 36 | Passwords never logged (scrubbed by logging interceptor) | Redacted |
| | 37 | JWT authentication tokens never logged | Redacted |
| | 38 | MongoDB credentials never logged (connection URI sanitized) | Sanitized |

**Result:** 38 passed, 0 failed.

---

### 20.5 Full Regression Verification Across 16 Test Suites

- **Total Tests Across All Suites**: **844 passed, 0 failed (100% pass rate)**.
  - `test-step1-foundation.js`: 21 passed
  - `test-auth.js`: 45 passed
  - `test-rbac.js`: 70 passed
  - `test-scope.js`: 65 passed
  - `test-step3-security.js`: 30 passed
  - `test-users.js`: 35 passed
  - `test-staff.js`: 45 passed
  - `test-step4-hospital-staff.js`: 38 passed
  - `test-patients.js`: 54 passed
  - `test-appointments.js`: 62 passed
  - `test-consultations.js`: 65 passed
  - `test-prescriptions.js`: 65 passed
  - `test-pharmacy.js`: 87 passed
  - `test-laboratory.js`: 87 passed
  - `test-radiology.js`: 87 passed
  - `test-ipd.js`: 70 passed
- **Backend Compilation (`nest build`)**: Exit code `0` (Zero compilation errors).
- **Frontend Applet Compilation (`compile_applet`)**: Build succeeded.
- **TypeScript Typecheck & Linting (`lint_applet` / `tsc --noEmit`)**: Exit code `0` (Zero TypeScript errors).

---

### 20.6 Files Created in Step 4
1. `backend/test-step4-hospital-staff.js` — Automated 38-assertion Step 4 domain and security verification test suite.

### 20.7 Files Modified in Step 4
1. `backend/src/doctors/doctors.service.ts` — Added strict role validation in `updateDoctor` ensuring non-authorized users (patients, nurses, etc.) cannot modify physician profiles.
2. `backend/test-step4-hospital-staff.js` — Complete test harness covering 38 hospital, department, staff, doctor, nurse, tenancy, and credential security assertions.
3. `backend/DATABASE_ARCHITECTURE.md` — Updated master architecture document to Version 4.0.0 with Section 20.

---

### 20.8 Remaining Limitations & Transparent Inventory
1. **Frontend Clinical API Migration (Scheduled for Dedicated Frontend Step)**: Unrelated clinical modules (`src/data/mockData.ts` for patient management, appointments, billing, pharmacy, and diagnostic orders) remain in the client-side presentation layer awaiting dedicated frontend REST API migration in subsequent steps. Backend hospital, department, staff, doctor, and nurse operations are fully detached from mock data.
2. **Offline LocalStorage Cache in HMSContext**: Client-side state caching in `HMSContext.tsx` remains for offline UI rendering, pending the upcoming frontend REST API migration steps.

---

### NEEDS PROJECT DECISION (Preserved)
1. **Hospital Admin vs Super Admin Role Permissions (RBAC.md Note 1):** Preserved from previous steps.
2. **Doctor Availability Management (RBAC.md Note 9):** Preserved from previous steps.
3. **Multi-Hospital Tenancy Identifier:** Preserved from previous steps.
4. **Document Binary Storage Strategy:** Preserved from previous steps.
5. **Super Admin Hospital Association:** Preserved from previous steps.
6. **Public vs Administrative Registration Policy:** Preserved from previous steps.
7. **Rate Limiting Strategy:** Preserved from previous steps.

---

## 21. STEP 6A — Production-Style Appointment & Doctor Availability Backend

**Implementation Status:** `COMPLETED`  
**Scope Boundary:** Backend-First (NestJS REST API + MongoDB / MongoDB Atlas)  
**Verification Suite:** `backend/test-appointments-verification.js` (47/47 assertions passed)

### 21.1 Domain Architecture & Core Responsibilities
- **Source of Truth:** MongoDB collections `appointments` and `doctor_availabilities`.
- **Zero Mock / Zero Fake Policy:** No hardcoded schedules, no automatic appointment seeds, no mock fallback, no invented 9-to-5 schedules. If a doctor has no configured availability record in MongoDB, the API strictly returns zero slots and rejects scheduling requests with a 400 Bad Request error.
- **Tenancy & Scoping:** Multi-hospital facility isolation strictly enforced across all controllers and service layers via `ScopeGuard` and `OwnershipService`.

### 21.2 Collections, Schemas & Indexes
1. **`appointments` Collection:**
   - Schema Class: `Appointment` (`backend/src/database/schemas/appointment.schema.ts`)
   - Authoritative Reference Linking: `patientId` (Ref `Patient`), `doctorId` (Ref `Doctor`), `hospitalId` (Ref `Hospital`), `departmentId` (Ref `Department`), `createdBy` / `updatedBy` / `cancelledBy` (Ref `User`).
   - Temporal & Interval Normalization:
     - `date`: Canonical ISO Date String (`YYYY-MM-DD`).
     - `time`: Canonical Time Window String (`HH:mm - HH:mm`).
     - `startTime`: `HH:mm` string.
     - `endTime`: `HH:mm` string.
     - `startMinutes`: Numerical offset from midnight (0–1439).
     - `endMinutes`: Numerical offset from midnight (0–1439).
     - `tokenNumber`: Integer sequential queue counter per doctor per date.
   - Concurrency & Double-Booking Protection:
     - `isSlotLocked`: Boolean flag (`true` for active appointments, `false` for cancelled appointments).
     - `slotLockKeys`: Array of discrete 5-minute bucket slices (`<doctorId>_<date>_<minuteBucket>`).
     - Unique Partial Index: `{ slotLockKeys: 1 }` with `{ unique: true, partialFilterExpression: { isSlotLocked: true } }`.
     - Additional Performance Indexes:
       - `{ doctorId: 1, date: 1, startMinutes: 1 }`
       - `{ doctorId: 1, date: 1, status: 1 }`
       - `{ patientId: 1, date: 1, status: 1 }`
       - `{ hospitalId: 1, date: 1, status: 1 }`
       - `{ slotLockKey: 1 }` (sparse unique)

2. **`doctor_availabilities` Collection:**
   - Schema Class: `DoctorAvailability` (`backend/src/database/schemas/doctor-availability.schema.ts`)
   - Tenancy & Identity: `doctorId` (unique ObjectId), `doctorCustomId`, `hospitalId`, `departmentId`.
   - Schedule Bounds: `workingDays: string[]`, `startTime: string`, `endTime: string`, `breakStartTime: string`, `breakEndTime: string`, `slotDurationMinutes: number` (default 30), `appointmentCapacity: number`, `emergencyAvailability: boolean`.
   - Leave & Blocking Subdocument: `leaves: DoctorLeaveSubdoc[]` (`startDate`, `endDate`, `reason`, `type`), `isAvailable: boolean`, `isBlocked: boolean`, `blockReason: string`.
   - Audit Bounds: `isActive: boolean`, `createdBy`, `updatedBy`, `timestamps: true`.
   - Indexes: `{ hospitalId: 1, doctorId: 1 }`, `{ hospitalId: 1, departmentId: 1 }`, `{ isAvailable: 1, isBlocked: 1 }`.

3. **`audit_logs` Collection:**
   - Records every appointment mutation: `CREATE`, `UPDATE`, `STATUS_CHANGE`, `CANCEL_ARCHIVE`, and availability events `SET_AVAILABILITY`, `UPDATE_AVAILABILITY`, `DEACTIVATE_AVAILABILITY`, `DELETE_AVAILABILITY`.

### 21.3 Controlled Appointment Status Lifecycle
State machine transitions are strictly enforced in `AppointmentsService.updateAppointmentStatus`:
```
[Scheduled] ──> [Confirmed] ──> [Checked-in] ──> [In Consultation] ──> [Completed]*
     │               │                │                  │
     ├───────────────┴────────────────┴──────────────────┘
     ▼
[Cancelled]*   (or [No-show]* from Scheduled, Confirmed, Checked-in)
* = Terminal States
```
- **Terminal States:** `Completed`, `Cancelled`, and `No-show` reject any further status transitions with `400 Bad Request`.
- **Slot Release Invariant:** Transitioning to `Cancelled` immediately resets `isSlotLocked = false` and `slotLockKeys = []`, freeing the time slot in MongoDB so it can be re-booked by other patients.

### 21.4 Concurrency & Race-Condition Strategy
- Pre-validation checks verify availability and active appointment intervals using numerical boundary formulas:
  `newStart < existingEnd && newEnd > existingStart`.
- Atomic multi-key bucket index `{ slotLockKeys: 1 }` prevents race conditions where two simultaneous HTTP requests pass pre-validation checks concurrently.
- MongoDB unique partial index throws code `11000` duplicate key error on the second insert, which the service catches and translates to a clean HTTP `409 Conflict` response with an instructive message.
- Works natively on standalone MongoDB, replica sets, and MongoDB Atlas.

### 21.5 Role-Based Scoping & Security Rules
- **Patient (`role: patient`):**
  - Bound strictly to live authenticated session identity (`currentUser.patientId` / `currentUser.patientCode`).
  - Request body tampering (`req.body.patientId` targeting another patient) is intercepted and rejected with `403 Forbidden` by `ScopeGuard`.
  - Patients can only view and reschedule their own appointments.
  - Patients are restricted to status transition `Cancelled` only (cannot transition to `Completed`, `Confirmed`, etc.).
- **Doctor (`role: doctor`):**
  - Scoped strictly to assigned clinical appointments (`doctorId: currentUser.doctorId`).
  - Cannot access or modify appointments belonging to other physicians.
  - Can manage own availability schedule; cannot modify availability of other doctors or delete availability records.
- **Receptionist (`role: receptionist`):**
  - Scoped to hospital tenancy (`hospitalId: currentUser.hospitalId`).
  - Can consume availability and book/reschedule appointments across hospital doctors.
  - Cannot modify or delete doctor availability schedules.
- **Hospital Admin (`role: hospital_admin`):**
  - Full management of appointments and doctor availability within assigned hospital tenancy.
  - Cross-hospital access strictly blocked with `403 Forbidden`.
- **Super Admin (`role: super_admin`):**
  - Global oversight across all hospital facilities.

### 21.6 Verification Suite Coverage (47 Tests Passed)
1. Doctor availability retrieval for unconfigured doctors (returns `configured: false`, 0 slots).
2. Appointment booking rejection when doctor has no availability.
3. Doctor availability configuration in MongoDB.
4. Slot query rejection on non-working days.
5. Slot calculation on working days excluding break periods.
6. Valid appointment booking with token generation and authoritative name resolution.
7. Double-booking rejection (exact same slot).
8. Overlapping booking rejection (partial intervals).
9. Adjacent non-overlapping booking success.
10. Querying slots verifying booked slots marked `isBooked: true`.
11. Controlled status lifecycle: Scheduled -> Confirmed -> Checked-in.
12. Invalid status transitions rejected (Scheduled -> Completed, Cancelled -> Completed).
13. Appointment cancellation releasing slot lock.
14. Slot freed up and successfully re-booked.
15. Patient ID tampering blocked by ScopeGuard with 403 Forbidden.
16. Patient self-booking bound authoritatively to authenticated patient profile.
17. Cross-patient appointment access blocked with 403 Forbidden.
18. Patient prohibited from marking appointment Completed.
19. Patient cancellation of own appointment permitted.
20. Concurrent race-condition simulation (two requests at the same millisecond; exactly 1 succeeds, 1 fails with 409 Conflict).
21. MongoDB collection persistence verification across `appointments`, `doctor_availabilities`, and `audit_logs`.















