# AUDIT & RESOLUTION REPORT: DEPARTMENT DATA LOADING FLOW & AUTHENTICATION INTEGRATION

**Repository:** `Inbox-Managment-main`  
**Artifact:** `docs/audit/department-loading-auth-flow-fix.md`  
**Date:** 2026-10-19  
**Status:** ✅ RESOLVED & VERIFIED (SECURITY INTEGRITY PRESERVED)

---

## 1. Executive Summary & Root Cause Analysis

### 1.1 The Issue Reported
Requests to `GET /api/departments` failed with:
```
401 Unauthorized — Authentication required to access this resource
```

### 1.2 Root Cause Forensic Breakdown
1. **Security Architecture on `DepartmentsController`:**
   In `backend/src/departments/departments.controller.ts`, the controller is decorated with `@UseGuards(JwtAuthGuard, PermissionsGuard, ScopeGuard)`.
   In `backend/src/auth/guards/jwt-auth.guard.ts`:
   - If an expired token is presented: `Authentication token has expired. Please refresh your session.`
   - If an invalid token signature is presented: `Invalid authentication token`
   - If **NO `Authorization: Bearer <token>` header** is provided:
     ```typescript
     throw err || new UnauthorizedException('Authentication required to access this resource');
     ```
   The exact error message confirmed that requests reached the controller with **no authorization header attached**.

2. **Frontend Unauthenticated Dispatches:**
   - `<HMSProvider>` is declared above `<AppContent>` in `frontend/src/App.tsx`. As a result, `<HMSProvider>` mounts and executes its initial lifecycle hooks before the user logs in.
   - `HMSContext.tsx` previously did not check `isAuthenticated` or `isLoadingAuth` from `useAuth()`. It attempted to fetch protected resources including `departmentsApi.listDepartments()` while `currentUser` was `defaultUnauthenticatedUser` (`id: ''`).
   - `refreshDepartments()` was unguarded and called by demo data reset logic without checking whether a valid access token was present.
   - `departmentsApi.listDepartments()` did not check `getStoredAuthToken()`, dispatching unauthenticated HTTP requests when no active session existed.

3. **Session Refresh Premature Invalidation in `AuthContext.tsx`:**
   - In `frontend/src/context/AuthContext.tsx`, `bootstrapAuth()` verified session validity via `fetch('/api/auth/me')`.
   - When the 15-minute access token expired, `bootstrapAuth()` immediately executed `logout()`, removing `inbox_hms_access_token` and `inbox_hms_refresh_token` from `localStorage`, rather than calling `tryRefreshToken()`.
   - This caused valid user sessions to abruptly lose authentication on refresh after 15 minutes, triggering cascade 401 errors on `/api/departments`.

4. **Dropdown Roster Missing Sync Fallback:**
   - If the initial `GET /api/departments` call failed or executed before login, `departments` in `useHMS()` remained empty `[]`.
   - `DoctorsModule.tsx`, `EditDoctorPage.tsx`, `StaffHRModule.tsx`, and `DashboardModule.tsx` did not invoke `refreshDepartments()` when `departments.length === 0`, leaving dropdowns empty.

---

## 2. Security & Policy Verification

### 2.1 Security Preservation (No Weakening)
- **Zero Guard Relaxation:** `JwtAuthGuard`, `PermissionsGuard`, and `ScopeGuard` remain fully active on `DepartmentsController`.
- **Zero Token Exposure:** No access tokens, refresh tokens, or secrets are logged, exposed in URLs, or outputted to client logs.
- **Tenant Isolation Enforced:** `DepartmentsService.listDepartments` strictly enforces hospital tenancy boundaries: non-super_admin users are restricted to their assigned `hospitalId`.

### 2.2 Permissions & Role Matrix Verification
`GET /api/departments` has no `@RequirePermission` constraint (public to all authenticated institutional roles: `hospital_admin`, `super_admin`, `doctor`, `nurse`, `patient`, `receptionist`, `pharmacist`).
Verified via live script tests:
- `hospital_admin` -> 200 OK (9 departments)
- `super_admin` -> 200 OK (9 departments)
- `doctor` -> 200 OK (9 departments)
- `nurse` -> 200 OK (9 departments)
- `patient` -> 200 OK (9 departments)
- Unauthenticated (no Bearer header) -> 401 Unauthorized (properly blocked)

---

## 3. Detailed File Changes

| File | Changes Made |
| :--- | :--- |
| `frontend/src/services/apiClient.ts` | Exported `tryRefreshToken()` and guarded against dispatching `/api/auth/refresh` when `refreshToken` is absent in `localStorage`. |
| `frontend/src/context/AuthContext.tsx` | Updated `bootstrapAuth()` to attempt `tryRefreshToken()` when `/api/auth/me` returns 401 before calling `logout()`, keeping valid sessions alive. |
| `frontend/src/services/departmentsApi.ts` | Guarded `listDepartments()` to check `getStoredAuthToken()` and return `[]` immediately if unauthenticated, preventing 401 errors. |
| `frontend/src/context/HMSContext.tsx` | Destructured `isAuthenticated` and `isLoadingAuth` from `useAuth()`. Guarded `refreshDepartments()` and departments `useEffect` with `!isAuthenticated || isLoadingAuth || !token || !currentUser?.id`. |
| `frontend/src/components/modules/DoctorsModule.tsx` | Added automated fallback effect to invoke `refreshDepartments()` if `departments.length === 0`. |
| `frontend/src/components/modules/EditDoctorPage.tsx` | Added automated fallback effect to invoke `refreshDepartments()` if `departments.length === 0`. |
| `frontend/src/components/modules/StaffHRModule.tsx` | Added automated fallback effect to invoke `refreshDepartments()` if `departments.length === 0`. |
| `frontend/src/components/modules/DashboardModule.tsx` | Added automated fallback effect to invoke `refreshDepartments()` if `departments.length === 0`. |

---

## 4. Verification & Test Evidence

### 4.1 Backend & Frontend Build Status
- **Frontend Build (`vite build`):** Exit code 0, 2,343 modules transformed cleanly in 1.56s.
- **Backend Build (`nest build`):** Exit code 0, zero compilation errors.

### 4.2 Integration Test Suite Execution
- **`npm run test:doctor-department`:**
  - Test 01: `GET /departments` returns real seeded clinical departments (>= 9 items) -> **PASS (200 OK, 9 departments loaded)**
  - Test 02: `POST /doctors` without department -> **PASS (400 Bad Request)**
  - Test 03: `POST /doctors` with non-existent departmentId -> **PASS (404 Not Found)**
  - Test 04: `POST /doctors` with foreign department -> **PASS (403 Forbidden)**
  - Test 05: `POST /doctors` valid department -> **PASS (201 Created)**
  - Test 06: Doctor MongoDB mirroring -> **PASS**
  - Test 07: Doctor PostgreSQL mirroring -> **PASS**
  - Test 08: `GET /doctors?department=General+Medicine` filter -> **PASS**
  - Test 09: `PATCH /doctors/:id` department update -> **PASS (200 OK)**
  - Test 10: PostgreSQL relational foreign key sync -> **PASS**
  - Test 11: `DELETE /doctors/:id` clean deactivation -> **PASS**
  - **Result:** **11/11 tests passed (100%)**

### 4.3 Authenticated Endpoint Verification
```bash
POST /api/auth/login -> status: 200 OK
GET /api/departments -> status: 200 OK (count: 9 clinical departments)
POST /api/auth/refresh -> status: 200 OK
GET /api/departments (with refreshed token) -> status: 200 OK (count: 9 clinical departments)
GET /api/departments (without token) -> status: 401 Unauthorized
```

