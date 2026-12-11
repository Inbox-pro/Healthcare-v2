# POSTGRESQL & PRISMA DATA MIGRATION PLAN
**Project:** Inbox Health — Clinical Operations & Enterprise Hospital Management System  
**Phase:** Phase 3 — PostgreSQL + Prisma + Multi-Tenant Database Foundation  
**Date:** October 7, 2026  
**Status:** MIGRATION SPECIFICATION & ETL PIPELINE  

---

## 1. Executive Summary

This document specifies the Extract, Transform, Load (ETL) pipeline for migrating active clinical data from **MongoDB (document model)** to **PostgreSQL (relational model via Prisma Client)**.

### Core Principles
1. **Zero Downtime:** Dual-mode architecture ensures application remains responsive during migration.
2. **Idempotence:** Every migration operation uses `upsert` or deterministic key matching so it can be re-run safely without duplication.
3. **No Destructive Operations:** MongoDB collections are preserved as-is.
4. **Relational Integrity:** Foreign keys are resolved in dependency order:  
   `Hospital` → `Department` → `Role/Permission` → `User` → `Doctor` → `DoctorAvailability` → `Patient` → `Appointment`.

---

## 2. Dependency Graph & Execution Order

```mermaid
graph TD
    H[1. Hospitals] --> D[2. Departments]
    H --> RP[3. Roles & Permissions]
    H --> U[4. Users]
    D --> DOC[5. Doctors]
    U --> DOC
    DOC --> DA[6. Doctor Availability]
    H --> P[7. Patients]
    U --> P
    H --> A[8. Appointments]
    P --> A
    DOC --> A
    D --> A
```

---

## 3. Detailed Entity Transformation Specifications

### 3.1 Hospitals
- **Source Collection:** `hospitals`
- **Destination Table:** `hospitals`
- **Natural Key:** `code` (e.g. `HOSP-001`)
- **Field Transformations:**
  - `_id` (ObjectId) → Preserved or mapped to UUID `id` (using deterministic lookup map).
  - `code` (string) → `code` (string, unique).
  - `name` (string) → `name` (string).
  - `tagline` (string) → `tagline` (string).
  - `phone`, `email`, `address`, `cityStateZip` → Direct mapping.
  - `taxRatePercent` (number) → `taxRatePercent` (Float).
  - `currencySymbol` (string) → `currencySymbol` (string, default `$`).
  - `status`, `isActive` → Direct mapping.
- **Null Handling:** `null` fields default to empty string or system defaults.
- **Duplicate Handling:** Unique on `code`. Existing records update matching code.

### 3.2 Departments
- **Source Collection:** `departments`
- **Destination Table:** `departments`
- **Natural Key:** `(hospitalId, code)`
- **Field Transformations:**
  - `_id` (ObjectId) → Stored in lookup map.
  - `hospitalId` (ObjectId) → `hospitalId` (UUID foreign key to `hospitals.id`).
  - `code` (string) → `code` (string).
  - `name` (string) → `name` (string).
  - `description` (string) → `description` (string, nullable).
  - `headDoctorId` (ObjectId) → Foreign key reference if doctor migrated.
- **Null Handling:** Omitted `code` derives from uppercase prefix of `name`.
- **Duplicate Handling:** Scoped unique constraint `@@unique([hospitalId, code])`.

### 3.3 Users & Authentication
- **Source Collection:** `users`
- **Destination Table:** `users`
- **Natural Key:** `email` (lowercase)
- **Field Transformations:**
  - `email` (string) → `email` (string, lowercase unique).
  - `passwordHash` (string) → `passwordHash` (preserved bcrypt hash without re-hashing).
  - `role` (enum) → `UserRole` enum (`super_admin`, `hospital_admin`, etc.).
  - `hospitalId` (ObjectId) → `hospitalId` (UUID foreign key or null for `super_admin`).
  - `patientCode`, `doctorCode` → `patientCode`, `doctorCode`.
  - `status`, `isActive`, `isLocked` → Direct boolean mapping.
- **Null Handling:** Unassigned `hospitalId` for `super_admin` is set to `null`.
- **Security:** Passwords are never transferred in plain text; existing bcrypt hashes remain functional.

### 3.4 Doctors & Staff
- **Source Collection:** `doctors`
- **Destination Table:** `doctors`
- **Natural Key:** `customId` (e.g. `DOC-001`)
- **Field Transformations:**
  - `customId` (string) → `customId` (unique).
  - `hospitalId` (ObjectId) → `hospitalId` (foreign key).
  - `departmentId` (ObjectId) → `departmentId` (foreign key to `departments.id`).
  - `consultationFee` (number) → `consultationFee` (Float).
  - `experienceYears` (number) → `experienceYears` (Int).
  - `scheduleDays` (array) → `scheduleDays` (string[] array).
  - `isAvailable`, `isBlocked` → Direct boolean mapping.
- **Duplicate Handling:** Matched by `customId` or email.

### 3.5 Doctor Availability
- **Source Collection:** `doctor_availabilities`
- **Destination Table:** `doctor_availabilities`
- **Natural Key:** `doctorId` (one-to-one)
- **Field Transformations:**
  - `doctorId` (ObjectId) → `doctorId` (foreign key to `doctors.id`, unique).
  - `workingDays` (array of string) → `workingDays` (string[]).
  - `startTime`, `endTime` (HH:mm) → Direct string format (`09:00`, `17:00`).
  - `slotDurationMinutes` (number) → `slotDurationMinutes` (Int).
  - `breakStartTime`, `breakEndTime` → Nullable string.

### 3.6 Patients
- **Source Collection:** `patients`
- **Destination Table:** `patients`
- **Natural Key:** `customId` (e.g. `P001` or `PAT-101`)
- **Field Transformations:**
  - `customId` (string) → `customId` (unique).
  - `hospitalId` (ObjectId) → `hospitalId` (foreign key).
  - `firstName`, `lastName` → Direct string.
  - `dateOfBirth` (string YYYY-MM-DD) → Direct string.
  - `gender` → `Gender` enum (`Male`, `Female`, `Other`).
  - `bloodGroup` → `BloodGroup` enum (`A_POS`, `O_POS`, etc.).
  - `emergencyContact` (nested object) → Flattened relational fields:
    `emergencyContactName`, `emergencyContactRelation`, `emergencyContactPhone`.
- **Duplicate Handling:** Unique constraint on `customId`.

### 3.7 Appointments
- **Source Collection:** `appointments`
- **Destination Table:** `appointments`
- **Natural Key:** `customId` or `(doctorId, date, time)`
- **Field Transformations:**
  - `patientId` (ObjectId) → `patientId` (foreign key to `patients.id`).
  - `doctorId` (ObjectId) → `doctorId` (foreign key to `doctors.id`).
  - `departmentId` (ObjectId) → `departmentId` (foreign key to `departments.id`).
  - `hospitalId` (ObjectId) → `hospitalId` (foreign key to `hospitals.id`).
  - `date`, `time` → Direct string.
  - `status` → `AppointmentStatus` enum (`Scheduled`, `Confirmed`, `Completed`, etc.).
  - `type` → `AppointmentType` enum (`General`, `Follow_up`, `Emergency`, etc.).
  - `consultationFee` (number) → `consultationFee` (Float).
- **Validation Rule:** Service validates `appointment.hospitalId == patient.hospitalId == doctor.hospitalId`.

---

## 4. Rollback & Data Integrity Strategy

| Scenario | Rollback Action |
| :--- | :--- |
| **Failed Migration Step** | Migration script runs inside an interactive or step-level try/catch block. If an entity fails, preceding completed entities remain intact. |
| **Data Inconsistency** | Source of truth during Phase 3 remains MongoDB. PostgreSQL tables can be truncated and re-synchronized safely without affecting active users. |
| **Database Failure** | `PrismaService` features automatic fallback to dual-mode operation, keeping MongoDB services running with 100% availability. |
