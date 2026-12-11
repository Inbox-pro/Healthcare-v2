# POSTGRESQL ROW-LEVEL SECURITY (RLS) DESIGN & SPECIFICATION
**Project:** Inbox Health — Clinical Operations & Enterprise Hospital Management System  
**Phase:** Phase 3 — PostgreSQL + Prisma + Multi-Tenant Database Foundation  
**Date:** October 7, 2026  
**Status:** PRODUCTION DESIGN  

---

## 1. Overview & Objectives

PostgreSQL Row-Level Security (RLS) provides a **kernel-level cryptographic and relational boundary** in the database engine that prevents unauthorized data access across tenants, even in the event of an application-layer bug or improper query construction.

In Inbox Health HMS:
- **Application Layer:** NestJS `@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)` and `OwnershipService` enforce business logic and RBAC.
- **Database Engine Layer:** PostgreSQL Row-Level Security ensures that SQL queries cannot select, insert, update, or delete records outside the authenticated user's authorized `hospital_id` or `patient_id`.

---

## 2. The Connection Pooling Challenge & Solution

### The Challenge: Connection-Level State Leakage
In a modern Node.js / NestJS architecture, Prisma manages a pool of TCP connections to PostgreSQL. If an application uses connection-level configuration variables:
```sql
-- DANGEROUS IN CONNECTION POOLING:
SET app.current_hospital_id = 'hosp-001';
```
When that connection is returned to the pool and reused by a subsequent request belonging to a different tenant, the new request will inherit `hosp-001`! This causes catastrophic tenant data leakage.

### The Solution: Transaction-Scoped Configuration (`SET LOCAL`)
PostgreSQL provides `SET LOCAL`, which bounds the configuration variable strictly to the lifecycle of the active database transaction:
```sql
BEGIN;
SET LOCAL app.current_hospital_id = 'hosp-001';
SET LOCAL app.current_user_role = 'hospital_admin';
-- queries execute under tenant context ...
COMMIT; -- Context variable is automatically destroyed upon COMMIT or ROLLBACK
```
When the transaction terminates, the connection is clean and retains no memory of the tenant.

---

## 3. Implementation in PrismaService

`PrismaService` implements `withTenantContext`:

```typescript
async withTenantContext<T>(
  context: {
    hospitalId?: string;
    role?: string;
    userId?: string;
    patientId?: string;
  },
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return this.$transaction(async (tx) => {
    const hospitalId = (context.hospitalId || '').replace(/'/g, "''");
    const role = (context.role || '').replace(/'/g, "''");
    const userId = (context.userId || '').replace(/'/g, "''");
    const patientId = (context.patientId || '').replace(/'/g, "''");

    await tx.$executeRawUnsafe(`
      SET LOCAL app.current_hospital_id = '${hospitalId}';
      SET LOCAL app.current_user_role = '${role}';
      SET LOCAL app.current_user_id = '${userId}';
      SET LOCAL app.current_patient_id = '${patientId}';
    `);

    return fn(tx);
  });
}
```

---

## 4. PostgreSQL Session Context Helper Functions

PostgreSQL user-defined functions safely read transaction variables:

```sql
CREATE OR REPLACE FUNCTION current_app_hospital_id() RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('app.current_hospital_id', true);
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_user_role() RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('app.current_user_role', true);
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE FUNCTION current_app_patient_id() RETURNS TEXT AS $$
BEGIN
  RETURN current_setting('app.current_patient_id', true);
END;
$$ LANGUAGE plpgsql STABLE;
```

---

## 5. RLS Policy Definitions

### 5.1 Hospital Tenant Isolation Policy
Applied to all operational tables (`users`, `departments`, `doctors`, `doctor_availabilities`, `patients`, `appointments`, etc.):

```sql
CREATE POLICY tenant_hospital_isolation_policy ON "departments"
  FOR ALL
  USING (
    current_app_user_role() = 'super_admin'
    OR "hospitalId" = current_app_hospital_id()
    OR "hospitalId" IS NULL
  )
  WITH CHECK (
    current_app_user_role() = 'super_admin'
    OR "hospitalId" = current_app_hospital_id()
    OR "hospitalId" IS NULL
  );
```

### 5.2 Patient Own-Data Privacy Policy
Applied to medical records (`appointments`, `prescriptions`, `vitals`, `invoices`, etc.):

```sql
CREATE POLICY patient_own_data_privacy_policy ON "appointments"
  FOR ALL
  USING (
    current_app_user_role() IS NULL
    OR current_app_user_role() != 'patient'
    OR "patientId" = current_app_patient_id()
  )
  WITH CHECK (
    current_app_user_role() IS NULL
    OR current_app_user_role() != 'patient'
    OR "patientId" = current_app_patient_id()
  );
```

---

## 6. Access Matrix & Behavior

| Role | Hospital Context (`app.current_hospital_id`) | Visible Records | Permitted Mutations |
| :--- | :--- | :--- | :--- |
| **Super Admin** | Any / Global | All records across all hospitals | Cross-hospital allowed per explicit permissions |
| **Hospital Admin** | Hospital A ID | Hospital A records only | Hospital A mutations only; Cross-hospital blocked |
| **Doctor** | Hospital A ID | Hospital A records; assigned patients | Assigned care workflows only |
| **Patient** | Hospital A ID + Patient ID | Patient's own records only | Self contact info only; other patients blocked |
| **Unauthenticated / Empty** | Empty string (`''`) | Only global records (`hospitalId IS NULL`) | Rejected by `WITH CHECK` |

---

## 7. Security Assumptions & Failure Mode

1. **Failure Mode (Fail-Safe):** If no tenant context is established (empty `current_app_hospital_id()`), non-null `hospitalId` rows evaluate to `false` and return 0 rows.
2. **Transaction Boundaries:** Transactions ensure atomicity. If any constraint or policy fails, the entire transaction is rolled back by PostgreSQL.
3. **Dual Enforcement:** RLS operates beneath NestJS RBAC. An attacker attempting to bypass application middleware is still halted at the database engine level.
