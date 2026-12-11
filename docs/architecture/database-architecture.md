# Database Architecture & Multi-Tenant Foundation

## 1. Executive Summary

This document details the production-ready PostgreSQL and Prisma database architecture implemented for the Healthcare Management System (HMS) during **Phase 3**.

The architecture establishes a normalized, multi-tenant relational database schema while maintaining seamless co-existence and backwards compatibility with the existing live MongoDB application modules implemented in Phase 1 (Authentication) and Phase 2 (Patients, Doctors, Departments, Appointments, Dashboard).

---

## 2. Dual-Engine Coexistence Strategy

During the transitional migration phase, the system operates in a resilient dual-database mode:

```
                      ┌──────────────────────────────────────┐
                      │            NestJS Backend            │
                      └──────────────────┬───────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 │                                               │
                 ▼                                               ▼
     ┌───────────────────────┐                       ┌───────────────────────┐
     │    Mongoose Module    │                       │     Prisma Module     │
     │   (Existing Phase 2)  │                       │   (Phase 3 Foundation)│
     └───────────┬───────────┘                       └───────────┬───────────┘
                 │                                               │
                 ▼                                               ▼
     ┌───────────────────────┐                       ┌───────────────────────┐
     │    MongoDB Engine     │                       │   PostgreSQL Engine   │
     │  (Port 27017 / Mongoose)│                     │  (Port 5432/5433 / RLS)│
     └───────────────────────┘                       └───────────────────────┘
```

1. **Active Live Traffic**: Phase 1 and Phase 2 endpoints continue serving requests through the validated Mongoose models without disruption.
2. **Relational Foundation**: All 7 core models (`Hospital`, `Department`, `Patient`, `Doctor`, `DoctorAvailability`, `Appointment`, `User`) and clinical domain entities are fully defined, indexed, and synchronized via Prisma ORM v6.19.3.
3. **Non-Blocking Resilience**: `PrismaService` connects asynchronously with non-blocking error handling, ensuring that if PostgreSQL is offline or restarting, the running server gracefully falls back to MongoDB.

---

## 3. Relational Schema Architecture

The Prisma schema is structured in `backend/prisma/schema.prisma` with comprehensive indexes, cascade semantics, and foreign-key constraints:

### 3.1 Core Multi-Tenant Entities

```
+----------------------------------------------------------------------------------------+
|                                        Hospital                                        |
| id (UUID PK) | code (Unique) | name | status | address | phone | email | createdAt...  |
+----------------------------------------------------------------------------------------+
       │                      │                      │                   │
       │ 1:N                  │ 1:N                  │ 1:N               │ 1:N
       ▼                      ▼                      ▼                   ▼
+----------------+     +---------------+      +-------------+     +-------------------+
|   Department   |     |    Patient    |      |    Doctor   |     |       User        |
| id (UUID PK)   |     | id (UUID PK)  |      | id (UUID PK)|     | id (UUID PK)      |
| hospitalId(FK) |     | hospitalId(FK)|      | hospitalId  |     | email (Unique)    |
| code           |     | customId(Uniq)|      | customId    |     | role (UserRole)   |
| name           |     | firstName     |      | departmentId|     | status(UserStatus)|
| status         |     | lastName      |      | name        |     | hospitalId (FK)   |
+----------------+     | phone         |      | fee         |     +-------------------+
       ▲               +---------------+      +-------------+               ▲
       │                      ▲                      ▲                      │
       │                      │ 1:N                  │ 1:N                  │
       │                      └──────────┬───────────┘                      │
       │                                 │                                  │
       │ 0..1:N                          ▼                                  │
       │                       +--------------------+                       │
       └───────────────────────┤    Appointment     │                       │
                               | id (UUID PK)       │                       │
                               | hospitalId (FK)    │                       │
                               | patientId (FK)     │                       │
                               | doctorId (FK)      │                       │
                               | departmentId (FK)  │                       │
                               | date, time, status │                       │
                               +--------------------+                       │
                                         ▲                                  │
                                         │ 1:1                              │
                               +--------------------+                       │
                               | DoctorAvailability │                       │
                               | id (UUID PK)       │                       │
                               | hospitalId (FK)    │                       │
                               | doctorId (Unique FK│                       │
                               | workingDays, slots │                       │
                               +--------------------+                       │
```

---

## 4. Multi-Tenant Isolation Strategy

Tenant isolation operates at three defensive layers:

### Layer 1: Schema-Level Composite Unique Constraints
- **Hospital Scope for Department Codes**: `@@unique([hospitalId, code])`
  - Prevents duplicate department codes (`CARDIO`, `EMERGENCY`) within the same hospital.
  - Allows distinct hospital tenants to independently declare the same code without collisions.
- **Cross-Tenant Indexes**:
  - `@@index([hospitalId, status])`
  - `@@index([hospitalId, doctorId, date])`
  - `@@index([hospitalId, patientId])`

### Layer 2: Application-Level Tenant Safety Validator (`TenantSafetyValidator`)
- Enforces strict relationship boundaries on appointment and clinical booking:
  - Validates that `appointment.hospitalId === patient.hospitalId`.
  - Validates that `appointment.hospitalId === doctor.hospitalId`.
  - Validates that `appointment.hospitalId === department.hospitalId`.
  - Blocks cross-facility doctor assignments (`validateDoctorDepartmentConsistency`).

### Layer 3: PostgreSQL Row-Level Security (RLS)
- Enabled on all multi-tenant tables:
  - `departments`, `patients`, `doctors`, `doctor_availabilities`, `appointments`, `users`.
- Configured with `FORCE ROW LEVEL SECURITY`.
- Controlled via session context functions:
  ```sql
  CREATE OR REPLACE FUNCTION current_app_hospital_id() RETURNS TEXT AS $$
  BEGIN
      RETURN NULLIF(current_setting('app.current_hospital_id', true), '');
  END;
  $$ LANGUAGE plpgsql STABLE;

  CREATE OR REPLACE FUNCTION current_app_user_role() RETURNS TEXT AS $$
  BEGIN
      RETURN NULLIF(current_setting('app.current_user_role', true), '');
  END;
  $$ LANGUAGE plpgsql STABLE;
  ```
- Policy enforcement:
  ```sql
  CREATE POLICY tenant_isolation_departments ON departments
      FOR ALL
      USING (
          current_app_user_role() = 'SUPER_ADMIN'
          OR "hospitalId" = current_app_hospital_id()
      );
  ```

---

## 5. Connection Pooling & Transaction-Scoped Context

To prevent session context pollution across pooled connections in multi-tenant environments:

1. **Transaction Scoping**: Session variables are scoped exclusively to a PostgreSQL transaction using `set_config('var_name', value, true)`. The third argument (`is_local = true`) guarantees that when the transaction commits or aborts, PostgreSQL automatically resets the parameter.
2. **`PrismaService.withTenantContext`**:
   ```typescript
   await prismaService.withTenantContext(
     { hospitalId: 'hosp-001', role: 'hospital_admin' },
     async (tx) => {
       // All queries executed on tx are filtered strictly by PostgreSQL RLS
       return tx.department.findMany();
     }
   );
   ```
3. **Privilege Dropping**: In development environments connecting as `postgres`, `withTenantContext` switches the transaction role to `app_user` (`SET LOCAL ROLE app_user;`) ensuring superuser bypass is disabled and RLS is strictly enforced.

---

## 6. Migration ETL & Validation Status

| Module | Prisma Model | MongoDB Source | Primary Key | Isolation Key |
|---|---|---|---|---|
| Hospitals | `Hospital` | `hospitals` | `id` (UUID) | Global / `id` |
| Departments | `Department` | `departments` | `id` (UUID) | `hospitalId` |
| Patients | `Patient` | `patients` | `id` (UUID) | `hospitalId` |
| Doctors | `Doctor` | `doctors` | `id` (UUID) | `hospitalId` |
| Availability | `DoctorAvailability` | `doctor_availabilities` | `id` (UUID) | `hospitalId` |
| Appointments | `Appointment` | `appointments` | `id` (UUID) | `hospitalId` |
| Users | `User` | `users` | `id` (UUID) | `hospitalId` |

---

## 7. Automated Test Suite Results

The Phase 3 automated database test suite (`backend/test-phase3-database-foundation.ts`) executes 20 dedicated verification checks against live PostgreSQL:

- **Test 1**: PostgreSQL connection / Prisma initialization — **PASS**
- **Test 2**: Prisma client initialization — **PASS**
- **Test 3**: Create hospital — **PASS**
- **Test 4**: Create department — **PASS**
- **Test 5**: Create patient — **PASS**
- **Test 6**: Create doctor — **PASS**
- **Test 7**: Create availability — **PASS**
- **Test 8**: Create appointment — **PASS**
- **Test 9**: Valid hospital relationship — **PASS**
- **Test 10**: Invalid cross-hospital patient relationship — **PASS**
- **Test 11**: Invalid cross-hospital doctor relationship — **PASS**
- **Test 12**: Invalid cross-hospital department relationship — **PASS**
- **Test 13**: Duplicate department code within same hospital — **PASS**
- **Test 14**: Same department code across different hospitals — **PASS**
- **Test 15**: User hospital isolation — **PASS**
- **Test 16**: RLS blocks cross-hospital access — **PASS**
- **Test 17**: Super Admin permitted global access — **PASS**
- **Test 18**: Hospital Admin restricted to own hospital — **PASS**
- **Test 19**: Transaction rollback — **PASS**
- **Test 20**: Database restart/reconnect — **PASS**

**Result: 20 passed, 0 failed (100% pass rate).**
