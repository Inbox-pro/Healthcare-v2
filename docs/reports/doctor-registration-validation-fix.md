# DOCTOR REGISTRATION VALIDATION ERROR RESOLUTION AUDIT REPORT

**Project:** Inbox Health — Healthcare Management System (HMS)  
**Module:** Clinical Management — Doctor Registration & Identity Management  
**Scope:** `backend/src/doctors/dto/`, `backend/src/doctors/doctors.service.ts`, `frontend/src/services/doctorsApi.ts`, `frontend/src/context/HMSContext.tsx`, `backend/test-doctor-department.ts`  
**Execution Date:** 2026-10-21  
**Status:** ✅ RESOLVED & VERIFIED  

---

## 1. Executive Summary

During doctor registration in `frontend/src/components/modules/DoctorsModule.tsx`, clicking **Save Doctor** resulted in a runtime HTTP 400 Bad Request error from the NestJS backend:

```text
property rating should not exist
property totalConsultations should not exist
property isBlocked should not exist
property blockReason should not exist
```

An architectural audit of the backend revealed that:
1. The global validation pipe in `backend/src/main.ts` is configured with:
   ```typescript
   new ValidationPipe({
     whitelist: true,
     forbidNonWhitelisted: true,
     transform: true,
   })
   ```
2. The four rejected properties (`rating`, `totalConsultations`, `isBlocked`, `blockReason`) are **not** transient UI noise or arbitrary client fields. They are **first-class domain attributes** explicitly declared in both the MongoDB schema (`backend/src/database/schemas/doctor.schema.ts`) and the PostgreSQL schema (`backend/prisma/schema.prisma`).
3. However, `CreateDoctorDto` lacked class-validator decorators for these four fields. Because `forbidNonWhitelisted: true` was enabled, the presence of these fields caused NestJS to reject the registration request.
4. Furthermore, `UpdateDoctorDto` contained `@IsBoolean() isBlocked` and `@IsString() blockReason`, but omitted `rating` and `totalConsultations`.
5. In `DoctorsService`, `createDoctor` and `updateDoctor` did not map or persist these fields into the dual-database models, leaving them at schema default values or unpopulated.

### Remediation Highlights:
- **Strict Validation Preserved:** `whitelist: true` and `forbidNonWhitelisted: true` remain active and untouched in `backend/src/main.ts`. Security against parameter injection is completely preserved.
- **DTO Alignment:** Added `@IsOptional()`, `@IsNumber()`, `@Min(0)`, `@Max(5)` for `rating`, `@IsNumber()`, `@Min(0)` for `totalConsultations`, `@IsBoolean()` for `isBlocked`, and `@IsString()` for `blockReason` to `CreateDoctorDto`. Added matching decorators to `UpdateDoctorDto`.
- **Dual-Database Persistence:** Updated `DoctorsService.createDoctor` and `DoctorsService.updateDoctor` to persist all four fields to MongoDB Mongoose documents and mirror them directly to PostgreSQL `prisma.doctor.upsert` and `prisma.doctor.updateMany`.
- **Frontend Types & Sanitization:** Updated `CreateDoctorPayload` in `frontend/src/services/doctorsApi.ts` and enhanced numeric/boolean sanitization in `frontend/src/context/HMSContext.tsx`.
- **Comprehensive Verification:** Expanded `backend/test-doctor-department.ts` with `forbidNonWhitelisted: true` to assert strict rejection of unauthorized fields, validation of rating constraints, successful creation/updating, and dual-database parity. 15/15 tests passed.
- **Zero Regression:** Ran Phase 4 Pharmacy integration suite (20/20 passed), Phase 5 Laboratory integration suite (24/24 passed), and verified clean compilation on both backend and frontend builds.

---

## 2. Complete Data Contract Audit

### 2.1 Database Schemas

| Field | MongoDB Type (`doctor.schema.ts`) | PostgreSQL Type (`prisma.doctor`) | Purpose |
|---|---|---|---|
| `rating` | `Number` (default `5.0`) | `Float` (default `4.8`) | Clinical practitioner satisfaction rating (0.0 to 5.0) |
| `totalConsultations` | `Number` (default `0`) | `Int` (default `0`) | Running counter of completed clinical appointments |
| `isBlocked` | `Boolean` (default `false`) | `Boolean` (default `false`) | Administrative block flag preventing new appointments |
| `blockReason` | `String` (default `''`) | `String?` (nullable) | Clinical or administrative justification for blocking |

### 2.2 DTO Status Before vs After

| DTO | Field | Before State | Remediation |
|---|---|---|---|
| `CreateDoctorDto` | `rating` | Missing | `@IsOptional() @IsNumber() @Min(0) @Max(5)` |
| `CreateDoctorDto` | `totalConsultations` | Missing | `@IsOptional() @IsNumber() @Min(0)` |
| `CreateDoctorDto` | `isBlocked` | Missing | `@IsOptional() @IsBoolean()` |
| `CreateDoctorDto` | `blockReason` | Missing | `@IsOptional() @IsString()` |
| `UpdateDoctorDto` | `rating` | Missing | `@IsOptional() @IsNumber() @Min(0) @Max(5)` |
| `UpdateDoctorDto` | `totalConsultations` | Missing | `@IsOptional() @IsNumber() @Min(0)` |
| `UpdateDoctorDto` | `isBlocked` | Present | Preserved |
| `UpdateDoctorDto` | `blockReason` | Present | Preserved |

---

## 3. Implementation Details

### 3.1 DTO Decorators (`backend/src/doctors/dto/create-doctor.dto.ts` & `update-doctor.dto.ts`)

```typescript
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(5, { message: 'Rating must not exceed 5.0' })
  rating?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  totalConsultations?: number;

  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @IsOptional()
  @IsString()
  blockReason?: string;
```

### 3.2 Dual-Database Persistence (`backend/src/doctors/doctors.service.ts`)

In `createDoctor`:
```typescript
    const newDoctor = new this.doctorModel({
      ...
      rating: dto.rating !== undefined ? dto.rating : 5.0,
      totalConsultations: dto.totalConsultations !== undefined ? dto.totalConsultations : 0,
      isBlocked: dto.isBlocked === true,
      blockReason: dto.blockReason ? dto.blockReason.trim() : '',
    });

    const savedDoctor = await newDoctor.save();

    if (this.prisma && this.prisma.isAvailable) {
      await this.prisma.doctor.upsert({
        where: { id: savedDoctor._id.toString() },
        update: {
          ...
          isBlocked: savedDoctor.isBlocked === true,
          blockReason: savedDoctor.blockReason || null,
          rating: savedDoctor.rating !== undefined ? savedDoctor.rating : 4.8,
          totalConsultations: savedDoctor.totalConsultations !== undefined ? savedDoctor.totalConsultations : 0,
        },
        create: {
          ...
          isBlocked: savedDoctor.isBlocked === true,
          blockReason: savedDoctor.blockReason || null,
          rating: savedDoctor.rating !== undefined ? savedDoctor.rating : 4.8,
          totalConsultations: savedDoctor.totalConsultations !== undefined ? savedDoctor.totalConsultations : 0,
        },
      });
    }
```

In `updateDoctor`:
```typescript
    if (dto.isBlocked !== undefined) doctor.isBlocked = dto.isBlocked;
    if (dto.blockReason !== undefined) doctor.blockReason = dto.blockReason.trim();
    if (dto.rating !== undefined) doctor.rating = dto.rating;
    if (dto.totalConsultations !== undefined) doctor.totalConsultations = dto.totalConsultations;

    const updated = await doctor.save();

    if (this.prisma && this.prisma.isAvailable) {
      await this.prisma.doctor.updateMany({
        where: {
          OR: [{ id: updated._id.toString() }, { customId: updated.customId }],
        },
        data: {
          ...
          isBlocked: updated.isBlocked,
          blockReason: updated.blockReason || null,
          rating: updated.rating,
          totalConsultations: updated.totalConsultations,
        },
      });
    }
```

### 3.3 Frontend Contracts & Sanitization

In `frontend/src/services/doctorsApi.ts`:
```typescript
export interface CreateDoctorPayload {
  ...
  rating?: number;
  totalConsultations?: number;
  isBlocked?: boolean;
  blockReason?: string;
}

export type UpdateDoctorPayload = Partial<
  Omit<CreateDoctorPayload, 'customId' | 'hospitalId' | 'userId'>
>;
```

In `frontend/src/context/HMSContext.tsx`:
```typescript
      departmentId: docData.departmentId ? docData.departmentId : undefined,
      rating: docData.rating !== undefined && !isNaN(Number(docData.rating)) ? Number(docData.rating) : 4.8,
      totalConsultations: docData.totalConsultations !== undefined && !isNaN(Number(docData.totalConsultations)) ? Number(docData.totalConsultations) : 0,
      isBlocked: Boolean(docData.isBlocked),
      blockReason: docData.blockReason ? String(docData.blockReason).trim() : '',
```

---

## 4. Verification and Test Results

### 4.1 Doctor Department & Validation Test Suite (`npm run test:doctor-department`)
Configured strictly with `forbidNonWhitelisted: true`:

| Test # | Test Description | Expected | Actual | Status |
|---|---|---|---|---|
| 01 | GET /departments returns real seeded clinical departments (>= 9 items) | 200 | 200 | ✅ PASS |
| 02 | POST /doctors without required department is rejected with 400 Bad Request | 400 | 400 | ✅ PASS |
| 03 | POST /doctors with non-existent departmentId returns 404 Not Found | 404 | 404 | ✅ PASS |
| 04 | POST /doctors with foreign hospital department returns 403 Forbidden | 403 | 403 | ✅ PASS |
| 12 | POST /doctors rejects non-whitelisted properties (`forbidNonWhitelisted: true`) | 400 (`should not exist`) | 400 | ✅ PASS |
| 13 | POST /doctors rejects out-of-range rating (> 5.0) with 400 Bad Request | 400 (`Rating must not exceed 5.0`) | 400 | ✅ PASS |
| 05 | POST /doctors with rating, totalConsultations, isBlocked, blockReason creates doctor | 201 | 201 | ✅ PASS |
| 06 | Doctor record in MongoDB retains department, rating, totalConsultations, isBlocked | General Medicine / 4.9 / 12 / false | General Medicine / 4.9 / 12 / false | ✅ PASS |
| 07 | Doctor mirrored to PostgreSQL with department, rating, totalConsultations, isBlocked | General Medicine / 4.9 / 12 / false | General Medicine / 4.9 / 12 / false | ✅ PASS |
| 08 | GET /doctors?department=General+Medicine correctly returns the created doctor | true | true | ✅ PASS |
| 14 | PATCH /doctors/:id rejects non-whitelisted property (`forbidNonWhitelisted: true`) | 400 (`should not exist`) | 400 | ✅ PASS |
| 09 | PATCH /doctors/:id updates department, rating, consultations, isBlocked, blockReason | 200 | 200 | ✅ PASS |
| 10 | PostgreSQL prisma.doctor mirrors department, rating, consultations, isBlocked, blockReason | Cardiology / 4.95 / 15 / true / Admin Review | Cardiology / 4.95 / 15 / true / Admin Review | ✅ PASS |
| 15 | MongoDB doctor document mirrors updated department, rating, consultations, isBlocked | Cardiology / 4.95 / 15 / true / Admin Review | Cardiology / 4.95 / 15 / true / Admin Review | ✅ PASS |
| 11 | DELETE /doctors/:id deactivates test doctor cleanly | 200 | 200 | ✅ PASS |

**Result:** 15/15 Passed (100%), 0 Failed.

### 4.2 Phase 4 Pharmacy Regression Suite (`npm run test:phase4`)
- Tests executed: 20
- Passed: 20
- Failed: 0
- Status: ✅ 100% PASS

### 4.3 Phase 5 Laboratory Regression Suite (`npm run test:phase5`)
- Tests executed: 24
- Passed: 24
- Failed: 0
- Status: ✅ 100% PASS

### 4.4 Production Compilation
- **Backend Build (`npm run build` in `backend`):** Exit code 0 (Clean TypeScript compilation).
- **Frontend Build (`npm run build` in `frontend`):** Exit code 0 (2345 modules transformed in 1.30s).

---

## 5. Security & Isolation Invariance

1. **Whitelisting Security Invariance:** Global NestJS validation rules (`whitelist: true, forbidNonWhitelisted: true, transform: true`) remain fully operational across all endpoints. No unknown or malicious property can be injected.
2. **Hospital Multi-Tenant Boundary:** Doctor creation and updating rigorously validate hospital ownership (`currentUser.hospitalId`), department cross-hospital isolation (`ForbiddenException: Department belongs to a different hospital facility`), and role authorizations.
3. **Dual-Database Integrity:** MongoDB ObjectIds and PostgreSQL UUIDs remain synchronized across all doctor create, read, update, filter, and archive operations.

