# Phase 20: Database Backup & Disaster Recovery Architecture Audit

**Target System**: Healthcare Management System (HMS)  
**Execution Phase**: Phase 20 — Database Backup Audit & Recovery Architecture  
**Date**: October 13, 2026  
**Auditor**: Senior Database Administrator & Production Site Reliability Engineer (SRE)  
**Scope**: Identification of databases, evaluation of data authority, audit of existing backup mechanisms, retention policies, and architectural recovery gaps.

---

## 1. Executive Summary

Healthcare management applications handle Protected Health Information (PHI) and critical financial transactions subject to strict regulatory compliance standards (such as HIPAA, GDPR, and ISO 27001). Under these standards, database backups are not optional maintenance tasks—they are legally mandated safeguards requiring verifiable recovery point objectives (RPO), recovery time objectives (RTO), encrypted off-site archiving, and regular restore validation.

This audit evaluated the live database configuration across both persistence tiers of the Healthcare Management System:
1. **PostgreSQL 18.6** (Primary Relational Database)
2. **MongoDB 8.3.3** (Dual-Database Session & Synchronization Tier)

### Critical Findings
- **Zero Existing Backup Automation**: Prior to this audit, no scheduled backup cron jobs, automated backup scripts, or infrastructure-as-code snapshot definitions existed in the repository.
- **Undefined Retention & Recovery Policies**: No formal Recovery Point Objective (RPO), Recovery Time Objective (RTO), or disaster recovery runbooks were documented.
- **Clear Data Authority Division**: PostgreSQL is the **sole authoritative primary datastore** for all clinical, administrative, multi-tenant, and financial operations (52 tables). MongoDB serves exclusively as the authoritative datastore for active refresh sessions (`auth_sessions`), while holding mirrored/compatibility records for legacy collections.

---

## 2. Database Inventory & Live System Configuration

| Property | PostgreSQL Primary | MongoDB Auxiliary Tier |
| :--- | :--- | :--- |
| **Engine & Version** | PostgreSQL 18.6 (x86_64-windows, MSVC 64-bit) | MongoDB Server 8.3.3 |
| **Active Database Name** | `inbox_health_hms` | `inbox_health_hms` |
| **Test Database Name** | `inbox_health_hms_test` | `inbox_health_hms_test` |
| **Shadow Database Name** | `inbox_health_hms_shadow` (Prisma migration diffing) | N/A |
| **Database Size** | ~14.0 MB | ~5.8 MB (5,931,008 bytes on disk) |
| **Schema / Collection Count** | 52 Tables in `public` schema | 38 Collections |
| **Active Row / Doc Count** | Users: 347, Patients: 193, Doctors: 63, Hospitals: 27 | Auth Sessions: 683, Users: 462, Audit Logs: 219, Patients: 73 |
| **Primary Driver / ORM** | Prisma Client 6.19.3 | Mongoose 8.9.5 |
| **Installed Extensions** | `plpgsql` (version 1.0) | N/A |
| **Connection Configuration** | `DATABASE_URL` (Port 5432, loopback in dev) | `MONGODB_URI` (Port 27017, loopback in dev) |

---

## 3. Data Authority & Dual-Database Synchronization Architecture

Understanding which database holds authoritative state is essential for designing disaster recovery procedures and resolving potential restore inconsistencies.

```
+---------------------------------------------------------------------------------------+
|                                    APPLICATION TIER                                   |
+---------------------------------------------------------------------------------------+
                     |                                           |
     (Primary Read / Write Transaction)           (Async Mirror / Session Store)
                     v                                           v
+-----------------------------------------+   +-----------------------------------------+
|          POSTGRESQL 18 (PRIMARY)        |   |           MONGODB 8.3 (AUXILIARY)       |
|-----------------------------------------|   |-----------------------------------------|
|  AUTHORITATIVE FOR ALL DOMAIN DATA:     |   |  AUTHORITATIVE FOR:                     |
|  - Hospitals & Tenants (27)             |   |  - auth_sessions (683 active tokens)    |
|  - Users & Passwords (347)              |   |                                         |
|  - Patients & Medical Records (193)     |   |  COMPATIBILITY / ASYNC MIRROR ONLY:     |
|  - Doctors, Slots & Availability (63)   |   |  - users (462 mirrored accounts)        |
|  - Appointments & Clinical OPD (100%)   |   |  - audit_logs (219 mirrored events)     |
|  - Billing, Invoices & Payments (100%)  |   |  - patients (73 legacy records)         |
|  - Pharmacy, Inventory & Expiry (100%)  |   |  - doctors (24 legacy records)          |
|  - Laboratory & Pathology Orders (100%) |   |  - hospitals (18 legacy records)        |
|  - IPD, Beds & Emergency Cases (100%)   |   |                                         |
|  - Blood Bank & Surgery/OT (100%)       |   |  EMPTY COLLECTIONS (0 RECORDS):         |
|  - RBAC & Audit Trails (100%)           |   |  - invoices, payments, medicines, beds, |
|                                         |   |    ipd, lab_orders, ot_records, etc.    |
+-----------------------------------------+   +-----------------------------------------+
```

### Key Architectural Findings:
1. **Zero Clinical Data Loss on MongoDB Outage**: Because all 29 clinical and financial modules (billing, pharmacy, lab, IPD, OPD, emergency, OT, beds, radiology, blood bank) store 100% of their records in PostgreSQL, a catastrophic loss of MongoDB would cause zero loss of medical or financial data.
2. **Session Invalidation on MongoDB Outage**: If MongoDB were wiped without a backup, the only user impact is that active JWT refresh tokens stored in `auth_sessions` would be lost. Active users would receive HTTP 401 on next token renewal and would simply re-authenticate with their credentials (which are stored securely in PostgreSQL).
3. **Dual-Write Lag Risk**: The application asynchronously mirrors certain operations (such as newly registered users and audit logs) to MongoDB via Mongoose background writes. If a disaster recovery event requires restoring from backups, restoring PostgreSQL and MongoDB from different timestamps could cause temporary session or mirror divergence.

---

## 4. Current State Deficiencies & Disaster Recovery Gaps

Prior to Phase 20, the following critical gaps existed:

| Gap Area | Risk Level | Description |
| :--- | :---: | :--- |
| **No Scheduled Backups** | **CRITICAL** | Neither `pg_dump` nor MongoDB snapshot jobs were scheduled. Hardware failure or database corruption would result in total data loss. |
| **Missing Off-Site Storage** | **CRITICAL** | No automated mechanism existed to ship backups to an isolated, immutable off-site cloud storage tier (e.g., AWS S3 Glacier with Object Lock). |
| **Undefined RPO & RTO** | **HIGH** | No business recovery objectives were established to guide recovery procedures. |
| **Lack of Automated Failure Alerting** | **HIGH** | If a future backup job failed due to disk space exhaustion or permission errors, administrators would not be notified. |
| **Missing WAL Archiving** | **HIGH** | PostgreSQL did not have Write-Ahead Logging (WAL) archiving configured for Continuous Point-In-Time Recovery (PITR). |
| **Missing Backup Encryption** | **HIGH** | Backups containing PHI must be encrypted at rest with AES-256 before transfer to comply with HIPAA § 164.312(a)(2)(iv). |

---

## 5. Recommended Enterprise Backup Strategy & Recovery Objectives

### 5.1 Recovery Objectives

```text
+-------------------------------------------------------------------------------+
| RECOVERY POINT OBJECTIVE (RPO) : <= 15 minutes (via Continuous WAL Archiving) |
| RECOVERY TIME OBJECTIVE  (RTO) : <= 60 minutes (Complete restore to clean VM) |
+-------------------------------------------------------------------------------+
```

### 5.2 Backup Frequency & Retention Schedule

| Backup Type | Database | Frequency | Destination | Retention Period |
| :--- | :--- | :--- | :--- | :--- |
| **Continuous WAL** | PostgreSQL | Every 15 min (or on archive timeout) | Encrypted Cloud Storage (`s3://.../wal/`) | 14 days (Continuous PITR window) |
| **Full Daily Dump** | PostgreSQL | Every 24 hours (01:00 UTC) | Encrypted Cloud Storage (`s3://.../daily/`) | 30 days |
| **Weekly Snapshot** | PostgreSQL | Every Sunday (02:00 UTC) | Immutable Cold Storage (`s3://.../weekly/`) | 90 days |
| **Monthly Archive** | PostgreSQL | 1st of each month | Compliance Vault (Object Lock enabled) | 7 years (HIPAA Requirement) |
| **Daily Session Dump**| MongoDB | Every 24 hours (02:30 UTC) | Encrypted Cloud Storage (`s3://.../mongo/`) | 7 days |

---

## 6. Required Production Infrastructure Tasks

Before production deployment, the cloud infrastructure team must execute the following setup tasks:
1. **Dedicated Backup Service Account**: Create a restricted PostgreSQL role with read-only select permissions across all tables (preventing backup scripts from using the `postgres` superuser).
2. **Cloud Object Storage Provisioning**: Provision an encrypted S3 bucket (or GCP Cloud Storage bucket) with:
   - Server-Side Encryption (KMS with customer-managed keys)
   - Object Lock / WORM (Write Once, Read Many) compliance mode to prevent ransomware tampering
   - Lifecycle rules transitioning daily backups to cold archive tiers
3. **Automated Cron / Task Scheduler**: Deploy a containerized backup sidecar or systemd timer executing scheduled dumps.
4. **Monitoring & Dead-Man's Snitch**: Connect backup completion webhooks to an alert monitor (PagerDuty, Opsgenie, or Healthchecks.io). If a backup job does not report success within 26 hours, trigger an emergency alert to the on-call SRE.

