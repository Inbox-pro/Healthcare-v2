# DOCTOR DEPARTMENT SELECTION AUDIT & RESOLUTION REPORT

**Project:** Inbox Health — Healthcare Management System (HMS)  
**Module:** Clinical Management — Doctors Roster & Department Association  
**Scope:** `frontend/src/components/modules/DoctorsModule.tsx`, `frontend/src/components/modules/EditDoctorPage.tsx`, `backend/src/doctors/`, `backend/src/departments/`  
**Execution Date:** 2026-10-19  
**Status:** ✅ RESOLVED & VERIFIED  

---

## 1. Executive Summary

A critical defect was identified in the doctor management workflow: when creating or editing a doctor in `frontend/src/components/modules/DoctorsModule.tsx`, the department field consistently defaulted to `'Cardiology'` rather than loading active clinical departments dynamically or allowing an unselected initial state. If the department roster was empty or not preloaded, the dropdown rendered with no options, trapping forms in arbitrary default states.

Upon deep architectural audit of the hybrid dual-database backend (MongoDB Mongoose + PostgreSQL Prisma with Row-Level Security), a underlying sync disparity was discovered: PostgreSQL contained 9 active seeded clinical departments, while MongoDB's `departments` collection was unpopulated. Furthermore, backend DTOs strictly constrained `departmentId` to 24-character hex MongoDB ObjectIds (`@IsMongoId()`), causing immediate validation rejections when relational PostgreSQL UUIDs were submitted.

This remediation addresses both frontend interaction requirements and backend data synchronization:
1. **Frontend Dropdown Modernization:** Eliminated all hardcoded `'Cardiology'` fallbacks across `DoctorsModule.tsx` and `EditDoctorPage.tsx`. Implemented standard HTML `<select>` elements with explicit disabled placeholder `<option value="" disabled>Select Department</option>`, client-side validation, error banners for empty rosters, disabled submit buttons when departments are unselected, and bidirectional `department` name + `departmentId` synchronization.
2. **Dual-Database Synchronization:** Upgraded `backend/src/departments/departments.service.ts` to automatically synchronize PostgreSQL clinical departments into MongoDB with zero manual migration. Added multi-database lookup fallback and mirror dual-writes for create/update/archive operations.
3. **DTO Flexibility:** Updated `CreateDoctorDto` and `UpdateDoctorDto` from `@IsMongoId()` to `@IsString()` to seamlessly accept both MongoDB ObjectIds and PostgreSQL UUIDs without 400 Bad Request rejections.
4. **Relational Persistence in `DoctorsService`:** Enhanced `DoctorsService.createDoctor` and `DoctorsService.updateDoctor` to resolve department identifiers across MongoDB and PostgreSQL, populating the relational foreign key `departmentId` in `prisma.doctor`.
5. **Zero Data Disruption:** Preserved all 530 existing user accounts and relational tables in PostgreSQL (`inbox_health_hms`) with zero destructive schema migrations.

---

## 2. Root Cause Analysis

### 2.1 Backend Dual-Database Disparity
- PostgreSQL contained 9 seeded clinical departments:
  1. `Cardiology` (`c84ee50b-2f22-4199-9292-857b03403272`)
  2. `Emergency & Trauma` (`810c9be1-68b5-43ae-8651-7040b75f61a3`)
  3. `General Medicine` (`93f2bea7-70cf-46ff-9410-2ec1d5372f40`)
  4. `Orthopedics` (`c0c6ad58-510e-46eb-b43e-e99312c3050b`)
  5. `Pediatrics` (`8018fec2-98df-4b4a-9000-150e7065451e`)
  6. `Neurology` (`ce40da2c-7785-4ea6-a1e0-310459528c88`)
  7. `Radiology / PACS` (`a5152de3-04a4-447f-89d8-2c08e273bafb`)
  8. `Pathology & Lab` (`9a3d1a13-91c8-4810-b1b7-6d01fda6f4a8`)
  9. `Central Pharmacy` (`5293b7a8-fdfc-4ef1-8470-d73bfed90356`)
- In MongoDB, the `departments` collection was unpopulated (0 documents).
- The `DepartmentsService.listDepartments` query solely queried `this.departmentModel`, returning `[]`.

### 2.2 Frontend Hardcoded Fallback
- In `DoctorsModule.tsx`:
  - `initialAddFormState` initialized with `department: departments[0]?.name || 'Cardiology'`.
  - When `departments` was empty, the state defaulted to the literal string `'Cardiology'`.
  - The `<select>` element rendered no options when `departments.length === 0`, causing the UI to show an empty box with internal state stuck on `'Cardiology'`.
  - No empty placeholder option existed (`<option value="" disabled>Select Department</option>`).
  - No client-side validation checked whether the user had consciously chosen a department.
- In `EditDoctorPage.tsx`:
  - Line 68 similarly defaulted `department: activeDoctor?.department || 'Cardiology'`.

### 2.3 Relational Key Linkage Omission
- While `prisma.doctor` contained a relational column `departmentId` foreign-keyed to `Department.id`, `DoctorsService` upserts previously omitted `departmentId: pgDeptId`, leaving the relational connection `null`.
- DTO validation strictly enforced `@IsMongoId()`, rejecting standard UUID identifiers from PostgreSQL.

---

## 3. Remediation Details

### 3.1 Backend: `backend/src/departments/departments.service.ts`
- Injected `@Optional() private readonly prisma?: PrismaService`.
- Added `ensureDepartmentsSynced()`:
  - Scans PostgreSQL `prisma.department`.
  - Upserts each clinical department into MongoDB `departmentModel` with code, name, description, location, phone, and hospital tenancy.
- Enhanced `listDepartments()`:
  - Automatically triggers synchronization on first read if MongoDB collection is empty.
  - Enforces tenant isolation for non-super-admins (`hospitalId` filtering).
  - Normalizes department models into uniform records containing `id`, `_id`, `name`, `code`, and metadata.
  - Provides direct PostgreSQL fallback if MongoDB is unreachable.
- Enhanced `getDepartmentById()`, `createDepartment()`, `updateDepartment()`, `deleteDepartment()`:
  - Dual-writes to both MongoDB and PostgreSQL `prisma.department`.

### 3.2 Backend: DTO Modernization
- **`backend/src/doctors/dto/create-doctor.dto.ts`:**
  - Replaced `@IsMongoId({ message: 'departmentId must be a valid MongoDB ObjectId' })` with:
    `@IsString({ message: 'departmentId must be a valid identifier string' })`
- **`backend/src/doctors/dto/update-doctor.dto.ts`:**
  - Replaced `@IsMongoId({ message: 'departmentId must be a valid MongoDB ObjectId' })` with:
    `@IsString({ message: 'departmentId must be a valid identifier string' })`

### 3.3 Backend: `backend/src/doctors/doctors.service.ts`
- **In `createDoctor()`:**
  - Flexible department resolution: checks MongoDB ObjectId and PostgreSQL UUID/code/name.
  - Scopes department facility access to the user's hospital tenant.
  - Dual-resolves `departmentId` (Mongo) and `pgDeptId` (Postgres).
  - Populates `departmentId: pgDeptId` in `prisma.doctor.upsert`.
- **In `updateDoctor()`:**
  - Handles department name and identifier changes.
  - Synchronizes changes to PostgreSQL `prisma.doctor.updateMany` including `departmentId: pgDeptId`.
- **In `ensurePostgresDoctorsSynced()`:**
  - Resolves matching `departmentId` from `prisma.department` during database bootstrap.

### 3.4 Frontend: `frontend/src/components/modules/DoctorsModule.tsx`
- **Eliminated Hardcoded Fallback:**
  - `initialAddFormState` initialized with:
    ```typescript
    department: '',
    departmentId: '',
    ```
- **Edit Modal Preloading:**
  - Resolves `department` and `departmentId` from loaded `departments` in `handleOpenEdit`:
    ```typescript
    const matchedDept = departments.find(
      (d) => d.name === doc.department || d.id === doc.departmentId || (d as any)._id === doc.departmentId,
    );
    setEditForm({
      ...
      department: doc.department || (matchedDept ? matchedDept.name : ''),
      departmentId: doc.departmentId || (matchedDept ? ((matchedDept as any)._id || matchedDept.id || '') : ''),
    });
    ```
- **Form Validation:**
  - In `handleSaveNewDoctor`:
    ```typescript
    if (!addForm.department || !addForm.department.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Please select a clinical department for the doctor.'),
      });
      return;
    }
    ```
  - In `handleSaveEditDoctor`:
    ```typescript
    if (!editForm.department || !editForm.department.trim()) {
      showToast({
        type: 'error',
        title: t('Validation Error'),
        message: t('Please select a clinical department for the doctor.'),
      });
      return;
    }
    ```
- **Select Dropdown UI Modernization:**
  - Added accessible `id` and `htmlFor` label pairing.
  - Added required placeholder `<option value="" disabled>{t('Select Department')}</option>`.
  - Added live notification banner if `departments.length === 0`:
    `"No departments found. Please ensure departments are configured in the system."`
  - Added disabled submit guard:
    `disabled={isSubmitting || departments.length === 0 || !addForm.department}`.
  - Added `:invalid` visual indicators for native HTML5 form compliance.

### 3.5 Frontend: `frontend/src/components/modules/EditDoctorPage.tsx`
- Injected `departments` from `useHMS()`.
- Replaced hardcoded fallback `department: activeDoctor?.department || 'Cardiology'` with `department: activeDoctor?.department || ''`.
- Replaced text input with accessible `<select>` dropdown containing placeholder and all loaded clinical departments.

---

## 4. Verification and Test Execution

### 4.1 Automated End-to-End Test Suite: `test-doctor-department.ts`
Command executed: `npm run test:doctor-department`

| Test # | Description | Expected Status | Actual Status | Verdict |
|:---|:---|:---:|:---:|:---:|
| 1 | `GET /departments` returns real seeded clinical departments (>= 9 items) | 200 OK | 200 OK | ✅ PASS |
| 2 | `POST /doctors` without required department rejected with 400 Bad Request | 400 Bad Request | 400 Bad Request | ✅ PASS |
| 3 | `POST /doctors` with valid department & departmentId creates doctor successfully | 201 Created | 201 Created | ✅ PASS |
| 4 | Doctor record in MongoDB retains department and resolved departmentId | 'General Medicine' | 'General Medicine' | ✅ PASS |
| 5 | Doctor mirrored to PostgreSQL `prisma.doctor` with department and relational `departmentId` | 'General Medicine' | 'General Medicine' | ✅ PASS |
| 6 | `GET /doctors?department=General+Medicine` correctly returns newly created doctor | true | true | ✅ PASS |
| 7 | `PATCH /doctors/:id` updates doctor department and departmentId to Cardiology | 200 OK | 200 OK | ✅ PASS |
| 8 | PostgreSQL `prisma.doctor` mirrors department update with updated `departmentId` relation | 'Cardiology' | 'Cardiology' | ✅ PASS |
| 9 | `DELETE /doctors/:id` deactivates test doctor cleanly | 200 OK | 200 OK | ✅ PASS |

**Test Result:** **9/9 Tests Passed (100% Success Rate)**.

### 4.2 Regression Verification Across Core Modules
1. **Pharmacy Module Integration Tests:**  
   `npm run test:phase4` -> **20/20 PASSED (100%)**
2. **Laboratory Module Integration Tests:**  
   `npm run test:phase5` -> **24/24 PASSED (100%)**
3. **Backend Production Build:**  
   `nest build` -> **Exit code 0 (Clean build, zero TypeScript errors)**
4. **Frontend Production Build:**  
   `vite build` -> **Exit code 0 (2,343 modules transformed, 1.55s, zero errors)**

---

## 5. Security and Tenancy Guarantees

1. **Hospital Tenant Isolation:**
   - Hospital Admins can only view and assign departments belonging to their facility.
   - Super Admins can access and allocate cross-facility departments.
   - Cross-facility assignment attempts trigger `403 Forbidden: Department belongs to a different hospital facility`.
2. **Data Preservation:**
   - 530 existing user accounts in PostgreSQL `inbox_health_hms` were fully preserved.
   - No schema modifications, migrations, or destructive commands (`db push`, `migrate reset`) were executed.
3. **Audit Trail:**
   - Doctor creations, department reassignments, and deactivations produce structured `[Audit-Prep]` log entries identifying actor ID and resource identifiers.

---

## 6. Files Modified

| File Path | Description of Changes |
|:---|:---|
| `backend/src/departments/departments.service.ts` | Dual-database synchronization from PostgreSQL to MongoDB, fallback query, mirroring writes |
| `backend/src/doctors/dto/create-doctor.dto.ts` | Relaxed `departmentId` validation to support both Mongo ObjectId and Postgres UUID |
| `backend/src/doctors/dto/update-doctor.dto.ts` | Relaxed `departmentId` validation to support both Mongo ObjectId and Postgres UUID |
| `backend/src/doctors/doctors.service.ts` | Flexible multi-database department resolution, Postgres `departmentId` foreign-key mirroring |
| `backend/package.json` | Added `test:doctor-department` script entry |
| `backend/test-doctor-department.ts` | Dedicated 9-test end-to-end integration and verification suite |
| `frontend/src/components/modules/DoctorsModule.tsx` | Removed `'Cardiology'` fallback, added `<option value="" disabled>`, validation, disabled states |
| `frontend/src/components/modules/EditDoctorPage.tsx` | Removed `'Cardiology'` fallback, wired `<select>` with `departments` from `useHMS()` |
| `docs/audit/doctor-department-selection-fix.md` | Comprehensive audit report documenting the defect, root cause, fix, and verification |

