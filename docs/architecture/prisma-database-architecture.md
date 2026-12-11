# PostgreSQL + Prisma Database Architecture & Implementation Guide
## Inbox Health HMS — Enterprise Multi-Tenant Relational Foundation

---

## 1. Executive Summary

This document specifies the PostgreSQL + Prisma relational database architecture designed for **Inbox Health HMS**. It replaces the legacy document-based MongoDB storage with a production-grade relational model featuring:

- **Strict Relational Normalization:** 42 relational models across 12 healthcare operational domains.
- **Multi-Tenant Partitioning:** Tenant boundary enforcement using `hospitalId` (organization identifier) on all operational tables.
- **PostgreSQL Row-Level Security (RLS):** Kernel-level tenant isolation and patient privacy policies preventing cross-hospital data leakage.
- **Type-Safe ORM:** Prisma Client 6.x integrated with NestJS via a global `PrismaService` and `PrismaModule`.
- **Zero-Downtime Migration Strategy:** Dual-mode database compatibility allowing seamless data transition from MongoDB to PostgreSQL.

---

## 2. Entity-Relationship Architecture (Mermaid)

```mermaid
erDiagram
    Hospital ||--o{ User : "houses"
    Hospital ||--o{ Department : "operates"
    Hospital ||--o{ Doctor : "employs"
    Hospital ||--o{ Nurse : "employs"
    Hospital ||--o{ Staff : "employs"
    Hospital ||--o{ Patient : "manages"
    Hospital ||--o{ Appointment : "schedules"
    Hospital ||--o{ Room : "maintains"
    Hospital ||--o{ Bed : "provides"
    Hospital ||--o{ IPDAdmission : "admits"
    Hospital ||--o{ Medicine : "stocks"
    Hospital ||--o{ Inventory : "supplies"
    Hospital ||--o{ LabTest : "catalogs"
    Hospital ||--o{ ImagingTest : "catalogs"
    Hospital ||--o{ Invoice : "issues"

    Department ||--o{ Doctor : "assigns"
    Department ||--o{ Nurse : "assigns"
    Department ||--o{ Staff : "assigns"
    Department ||--o{ Appointment : "hosts"

    Doctor ||--o| DoctorAvailability : "defines"
    Doctor ||--o{ Appointment : "conducts"
    Doctor ||--o{ Consultation : "records"
    Doctor ||--o{ Prescription : "prescribes"
    Doctor ||--o{ IPDAdmission : "attends"

    Patient ||--o{ Appointment : "books"
    Patient ||--o{ Vital : "monitors"
    Patient ||--o{ Consultation : "attends"
    Patient ||--o{ Prescription : "receives"
    Patient ||--o{ IPDAdmission : "stays"
    Patient ||--o{ LabOrder : "undergoes"
    Patient ||--o{ RadiologyOrder : "undergoes"
    Patient ||--o{ Invoice : "billed"

    Room ||--o{ Bed : "contains"
    Bed ||--o{ IPDAdmission : "hosts"

    Prescription ||--o{ PrescriptionItem : "contains"
    PrescriptionItem }o--|| Medicine : "references"

    LabOrder ||--o{ LabOrderItem : "contains"
    LabOrderItem }o--|| LabTest : "references"
    LabOrder ||--o{ LabResult : "yields"

    RadiologyOrder ||--o{ RadiologyReport : "generates"
    RadiologyOrder }o--|| ImagingTest : "specifies"

    Invoice ||--o{ InvoiceItem : "contains"
    Invoice ||--o{ Payment : "settles"
    Invoice ||--o{ InsuranceClaim : "claims"
```

---

## 3. Relational Domain Entities (42 Models)

### A. Tenant Root & Access Control
1. **`hospitals`**: Master tenant entity. Holds facility metadata, tax rate, currency symbol, and configuration flags.
2. **`permissions`**: Canonical granular permission tokens (`module:action`).
3. **`roles`**: High-level access roles with module visibility definitions.
4. **`role_permissions`**: Many-to-many junction joining roles and permissions.
5. **`users`**: Authentication credentials, role bindings, activity status, and references to associated practitioner or patient records.
6. **`auth_sessions`**: Refresh tokens (SHA-256 hashed) with rotation expiration timestamps.

### B. Facility Infrastructure & Clinical Staff
7. **`departments`**: Clinical departments (Cardiology, Emergency, Orthopedics, Pediatrics, etc.).
8. **`doctors`**: Clinical practitioners with consultation fees, licenses, and specializations.
9. **`doctor_availabilities`**: Shift hours, slot durations, daily limits, and leave calendar.
10. **`nurses`**: Ward nursing staff with shift assignments.
11. **`staff`**: Operations, administration, and support staff.

### C. Patients & Outpatient Care
12. **`patients`**: Master Patient Index (MPI), demographics, allergies, chronic conditions, and insurance.
13. **`appointments`**: OPD booking tokens, time slots, clinical type, and status transitions.
14. **`vitals`**: Hemodynamic physiological tracking (BP, pulse, SpO2, temperature, BMI).
15. **`consultations`**: Clinical encounters, chief complaints, SOAP notes, and ICD-10 diagnoses.
16. **`prescriptions`**: Medication directives with dispensing tracking.
17. **`prescription_items`**: Line items detailing drug dosage, frequency, and duration.

### D. Pharmacy Formulary & Inventory
18. **`medicines`**: Drug catalog, generic names, stock balances, batches, and reorder levels.
19. **`pharmacy_transactions`**: Dispensing receipts, pharmacist sign-offs, and payment methods.
20. **`inventories`**: Hospital supply items, medical consumables, and unit costs.

### E. Emergency & Inpatient Care (IPD)
21. **`emergencies`**: Acute trauma intake, triage priority (Critical/High/Medium/Low), and vitals.
22. **`rooms`**: Ward rooms, floor allocations, and capacities.
23. **`beds`**: Individual inpatient beds with cleaning and occupancy status.
24. **`ipd_admissions`**: Inpatient admissions, bed assignments, and attendant contacts.
25. **`discharge_summaries`**: Clinical discharge documentation, condition upon release, and medications.

### F. Pathology Lab & Radiology (PACS)
26. **`lab_tests`**: Pathology test catalog, sample requirements, and reference ranges.
27. **`lab_orders`**: Diagnostic test requisition requests.
28. **`lab_order_items`**: Individual lab tests ordered in a batch.
29. **`lab_results`**: Pathologist results, normal ranges, and abnormal flags.
30. **`imaging_tests`**: Radiology imaging catalog (X-Ray, CT, MRI, Ultrasound).
31. **`radiology_orders`**: PACS order requisitions with modality scheduling.
32. **`radiology_reports`**: Radiologist findings, impressions, technique, and image links.

### G. Surgical Care, Billing & Logistics
33. **`ot_records`**: Operation theatre surgical logs, surgeons, pre/post-op diagnoses.
34. **`invoices`**: Financial bills, itemized lines, tax, discount, and balance amounts.
35. **`invoice_items`**: Line items for room, medicine, diagnostics, or surgery.
36. **`payments`**: Payment transaction receipts (Card, Cash, UPI, Bank Transfer).
37. **`insurance_claims`**: Insurance pre-authorizations, claim submissions, and settlements.
38. **`blood_banks`**: Blood unit inventory by group (A+, B+, O+, AB+, etc.).
39. **`ambulances`**: Emergency fleet vehicles, types, and driver contact info.
40. **`hospital_documents`**: Clinical and administrative document metadata.
41. **`notifications`**: System alerts and notification items for users.
42. **`audit_logs`**: System audit logs recording user actions, modules, and IP addresses.

---

## 4. Multi-Tenant Architecture & PostgreSQL RLS

Every tenant-bound table includes `hospitalId` referencing `hospitals(id)`.

To provide database-level protection against tenant data leaks:

```sql
-- Enable RLS
ALTER TABLE "patients" ENABLE ROW LEVEL SECURITY;

-- Hospital Isolation Policy
CREATE POLICY tenant_hospital_isolation_policy ON "patients"
  FOR ALL
  USING (
    current_setting('app.current_user_role', true) = 'super_admin'
    OR "hospitalId" = current_setting('app.current_hospital_id', true)
  );

-- Patient Own-Data Privacy Policy
CREATE POLICY patient_own_data_privacy_policy ON "patients"
  FOR ALL
  USING (
    current_setting('app.current_user_role', true) != 'patient'
    OR "id" = current_setting('app.current_patient_id', true)
    OR "customId" = current_setting('app.current_patient_id', true)
  );
```

The NestJS `PrismaService` includes `withTenantContext()` which sets transaction-scoped session parameters before executing queries:

```typescript
await prisma.withTenantContext(
  { hospitalId: user.hospitalId, role: user.role, userId: user.id },
  async (tx) => {
    return tx.patient.findMany();
  }
);
```

---

## 5. Development Seed System

The database seed script (`backend/prisma/seed.ts`) automatically provisions:
- Hospital: `HOSP-001` ("Inbox General Hospital")
- 9 Canonical HMS Roles: `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`
- 9 Pre-configured Demo Accounts with bcrypt-hashed passwords (`Password123!`)
- 9 Clinical Departments
- 3 Verified Doctors with availability schedules
- 2 Patients (`P001` Johnathan Doe, `P002` Jane Smith)
- Sample General Ward Rooms and Beds
- Sample Pharmacy Formulary & Lab Tests

To run the seed:
```bash
npx prisma db seed
```

---

## 6. Migration Strategy from MongoDB to PostgreSQL

A dedicated migration script (`backend/prisma/migrate-mongo-to-postgres.ts`) handles extraction and relational loading:
1. Connects concurrently to MongoDB (`MONGODB_URI`) and PostgreSQL (`DATABASE_URL`).
2. Extracts documents from MongoDB collections.
3. Maps `_id` and `customId` to PostgreSQL relational records.
4. Normalizes string dates to timestamps.
5. Re-establishes foreign key relational integrity.
