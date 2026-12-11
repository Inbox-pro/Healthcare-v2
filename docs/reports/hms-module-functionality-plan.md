# HEALTHCARE MANAGEMENT SYSTEM (HMS) — MODULE FUNCTIONALITY & REAL DATA INTEGRATION PLAN
**Document ID:** `docs/audit/hms-module-functionality-plan.md`  
**Execution Date:** 2026-10-19  
**Status:** APPROVED FOR IMPLEMENTATION  
**Author:** AI Lead Systems Architect & Principal Full-Stack Engineer  

---

## 1. Executive Summary & Objective

This plan establishes the architecture, audit baseline, root cause analysis, and implementation roadmap to ensure every clinical and administrative module in the Healthcare Management System (HMS) operates against authoritative persistent databases (PostgreSQL via Prisma & MongoDB via Mongoose), eliminating synthetic mock fallbacks, resolving broken button workflows, and standardizing empty/error states.

### Core Non-Negotiable Boundaries:
1. **Zero Destructive DB Operations:** Never reset, drop, or truncate PostgreSQL (`inbox_health_hms`) or MongoDB. The 522 users, 261 patients, 79 doctors, 54 medicines, 18 invoices, 15 lab orders, and 58 appointments are strictly preserved.
2. **Preserve Architecture & RBAC:** Keep the dual-database architecture, JWT authentication, tenant hospital scoping, and UI theme/styling intact.
3. **Phase Priority:** Pharmacy is the highest priority module and must be resolved and verified first.

---

## 2. Live Database & Repository Baseline

### 2.1 Live PostgreSQL Database State (`inbox_health_hms`)
Verified via Prisma Client connection to port 5432:
- `users`: **522**
- `patients`: **261**
- `doctors`: **79**
- `departments`: **9**
- `appointments`: **58**
- `consultations`: **34**
- `medicines`: **54** (23 in primary tenant `6ac5dc4ed073c207e2873064`, 31 across other tenant hospitals)
- `invoices`: **18**
- `labOrders`: **15**
- `radiologyOrders`: **0** (Authentically empty; requires authentic empty state rather than mock fallback)

### 2.2 Active Runtimes
- **Backend:** NestJS on port 5000 (`/api`)
- **Frontend:** React + Vite on port 3000 (proxying `/api` -> `http://localhost:5000`)
- **Database:** PostgreSQL on port 5432 + MongoDB on port 27017

---

## 3. Module-by-Module Audit & Root Cause Analysis

### 3.1 Pharmacy Module (Priority Fix)
- **Current State:**
  - In `frontend/src/components/modules/PharmacyModule.tsx` line 136: `const sourceMedicines = liveMedicines !== null ? liveMedicines : medicines;`
  - In `frontend/src/context/HMSContext.tsx`, `medicines` state was initialized from `generateSyntheticMedicines()`.
  - When `fetchPharmacyData()` is called:
    1. Query parameter serialization bug: Passing `isArchived=false` as a string caused NestJS `class-transformer` `@Type(() => Boolean)` to parse `Boolean("false") === true`, erroneously querying archived medicines and returning 0 rows.
    2. Category Enum validation failure: Database contains categories `['Antibiotics', 'Analgesics', 'Antihypertensives', 'Antidiabetics', 'Lipid Lowering']`. However, `backend/src/database/constants/hms.constants.ts` defines `MEDICINE_CATEGORIES` with singular `'Antihypertensive'` and `'Antidiabetic'`, and lacked `'Lipid Lowering'`. When the frontend or DB queried plural forms, NestJS `class-validator` `@IsEnum(MEDICINE_CATEGORIES)` threw `400 Bad Request`.
    3. `PharmacyModule.tsx` caught errors silently with `console.warn(...)` without setting error state, causing `liveMedicines` to remain null and falling back to synthetic mock data.
    4. In-memory `updateMedicineStock`, `addMedicine`, and `deleteMedicine` in `HMSContext.tsx` did not invoke backend endpoints.
- **Real Backend Capabilities:**
  - Controller `backend/src/pharmacy/pharmacy.controller.ts` exposes full REST API:
    - `GET /api/pharmacy/dashboard`: dynamic metrics (total, low stock, expired, today dispensed, stock value).
    - `GET /api/pharmacy/medicines`: pagination, search, category filter, lowStock, isArchived.
    - `POST /api/pharmacy/medicines`: create formulary medicine.
    - `PATCH /api/pharmacy/medicines/:id`: update medicine attributes.
    - `DELETE /api/pharmacy/medicines/:id`: soft archive medicine.
    - `POST /api/pharmacy/stock/movements`: restock / manual stock adjustments.
- **Remediation Plan:**
  - Update `hms.constants.ts` to include `'Antihypertensives'`, `'Antidiabetics'`, `'Lipid Lowering'`.
  - Update `PharmacyQueryDto` to use `@Transform` for boolean coercion.
  - Fix `PharmacyModule.tsx` to handle categories, show real loading/error/empty states, remove silent mock fallbacks, and bind Create/Edit/Stock Adjust/Archive directly to `pharmacyApi`.

### 3.2 Appointments Module
- **Current State:**
  - `AppointmentsModule.tsx` is already well integrated with `appointmentsApi`.
  - Gaps: Empty states when no appointments match filters; doctor list dropdown needs to handle doctors with missing department gracefully; ensuring patient search handles large patient datasets with debouncing.
- **Remediation Plan:**
  - Integrate standardized `EmptyState` component.
  - Verify double-booking concurrency conflict (409) handling and token generation.

### 3.3 Doctors Module
- **Current State:**
  - `DoctorsModule.tsx` integrates with `addDoctor` in `HMSContext.tsx`, which forwards to `doctorsApi.createDoctor`.
  - Gaps: Add Doctor modal department dropdown defaults to static array if `departments` list is loading; needs active synchronization with `departmentsApi.listDepartments()`.
- **Remediation Plan:**
  - Ensure Add Doctor modal always loads real departments from `departmentsApi`.
  - Add standardized `EmptyState` when filter produces no results.

### 3.4 Consultations Module
- **Current State:**
  - Missing service file: `frontend/src/services/consultationsApi.ts` does not exist!
  - `ConsultationModule.tsx` finalizes encounters by creating prescriptions and lab orders, but never calls `/api/consultations` to persist a `Consultation` entity in PostgreSQL/MongoDB.
  - In `backend/src/consultations/dto/create-consultation.dto.ts`: line 17 `@IsMongoId()` on `doctorId` rejects non-MongoId identifiers (such as string IDs `doc-p5-a-1791461802697` or UUIDs used in PostgreSQL).
- **Remediation Plan:**
  - Create `frontend/src/services/consultationsApi.ts` with full CRUD methods.
  - Update `CreateConsultationDto` to replace `@IsMongoId()` with `@IsString()` for `doctorId`.
  - In `ConsultationModule.tsx`, wire `handleFinalize` to persist real consultation records to `/api/consultations` linked to appointment, patient, and doctor.

### 3.5 Laboratory Module
- **Current State:**
  - `laboratoryApi.ts` and `LabModule.tsx` are wired to real NestJS `/api/laboratory/*` endpoints.
  - Live testing confirms `/api/laboratory/dashboard` and `/api/laboratory/orders` return real data (10 orders in current tenant).
  - Gaps: Status progression buttons need explicit feedback and error handling; missing standardized empty state for search results.
- **Remediation Plan:**
  - Add standardized `EmptyState` component.
  - Verify result entry workflow and sample collection transitions.

### 3.6 Radiology Module
- **Current State:**
  - `radiologyApi.ts` and `RadiologyModule.tsx` are partially wired, but PostgreSQL currently holds **0 radiology orders**.
  - Because `res.data.length === 0`, line 94 in `RadiologyModule.tsx` falls back to `radiologyOrders` in `HMSContext`, displaying synthetic mock orders rather than the true empty state!
- **Remediation Plan:**
  - Fix state management in `RadiologyModule.tsx` so authentic empty state is displayed when `liveOrders` is empty.
  - Implement full order creation modal allowing staff/doctors to place new imaging orders that persist to `/api/radiology/orders`.
  - Integrate standardized `EmptyState` component with an "Order Imaging" call to action.

### 3.7 Billing Module
- **Current State:**
  - `BillingModule.tsx` relies on `addBill` and `recordBillPayment` in `HMSContext.tsx`.
  - Invoices for primary tenant `6ac5dc4ed073c207e2873064` currently total 0 (existing 18 DB invoices belong to test hospital `hosp-phase4-test`).
  - When list is empty, it needs authentic empty state with "Generate Invoice" action.
  - `handleCreateBillSubmit` must persist invoices to `POST /api/billing/invoices` and refresh invoices.
- **Remediation Plan:**
  - Ensure `createInvoice` and `recordPayment` reliably persist to PostgreSQL `/api/billing/*`.
  - Add standardized `EmptyState` component.

### 3.8 Global Empty States & Interactive Controls Audit
- **Current State:**
  - Lack of a standardized `EmptyState` component across the application. Modules display disparate or broken fallback views.
- **Remediation Plan:**
  - Build `frontend/src/components/common/EmptyState.tsx` using `modern-web-guidance` best practices (accessible ARIA roles, Lucide icons, action buttons, title, description).
  - Replace all empty table/card conditions across the 7 modules with `<EmptyState />`.

---

## 4. Implementation Phasing & Task Checklist

| Phase | Description | Status |
|---|---|---|
| **Phase 1** | Module Functionality Audit & Architecture Plan | **IN PROGRESS (Plan Deliverable)** |
| **Phase 7** | **Pharmacy Priority Fix** (Backend enum/DTO, frontend API, PharmacyModule real data) | PENDING |
| **Phase 2** | Appointments Module (Empty state, patient search, slot validation) | PENDING |
| **Phase 3** | Doctors Module (Departments integration, Add Doctor DB persistence, empty state) | PENDING |
| **Phase 4** | Consultations Module (`consultationsApi.ts`, DTO fix, persistent consultation save) | PENDING |
| **Phase 5** | Laboratory Module (Sample collection, status progression, empty state) | PENDING |
| **Phase 6** | Radiology Module (Eliminate mock fallback, real empty state, order creation) | PENDING |
| **Phase 8** | Billing Module (Real invoice creation, payment recording, empty state) | PENDING |
| **Phase 9** | Shared Empty States (`EmptyState.tsx` implementation & cross-module integration) | PENDING |
| **Phase 10** | Button & Interactive Controls Audit | PENDING |
| **Phase 12** | Build & Verification Suite (`npm run build` in frontend & backend, regression tests) | PENDING |
| **Phase 13** | Comprehensive Final Report (`docs/audit/hms-module-functionality-report.md`) | PENDING |

---

## 5. Risk Assessment & Safety Guardrails

1. **Risk:** Accidentally overwriting or deleting PostgreSQL records during testing.  
   **Mitigation:** All queries and operations are strictly additive or scoped to read-only verification. No `prisma migrate reset` or table drops are permitted.
2. **Risk:** Breaking existing tests with enum constant modifications.  
   **Mitigation:** `MEDICINE_CATEGORIES` will retain all existing values and append missing values (`'Antihypertensives'`, `'Antidiabetics'`, `'Lipid Lowering'`).
3. **Risk:** Frontend build breakages due to missing types.  
   **Mitigation:** Run `npm run build` in both `frontend` and `backend` directories after every change to ensure type safety.

---
**Approval Status:** Plan verified against current source code and database state. Ready to proceed to Phase 7 Pharmacy Priority Fix.

