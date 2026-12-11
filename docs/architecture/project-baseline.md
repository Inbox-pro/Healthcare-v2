# Master Mission: Phase 0 — Repository Discovery & Baseline Report

**Document ID:** `docs/audit/00-project-baseline.md`  
**Execution Timestamp:** 2026-10-16T11:25:00+05:30  
**Repository:** `Inbox-Managment-main`  
**Git Branch:** `main`  
**Git HEAD:** `d789c9d87037fc884961aa55aca1892de2a4a2b8` (`md file update`)  
**Remote:** `https://github.com/Meetpatel0264/Inbox-Managment-main.git` (Up-to-date with `origin/main`)  
**Primary Database (Authoritative):** `inbox_health_hms` (PostgreSQL 16, port 5432, baseline user count: 522, status: UNTOUCHED)  
**Staging Test Database (Isolated):** `inbox_health_hms_test` (PostgreSQL 16, port 5432, 52 tables, 45 RLS-enabled tables)  
**Secondary Document Database:** `inbox_health_hms` (MongoDB 7, port 27017, 34 collections)  

---

## 1. Executive Summary

As part of the **Master Mission — Full HMS Project Audit, Smart Refactoring, Security, Performance & Production Readiness**, Phase 0 establishes the complete authoritative baseline for the entire Healthcare Management System (HMS) codebase before any modifications are introduced.

Every system layer—React 19 frontend, NestJS 10 backend API, PostgreSQL/Prisma ORM data layer, MongoDB document storage, authentication/RBAC lifecycle, and unprivileged RLS security model—was systematically inspected and verified through live builds, typechecks, audits, and test execution.

### Baseline Health Summary

| Check Category | Command / Inspection | Status | Result / Exit Code | Notes |
| :--- | :--- | :---: | :---: | :--- |
| **Git Working Tree** | `git status` | **CLEAN** | Exit 0 | Working tree clean, HEAD at `d789c9d` |
| **Backend Production Build** | `npm run build` (backend) | **PASS** | Exit 0 | NestJS CLI compiles cleanly |
| **Frontend Production Build** | `npm run build` (frontend) | **PASS** | Exit 0 | Vite compiles cleanly (2.24 MB monolithic bundle) |
| **Backend Typecheck** | `npx tsc --noEmit` (backend) | **PASS** | Exit 0 | 0 TypeScript errors |
| **Frontend Lint / Typecheck**| `npm run lint` (frontend) | **PASS** | Exit 0 | 0 TypeScript errors |
| **Frontend Dependency Audit**| `npm audit --json` (frontend) | **PASS** | Exit 0 | 0 vulnerabilities (0 crit, 0 high, 0 mod, 0 low) |
| **Backend Dependency Audit** | `npm audit --json` (backend) | **WARN** | Exit 1 | 0 Critical, 11 High (dev/mitigated), 10 Mod, 2 Low |
| **Master Security Suite** | `node scratch/test_master_mission_security.js` | **FAIL** | Exit 1 | 11/12 tests passed; 1 regex match on line 87 of report |
| **Unprivileged RLS Suite** | `node scratch/test_phase5_5_unprivileged_native_rls.js` | **PASS** | Exit 0 | 36/36 tests passed on `inbox_health_hms_test` (`app_user`) |
| **Primary Database Guard** | Scoped record count check | **PASS** | Exit 0 | `inbox_health_hms` user count strictly unchanged (522) |

---

## 2. Repository Architecture & Inventory

### 2.1 Workspace Structure
The project is a decoupled full-stack TypeScript application composed of:
- `backend/`: NestJS 10 REST API micro-monolith.
- `frontend/`: React 19 + TypeScript + Vite 8 Single-Page Application (SPA).
- `docker/`: Container orchestration files and database initialization hooks.
- `docs/`: Comprehensive project architecture, audits, and compliance documentation.
- `scratch/`: Diagnostic scripts, test fixtures, schema comparison utilities, and isolated patches.

### 2.2 Backend Inventory
- **Node & Runtime:** Node.js v24.13.1, NestJS v10.4.15.
- **Prisma Models (51 Models):**
  `Hospital`, `Permission`, `Role`, `RolePermission`, `User`, `AuthSession`, `PasswordResetToken`, `Department`, `Doctor`, `DoctorAvailability`, `Nurse`, `Staff`, `Patient`, `Appointment`, `Vital`, `Consultation`, `Prescription`, `PrescriptionItem`, `Medicine`, `MedicineCategory`, `Supplier`, `MedicineBatch`, `StockMovement`, `PharmacyDispense`, `PharmacyTransaction`, `Inventory`, `Emergency`, `Room`, `Bed`, `IPDAdmission`, `DischargeSummary`, `LabCategory`, `LabTest`, `LabOrder`, `LabOrderItem`, `LabSample`, `LabResult`, `LabResultItem`, `ImagingTest`, `RadiologyOrder`, `RadiologyReport`, `OTRecord`, `Invoice`, `InvoiceItem`, `Payment`, `InsuranceClaim`, `BloodBank`, `Ambulance`, `HospitalDocumentMeta`, `Notification`, `AuditLog`.
- **Prisma Enums (11 Enums):**
  `UserRole`, `UserStatus`, `Gender`, `BloodGroup`, `PatientStatus`, `AppointmentStatus`, `AppointmentType`, `InpatientStatus`, `AdmissionType`, `RoomStatus`, `BedStatus`.
- **Prisma Migrations (2 Migrations):**
  1. `0_init`: Base relational schema.
  2. `20261014120000_enable_row_level_security`: RLS foundation.
- **Modules (30 Modules):**
  `AppModule`, `AuthModule`, `PatientsModule`, `DoctorsModule`, `AppointmentsModule`, `ConsultationsModule`, `EmergencyModule`, `IpdModule`, `LaboratoryModule`, `PharmacyModule`, `PrescriptionsModule`, `RadiologyModule`, `BillingModule`, `BloodBankModule`, `AmbulanceModule`, `OperationTheatreModule`, `StaffModule`, `NursesModule`, `DepartmentsModule`, `DoctorAvailabilityModule`, `HospitalsModule`, `InsuranceModule`, `DocumentsModule`, `NotificationsModule`, `AuditModule`, `DashboardModule`, `UsersModule`, `RbacModule`, `DatabaseModule`, `PrismaModule`.
- **Controllers:** 28 REST controllers providing `/api/*` endpoints.
- **Services:** 32 injectable domain services.
- **Mongoose Schemas (Dual Database):** 34 schemas providing MongoDB compatibility and session/audit mirrors.

### 2.3 Frontend Inventory
- **Framework & Tooling:** React 19.0.1, Vite 8.3.0, Tailwind CSS 4.3.3, Lucide React 0.546.0, Recharts 3.10.1, i18next 26.4.2.
- **Components & Modules (44 Components):**
  - **Auth Workstation:** `LoginPage`, `FirstTimeSetupPage`, `ResetPasswordPage`, `ForgotPasswordModal`, `ChangePasswordModal`, `SessionLockModal`.
  - **Clinical & Admin Modules (26 Modules):** `DashboardModule`, `PatientsModule`, `DoctorsModule`, `AppointmentsModule`, `OPDModule`, `ConsultationModule`, `EmergencyModule`, `IPDModule`, `BedsModule`, `NursingModule`, `PharmacyModule`, `PrescriptionsModule`, `LabModule`, `RadiologyModule`, `OTModule`, `BillingModule`, `BloodBankModule`, `AmbulanceModule`, `StaffHRModule`, `InsuranceClaimsModule`, `AuditLogModule`, `ReportsModule`, `SettingsModule`, `PatientPortalModule`, `PersonalizedPatientView`, `EditDoctorPage`.
  - **Layout & Common:** `Sidebar`, `Topbar`, `RoleSwitcherModal`, `GlobalSearchModal`, `PrintModal`, `ToastContainer`, `ConfirmDialog`, `AccessDenied`, `ErrorBoundary`, `LanguageSelector`, `MedicalLogo`, `InboxLogo`.
- **Contexts:** `AuthContext`, `HMSContext`, `ThemeContext`, `ToastContext`.
- **API Clients (20 Services):** `apiClient`, `authApi`, `patientsApi`, `doctorsApi`, `appointmentsApi`, `billingApi`, `pharmacyApi`, `laboratoryApi`, `emergencyApi`, `ambulanceApi`, `bloodBankApi`, `insuranceApi`, `otApi`, `prescriptionsApi`, `departmentsApi`, `documentsApi`, `notificationsApi`, `dashboardApi`, `auditApi`, `hospitalsApi`.
- **Localization:** English (`en`), German (`de`), Dutch (`nl`).

---

## 3. Application Startup & Entry Points

### 3.1 Backend Startup Pipeline (`backend/src/main.ts`)
```mermaid
flowchart TD
    A[Start: main.ts] --> B[dotenv.config override: backend/.env]
    B --> C[ensureMongoRunning]
    C -->|Dev Mode| D{Port 27017 open?}
    D -->|Yes| E[Connect to local MongoDB]
    D -->|No| F[Spin up MongoMemoryServer on 27017]
    C -->|Prod Mode| G{Port 27017 open?}
    G -->|No| H[Process Exit 1: Strict No In-Memory in Prod]
    G -->|Yes| I[Connect to Prod MongoDB]
    E --> J[NestFactory.create AppModule]
    F --> J
    I --> J
    J --> K[ensureAuthAccounts: Sync HOSP-001 Institutional Record]
    K --> L[Express trust proxy: 1]
    L --> M[Helmet Security Headers: CSP, HSTS, X-Frame-Options]
    M --> N[Global Prefix: /api]
    N --> O[CORS: Strict Origin Whitelist from FRONTEND_URL]
    O --> P[Global Interceptor: LoggingInterceptor]
    P --> Q[Global Filter: HttpExceptionFilter]
    Q --> R[Global Pipe: ValidationPipe whitelist, forbidNonWhitelisted, transform]
    R --> S[app.listen PORT: 5000]
```

### 3.2 Frontend Startup Pipeline (`frontend/src/main.tsx` & `App.tsx`)
```mermaid
flowchart TD
    A[main.tsx: createRoot] --> B[ThemeProvider]
    B --> C[AuthProvider]
    C --> D[HMSProvider]
    D --> E[ToastProvider]
    E --> F[AppContent]
    F --> G{Auth Initializing?}
    G -->|Yes| H[Render Spinner: Initializing Session...]
    G -->|No| I{Reset Token in URL?}
    I -->|Yes| J[Render ResetPasswordPage]
    I -->|No| K{Authenticated?}
    K -->|No| L{hasSuperAdmin == false?}
    L -->|Yes| M[Render FirstTimeSetupPage]
    L -->|No| N[Render LoginPage]
    K -->|Yes| O[Render MainLayout]
    O --> P{Session Locked?}
    P -->|Yes| Q[Overlay SessionLockModal]
    P -->|No| R[Render Active Module]
```

---

## 4. Frontend-to-Backend-to-Database Mapping Matrix

| UI Module / Route | Component | Frontend Service | Backend Controller | Backend Service | Database Models / Entities | Authoritative Store |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `dashboard` | `DashboardModule` | `dashboardApi` | `DashboardController` (`/api/dashboard`) | `DashboardService` | `Patient`, `Appointment`, `IPDAdmission`, `Emergency`, `Invoice`, `Payment` | PostgreSQL |
| `patients` | `PatientsModule` | `patientsApi` | `PatientsController` (`/api/patients`) | `PatientsService` | `Patient`, `Vital`, `User` | PostgreSQL / MongoDB |
| `doctors` | `DoctorsModule` | `doctorsApi` | `DoctorsController` (`/api/doctors`) | `DoctorsService` | `Doctor`, `Department`, `User` | PostgreSQL / MongoDB |
| `appointments` | `AppointmentsModule` | `appointmentsApi` | `AppointmentsController` (`/api/appointments`) | `AppointmentsService` | `Appointment`, `Doctor`, `Patient`, `Department` | PostgreSQL / MongoDB |
| `opd` | `OPDModule` | `appointmentsApi` | `AppointmentsController` (`/api/appointments`) | `AppointmentsService` | `Appointment`, `Patient` | PostgreSQL |
| `consultation` | `ConsultationModule` | `prescriptionsApi`, `laboratoryApi` | `ConsultationsController` (`/api/consultations`) | `ConsultationsService` | `Consultation`, `Prescription`, `Vital` | PostgreSQL |
| `emergency` | `EmergencyModule` | `emergencyApi` | `EmergencyController` (`/api/emergency`) | `EmergencyService` | `Emergency`, `Patient` | PostgreSQL |
| `ipd` | `IPDModule` | `ipdApi` / `HMSContext` | `IpdController` (`/api/ipd`) | `IpdService` | `IPDAdmission`, `DischargeSummary`, `Room`, `Bed` | PostgreSQL |
| `beds` | `BedsModule` | `HMSContext` | `IpdController` (`/api/ipd/beds`) | `IpdService` | `Room`, `Bed` | PostgreSQL |
| `nursing` | `NursingModule` | `nursesApi` / `HMSContext` | `NursesController` (`/api/nurses`) | `NursesService` | `Nurse`, `Vital`, `IPDAdmission` | PostgreSQL |
| `pharmacy` | `PharmacyModule` | `pharmacyApi` | `PharmacyController` (`/api/pharmacy`) | `PharmacyService` | `Medicine`, `MedicineCategory`, `Supplier`, `MedicineBatch`, `StockMovement`, `PharmacyTransaction` | PostgreSQL |
| `prescriptions` | `PrescriptionsModule` | `prescriptionsApi` | `PrescriptionsController` (`/api/prescriptions`) | `PrescriptionsService` | `Prescription`, `PrescriptionItem`, `Medicine` | PostgreSQL |
| `lab` | `LabModule` | `laboratoryApi` | `LaboratoryController` (`/api/laboratory`) | `LaboratoryService` | `LabCategory`, `LabTest`, `LabOrder`, `LabOrderItem`, `LabSample`, `LabResult`, `LabResultItem` | PostgreSQL |
| `radiology` | `RadiologyModule` | `radiologyApi` / `HMSContext` | `RadiologyController` (`/api/radiology`) | `RadiologyService` | `ImagingTest`, `RadiologyOrder`, `RadiologyReport` | PostgreSQL |
| `ot` | `OTModule` | `otApi` | `OperationTheatreController` (`/api/operation-theatre`) | `OperationTheatreService` | `OTRecord` | PostgreSQL |
| `billing` | `BillingModule` | `billingApi` | `BillingController` (`/api/billing`) | `BillingService` | `Invoice`, `InvoiceItem`, `Payment` | PostgreSQL |
| `bloodbank` | `BloodBankModule` | `bloodBankApi` | `BloodBankController` (`/api/blood-bank`) | `BloodBankService` | `BloodBank` | PostgreSQL |
| `ambulance` | `AmbulanceModule` | `ambulanceApi` | `AmbulanceController` (`/api/ambulance`) | `AmbulanceService` | `Ambulance` | PostgreSQL |
| `staff` | `StaffHRModule` | `staffApi` / `HMSContext` | `StaffController` (`/api/staff`) | `StaffService` | `Staff`, `Department`, `User` | PostgreSQL |
| `insurance` | `InsuranceClaimsModule` | `insuranceApi` | `InsuranceController` (`/api/insurance`) | `InsuranceService` | `InsuranceClaim`, `Invoice` | PostgreSQL |
| `audit` | `AuditLogModule` | `auditApi` | `AuditController` (`/api/audit`) | `AuditService` | `AuditLog` | PostgreSQL / MongoDB |
| `reports` | `ReportsModule` | Aggregate APIs | `DashboardController`, `BillingController` | `DashboardService`, `BillingService` | Aggregate relational views | PostgreSQL |
| `settings` | `SettingsModule` | `hospitalsApi`, `usersApi` | `HospitalsController`, `UsersController` | `HospitalsService`, `UsersService` | `Hospital`, `User`, `Role`, `Permission` | PostgreSQL / MongoDB |
| `patient-portal` | `PatientPortalModule` | `patientsApi`, `appointmentsApi` | Scoped Controllers | Scoped Services | Scoped patient clinical records | PostgreSQL |
| `auth` | `LoginPage`, `FirstTimeSetupPage` | `authApi` | `AuthController` (`/api/auth`) | `AuthService` | `User`, `Hospital`, `AuthSession`, `PasswordResetToken` | PostgreSQL / MongoDB |

---

## 5. Baseline Failure Analysis & Key Findings

### Finding 0.1: Security Test 2.1 Regex Pattern Match (Failing Baseline Test)
- **Component:** `scratch/test_master_mission_security.js` (Test 2.1)
- **Observation:** Test 2.1 failed with:
  `❌ [FAIL] 2.1 Zero real or placeholder token assignments in git-tracked files: Hardcoded secret patterns found in: COMPLETE-SECURITY-AND-QUALITY-REMEDIATION-REPORT.md:87`
- **Root Cause:** Line 87 of `COMPLETE-SECURITY-AND-QUALITY-REMEDIATION-REPORT.md` quoted a previously resolved finding description:
  `Line 189 contained JWT_SECRET=<placeholder-string>`
  The test scanner uses a strict regex matching token assignments across all git-tracked files. Quoting the old pattern in documentation triggered the scanner.
- **Action Required:** Sanitize documentation to discuss tokens descriptively (e.g., `` `JWT_SECRET=<placeholder>` ``) without triggering literal assignment patterns.

### Finding 0.2: Monolithic Frontend Bundle (Performance Defect)
- **Component:** `frontend/vite.config.ts`, `frontend/src/App.tsx`
- **Observation:** `npm run build` generates a single 2,236.55 kB minified JavaScript bundle (`assets/index-BnYZ6kNX.js`), triggering Vite's chunk size warning:
  `(!) Some chunks are larger than 500 kB after minification.`
- **Root Cause:** `frontend/src/App.tsx` statically imports all 26 clinical and administration modules at the top level, preventing dynamic code splitting.
- **Action Required (Phase 2):** Introduce `React.lazy()` and `Suspense` for heavy, role-specific modules (such as `ReportsModule`, `RadiologyModule`, `BillingModule`, `StaffHRModule`, `BloodBankModule`, `AmbulanceModule`, `OTModule`), cutting the initial bundle size significantly.

### Finding 0.3: Silent Catches and Hardcoded Local Fallbacks in Frontend Modules
- **Component:** `LabModule.tsx`, `PharmacyModule.tsx`, `HMSContext.tsx`, `AppointmentsModule.tsx`, etc.
- **Observation:** Multiple modules catch backend errors silently or log `console.warn` and then immediately mutate local `localStorage` or mock arrays, giving the illusion of a successful write:
  - In `LabModule.tsx` (lines 158-180): On `handleCreateOrder`, error from `laboratoryApi.createOrder` is caught silently (`catch { // Fallback to HMS context }`), and a fake local order with hardcoded lab values (`Hemoglobin: 13.8`, `Total Leukocyte Count: 8,200`) is added to context.
  - In `PharmacyModule.tsx` (lines 112, 246, 291, 329, 355): API create/update failures are swallowed and fallen back to local storage mutations.
- **Root Cause:** Early offline-first prototypes left fallback handlers in place when backend APIs were added.
- **Action Required (Phase 1 & Phase 2):** Ensure all mutations propagate errors visibly to the user via toast notifications and do not create fictitious records or silent data loss when the backend write fails.

### Finding 0.4: Integration Tests Pointing to Primary Database
- **Component:** `backend/package.json` (`test:phase2`, `test:phase3`, etc.)
- **Observation:** `backend/.env` defines `DATABASE_URL` targeting `inbox_health_hms`. Running tests using standard `backend/.env` risks mutating the production baseline (522 users).
- **Rule Enforcement:** All integration tests must exclusively target `inbox_health_hms_test`. Standard backend tests must verify or override the database URL before execution.

### Finding 0.5: Transaction Boundaries in Complex Domain Services
- **Component:** `backend/src/` domain services
- **Observation:** Out of 32 domain services, only 7 use explicit Prisma `$transaction` boundaries (`auth`, `billing`, `prisma`, `emergency`, `laboratory`, `pharmacy`, `prescriptions`).
- **Gap:** Multi-table operations in `ipd.service.ts` (admission + bed allocation + vitals), `consultations.service.ts` (consultation + vitals + appointment status), and `operation-theatre.service.ts` lack transaction boundaries, risking partial state corruption during unhandled failures.
- **Action Required (Phase 3):** Wrap atomic multi-entity operations in Prisma `$transaction`.

---

## 6. Execution Roadmap & Next Steps

```mermaid
flowchart LR
    P0[Phase 0: Baseline & Discovery] --> P1[Phase 1: Full Functional Audit & Fixes]
    P1 --> P2[Phase 2: Frontend Refactor & Lazy Loading]
    P2 --> P3[Phase 3: Backend Refactor & Transactions]
    P3 --> P4[Phase 4: Security & Validation]
    P4 --> P5[Phase 5: Data Persistence & Staging RLS]
    P5 --> P6[Phase 6: Performance & Query Optimization]
    P6 --> P7[Phase 7: Secure IDs & Concurrency]
    P7 --> P8[Phase 8: Documentation Consolidation]
    P8 --> P9[Phase 9: Safe Cleanup Review]
    P9 --> P10[Phase 10: Dependencies & Build Health]
    P10 --> P11[Phase 11: End-to-End Verification]
    P11 --> P12[Phase 12: Final Quality Gate]
```

### Immediate Next Step: Phase 1 — Full Functional Code Audit
Proceed sequentially to **Phase 1** to address confirmed functional defects:
1. Fix Security Test 2.1 documentation regex hit in `COMPLETE-SECURITY-AND-QUALITY-REMEDIATION-REPORT.md:87`.
2. Inspect and repair silent error swallowing, fake data generation, and unhandled promises across `LabModule`, `PharmacyModule`, `ConsultationModule`, `EmergencyModule`, and `AppointmentsModule`.
3. Add regression tests and verify builds after each focused change.

