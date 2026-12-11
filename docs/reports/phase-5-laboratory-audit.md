# PHASE 5 — LABORATORY MODULE AUDIT
**Date:** October 7, 2026  
**Auditor:** AI Assistant (Antigravity)  
**Scope:** Complete inspection of Laboratory frontend, backend, database models, RBAC, tenant isolation, and workflows.

---

## 1. CURRENT LABORATORY ARCHITECTURE

The current healthcare system has a partially built Laboratory architecture:
1. **Frontend:** Single view component [`src/components/modules/LabModule.tsx`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/components/modules/LabModule.tsx) rendering:
   - Order search, category filtering, and status progression (`Ordered` → `Sample Collected` → `In Analysis` → `Completed` → `Verified`).
   - Lab orders card list displaying test parameters, observed values, unit, reference range, and abnormal flag.
   - New Requisition Modal with patient, doctor, test profile, category, and priority inputs.
   - Document print trigger for lab reports.
2. **Backend:** Existing [`LaboratoryController`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/backend/src/laboratory/laboratory.controller.ts) and [`LaboratoryService`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/backend/src/laboratory/laboratory.service.ts) wired with Mongoose models (`LabTest`, `LabOrder`, `LabResult`).
3. **Prisma Pre-Models:** [`backend/prisma/schema.prisma`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/backend/prisma/schema.prisma) already contains initial drafts of `LabTest`, `LabOrder`, `LabOrderItem`, and `LabResult`, but they need category relations, parameter modeling, and real PostgreSQL persistence.

---

## 2. CURRENT DATA SOURCE

- **Frontend Data Source:** Operates entirely on [`HMSContext.tsx`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/context/HMSContext.tsx) backed by browser `localStorage` and synthetic generator function `generateSyntheticLabOrders(initialPatients)` from [`src/data/mockData.ts`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/data/mockData.ts).
- **Backend Data Source:** Currently uses Mongoose models connecting to MongoDB on port 27017 (`mongodb://localhost:27017/inbox_health_hms`).
- **Target Data Source:** PostgreSQL on port 5433 with Prisma Client and Row-Level Security (RLS).

---

## 3. MONGODB COLLECTIONS

1. **`lab_tests`** (`LabTest` Mongoose schema):
   - Fields: `customId`, `hospitalId`, `name`, `code`, `category`, `description`, `specimenType`, `preparationInstructions`, `turnaroundTime`, `price`, `normalRange`, `unit`, `isActive`, `isArchived`.
   - Indexes: `{ hospitalId: 1, code: 1 }` (unique), `{ hospitalId: 1, category: 1 }`, `{ hospitalId: 1, isActive: 1, isArchived: 1 }`.
2. **`lab_orders`** (`LabOrder` Mongoose schema):
   - Fields: `customId`, `patientId`, `patientCustomId`, `patientName`, `doctorId`, `doctorCustomId`, `doctorName`, `appointmentId`, `consultationId`, `testCategory`, `testName`, `tests` (subdoc array), `orderDate`, `status`, `sampleCollectedAt`, `sampleCollectedBy`, `sampleIdentifier`, `collectionNotes`, `verifiedBy`, `orderedBy`, `notes`.
   - Statuses: `'Ordered'`, `'Sample Collected'`, `'Processing'`, `'Result Ready'`, `'Verified'`, `'Completed'`, `'Cancelled'`.
3. **`lab_results`** (`LabResult` Mongoose schema):
   - Fields: `customId`, `labOrderId`, `patientId`, `doctorId`, `testId`, `testName`, `testCode`, `specimenType`, `resultValue`, `resultText`, `unit`, `referenceRange`, `abnormalFlag`, `items` (subdoc array of parameters: `parameter`, `value`, `numericValue`, `unit`, `referenceRange`, `isAbnormal`, `isCritical`), `remarks`, `notes`, `resultDate`, `status`, `enteredBy`, `testedBy`, `verifiedBy`, `verifiedAt`, `reviewedBy`, `hasCriticalValues`.

---

## 4. EXISTING API ENDPOINTS

In [`backend/src/laboratory/laboratory.controller.ts`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/backend/src/laboratory/laboratory.controller.ts):
- `GET    /api/laboratory/tests` — List lab tests (paged, searched, filtered)
- `GET    /api/laboratory/tests/:id` — Get lab test by ID
- `POST   /api/laboratory/tests` — Create lab test
- `PATCH  /api/laboratory/tests/:id` — Update lab test
- `DELETE /api/laboratory/tests/:id` — Archive/delete lab test
- `GET    /api/laboratory/orders` — List lab orders
- `GET    /api/laboratory/orders/:id` — Get order by ID with details
- `POST   /api/laboratory/orders` — Create lab requisition order
- `PATCH  /api/laboratory/orders/:id` — Update lab order
- `PATCH  /api/laboratory/orders/:id/status` — Progress lab order status
- `POST   /api/laboratory/orders/:id/sample` — Collect lab specimen
- `GET    /api/laboratory/results` — List lab results
- `GET    /api/laboratory/results/:id` — Get lab result by ID
- `POST   /api/laboratory/results` — Record lab test results
- `PATCH  /api/laboratory/results/:id` — Edit lab result
- `PATCH  /api/laboratory/results/:id/status` — Verify / approve lab result

**Target Additions:**
- `GET    /api/laboratory/categories` — List lab test categories
- `POST   /api/laboratory/categories` — Create lab category
- `GET    /api/laboratory/dashboard` — Live PostgreSQL laboratory metrics & summary statistics

---

## 5. FRONTEND COMPONENTS

- [`src/components/modules/LabModule.tsx`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/components/modules/LabModule.tsx):
  - Displays orders with filters for search and status.
  - Interactive status advancement buttons:
    - Ordered → "Collect Specimen"
    - Sample Collected → "Send to Analyzer"
    - In Analysis → "Record Values"
    - Completed → "Verify by Pathologist"
  - Requisition form allowing selection of registered patients, doctors, test profiles, categories, and routine vs STAT priorities.

---

## 6. MOCK DATA REFERENCES

- [`src/data/mockData.ts`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/data/mockData.ts):
  - Function `generateSyntheticLabOrders(patients: Patient[]): LabOrder[]` (lines 533–640) generates 52 mock orders with pre-canned hematology, biochemistry, lipid, liver, renal, and thyroid results.
- `src/data/mockData.ts:1047`: Mock lab report files (`DOC-FILE-02`).
- `src/data/mockData.ts:1057`: Audit log reference (`LOG-004`).
- `src/data/mockData.ts:1066`: Notification reference (`NOTIF-03`).

---

## 7. LOCALSTORAGE REFERENCES

- [`src/context/HMSContext.tsx`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/src/context/HMSContext.tsx):
  - Line 290 & 1502: Reads `hms_data` from `localStorage`, seeding `labOrders: initialLab` if absent.
  - Line 1259: `addLabOrder` appends to local React state and writes to `localStorage`.
  - Line 1274: `updateLabStatus` modifies local React state and writes to `localStorage`.

---

## 8. RBAC PERMISSIONS

Institutional roles defined in [`backend/src/rbac/constants/permission-matrix.constants.ts`](file:///c:/Users/MEET%20PATEL/Downloads/Healthcare-Managment-main%20%283%29/Healthcare-Managment-main/backend/src/rbac/constants/permission-matrix.constants.ts):
- `super_admin`: `['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT']`
- `hospital_admin`: `['VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'EXPORT']`
- `doctor`: `['VIEW', 'CREATE', 'EDIT', 'APPROVE', 'EXPORT']`
- `nurse`: `['VIEW', 'EXPORT']`
- `receptionist`: `['VIEW', 'EXPORT']`
- `pharmacist`: `[]` (Blocked)
- `accountant`: `[]` (Blocked)
- `insurance_staff`: `[]` (Blocked)
- `patient`: `['VIEW', 'EXPORT']` (Strictly scoped to their own patient orders/results)

---

## 9. HOSPITAL ISOLATION

- Every entity (`LabCategory`, `LabTest`, `LabOrder`, `LabOrderItem`, `LabSample`, `LabResult`) must have an immutable `hospitalId`.
- Cross-tenant validation:
  - `LabOrder.hospitalId === Patient.hospitalId`
  - `LabOrder.hospitalId === Doctor.hospitalId`
  - `LabOrder.hospitalId === LabTest.hospitalId`
  - `LabResult.hospitalId === LabOrder.hospitalId`
- RLS policies must block queries across hospital tenants at the PostgreSQL engine level.

---

## 10. CURRENT WORKFLOW

1. **Requisition:** Doctor or Hospital Admin creates a `LabOrder` with `status: 'Ordered'`.
2. **Phlebotomy / Collection:** Lab staff collects specimen → status progresses to `'Sample Collected'`, recording sample timestamp, identifier, and phlebotomist.
3. **Analyzer / Processing:** Specimen is analyzed → status progresses to `'In Analysis'` / `'Processing'`.
4. **Result Entry:** Observed values, reference ranges, and abnormal flags are recorded → status progresses to `'Result Ready'` / `'Completed'`.
5. **Pathologist Verification:** Chief Pathologist verifies results → status progresses to `'Verified'`. Once verified, unauthorized users cannot modify results.

---

## 11. MIGRATION RISKS

1. **Schema Mismatches:** Existing Mongoose `LabOrder` stores a `tests` subdocument array, whereas relational Prisma models use `LabOrderItem` join tables. The API service must return populated order items so frontend cards render tests seamlessly.
2. **Parameter Storage:** Lab results include multiple parameters (`Hemoglobin`, `WBC`, `Platelets`, etc.). We will store parameters relationally (`LabResultItem`) while supporting top-level summary values.
3. **Doctor / Patient ID Foreign Keys:** In PostgreSQL, `LabOrder` references `Patient` and `Doctor` tables. Seeded accounts and test suites must ensure valid relational patient and doctor records.

---

## 12. TARGET ARCHITECTURE

```
React Frontend (LabModule.tsx)
       ↓
laboratoryApi.ts (Typed REST Client)
       ↓
LaboratoryController (/api/laboratory)
       ↓  (JwtAuthGuard, PermissionsGuard, ScopeGuard)
LaboratoryService (Tenant validation & business logic)
       ↓  (Atomic $transaction)
PrismaService (Prisma Client with RLS context)
       ↓
PostgreSQL 18 Database (port 5433)
       ↓  (Row Level Security: FORCE ROW LEVEL SECURITY)
Tables: lab_categories, lab_tests, lab_orders, lab_order_items, lab_samples, lab_results, lab_result_items
```

Audit complete. No source files were deleted or destructively altered during this audit.
