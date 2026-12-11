# DATABASE MIGRATION AUDIT REPORT
**Project:** Inbox Health — Clinical Operations & Enterprise Healthcare Management System  
**Phase:** Phase 3 — PostgreSQL + Prisma + Multi-Tenant Database Foundation  
**Date:** October 7, 2026  
**Status:** AUDIT COMPLETE (Read-Only Analysis Before Phase 3 Implementation)  

---

## 1. CURRENT DATABASE & CURRENT ORM

- **Current Primary Database:** MongoDB (v6.x / v7.x / MemoryServer on port 27017).
- **Current Relational Target:** PostgreSQL (v15+ / v16+ on port 5432).
- **Current Runtime Status:** Dual-Database Co-existence Architecture.
  - Active runtime operations and currently passing Phase 1/Phase 2 test suites use MongoDB via Mongoose.
  - PostgreSQL schema and Prisma Client (v6.19.3) are configured in `backend/prisma/` and `PrismaService` with non-blocking dual-mode fallback (`onModuleInit` gracefully logs connection warning if local PostgreSQL is starting up).
- **Current ORMs:**
  - **Mongoose (v8.9.5):** Powers the existing 35 active Mongoose schemas and NestJS domain modules.
  - **Prisma Client (v6.19.3):** Configured with 42 normalized relational models in `schema.prisma` targeting PostgreSQL.

---

## 2. SCHEMA COUNT & MODULE COUNT

- **Active Mongoose Schemas Count:** **35 Schemas**
  1. `Hospital` (`hospitals`)
  2. `Permission` (`permissions`)
  3. `Role` (`roles`)
  4. `User` (`users`)
  5. `Department` (`departments`)
  6. `Doctor` (`doctors`)
  7. `DoctorAvailability` (`doctor_availabilities`)
  8. `Patient` (`patients`)
  9. `Nurse` (`nurses`)
  10. `Staff` (`staff`)
  11. `Appointment` (`appointments`)
  12. `Vital` (`vitals`)
  13. `Consultation` (`consultations`)
  14. `Prescription` (`prescriptions`)
  15. `Medicine` (`medicines`)
  16. `PharmacyTransaction` (`pharmacy_transactions`)
  17. `Inventory` (`inventories`)
  18. `Emergency` (`emergencies`)
  19. `Room` (`rooms`)
  20. `Bed` (`beds`)
  21. `IPDAdmission` (`ipd_admissions`)
  22. `DischargeSummary` (`discharge_summaries`)
  23. `LabOrder` (`lab_orders`)
  24. `LabResult` (`lab_results`)
  25. `RadiologyOrder` (`radiology_orders`)
  26. `RadiologyReport` (`radiology_reports`)
  27. `OTRecord` (`ot_records`)
  28. `Invoice` (`invoices`)
  29. `Payment` (`payments`)
  30. `InsuranceClaim` (`insurance_claims`)
  31. `BloodBank` (`blood_banks`)
  32. `Ambulance` (`ambulances`)
  33. `HospitalDocumentMeta` (`hospital_documents`)
  34. `Notification` (`notifications`)
  35. `AuditLog` (`audit_logs`)

- **Prisma Relational Models Count:** **42 Models** (in `backend/prisma/schema.prisma`).
- **NestJS Modules Count:** **20 Modules**
  1. `AppModule` (Root)
  2. `ConfigModule` (Global)
  3. `DatabaseModule` (Mongoose + Prisma integration)
  4. `PrismaModule` (PrismaService injection)
  5. `AuthModule` (JWT Passport, login, token refresh)
  6. `RbacModule` (Permissions guard, scope guard, ownership service)
  7. `UsersModule` (Admin-controlled user creation)
  8. `HospitalsModule` (Facility tenancy management)
  9. `DepartmentsModule` (Specialty departments)
  10. `DoctorsModule` (Clinical faculty roster)
  11. `DoctorAvailabilityModule` (Schedules, working hours, quotas)
  12. `PatientsModule` (Demographics, MPI, EMR)
  13. `AppointmentsModule` (Consultation booking lifecycle)
  14. `DashboardModule` (Real-time KPI aggregations)
  15. `NursesModule`
  16. `StaffModule`
  17. `ConsultationsModule`
  18. `PrescriptionsModule`
  19. `PharmacyModule`
  20. `LaboratoryModule`, `RadiologyModule`, `IpdModule`

---

## 3. AUTH STORAGE & PHASE 1 DATA PERSISTENCE

- **Auth Database:** MongoDB `users` collection (with synchronized shadow support in Prisma `users` table).
- **Authentication Model:**
  - `email` (lowercase, unique index).
  - `passwordHash` (bcrypt 10 rounds).
  - `role` (canonical institutional enum: `super_admin`, `hospital_admin`, `doctor`, `nurse`, `receptionist`, `pharmacist`, `accountant`, `insurance_staff`, `patient`).
  - `hospitalId` (ObjectId referencing tenant hospital).
  - `patientCode` / `patientId` (bi-directional link).
  - `doctorCode` / `doctorId` (bi-directional link).
  - `status` (`Active`, `Inactive`, `Locked`, `Suspended`).
- **Security Principles Verified:**
  - Public registration is strictly disabled.
  - Super Admin creates Hospital Admins.
  - Hospital Admins create staff and patient identities within their own hospital.
  - Cryptographic JWT access tokens (15m) and refresh tokens (7d).

---

## 4. TENANT STRATEGY & PHASE 2 DATA STORAGE

- **Tenancy Architecture:** `hospitalId` organization isolation.
- **Enforcement Layer:**
  - **Service/Application Layer:** Handled by `OwnershipService` (`enforceHospitalIsolation`, `enforcePatientIsolation`). If `currentUser.hospitalId` differs from the entity's `hospitalId`, access is immediately rejected with `403 Forbidden`.
  - **Database Query Scope:** All list and find queries automatically inject `{ hospitalId: currentUser.hospitalId }` for non-super-admins.
- **Phase 2 Modules Conversion Status:**
  1. **Hospitals:** Stored in MongoDB `hospitals`, queried via REST API `GET/POST /hospitals`.
  2. **Departments:** Stored in MongoDB `departments`, scoped with compound index `{ hospitalId: 1, code: 1 }`.
  3. **Patients:** Stored in MongoDB `patients`, MPI with unique `customId`, hospital isolation, and patient own-data restriction.
  4. **Doctors:** Stored in MongoDB `doctors`, 21 fields, linked to hospital and user.
  5. **Doctor Availability:** Stored in MongoDB `doctor_availabilities`, validates weekdays, 24h work hours (`09:00` - `17:00`), break hours, and daily quotas.
  6. **Appointments:** Stored in MongoDB `appointments`, double-booking collision prevention with 5-minute bucket keys, mutual hospital boundary enforcement.
  7. **Dashboard:** Aggregated live metrics from MongoDB (`/dashboard/stats`, `/dashboard/weekly-trend`, `/dashboard/department-stats`).
- **Frontend Source of Truth:**
  - `localStorage` persistence for these 7 modules is **completely removed**.
  - Components (`PatientsModule`, `DoctorsModule`, `AppointmentsModule`, `DashboardModule`, `PatientPortalModule`) read directly from backend REST APIs.

---

## 5. EXISTING DATABASE RELATIONSHIPS & OBJECTID REFERENCES

```mermaid
erDiagram
    Hospital ||--o{ User : "hospitalId"
    Hospital ||--o{ Department : "hospitalId"
    Hospital ||--o{ Doctor : "hospitalId"
    Hospital ||--o{ Patient : "hospitalId"
    Hospital ||--o{ Appointment : "hospitalId"

    Department ||--o{ Doctor : "departmentId"
    Department ||--o{ Appointment : "departmentId"

    User ||--o| Doctor : "doctorId / userId"
    User ||--o| Patient : "patientId / userId"

    Doctor ||--o| DoctorAvailability : "doctorId"
    Doctor ||--o{ Appointment : "doctorId"

    Patient ||--o{ Appointment : "patientId"
```

- **Cross-Tenant Constraint:**
  - For any `Appointment`, `appointment.hospitalId == patient.hospitalId == doctor.hospitalId == department.hospitalId`.
  - Attempting to schedule an appointment with a patient or doctor from another hospital throws `403 Forbidden` (`Patient belongs to a different hospital facility`).

---

## 6. EXISTING INDEXES & UNIQUE CONSTRAINTS

| Entity | Index / Constraint | Scope |
| :--- | :--- | :--- |
| **User** | `email: 1` | Globally Unique |
| **User** | `{ hospitalId: 1, role: 1 }` | Compound Index |
| **Hospital** | `code: 1` | Globally Unique |
| **Department** | `{ hospitalId: 1, code: 1 }` | Compound Unique (Permits same code across different hospitals) |
| **Doctor** | `customId: 1` | Globally Unique |
| **Doctor** | `{ hospitalId: 1, department: 1 }` | Compound Index |
| **DoctorAvailability** | `doctorId: 1` | Globally Unique |
| **DoctorAvailability** | `{ hospitalId: 1, isAvailable: 1 }` | Compound Index |
| **Patient** | `customId: 1` | Globally Unique |
| **Patient** | `{ hospitalId: 1, status: 1 }` | Compound Index |
| **Appointment** | `{ hospitalId: 1, doctorId: 1, date: 1 }` | Performance Index |
| **Appointment** | `{ hospitalId: 1, patientId: 1 }` | Performance Index |

---

## 7. ENVIRONMENT VARIABLES & DOCKER INFRASTRUCTURE

- **Current Environment Configuration (`backend/.env`):**
  - `DATABASE_URL`: `postgresql://postgres:postgres@localhost:5432/inbox_health_hms?schema=public`
  - `MONGODB_URI`: `mongodb://localhost:27017/inbox_health_hms`
  - `PORT`: `5000`
  - `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`
- **Docker Infrastructure:**
  - No existing `docker-compose.yml` was present in the repository root.
  - Phase 3 will introduce a production-ready `docker-compose.yml` providing both PostgreSQL 16 (port 5432) and MongoDB 7 (port 27017) to support the dual-mode transition without disturbing existing services.

---

## 8. RISKS, MIGRATION STRATEGY & ROLLBACK STRATEGY

### 8.1 Identified Risks
1. **Destructive Reset Risk:** Running `prisma migrate reset` or dropping tables would wipe active seeded data.
   - *Mitigation:* Never execute `prisma migrate reset`. All migrations must use non-destructive idempotent scripts.
2. **Dual-Source Desynchronization:** If writes occur only to MongoDB or only to PostgreSQL, state can diverge.
   - *Mitigation:* Clearly declare MongoDB as the currently active operational persistence engine while PostgreSQL serves as the relational destination and test validation target. Dual-write sync utilities bridge records.
3. **Connection Pooling & RLS Leakage:** If connection-level variables (`SET app.current_hospital_id`) are used instead of transaction-level (`SET LOCAL`), pooled connections could leak tenant IDs.
   - *Mitigation:* Exclusively use `SET LOCAL` inside `prisma.$transaction(...)` via `PrismaService.withTenantContext`.

### 8.2 Migration Strategy (Phased Non-Destructive)
1. **Step 1:** Establish Prisma schema, PrismaService, and PostgreSQL connection.
2. **Step 2:** Generate Prisma Client and apply PostgreSQL DDL (tables, foreign keys, unique constraints, and indexes).
3. **Step 3:** Deploy PostgreSQL Row-Level Security (RLS) policies via `rls_policies.sql`.
4. **Step 4:** Maintain MongoDB and all Phase 1/Phase 2 test suites operational (12/12 tests remain green).
5. **Step 5:** Execute non-destructive automated test suite validating 20 PostgreSQL + Prisma test scenarios.

### 8.3 Rollback Strategy
- MongoDB collections remain untouched and authoritative throughout Phase 3.
- If PostgreSQL connectivity fails, `PrismaService` dual-mode fallback ensures NestJS boots cleanly and serves all API endpoints via MongoDB without interruption.
