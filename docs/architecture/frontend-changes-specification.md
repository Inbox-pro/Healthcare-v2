# Comprehensive Frontend-Only Analysis & Changes Specification (CHANGES.md)

> **Project**: Inbox Health HMS (Healthcare Management System)  
> **Repository Target**: `Meetpatel0264/Healthcare-Managment`  
> **App ID**: `c8003101-a628-43cb-93a6-71eb43061f5d`  
> **Constraint & Architecture Boundary**: **STRICTLY FRONTEND-ONLY**.  
> **Stack**: React 19, TypeScript, Vite, Tailwind CSS, React Context API, Browser `localStorage`.  
> **Backend Status**: NO backend server, NO Express, NO REST API, NO PostgreSQL, NO MongoDB, NO backend authentication. All storage, state management, role-checking, and clinical workflows execute strictly in the client runtime.  
> **All Statuses**: `TODO`

---

## 1. Frontend-Only Architecture & Data Baseline

### 1.1 Client-Side Data Lifecycle
The entire application runs as a client-side Single Page Application (SPA). All clinical, financial, operational, and user records are stored and mutated within browser memory through React Context and persisted into browser `localStorage`.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        BROWSER RUNTIME (Vite / React 19)               │
├────────────────────────────────────────────────────────────────────────┤
│  UI Modules (OPD, IPD, Consultation, Pharmacy, Lab, Radiology, etc.)   │
│                                ▲                                       │
│                                │ Dispatch actions / Read state         │
│                                ▼                                       │
│    React Context Layer (HMSContext, AuthContext, ThemeContext)         │
│          ▲                                           ▲                 │
│          │ (Initial load / Fallback)                 │ (JSON Sync)     │
│          ▼                                           ▼                 │
│    src/data/mockData.ts                       Browser localStorage     │
│   (Static Seed Records)                   ('inbox_hms_state_v2', etc.) │
└────────────────────────────────────────────────────────────────────────┘
```

### 1.2 LocalStorage Keys & Audit
The table below documents every key currently read or written by the frontend:

| Key | Purpose | Read From | Written By | Data Contained | Identified Problem | Required Frontend Change |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `inbox_hms_state_v2` | Primary database state containing all clinical & operational collections | `HMSContext.tsx` (`loadInitialState`) | `HMSContext.tsx` (`useEffect` on state change) | Large JSON object: patients, doctors, appointments, beds, admissions, prescriptions, bills, lab/radiology orders, emergency cases, etc. | Over 2MB payload on updates; JSON parse failure causes complete data loss if corrupted; no schema migration versioning. | Implement safe JSON parse with try/catch, fallback to clean state, compression or collection splitting, and version header check (`version: 2`). |
| `inbox_hms_auth_user` | Persisted active user session and credentials | `AuthContext.tsx` (`getInitialUser`) | `AuthContext.tsx` (`login`, `switchRole`, `logout`) | Serialized `AuthUser` object (name, email, role, avatar, permissions) | Stored as plaintext; any user can edit role to `super_admin` in browser devtools. | Document as **DEMO FRONTEND AUTHENTICATION**; add validation check against known demo accounts; wipe on logout. |
| `inbox_hms_theme` | UI theme preference | `ThemeContext.tsx` | `ThemeContext.tsx` (`toggleTheme`) | `'dark'` or `'light'` string | Minimal, reliable. | None. Standard persistent theme setting. |

### 1.3 State Management & Data Mutation Summary
- **Create**: Context functions (`addPatient`, `addAppointment`, `addBill`, `addPrescription`, etc.) generate client-side IDs (`Date.now()` or prefix string) and prepend/append to React state array.
- **Read**: Components consume context hooks (`useHMS()`, `useAuth()`) and execute client-side `.filter()`, `.find()`, and `.sort()` operations in memory.
- **Update**: State mapping (`prev.map(item => item.id === id ? { ...item, ...updates } : item)`).
- **Delete / Archive**: Currently either missing or array `.filter(item => item.id !== id)`. Hard deletions cause broken relational lookups (e.g. appointment referencing a deleted patient ID).
- **Persistence**: A single debounced `useEffect` in `HMSContext.tsx` synchronizes the entire state object into `localStorage.setItem('inbox_hms_state_v2', JSON.stringify(state))`.

---

## 2. Frontend Authentication & RBAC (Demo Architecture)

> ⚠️ **DISCLAIMER — DEMO FRONTEND AUTHENTICATION ONLY**:  
> In a frontend-only architecture without a server, authentication and role authorization are purely client-side simulations for demonstration and user-interface routing purposes. They do NOT provide cryptographic security, tamper-proofing, or legal HIPAA privacy boundaries. Anyone with browser DevTools can inspect local storage or modify JavaScript state. Real security requires a backend server (see [Section 15: Future Backend Requirements](#15-future-backend-requirements)).

### 2.1 Demo Role Definitions
The project currently defines 10 active clinical and operational roles:
1. `super_admin` — Root administrator with universal module access and settings management.
2. `hospital_admin` — Operations manager overseeing hospital queues, beds, and billing.
3. `doctor` — Clinical provider conducting consultations, diagnosis, prescriptions, and order entry.
4. `nurse` — Clinical caregiver managing vitals charting, bed allocations, and inpatient care.
5. `receptionist` — Front desk staff handling patient registration, appointment booking, and initial triage.
6. `pharmacist` — Pharmacy technician managing formulary inventory and medication dispensing.
7. `lab_technician` — Laboratory staff managing sample collection, test processing, and result entry.
8. `radiologist` — Imaging specialist conducting scans, PACS viewing, and diagnostic reporting.
9. `accountant` (Billing) — Financial clerk managing invoices, payments, co-pays, and reconciliations.
10. `patient` — Patient portal persona accessing personal medical history, visits, and bills.

### 2.2 Frontend Permission Matrix

| Module / Screen | Super Admin | Hospital Admin | Doctor | Nurse | Receptionist | Pharmacist | Lab Tech | Radiologist | Accountant | Patient |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Dashboard** | V | V | V | V | V | V | V | V | V | - |
| **Patients (EMR)** | V,C,E,D,X | V,C,E,D,X | V,E | V | V,C,E | V (Ltd) | V (Ltd) | V (Ltd) | V (Ltd) | V (Own Only) |
| **Appointments / OPD** | V,C,E,D,X | V,C,E,D,X | V,E | V,E | V,C,E,X | - | - | - | V | V,C (Own) |
| **Consultation** | V | V | V,C,E,A | V | - | - | - | - | - | - |
| **Emergency (ER)** | V,C,E,D | V,C,E,D | V,C,E,A | V,C,E,A | V,C | - | - | - | - | - |
| **Inpatient (IPD)** | V,C,E,D,X | V,C,E,D,X | V,C,E,A | V,C,E,A | V,C | V | V | V | V | V (Own Only) |
| **Bed Management** | V,C,E,D | V,C,E,D | V | V,E,A | V | - | - | - | - | - |
| **Nursing Vitals** | V,C,E | V,C,E | V,E | V,C,E,A | - | - | - | - | - | - |
| **Pharmacy & Formulary**| V,C,E,D,X | V,C,E,D,X | V | - | - | V,C,E,D,X | - | - | V | - |
| **Prescriptions** | V,C,E,D,X | V,C,E,D,X | V,C,E,A | V | - | V,E,A | - | - | V | V (Own Only) |
| **Laboratory** | V,C,E,D,X | V,C,E,D,X | V,C | V | - | - | V,C,E,A,D | - | V | V (Own Only) |
| **Radiology & PACS** | V,C,E,D,X | V,C,E,D,X | V,C | V | - | - | - | V,C,E,A,D | V | V (Own Only) |
| **Operation Theatre (OT)**| V,C,E,D | V,C,E,D | V,C,E,A | V,E | - | - | - | - | - | - |
| **Billing & Invoices** | V,C,E,D,X | V,C,E,D,X | - | - | V,C | V | V | V | V,C,E,A,X | V (Own Only) |
| **Reports & Analytics** | V,X | V,X | V (Clinical) | - | - | V (Stock) | V (Lab) | V (Rad) | V,X | - |
| **Patient Portal** | V | V | - | - | - | - | - | - | - | V,C (Full) |
| **Blood Bank** *(New)* | V,C,E,D | V,C,E,D | V,C | V,C,E | - | - | V,C,E,A | - | - | - |
| **Ambulance** *(New)* | V,C,E,D | V,C,E,D | - | V | V,C,E | - | - | - | - | - |
| **Staff & HR** *(New)* | V,C,E,D,X | V,C,E,D,X | - | - | - | - | - | - | - | - |
| **Insurance Claims** *(New)*| V,C,E,D,X | V,C,E,D,X | - | - | - | - | - | - | V,C,E,A | V (Own Only) |
| **Audit Logs** *(New)* | V,X | V,X | - | - | - | - | - | - | - | - |
| **Hospital Settings** | V,C,E,D | V,E | - | - | - | - | - | - | - | - |

*Legend: V = View, C = Create, E = Edit, D = Delete/Archive, A = Approve/Sign-off, X = Export CSV/Print.*

---

## 3. Master Frontend Change Catalog

### CHANGE-001 — Demo Authentication Hardening & Unauthenticated Bypass Removal
- **Category**: `SECURITY`
- **Priority**: `CRITICAL`
- **Status**: `DONE`
- **Affected Files**:
  - `src/components/auth/LoginPage.tsx`
  - `src/context/AuthContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - `LoginPage.tsx` contains an unauthenticated "Emergency Bypass" button (lines 148–154) that instantly signs in as `super_admin` without credentials.
  - Quick-login demo role buttons directly set auth state without checking password matching.
  - The login page does not validate email formats or passwords, accepting blank fields.
  - Session state in `localStorage` has no client-side inactivity lock.
- **Frontend Implementation**:
  1. Remove the "Emergency Bypass" button from `LoginPage.tsx`.
  2. Implement client-side credential verification matching demo accounts from `MOCK_STAFF` or predefined demo credentials in `AuthContext.tsx`.
  3. Add input validation displaying inline error messages when email or password is empty or invalid.
  4. Implement an inactivity timer in `AuthContext.tsx` that triggers a "Demo Session Lock" modal after 15 minutes of user inactivity, requiring PIN or password re-entry to restore the UI.
  5. Add clear UI disclaimer in `LoginPage.tsx`: *"Demo Frontend Authentication — Client-side simulation only"*.
- **Data Impact**: Add `isLocked: boolean` and `lastActivity: number` to `AuthUser` in `src/types/hms.ts` and `src/context/AuthContext.tsx`.
- **Role Impact**: All roles.
- **Validation**: Email format regex (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), password minimum 4 characters for demo mode.
- **UI Impact**: Removed emergency bypass; clean login card with demo persona selector that populates credentials into the form before submission.
- **Acceptance Criteria**:
  - "Emergency Bypass" button is completely removed.
  - Clicking "Sign In" with empty fields displays validation errors.
  - Quick persona chips fill form credentials; clicking "Sign In" validates and sets user context.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-002 — Frontend Role-Based Guarding & Access Denied View
- **Category**: `PERMISSION / UX`
- **Priority**: `CRITICAL`
- **Status**: `TODO`
- **Affected Files**:
  - `src/App.tsx`
  - `src/context/AuthContext.tsx`
  - `src/components/layout/Sidebar.tsx`
- **Current Problem**:
  - If a user manually changes `activeModule` (or a deep link / callback targets an unauthorized module), `App.tsx` silently falls back to `'dashboard'` without informing the user.
  - There is no reusable `AuthorizedView` component; buttons for actions (like Delete Patient or Approve Bill) are shown even if the active role lacks permissions.
  - Role switcher in `RoleSwitcherModal.tsx` allows instant escalation to `super_admin` from any role without confirmation.
- **Frontend Implementation**:
  1. In `src/context/AuthContext.tsx`, implement helper function `canPerform(module: string, action: 'view' | 'create' | 'edit' | 'delete' | 'export'): boolean`.
  2. In `src/App.tsx`, implement an `AuthorizedModule` wrapper:
     - If `canPerform(activeModule, 'view') === false`, render a friendly `AccessDenied` card displaying current role, required permission, and a button to return to the user's default screen.
  3. In `src/components/layout/Sidebar.tsx`, ensure navigation items strictly filter according to `isRoleAllowed(item.id)`.
  4. In `src/components/layout/RoleSwitcherModal.tsx`, add a banner clarifying that role switching is for demonstration purposes.
- **Data Impact**: Add granular permission mapping object in `AuthContext.tsx`.
- **Role Impact**: All roles, particularly `patient`, `nurse`, `pharmacist`, `lab_technician`.
- **Validation**: Assert active module against role permission catalog before rendering child tree.
- **UI Impact**: Users attempting unauthorized access see an informative Access Denied screen instead of a broken dashboard. Action buttons are disabled or hidden based on role.
- **Acceptance Criteria**:
  - Patient role cannot navigate to `/billing` or `/pharmacy`.
  - Receptionist role cannot see "Delete Patient" or "Sign-off Lab" buttons.
  - Access Denied screen displays clear explanation and return navigation button.
- **Depends On**: CHANGE-001.
- **Can Be Done Independently**: YES.

---

### CHANGE-003 — Complete Inpatient (IPD) Discharge Workflow & Bed Status Release
- **Category**: `BUG / CLINICAL`
- **Priority**: `CRITICAL`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/IPDModule.tsx`
  - `src/components/modules/BedsModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `IPDModule.tsx` (lines 222–228), clicking "Initiate Discharge" calls `onInitiateDischarge(adm)`, which simply opens the print preview dialog in `App.tsx`.
  - The admission record remains permanently in `status: 'Admitted'`.
  - The bed remains `Occupied` indefinitely in `BedsModule.tsx`.
  - No discharge summary (condition, medications on discharge, follow-up advice) is saved to the patient record.
  - Length-of-stay room charges are not calculated or billed.
- **Frontend Implementation**:
  1. In `IPDModule.tsx`, create an interactive `DischargeModal` component triggered by clicking "Initiate Discharge".
  2. The modal must collect:
     - Discharge Date & Time (defaulting to current date/time).
     - Discharge Condition (`Recovered`, `Stable`, `Referred`, `Against Medical Advice (LAMA)`, `Deceased`).
     - Discharge Summary notes, instructions, and take-home medications.
     - Attending doctor electronic sign-off.
  3. In `HMSContext.tsx`, implement `dischargeInpatient(admissionId: string, dischargeData: Partial<DischargeSummary>)`:
     - Update admission: `status = 'Discharged'`, `dischargeDate = new Date().toISOString()`.
     - Update assigned bed: `status = 'Cleaning'` (or `'Available'`), clear `currentPatientId`.
     - Calculate stay duration in days: `Math.max(1, Math.ceil((dischargeDate - admitDate) / (1000 * 60 * 60 * 24)))`.
     - Create room rent billing item in `bills` state: `stayDays * bed.dailyRate`.
     - Append to patient's `dischargeSummaries` array.
  4. Display toast notification: *"Patient discharged successfully. Bed marked for cleaning. Final bill generated."*
- **Data Impact**: Updates `admissions`, `beds`, `bills`, and `patients` collections in `HMSContext.tsx` and `localStorage`.
- **Role Impact**: Doctor, Nurse, Hospital Admin, Super Admin.
- **Validation**: Discharge date cannot precede admission date; doctor sign-off name required.
- **UI Impact**: Discharge modal with form controls, instant badge change from "Admitted" to "Discharged", bed map in `BedsModule` updates to yellow "Cleaning" badge.
- **Acceptance Criteria**:
  - Clicking "Initiate Discharge" opens a discharge form modal.
  - Submitting changes admission status to "Discharged".
  - The bed occupied by the patient changes status to "Cleaning" in `BedsModule`.
  - Room charges appear in `BillingModule` under patient's open invoice.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-004 — Emergency Triage Transfer to IPD/ICU State Synchronization
- **Category**: `BUG / CLINICAL`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/EmergencyModule.tsx`
  - `src/components/modules/IPDModule.tsx`
  - `src/App.tsx`
  - `src/context/HMSContext.tsx`
- **Current Problem**:
  - In `EmergencyModule.tsx`, clicking "Transfer to ICU / IPD" triggers `onAdmitToIPD(er)`.
  - In `App.tsx`, `handleAdmitToIPDFromER` only calls `setActiveModule('ipd')` without transferring patient demographics, triage vitals, or reason for admission.
  - The ER case remains active with `status: 'In Treatment'` indefinitely, causing double-counting in emergency stats.
- **Frontend Implementation**:
  1. In `src/App.tsx`, maintain state `erTransferData: EmergencyCase | null`.
  2. In `handleAdmitToIPDFromER(erCase)`, set `setErTransferData(erCase)` and navigate to `'ipd'`.
  3. In `IPDModule.tsx`, accept prop `initialAdmissionData?: EmergencyCase | null`. When provided, automatically open the "Admit Inpatient" modal pre-populated with:
     - Patient Name, Age, Gender, Emergency Contact, and Triage Vitals.
     - Admitting Department preset to `'ICU'` or `'Emergency'`.
     - Initial Diagnosis populated from ER chief complaint.
  4. In `HMSContext.tsx`, update ER case status to `'Transferred to IPD'` upon admission creation, freeing the ER resuscitation bay.
- **Data Impact**: Mutates `emergencyCases`, creates record in `admissions`, updates `beds`.
- **Role Impact**: Emergency Doctor, Triage Nurse, Hospital Admin.
- **Validation**: Ensure an available ICU/IPD bed is selected before confirming transfer.
- **UI Impact**: Smooth transition from ER to IPD with prefilled admission form; ER queue badge decrements.
- **Acceptance Criteria**:
  - Clicking "Transfer to ICU / IPD" opens the IPD admission modal with all ER patient details pre-filled.
  - Confirming admission updates the ER record status to "Transferred to IPD".
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-005 — Patient EMR Comprehensive CRUD, Archive & Own-Data Filtering
- **Category**: `FEATURE / DATA`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/PatientsModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - `PatientsModule.tsx` only supports creating new patients and viewing existing ones. There is no UI to edit demographic details, contact info, or emergency contacts.
  - There is no soft delete / archive capability for inactive patient records.
  - When logged in as a `patient`, the user can view the entire hospital patient directory (privacy leak in UI).
  - The patient table renders all records in one list without pagination.
- **Frontend Implementation**:
  1. Add an "Edit Patient" modal in `PatientsModule.tsx` to update phone, email, address, insurance policy, emergency contact, and known allergies.
  2. Implement `archivePatient(id: string, reason: string)` in `HMSContext.tsx` that sets `isActive: false` and `archivedAt: string` (soft delete).
  3. Add an "Archive / Deactivate" action button with confirmation dialog.
  4. In `PatientsModule.tsx`, apply role-based filtering:
     ```tsx
     const visiblePatients = currentUser.role === 'patient'
       ? patients.filter(p => p.email === currentUser.email || p.id === currentUser.patientId)
       : patients.filter(p => showArchived ? true : p.isActive !== false);
     ```
  5. Add client-side pagination controls (10, 25, 50 rows per page) with page number buttons.
- **Data Impact**: Add `isActive?: boolean` and `archivedAt?: string` to `Patient` interface in `src/types/hms.ts`.
- **Role Impact**: Receptionist, Hospital Admin, Super Admin (CRUD); Patient (Own record only).
- **Validation**: Phone format, email format, emergency contact phone required, birth date in past.
- **UI Impact**: Edit icon button in table rows; Archive confirmation dialog; Pagination bar at table footer; Filter tab for Active vs. Archived patients.
- **Acceptance Criteria**:
  - Editing patient demographics updates the table and persists across page reloads.
  - Archiving a patient hides them from active lists unless "Show Archived" toggle is clicked.
  - Logging in as `patient` displays only the patient's own EMR.
- **Depends On**: CHANGE-002.
- **Can Be Done Independently**: YES.

---

### CHANGE-006 — Consultation to Charge Capture & Automated Billing Pipeline
- **Category**: `FEATURE / WORKFLOW`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/ConsultationModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `ConsultationModule.tsx`, completing a consultation marks the appointment as `Completed` and generates prescriptions and lab orders, but **fails to generate a bill for the consultation fee or diagnostic orders**.
  - The hospital loses charge capture in demo workflows unless staff manually creates bills in `BillingModule.tsx`.
  - Follow-up date entered during consultation is not saved to the appointment or patient record.
- **Frontend Implementation**:
  1. In `ConsultationModule.tsx`, inside `handleCompleteConsultation`:
     - Calculate billing items automatically:
       - Item 1: "OPD Consultation Fee - Dr. [Name]" (`doctor.consultationFee || 150`).
       - Item 2: "Lab Investigation - [Test Name]" (`75`) if lab order is checked.
       - Item 3: "Radiology Scan - [Scan Name]" (`120`) if radiology order is checked.
     - Call `addBill(...)` in `HMSContext.tsx` with patient details, line items, subtotal, tax (5%), and calculate balance.
  2. Save `followUpDate` into the completed appointment object and patient's `medicalHistory`.
  3. Display a toast notification: *"Consultation completed. Invoice #INV-[ID] generated automatically."* with an action link to view the invoice.
- **Data Impact**: Appends to `bills`, updates `appointments`, appends to `medicalHistory` in `patients`.
- **Role Impact**: Doctor, Billing Staff.
- **Validation**: Consultation fee must be > 0.
- **UI Impact**: Success modal after completing consultation displaying generated prescription ID and billing invoice ID.
- **Acceptance Criteria**:
  - Completing a consultation immediately adds an itemized invoice in `BillingModule`.
  - Prescriptions, lab orders, and billing invoices share the same patient reference.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-007 — Pharmacy Dispensing Reconciliation, Stock Decrement & Allergy Alerts
- **Category**: `BUG / CLINICAL`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/PrescriptionsModule.tsx`
  - `src/components/modules/PharmacyModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `PrescriptionsModule.tsx`, clicking "Dispense" updates prescription status to `'Dispensed'`.
  - In `HMSContext.tsx`, `dispensePrescription` attempts to decrement stock by matching medicine name. If stock is insufficient, it either decrements into negative values or fails silently without alerting the user.
  - No check is performed against the patient's recorded drug allergies before dispensing.
  - No batch number or expiry verification is recorded.
- **Frontend Implementation**:
  1. In `PrescriptionsModule.tsx`, create a "Dispense Verification Modal" opened when clicking "Dispense from Pharmacy":
     - Cross-reference prescription medicine names with the patient's `allergies` array. If an allergy match is detected (e.g. Amoxicillin for Penicillin allergy), display a prominent red **Allergy Contraindication Warning**.
     - Display current stock on hand for each prescribed medication.
     - Highlight items with insufficient stock in red and disable the "Confirm Dispense" button until adjusted.
     - Allow the pharmacist to select an inventory batch number and verify expiry date.
  2. In `HMSContext.tsx`:
     - Update `dispensePrescription` to safely decrement stock: `stock: Math.max(0, currentStock - quantity)`.
     - If stock reaches 0, set medicine status to `'Out of Stock'`. If below reorder level, set to `'Low Stock'`.
     - Record dispensing timestamp and pharmacist name.
- **Data Impact**: Mutates `prescriptions` and `medicines` in `HMSContext.tsx` and `localStorage`.
- **Role Impact**: Pharmacist, Doctor.
- **Validation**: Prevent dispensing if quantity requested exceeds available inventory; require pharmacist confirmation if allergy warning is flagged.
- **UI Impact**: Allergy alert banner in dispensing modal; stock counters decrement live in `PharmacyModule.tsx`.
- **Acceptance Criteria**:
  - Dispensing a prescription reduces inventory count in `PharmacyModule`.
  - Prescribing an allergenic drug shows a high-priority warning during dispensing.
  - Zero-stock medicines show "Out of Stock" badge and cannot be over-dispensed.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-008 — Pathology Laboratory Numerical Result Entry & Critical Value Alerting
- **Category**: `FEATURE / CLINICAL`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/LabModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `LabModule.tsx`, changing test status from `Sample Collected` -> `In Analysis` -> `Completed` -> `Verified` uses static mock results.
  - Lab technicians have no form to input measured values, units, or reference ranges.
  - Critical/panic values (e.g., Potassium > 6.0 mEq/L or Blood Glucose < 50 mg/dL) do not trigger high-priority alerts for the attending physician.
- **Frontend Implementation**:
  1. Create a "Lab Result Entry Modal" in `LabModule.tsx` accessible when order status is `'In Analysis'`:
     - Dynamically display parameters based on test type (e.g. for CBC: Hemoglobin, WBC, Platelets; for Lipid: Total Cholesterol, HDL, LDL, Triglycerides).
     - Provide input fields for `measuredValue`, displaying standard `referenceRange` and `unit`.
     - Automatically flag `isAbnormal: true` if the entered value falls outside reference ranges.
     - Provide a "Critical Value" checkbox or auto-flag if value exceeds critical thresholds.
  2. In `HMSContext.tsx`, implement `updateLabResults(orderId: string, results: LabResultItem[], technicianNotes: string)`:
     - Save entered results into the lab order object.
     - If critical results are recorded, push an urgent notification into topbar notifications.
  3. Allow generating a clean, printable lab test report with abnormal values highlighted in red bold text.
- **Data Impact**: Updates `labOrders` in `HMSContext.tsx` and `localStorage`.
- **Role Impact**: Lab Technician, Doctor, Super Admin.
- **Validation**: Measured value must be numeric; technician electronic verification name required.
- **UI Impact**: Parameterized result entry table; red badges for abnormal results; printable clinical diagnostic report.
- **Acceptance Criteria**:
  - Lab tech can input quantitative test results for any lab order.
  - Out-of-range values automatically highlight in red.
  - Entering a critical value generates an immediate topbar notification.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-009 — Radiology Digital PACS Viewer CSS Transforms & Diagnostic Sign-Off
- **Category**: `UI / CLINICAL`
- **Priority**: `MEDIUM`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/RadiologyModule.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `RadiologyModule.tsx`, the PACS viewer toolbar has controls for Zoom (+/-), Rotate, Invert, and Brightness, but these controls do not apply CSS transforms or filters to the displayed scan image.
  - There is no "Reset" button to revert zoom/rotation to original dimensions.
  - Radiologists cannot sign off the report with diagnostic findings and impression notes.
- **Frontend Implementation**:
  1. In `RadiologyModule.tsx`, bind viewer state variables (`zoomLevel`, `rotation`, `isInverted`, `brightness`) directly to the image container styles:
     ```tsx
     <img
       src={selectedOrder.imageUrl || defaultScanUrl}
       alt="Radiology Scan"
       style={{
         transform: `scale(${zoomLevel / 100}) rotate(${rotation}deg)`,
         filter: `${isInverted ? 'invert(1)' : 'invert(0)'} brightness(${brightness}%)`,
         transition: 'transform 0.15s ease-out, filter 0.15s ease-out',
       }}
       className="max-h-[500px] object-contain mx-auto select-none"
     />
     ```
  2. Add a "Reset Viewer" button that resets zoom to 100%, rotation to 0°, inversion to false, and brightness to 100%.
  3. Add a "Diagnostic Findings & Sign-Off" panel allowing the radiologist to enter clinical impressions and electronically sign with their name and license number, transitioning order status to `'Completed'`.
- **Data Impact**: Updates `radiologyOrders` in `HMSContext.tsx`.
- **Role Impact**: Radiologist, Doctor.
- **Validation**: Clinical findings and impression required before final sign-off.
- **UI Impact**: Smooth real-time image scaling, rotation, inversion, and brightness adjustments; functional reset button; report sign-off card.
- **Acceptance Criteria**:
  - Clicking Zoom In scales up the scan image.
  - Clicking Rotate turns the scan by 90-degree steps.
  - Invert button toggles negative/bone density filter.
  - Reset button restores default image parameters.
  - Report sign-off saves impressions to the radiology order.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-010 — Dynamic Date Filtering & OPD Live Queue Synchronization
- **Category**: `BUG / UX`
- **Priority**: `MEDIUM`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/AppointmentsModule.tsx`
  - `src/components/modules/OPDModule.tsx`
  - `src/components/modules/DashboardModule.tsx`
  - `src/components/layout/Sidebar.tsx`
- **Current Problem**:
  - The calendar date `'2026-09-21'` is hardcoded across multiple components:
    - `AppointmentsModule.tsx` (line 32): `selectedDate = '2026-09-21'`.
    - `OPDModule.tsx` (line 17): `todayStr = '2026-09-21'`.
    - `Sidebar.tsx` (line 55): `appointments.filter(a => a.date === '2026-09-21')`.
  - When users book new appointments for today's actual date (e.g. `2026-09-24`), they do not appear in the OPD token calling queue or daily appointment counters.
- **Frontend Implementation**:
  1. Create a helper utility `getTodayDateString()` returning `new Date().toISOString().slice(0, 10)` in local timezone.
  2. In `AppointmentsModule.tsx`, initialize `selectedDate` to `getTodayDateString()`. Add quick filter tabs: "Today", "Tomorrow", "All Dates".
  3. In `OPDModule.tsx`, initialize `todayStr` dynamically to `getTodayDateString()`. Provide a date selector allowing staff to call tokens for any selected schedule date.
  4. In `Sidebar.tsx`, compute `todayApptsCount` dynamically using `getTodayDateString()`.
  5. In `DashboardModule.tsx`, update stats and metrics to evaluate today's real appointments.
- **Data Impact**: No schema change; uses dynamic date strings matching `YYYY-MM-DD`.
- **Role Impact**: Receptionist, Doctor, Nurse, Hospital Admin.
- **Validation**: Ensure dates are formatted consistently as ISO `YYYY-MM-DD`.
- **UI Impact**: Newly created appointments appear immediately in today's OPD queue and update sidebar badge counters.
- **Acceptance Criteria**:
  - Booking an appointment for today immediately displays it in the OPD module.
  - Sidebar appointment badge accurately reflects today's actual appointments.
  - No static `'2026-09-21'` strings remain in the code.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-011 — Billing Ledger Financial Reconciliation & Patient Balance Sync
- **Category**: `BUG / FINANCIAL`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/BillingModule.tsx`
  - `src/context/HMSContext.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - In `HMSContext.tsx`, `recordBillPayment` updates `bill.paidAmount` and `bill.balanceAmount`. However, it **does not decrement the patient's `outstandingBalance`** in the `patients` state.
  - Consequently, the patient registry table in `PatientsModule.tsx` continues to display an outstanding debt even after full payment.
  - Partial payments do not record an itemized payment transaction receipt.
  - There is no button to print an official Cashier Payment Receipt.
- **Frontend Implementation**:
  1. In `HMSContext.tsx`, update `recordBillPayment`:
     - Recalculate bill balance: `balance = Math.max(0, bill.totalAmount - newPaidAmount)`.
     - Update bill status: `balance === 0 ? 'Paid' : 'Partially Paid'`.
     - Decrement patient's `outstandingBalance` in `patients` state by the paid amount.
     - Append a new transaction object to `bill.paymentHistory`: `{ receiptId: 'RCP-' + Date.now(), amount, method, date, receivedBy }`.
  2. In `BillingModule.tsx`:
     - Add a "Print Receipt" button on paid and partially paid invoices.
     - Pass receipt data to `PrintModal` with payment transaction details, cashier name, and breakdown.
- **Data Impact**: Mutates `bills` and `patients` collections; adds `paymentHistory` to `Bill` in `src/types/hms.ts`.
- **Role Impact**: Accountant, Receptionist, Hospital Admin.
- **Validation**: Payment amount must be > 0 and <= remaining balance.
- **UI Impact**: Payment modal with method selector (Cash, Credit Card, UPI, Insurance); instant balance reduction in patient directory; printable receipt slip.
- **Acceptance Criteria**:
  - Recording a payment of $150 on an invoice reduces patient's outstanding balance in `PatientsModule` by $150.
  - An official payment receipt can be previewed and printed.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-012 — Dedicated Patient Self-Service Portal (`PatientPortalModule.tsx`)
- **Category**: `FEATURE / RBAC`
- **Priority**: `CRITICAL`
- **Status**: `TODO`
- **Affected Files**:
  - `src/App.tsx`
  - `src/components/modules/PatientPortalModule.tsx` *(NEW FILE)*
  - `src/components/layout/Sidebar.tsx`
  - `src/context/AuthContext.tsx`
- **Current Problem**:
  - In `AuthContext.tsx`, `ROLE_PERMISSIONS.patient.allowedModules` designates `['patient-portal', 'documents']`.
  - However, **no component named `PatientPortalModule.tsx` exists** in `src/components/modules/`, and `App.tsx` has no route handling `activeModule === 'patient-portal'`.
  - Logging in as `patient` yields a blank screen or a fallback to `dashboard` (which the patient role is not allowed to view).
- **Frontend Implementation**:
  1. Create `src/components/modules/PatientPortalModule.tsx`:
     - Tab 1: **Health Summary**: Upcoming appointments, active medications, vital trends, and outstanding balance card.
     - Tab 2: **Book Appointment**: Patient self-booking interface with specialty and doctor selection, date picker, and time slot buttons.
     - Tab 3: **My Prescriptions**: Active and past prescriptions with dosage schedule, prescribing doctor, and refill request button.
     - Tab 4: **Lab & Radiology Reports**: Completed diagnostic results with one-click print/download via `PrintModal`.
     - Tab 5: **Invoices & Receipts**: Itemized medical bills, payment history, and a simulated "Pay Online" modal.
  2. In `src/App.tsx`:
     - Import `PatientPortalModule`.
     - Mount component when `activeModule === 'patient-portal'`.
  3. In `src/components/layout/Sidebar.tsx`:
     - When `currentUser.role === 'patient'`, display patient navigation items: "My Health Portal", "Book Visit", "My Prescriptions", "Reports", "Billing".
- **Data Impact**: Reads patient-specific records from `appointments`, `prescriptions`, `labOrders`, `radiologyOrders`, and `bills`.
- **Role Impact**: Patient.
- **Validation**: Filter all data strictly by `p.email === currentUser.email || p.id === currentUser.patientId`.
- **UI Impact**: Clean, patient-friendly portal UI with modern health overview cards and self-service booking.
- **Acceptance Criteria**:
  - Logging in as `patient` opens `PatientPortalModule` immediately.
  - Patient can self-schedule an appointment, view their prescriptions, and print diagnostic reports.
  - Hospital operational data (other patients, ER queue, bed map) is completely hidden.
- **Depends On**: CHANGE-002.
- **Can Be Done Independently**: NO (Depends on CHANGE-002).

---

### CHANGE-013 — Missing Enterprise Modules Integration (Blood Bank, Ambulance, HR & Claims)
- **Category**: `FEATURE / ARCHITECTURE`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/App.tsx`
  - `src/components/layout/Sidebar.tsx`
  - `src/context/HMSContext.tsx`
  - `src/components/modules/BloodBankModule.tsx` *(NEW FILE)*
  - `src/components/modules/AmbulanceModule.tsx` *(NEW FILE)*
  - `src/components/modules/StaffHRModule.tsx` *(NEW FILE)*
  - `src/components/modules/InsuranceClaimsModule.tsx` *(NEW FILE)*
- **Current Problem**:
  - `HMSContext.tsx` and `mockData.ts` already contain state collections for `bloodStock`, `ambulances`, `staff`, and `insuranceClaims`.
  - Permissions exist in `AuthContext.tsx` for these modules.
  - However, there are no UI module views or sidebar navigation links for them, leaving core enterprise features inaccessible.
- **Frontend Implementation**:
  1. Build `BloodBankModule.tsx`:
     - Visual blood stock inventory grid (A+, A-, B+, B-, AB+, AB-, O+, O-) with reserve status and expiry tracking.
     - Donor registration form and blood requisition workflow with compatibility checking.
  2. Build `AmbulanceModule.tsx`:
     - Fleet roster with status indicators (`Available`, `Dispatched`, `Maintenance`).
     - Emergency dispatch form with pickup location, patient condition, driver assignment, and live dispatch log.
  3. Build `StaffHRModule.tsx`:
     - Hospital staff directory (Doctors, Nurses, Technicians, Admin) with department, role, shift timings, and license expiry.
     - Add/Edit staff modal and duty roster view.
  4. Build `InsuranceClaimsModule.tsx`:
     - Third-Party Administrator (TPA) claim tracking table with status badges (`Draft`, `Submitted`, `Under Review`, `Approved`, `Settled`, `Rejected`).
     - Claim submission modal linking to patient bills and insurance policy numbers.
  5. In `Sidebar.tsx`, add navigation entries under "Operations" and "Administration".
  6. In `App.tsx`, mount the new module components.
- **Data Impact**: Hooks into existing state collections in `HMSContext.tsx` and persists them to `localStorage`.
- **Role Impact**: Lab Tech (Blood Bank), Receptionist (Ambulance), Hospital Admin / HR (Staff), Accountant / Insurance (Claims).
- **Validation**: Blood compatibility matrix validation; ambulance driver assignment validation.
- **UI Impact**: 4 comprehensive new modules matching the existing design system.
- **Acceptance Criteria**:
  - All 4 modules are accessible via sidebar for authorized roles.
  - Blood units can be checked and reserved; ambulances can be dispatched; staff can be registered; insurance claims can be submitted.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-014 — Frontend Demo Audit Logging Engine & Audit Trail Viewer
- **Category**: `FEATURE / COMPLIANCE`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/context/HMSContext.tsx`
  - `src/components/modules/AuditLogModule.tsx` *(NEW FILE)*
  - `src/components/layout/Sidebar.tsx`
  - `src/App.tsx`
  - `src/types/hms.ts`
- **Current Problem**:
  - `HMSContext.tsx` initializes an empty `auditLogs` array, but virtually no system action logs into it.
  - Patient record updates, prescription dispensations, billing adjustments, and role switches produce no audit trail.
  - There is no UI module to inspect or filter system audit logs.
- **Frontend Implementation**:
  1. Clearly document as: **FRONTEND DEMO AUDIT LOG** (Client-side simulation; not a legally immutable audit trail).
  2. In `HMSContext.tsx`, implement `logAuditEvent(action: string, category: string, details: string, severity?: 'info' | 'warning' | 'critical')`:
     - Automatically capture timestamp, current user name, role, action description, and affected record ID.
     - Prepend to `auditLogs` state and keep last 200 events in `localStorage`.
  3. Hook `logAuditEvent` into key operations:
     - Patient created / edited / archived.
     - Prescription created / dispensed.
     - Bill created / payment recorded.
     - Admission / discharge completed.
     - Role switched.
  4. Build `AuditLogModule.tsx` (restricted to `super_admin` and `hospital_admin`):
     - Filterable audit trail table by action category, severity, user, and date.
     - Search input for patient ID or record ID.
     - Export to CSV button for demo compliance reporting.
  5. Add `audit` navigation item to `Sidebar.tsx` and mount in `App.tsx`.
- **Data Impact**: Updates `auditLogs` array in `HMSContext.tsx` and `localStorage`.
- **Role Impact**: Super Admin, Hospital Admin (View-only).
- **Validation**: Audit logs cannot be edited or deleted through the UI.
- **UI Impact**: Clean, tabular audit log viewer with color-coded severity badges and search bar.
- **Acceptance Criteria**:
  - Performing any clinical or billing action generates an entry in the Audit Log.
  - Super admin can inspect audit entries with timestamps and user attribution.
  - Clear label in UI: *"Frontend Demo Audit Log — Stored in browser memory"*.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-015 — Global React Error Boundary & Action Confirmation Dialogs
- **Category**: `STABILITY / UX`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/common/ErrorBoundary.tsx` *(NEW FILE)*
  - `src/components/common/ConfirmDialog.tsx` *(NEW FILE)*
  - `src/App.tsx`
  - `src/components/modules/PatientsModule.tsx`
  - `src/components/modules/BillingModule.tsx`
  - `src/components/modules/IPDModule.tsx`
- **Current Problem**:
  - There is no React `ErrorBoundary`. An unexpected null reference in a single module crashes the entire application into a blank white screen.
  - Destructive or clinical transition actions (deleting records, discharging patients, resetting state) execute with native browser `confirm()` or without confirmation, causing accidental data loss.
- **Frontend Implementation**:
  1. Create `src/components/common/ErrorBoundary.tsx`:
     - Catch rendering errors gracefully.
     - Render a modern error recovery UI with error message, component stack details, a "Reload Application" button, and a "Reset to Factory Demo Data" button.
  2. Create `src/components/common/ConfirmDialog.tsx`:
     - Accessible modal dialog for destructive actions.
     - Props: `isOpen`, `title`, `message`, `confirmText`, `cancelText`, `variant ('danger' | 'warning' | 'info')`, `onConfirm`, `onCancel`.
  3. Wrap the `<main>` module container in `App.tsx` with `<ErrorBoundary>`.
  4. Replace native browser `window.confirm` dialogs in `PatientsModule`, `IPDModule`, and `SettingsModule` with `<ConfirmDialog>`.
- **Data Impact**: None.
- **Role Impact**: All roles.
- **Validation**: User must explicitly click "Confirm" in the modal to execute destructive actions.
- **UI Impact**: Polished confirmation modals with warning icons; graceful fallback screen if an uncaught error occurs.
- **Acceptance Criteria**:
  - Uncaught errors render the ErrorBoundary recovery screen instead of crashing the tab.
  - Patient deletion and discharge actions prompt with the styled confirmation modal.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

### CHANGE-016 — Comprehensive Frontend Form Validation (Client-Side Schemas)
- **Category**: `VALIDATION / STABILITY`
- **Priority**: `HIGH`
- **Status**: `TODO`
- **Affected Files**:
  - `src/components/modules/PatientsModule.tsx`
  - `src/components/modules/AppointmentsModule.tsx`
  - `src/components/modules/BillingModule.tsx`
  - `src/components/modules/PharmacyModule.tsx`
  - `src/components/modules/IPDModule.tsx`
  - `src/components/modules/EmergencyModule.tsx`
  - `src/utils/validation.ts` *(NEW FILE)*
- **Current Problem**:
  - Form validation is implemented inconsistently across modals.
  - Forms accept empty strings, negative prices, future dates of birth, and invalid phone numbers.
  - Users receive no inline field-level feedback, leading to silent state corruption.
- **Frontend Implementation**:
  1. Create `src/utils/validation.ts` with standardized client-side validation utilities:
     - `validatePatient(data)`: Name (min 2 chars), DOB (past date), gender, phone (valid phone format), email (valid regex).
     - `validateAppointment(data)`: Patient selected, doctor selected, date (today or future), time slot selected.
     - `validateBillPayment(amount, balance)`: Amount > 0 and amount <= balance.
     - `validatePrescription(medicines)`: At least 1 medicine, dosage required, frequency required, duration > 0.
     - `validateMedicine(data)`: Name required, stock >= 0, unit price > 0, expiry date in future.
  2. In each module modal, maintain an `errors: Record<string, string>` state.
  3. Display red error text beneath invalid input fields and shake or highlight the input border (`border-rose-500`).
  4. Disable submit buttons until all required fields pass validation.
- **Data Impact**: Prevents corrupted records from entering React Context and `localStorage`.
- **Role Impact**: All roles filling forms.
- **Validation**: Comprehensive field-level regex and range checks.
- **UI Impact**: Clear inline red error messages beneath invalid fields; prevents submitting bad data.
- **Acceptance Criteria**:
  - Submitting an empty patient registration highlights invalid fields in red.
  - Cannot enter a negative billing payment or an appointment date in the past.
- **Depends On**: None.
- **Can Be Done Independently**: YES.

---

## 4. Missing Frontend Modules Specifications

The following 5 modules are currently missing from the navigation and component tree:

```
MISSING FRONTEND MODULES MAP
├── src/components/modules/PatientPortalModule.tsx    (CHANGE-012)
├── src/components/modules/BloodBankModule.tsx        (CHANGE-013)
├── src/components/modules/AmbulanceModule.tsx        (CHANGE-013)
├── src/components/modules/StaffHRModule.tsx          (CHANGE-013)
├── src/components/modules/InsuranceClaimsModule.tsx  (CHANGE-013)
└── src/components/modules/AuditLogModule.tsx         (CHANGE-014)
```

### Module Specifications Table

| Module Name | File Path | Sidebar Category | Target Roles | Context State Used | Primary Features |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Patient Portal** | `src/components/modules/PatientPortalModule.tsx` | Main | `patient` | `appointments`, `prescriptions`, `bills`, `labOrders` | Patient overview, self-appointment booking, view prescriptions, view lab reports, pay bills |
| **Blood Bank** | `src/components/modules/BloodBankModule.tsx` | Operations | `super_admin`, `hospital_admin`, `doctor`, `nurse`, `lab_technician` | `bloodStock`, `bloodDonors`, `bloodRequests` | Blood inventory by group, donor registry, compatibility cross-match, issue requisition |
| **Ambulance** | `src/components/modules/AmbulanceModule.tsx` | Operations | `super_admin`, `hospital_admin`, `receptionist`, `nurse` | `ambulances`, `emergencyCases` | Fleet roster, vehicle status toggle, emergency dispatch logger, driver assignment |
| **Staff & HR** | `src/components/modules/StaffHRModule.tsx` | Administration | `super_admin`, `hospital_admin` | `staff`, `doctors` | Staff directory, department duty roster, shift assignment, certification tracking |
| **Insurance Claims** | `src/components/modules/InsuranceClaimsModule.tsx` | Administration | `super_admin`, `hospital_admin`, `accountant` | `insuranceClaims`, `bills`, `patients` | TPA claims pipeline, claim submission modal, pre-authorization tracking, settlement logger |
| **Audit Logs** | `src/components/modules/AuditLogModule.tsx` | Administration | `super_admin`, `hospital_admin` | `auditLogs` | Filterable system event log, user attribution, action search, CSV export |

---

## 5. Frontend State & Data Flow Reconciliations

### 5.1 Hospital Operational Workflow Synchronization
The diagram below illustrates the end-to-end frontend data synchronization across modules:

```
[Patient Registration] ──▶ Stored in patients[]
       │
       ▼
[OPD Appointment] ───────▶ Stored in appointments[]
       │
       ▼
[Doctor Consultation] ───▶ Status: 'Completed'
       │
       ├───▶ Generates prescriptions[] ───▶ [Pharmacy Dispense] ──▶ Decrements medicines[] stock
       │
       ├───▶ Generates labOrders[]     ───▶ [Lab Results]      ──▶ Flags abnormal/critical values
       │
       ├───▶ Generates radiologyOrders[] ──▶ [Radiology PACS]   ──▶ CSS transform viewer & sign-off
       │
       └───▶ Generates bills[]         ───▶ [Billing & Invoices] ──▶ Payment decrements patient balance
```

### 5.2 IPD & Emergency State Synchronization
- **Emergency Case Admitted to IPD**:
  - `emergencyCases.status` transitions from `'In Treatment'` to `'Transferred to IPD'`.
  - New admission created in `admissions` with patient demographics and triage notes.
  - Assigned bed in `beds` transitions to `'Occupied'`.
- **IPD Inpatient Discharge**:
  - `admissions.status` transitions from `'Admitted'` to `'Discharged'`.
  - Bed transitions from `'Occupied'` to `'Cleaning'`.
  - Room charges calculated and appended to `bills`.
  - Discharge summary document appended to `dischargeSummaries`.

---

## 6. UI/UX, Loading, Empty & Error States

### 6.1 Standard Empty State Component
Across all modules, when a table or list has 0 items (e.g., no search results or no active appointments), render a standardized empty state:
```tsx
<div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
  <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center mb-3 text-slate-400">
    <Icon className="w-6 h-6" />
  </div>
  <h3 className="text-base font-semibold text-slate-800 dark:text-slate-200">{title}</h3>
  <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1">{description}</p>
  {actionButton && <div className="mt-4">{actionButton}</div>}
</div>
```

### 6.2 Action Feedback & Toast Notifications
Every asynchronous or mutation event must trigger immediate feedback:
- Creating a record: Green success toast.
- Validation failure: Red warning toast + inline red input highlight.
- Deleting/Archiving: Amber alert toast with undo option where feasible.
- Critical lab result or emergency intake: Persistent high-priority banner toast.

---

## 7. Change Dependencies & Execution Prerequisite Map

| Change ID | Title | Depends On | Can Be Done Independently? |
| :--- | :--- | :--- | :---: |
| **CHANGE-001** | Demo Authentication Hardening | None | YES |
| **CHANGE-002** | Frontend Role-Based Guarding | CHANGE-001 | YES |
| **CHANGE-003** | IPD Discharge Workflow & Bed Status | None | YES |
| **CHANGE-004** | Emergency Triage to IPD Sync | None | YES |
| **CHANGE-005** | Patient EMR Comprehensive CRUD | CHANGE-002 | YES |
| **CHANGE-006** | Consultation to Billing Pipeline | None | YES |
| **CHANGE-007** | Pharmacy Dispensing Reconciliation | None | YES |
| **CHANGE-008** | Pathology Lab Numerical Result Entry | None | YES |
| **CHANGE-009** | Radiology PACS CSS Transforms | None | YES |
| **CHANGE-010** | Dynamic Date Filtering & OPD Sync | None | YES |
| **CHANGE-011** | Billing Ledger & Balance Sync | None | YES |
| **CHANGE-012** | Dedicated Patient Self-Service Portal | CHANGE-002 | NO (Requires role routing) |
| **CHANGE-013** | Missing Enterprise Modules Integration | None | YES |
| **CHANGE-014** | Frontend Demo Audit Logging Engine | None | YES |
| **CHANGE-015** | Global Error Boundary & Confirm Dialogs | None | YES |
| **CHANGE-016** | Comprehensive Form Validation | None | YES |

---

## 8. Implementation Order & Phased Rollout Plan

```
┌────────────────────────────────────────────────────────────────────────┐
│                        PHASED EXECUTION ROADMAP                        │
├────────────────────────────────────────────────────────────────────────┤
│  PHASE 1: Authentication & Role UI (CHANGE-001, CHANGE-002)            │
│  PHASE 2: Validation & Stability Foundation (CHANGE-015, CHANGE-016)   │
│  PHASE 3: Patient EMR & Dynamic Date Handling (CHANGE-005, CHANGE-010) │
│  PHASE 4: Clinical Consultation & Billing Loop (CHANGE-006, CHANGE-011)│
│  PHASE 5: Inpatient (IPD) & Emergency Pipelines (CHANGE-003, CHANGE-004)│
│  PHASE 6: Pharmacy, Lab & Radiology Upgrades (CHANGE-007, 008, 009)    │
│  PHASE 7: Patient Self-Service Portal (CHANGE-012)                     │
│  PHASE 8: Missing Enterprise Modules (CHANGE-013)                      │
│  PHASE 9: Demo Audit Logging & System Traceability (CHANGE-014)        │
│  PHASE 10: Final Verification, UX Polish & Build Verification          │
└────────────────────────────────────────────────────────────────────────┘
```

### Phase Details

#### PHASE 1 — Authentication & Role UI
- Implement `CHANGE-001` (Remove emergency bypass, validate credentials, session timeout simulation).
- Implement `CHANGE-002` (Frontend role protection, Access Denied screen, unauthorized button hiding).

#### PHASE 2 — Validation & Stability Foundation
- Implement `CHANGE-015` (Add `ErrorBoundary.tsx` and `ConfirmDialog.tsx`).
- Implement `CHANGE-016` (Add `validation.ts` and field-level inline error display).

#### PHASE 3 — Patient EMR & Dynamic Date Handling
- Implement `CHANGE-005` (Patient edit modal, soft archive, pagination, own-data filter).
- Implement `CHANGE-010` (Remove hardcoded `2026-09-21`, wire live local date filtering).

#### PHASE 4 — Clinical Consultation & Billing Loop
- Implement `CHANGE-006` (Consultation auto-creates billing line items for fees and orders).
- Implement `CHANGE-011` (Payments decrement patient outstanding balance, printable receipt).

#### PHASE 5 — Inpatient (IPD) & Emergency Pipelines
- Implement `CHANGE-003` (Discharge modal, discharge summary, bed marked cleaning, room billing).
- Implement `CHANGE-004` (ER transfer to ICU/IPD with prefilled admission modal).

#### PHASE 6 — Pharmacy, Lab & Radiology Upgrades
- Implement `CHANGE-007` (Pharmacy allergy alert, batch selection, strict stock decrement).
- Implement `CHANGE-008` (Lab numerical result entry, abnormal/critical value detection).
- Implement `CHANGE-009` (Radiology scan CSS transform controls: zoom, rotate, brightness, invert).

#### PHASE 7 — Patient Self-Service Portal
- Implement `CHANGE-012` (Create `PatientPortalModule.tsx`, wire patient sidebar and personal records).

#### PHASE 8 — Missing Enterprise Modules
- Implement `CHANGE-013` (Create `BloodBankModule`, `AmbulanceModule`, `StaffHRModule`, `InsuranceClaimsModule`).

#### PHASE 9 — Demo Audit Logging & Traceability
- Implement `CHANGE-014` (Create `AuditLogModule.tsx`, wire `logAuditEvent` across all mutations).

#### PHASE 10 — Final Verification & UI Polish
- Validate dark/light mode consistency.
- Test responsive layouts on mobile and desktop.
- Verify zero TypeScript or linting errors with `npm run build`.

---

## 9. File-by-File Change Map

| Existing File | Change IDs | Required Changes |
| :--- | :--- | :--- |
| `src/types/hms.ts` | CHANGE-001, CHANGE-003, CHANGE-005, CHANGE-007, CHANGE-008, CHANGE-011, CHANGE-014 | Add `isLocked` to AuthUser; add `DischargeSummary` fields; add `isActive` to Patient; add `allergies` cross-check; add `paymentHistory` to Bill; expand `AuditLog`. |
| `src/context/AuthContext.tsx` | CHANGE-001, CHANGE-002, CHANGE-012 | Remove bypass login; implement demo credential check; add 15-minute inactivity lock; implement `canPerform()` helper; support patient portal role routing. |
| `src/context/HMSContext.tsx` | CHANGE-003, CHANGE-004, CHANGE-005, CHANGE-006, CHANGE-007, CHANGE-008, CHANGE-011, CHANGE-014 | Add `dischargeInpatient`; add `transferERToIPD`; add `archivePatient`; add auto-billing in consultation; add safe stock decrement; add `updateLabResults`; sync patient balance on payment; add `logAuditEvent`. |
| `src/App.tsx` | CHANGE-001, CHANGE-002, CHANGE-003, CHANGE-004, CHANGE-012, CHANGE-013, CHANGE-014, CHANGE-015 | Add `ErrorBoundary`; route `patient-portal`; route new modules (Blood Bank, Ambulance, HR, Claims, Audit); handle ER transfer state; handle discharge modal state. |
| `src/components/auth/LoginPage.tsx` | CHANGE-001 | Remove Emergency Bypass button; add demo disclaimer; add form validation; populate credentials from persona selector. |
| `src/components/layout/Sidebar.tsx` | CHANGE-002, CHANGE-010, CHANGE-012, CHANGE-013, CHANGE-014 | Filter navigation items by role permissions; add patient portal items; add missing modules (Blood Bank, Ambulance, HR, Claims, Audit); dynamic today appointment badge. |
| `src/components/layout/RoleSwitcherModal.tsx` | CHANGE-001, CHANGE-002 | Add demo mode disclaimer; confirmation before switching to admin roles. |
| `src/components/modules/PatientsModule.tsx` | CHANGE-005, CHANGE-015, CHANGE-016 | Add Edit Patient modal; add Archive button with confirmation dialog; add pagination; patient own-data filter. |
| `src/components/modules/AppointmentsModule.tsx` | CHANGE-010, CHANGE-016 | Replace hardcoded `'2026-09-21'` with dynamic local date; add date filter presets; validate appointment booking form. |
| `src/components/modules/OPDModule.tsx` | CHANGE-010 | Replace hardcoded `'2026-09-21'` with dynamic date; live queue calling synchronization. |
| `src/components/modules/ConsultationModule.tsx` | CHANGE-006, CHANGE-016 | Generate consultation and diagnostic billing line items on completion; save follow-up date to patient record. |
| `src/components/modules/EmergencyModule.tsx` | CHANGE-004, CHANGE-016 | Implement transfer to IPD/ICU pipeline; update ER status to Transferred; validate ER intake. |
| `src/components/modules/IPDModule.tsx` | CHANGE-003, CHANGE-004, CHANGE-015, CHANGE-016 | Implement Discharge modal with clinical summary and billing calculation; accept prefilled ER transfer data. |
| `src/components/modules/BedsModule.tsx` | CHANGE-003 | Reflect bed status transition to 'Cleaning' on discharge; add cleaning completion toggle. |
| `src/components/modules/PrescriptionsModule.tsx` | CHANGE-007 | Implement Dispense Verification modal; check drug allergies; verify stock and batch. |
| `src/components/modules/PharmacyModule.tsx` | CHANGE-007, CHANGE-016 | Live stock decrement; out-of-stock badges; inventory form validation. |
| `src/components/modules/LabModule.tsx` | CHANGE-008, CHANGE-016 | Implement quantitative Lab Result Entry modal; highlight abnormal values; critical value alerts. |
| `src/components/modules/RadiologyModule.tsx` | CHANGE-009 | Bind zoom, rotate, brightness, and invert controls to image CSS styles; add reset button; report sign-off. |
| `src/components/modules/BillingModule.tsx` | CHANGE-011, CHANGE-015, CHANGE-016 | Sync patient balance on payment; payment receipt modal and print action; validate payment amounts. |
| `src/components/modules/DashboardModule.tsx` | CHANGE-010 | Calculate dynamic metrics based on today's actual date; role-specific dashboard widgets. |

### New Files to Create

| New File Path | Relevant Change IDs | Purpose |
| :--- | :--- | :--- |
| `src/components/modules/PatientPortalModule.tsx` | CHANGE-012 | Dedicated self-service portal for patients (appointments, prescriptions, lab reports, invoices). |
| `src/components/modules/BloodBankModule.tsx` | CHANGE-013 | Blood bank inventory, donor registry, cross-matching, and blood requisition. |
| `src/components/modules/AmbulanceModule.tsx` | CHANGE-013 | Ambulance fleet management, dispatch logger, and emergency driver allocations. |
| `src/components/modules/StaffHRModule.tsx` | CHANGE-013 | Hospital staff directory, department duty rosters, and shift schedules. |
| `src/components/modules/InsuranceClaimsModule.tsx` | CHANGE-013 | TPA insurance claims pipeline, claim submission, and approval tracking. |
| `src/components/modules/AuditLogModule.tsx` | CHANGE-014 | Filterable audit log viewer with export for demo compliance traceability. |
| `src/components/common/ErrorBoundary.tsx` | CHANGE-015 | Global React error boundary preventing white-screen crashes. |
| `src/components/common/ConfirmDialog.tsx` | CHANGE-015 | Reusable accessible confirmation dialog for destructive actions. |
| `src/utils/validation.ts` | CHANGE-016 | Centralized client-side form validation schemas and helper functions. |

---

## 10. Future Backend Requirements

> **IMPORTANT ARCHITECTURAL NOTE**:  
> The items below represent capabilities that **CANNOT** be securely implemented in a frontend-only browser environment. They are documented here strictly as architectural blueprints for a future server-side implementation phase and are **NOT** part of the current frontend task.

1. **Cryptographic Authentication & Token Authority**:
   - Secure HTTP-only cookies storing JWT access and refresh tokens signed with RS256/Ed25519.
   - Server-side password hashing using `bcrypt` (work factor 12) or `argon2id`.
   - Workstation-level multi-factor authentication (MFA/TOTP) for clinical personnel.
2. **Authoritative Access Control & Horizontal Data Isolation**:
   - Server-side middleware validating permissions before returning any record:
     ```ts
     // Future Express / Fastify middleware
     app.get('/api/patients/:id', authenticateToken, authorizeRole(['doctor', 'nurse', 'admin']), checkPatientOwnership, getPatientHandler);
     ```
   - Zero-trust multi-tenancy preventing unauthorized object enumeration (IDOR).
3. **Relational Database & ACID Transactions**:
   - Relational database (e.g. PostgreSQL) storing normalized schemas: `patients`, `encounters`, `observations`, `conditions`, `medication_requests`, `invoices`, `ledger_entries`.
   - Database transactions (`BEGIN ... COMMIT`) ensuring atomic operations (e.g., bed deallocation + discharge summary insertion + room charge ledger entry).
4. **Legally Compliant HIPAA Audit Repository**:
   - Write-Once-Read-Many (WORM) append-only audit trail logging every PHI access event with caller IP address, TLS fingerprint, and record hash.
   - Centralized SIEM forwarding (e.g. Datadog, AWS CloudWatch, Splunk).
5. **HL7 / FHIR Interoperability**:
   - FHIR v4 REST API server exporting resources (`Patient`, `Encounter`, `Observation`, `DiagnosticReport`) for hospital information exchanges.
6. **Digital Imaging DICOM PACS Server**:
   - DICOMweb server (WADO-RS / QIDO-RS) streaming medical imaging scans directly to viewport canvases with full 16-bit window leveling.

---

## 11. Final Summary

- **Total Frontend Changes**: 16
  - **Critical**: 5 (CHANGE-001, CHANGE-002, CHANGE-003, CHANGE-012, CHANGE-015)
  - **High**: 9 (CHANGE-004, CHANGE-005, CHANGE-006, CHANGE-007, CHANGE-008, CHANGE-011, CHANGE-013, CHANGE-014, CHANGE-016)
  - **Medium**: 2 (CHANGE-009, CHANGE-010)
  - **Low**: 0

- **Existing Files to Modify** (20 files):
  - `src/types/hms.ts`
  - `src/context/AuthContext.tsx`
  - `src/context/HMSContext.tsx`
  - `src/App.tsx`
  - `src/components/auth/LoginPage.tsx`
  - `src/components/layout/Sidebar.tsx`
  - `src/components/layout/RoleSwitcherModal.tsx`
  - `src/components/modules/PatientsModule.tsx`
  - `src/components/modules/AppointmentsModule.tsx`
  - `src/components/modules/OPDModule.tsx`
  - `src/components/modules/ConsultationModule.tsx`
  - `src/components/modules/EmergencyModule.tsx`
  - `src/components/modules/IPDModule.tsx`
  - `src/components/modules/BedsModule.tsx`
  - `src/components/modules/PrescriptionsModule.tsx`
  - `src/components/modules/PharmacyModule.tsx`
  - `src/components/modules/LabModule.tsx`
  - `src/components/modules/RadiologyModule.tsx`
  - `src/components/modules/BillingModule.tsx`
  - `src/components/modules/DashboardModule.tsx`

- **New Frontend Files to Create** (9 files):
  - `src/components/modules/PatientPortalModule.tsx`
  - `src/components/modules/BloodBankModule.tsx`
  - `src/components/modules/AmbulanceModule.tsx`
  - `src/components/modules/StaffHRModule.tsx`
  - `src/components/modules/InsuranceClaimsModule.tsx`
  - `src/components/modules/AuditLogModule.tsx`
  - `src/components/common/ErrorBoundary.tsx`
  - `src/components/common/ConfirmDialog.tsx`
  - `src/utils/validation.ts`

- **Dependencies to Install**:
  - None required. All features are designed to work seamlessly using the existing installed packages (`react`, `lucide-react`, `motion`, `recharts`, `tailwindcss`).

- **No Backend Required**: **YES** (Strictly frontend-only implementation plan).
- **Current Persistence**: Browser `localStorage` + React Context API.
- **Future Backend**: Documented under Section 10 as an optional future phase.

---

## 12. Step 5B — Real Patient Frontend API Integration

### Summary of Accomplished Scope
1. **Pristine Authoritative Source of Truth**:
   - `PatientsModule.tsx` is completely migrated from mock/static/localStorage data to `patientsApi` communicating with the real NestJS REST API (`/api/patients`) and MongoDB.
   - Initial empty database state displays a clean "No patients found" empty state with 0 fabricated counts, 0 demo records, and zero automatic patient generation.
2. **Dedicated API Layer (`src/services/patientsApi.ts`)**:
   - Grounded strictly in `PatientsController`: `listPatients`, `getPatientById`, `createPatient`, `updatePatient`, `updatePatientStatus`, `deletePatient`.
   - Uses real JWT header attached via `apiClient.ts` without hardcoded tokens.
3. **Real Patient Directory & Backend Search/Pagination**:
   - Server-side pagination with controls (Next, Previous, Page indicators, records count).
   - Server-side search & filtering by status, gender, blood group.
   - Clean loading skeleton/spinner and graceful error handling with retry functionality.
4. **Authoritative Registration (`POST /api/patients`)**:
   - Connected directly to backend `CreatePatientDto`.
   - Server assigns authoritative `customId` (e.g. `P10001`) and `_id`; no fake client ID generation.
   - Server validation errors displayed to user.
5. **Real Demographic Edit (`PATCH /api/patients/:id`)**:
   - Connects to backend `UpdatePatientDto`.
   - Updates local UI state from real server response.
6. **Clinical Status Transition & Safe Archival**:
   - Status transitions (`Active`, `Inpatient`, `Discharged`, `Critical`) via `PATCH /api/patients/:id/status`.
   - Safe soft-deletion/archiving via `DELETE /api/patients/:id` with strict RBAC checking (`canPerform(currentUser, 'delete', 'patients')`).
7. **Doctor Clinical Access Preservation**:
   - Doctor permissions to master patient directory preserved without broadening RBAC.
   - Doctors accessing directory receive a specialized clinical governance screen explaining data isolation and providing direct links to assigned clinical workflows (Consultations & OPD, IPD Rounds, Emergency, Prescriptions).

---

## 13. Step 6A — Real Appointment + Doctor Availability Backend

### Summary of Accomplished Scope
1. **MongoDB Authoritative Persistence**:
   - Completed NestJS REST API endpoints backed by MongoDB collections `appointments` and `doctor_availabilities`.
   - Strict Zero Mock / Zero Fake Policy: No hardcoded schedules, no automatic appointment seeds, no mock fallback, no invented 9-to-5 schedules. If a doctor has no configured availability in MongoDB, the API strictly returns 0 available slots and rejects booking attempts with a 400 Bad Request error.
2. **Controlled Appointment Status Lifecycle**:
   - Enforced valid status transitions: `Scheduled` -> `Confirmed` -> `Checked-in` -> `In Consultation` -> `Completed`.
   - Terminal states (`Completed`, `Cancelled`, `No-show`) reject invalid transitions with 400 Bad Request.
   - On cancellation, `isSlotLocked = false` and `slotLockKeys = []` immediately release the booked slot in MongoDB, making it available for new bookings.
3. **Doctor Availability Management**:
   - Real doctor availability model supporting `workingDays`, `startTime`, `endTime`, `breakStartTime`, `breakEndTime`, `slotDurationMinutes`, `appointmentCapacity`, and leaves roster (`leaves: DoctorLeaveSubdoc[]`).
   - Endpoints for querying available slots (`GET /api/doctors/:doctorId/availability/slots?date=YYYY-MM-DD` and `GET /api/doctor-availability/:doctorId/slots?date=YYYY-MM-DD`).
   - Excluding break intervals and active booked appointments.
4. **Deterministic Race-Condition & Double-Booking Prevention**:
   - Multi-key 5-minute bucket slices indexed uniquely: `{ slotLockKeys: 1 }` with `{ unique: true, partialFilterExpression: { isSlotLocked: true } }`.
   - Catching duplicate key error (`code 11000`) and returning HTTP 409 Conflict with an instructive message.
5. **Patient Ownership & Doctor Assignment Isolation**:
   - Patient appointments bound strictly to authenticated session identity (`currentUser.patientId` / `currentUser.patientCode`).
   - Tampering attempts by patients targeting another patient's ID are intercepted by `ScopeGuard` and rejected with 403 Forbidden.
   - Patients can only view and cancel their own appointments; cannot mark appointments Completed.
   - Doctors scoped strictly to assigned appointments.
   - Multi-hospital facility tenancy enforced.
6. **Automated Verification**:
   - 47/47 assertions passed in `backend/test-appointments-verification.js`.

