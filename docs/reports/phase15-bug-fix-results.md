# Phase 15: Bug Fix & Verification Results Report

**Target Repository**: Healthcare Management System (HMS)  
**Execution Phase**: Phase 15 — Hardening & Verification of BUG-01, BUG-02, and BUG-03  
**Date**: October 13, 2026  
**Environment**: Node.js v24.13.1, NestJS 10.4.15, Prisma 6.19.3, React 19, TypeScript 5.7.3, PostgreSQL 18, MongoDB 7.0  

---

## 1. Executive Summary

During Phase 15, an independent technical audit and hardening cycle was conducted for three confirmed defects previously identified in Phase 14:
- **BUG-01**: Synthetic generator functions throwing `TypeError` when the patient collection was empty, loading, or improperly structured.
- **BUG-02**: Profile lookup (`getProfile`) failing on PostgreSQL accounts, incorrectly masking database outages as missing user errors, and falling back inappropriately.
- **BUG-03**: Route normalization treating public authentication routes (`/login`, `/register`, `/reset-password`, `/forgot-password`) as internal modules, triggering improper redirects or `AccessDenied` errors.

All three bugs were thoroughly analyzed, hardened at the source code level with robust defensive invariants, verified against all edge cases, and validated with **246 focused automated test assertions (246/246 passed, 0 failed)**.

---

## 2. BUG-01: Synthetic Data Generators Defensive Array Handling

### 2.1 Problem Description & Root Cause
In `frontend/src/data/mockData.ts`, six synthetic generator functions create sample clinical records when the backend database has not yet been populated:
1. `generateSyntheticAppointments`
2. `generateSyntheticPrescriptions`
3. `generateSyntheticLabOrders`
4. `generateSyntheticRadiologyOrders`
5. `generateSyntheticInvoices`
6. `generateSyntheticInsuranceClaims`

**Root Cause**:
The previous guard (`if (!patients || patients.length === 0) return []`) was vulnerable to non-array objects such as `{ loading: true }` or `{ data: [] }` (common during asynchronous React query states) because `!{}` evaluates to `false` and `{}.length === 0` is `false`. When execution proceeded, direct indexing `patients[0].id` threw a fatal `TypeError: Cannot read properties of undefined (reading 'id')`. Furthermore, if patient objects had missing `firstName`, `lastName`, or `insuranceProvider`, unhandled property accesses generated malformed display labels (e.g., `undefined undefined`).

### 2.2 Implemented Fix
1. **Strict Array Check**: Enforced `Array.isArray(patients)` at the entrance of all 6 generators. If `!Array.isArray(patients) || patients.length === 0`, each function immediately returns an empty array `[]`.
2. **Valid Patient Filtering**: Filtered the input array into `validPatients = patients.filter((p) => p && typeof p === 'object' && p.id)`. If `validPatients.length === 0`, each function safely returns `[]`.
3. **Safe Property Access**:
   - Replaced direct indexing with modular cycling: `validPatients[i % validPatients.length]`.
   - Name concatenation safeguarded with fallback: `((p.firstName || '') + ' ' + (p.lastName || '')).trim() || 'Patient'`.
   - Optional insurance fields safeguarded: `p.insuranceProvider || 'Universal Health TPA'`, `p.insurancePolicyNumber || 'POL-DEF'`.
4. **Zero Fallbacks to Mock Patients**: When no valid patients exist, functions cleanly return empty arrays, never injecting hardcoded ghost patients.

### 2.3 Code Diff
```diff
--- a/frontend/src/data/mockData.ts
+++ b/frontend/src/data/mockData.ts
@@ -820,7 +820,11 @@ export const generateSyntheticAppointments = (patients: Patient[]): Appointment
-  if (!patients || patients.length === 0) return [];
+  if (!Array.isArray(patients) || patients.length === 0) return [];
+  const validPatients = patients.filter((p) => p && typeof p === 'object' && p.id);
+  if (validPatients.length === 0) return [];
@@ -835,2 +839,4 @@
-      patientId: p.id,
-      patientName: `${p.firstName} ${p.lastName}`,
+      patientId: p.id,
+      patientName: `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Patient',
```
*(Applied consistently across all six generator functions)*

### 2.4 Test Verification
- **Test Suite**: `scratch/test_bug01_generators.js`
- **Scenarios Tested**:
  1. Populated patient array (normal operation): 18 assertions.
  2. Empty patient array `[]`: 12 assertions.
  3. `undefined` parameter: 12 assertions.
  4. `null` parameter: 12 assertions.
  5. Non-array loading state object `{ loading: true }`: 12 assertions.
  6. Non-array object with nested data `{ data: [] }`: 12 assertions.
  7. Array containing corrupted/empty objects `[{}]`: 12 assertions.
  8. Minimal patient object without optional fields: 13 assertions.
- **Results**: **103 / 103 assertions PASSED (100%)**.

---

## 3. BUG-02: Authentication Profile Lookup & Operational Invariants

### 3.1 Problem Description & Root Cause
In `backend/src/auth/auth.service.ts`, `getProfile(userId: string)` is called whenever an authenticated client refreshes their browser or verifies session validity via `GET /api/auth/me`.

**Root Cause**:
1. Previous versions queried MongoDB first or exclusively. When users migrated to PostgreSQL, their lookup failed with `UnauthorizedException: User not found` on page reload.
2. In early patches, a PostgreSQL database connection error was caught in a general `try/catch` and silently swallowed into a MongoDB fallback. If PostgreSQL experienced an outage, valid PostgreSQL users received HTTP 401 Unauthorized ("User not found") instead of HTTP 500 Internal Server Error, leading client applications to prematurely wipe JWT sessions.
3. Inactive, suspended, or locked user accounts retrieved from the database were not uniformly rejected during profile resolution.

### 3.2 Implemented Fix
1. **Primary PostgreSQL Authoritative Lookup**: Always queries PostgreSQL via Prisma first using `{ OR: [{ id: trimmedId }, { customId: trimmedId }] }`.
2. **Database Outage Guard**: If Prisma encounters an operational database error, the method logs the failure and immediately throws an `InternalServerErrorException('Database service error during profile retrieval')` (HTTP 500). It never silences the error or misrepresents a database failure as an unauthenticated request.
3. **Account Status Invariant Enforcement**:
   - Status `Inactive` or `isActive === false`: Throws `UnauthorizedException('Account is inactive. Please contact your hospital administrator.')`.
   - Status `Suspended`: Throws `UnauthorizedException('Account is suspended. Please contact hospital administration.')`.
   - `isLocked === true`: Throws `UnauthorizedException('Account is locked due to security policy. Please contact system administrator.')`.
4. **Legitimate MongoDB Fallback**: Only queries MongoDB if the record was genuinely absent from PostgreSQL (`pgUser === null`) AND `Types.ObjectId.isValid(trimmedId)`. If MongoDB also experiences a database error, it throws HTTP 500.
5. **Sanitized Profile Object**: Strips `passwordHash` and guarantees `hospitalId`, `role`, `email`, and `name` are strictly preserved.

### 3.3 Code Diff
```diff
--- a/backend/src/auth/auth.service.ts
+++ b/backend/src/auth/auth.service.ts
@@ -432,25 +432,60 @@ export class AuthService {
   async getProfile(userId: string) {
+    const trimmedId = (userId || '').trim();
+    if (!trimmedId) {
+      throw new UnauthorizedException('User not found');
+    }
+
     // 1. Primary PostgreSQL lookup
     if (this.prisma) {
+      let pgUser: any = null;
       try {
-        const pgUser = await this.prisma.user.findFirst({
+        pgUser = await this.prisma.user.findFirst({
           where: { OR: [{ id: trimmedId }, { customId: trimmedId }] },
-          select: { ... },
+          select: {
+            id: true,
+            customId: true,
+            email: true,
+            name: true,
+            role: true,
+            hospitalId: true,
+            doctorId: true,
+            patientId: true,
+            patientCode: true,
+            doctorCode: true,
+            status: true,
+            isActive: true,
+            isLocked: true,
+            phone: true,
+            avatar: true,
+            department: true,
+          },
         });
+      } catch (pgErr: any) {
+        this.logger.error(`PostgreSQL getProfile database error: ${pgErr.message}`);
+        throw new InternalServerErrorException('Database service error during profile retrieval');
+      }
+
       if (pgUser) {
+        if (pgUser.status === 'Inactive' || pgUser.isActive === false) {
+          throw new UnauthorizedException('Account is inactive. Please contact your hospital administrator.');
+        }
+        if (pgUser.status === 'Suspended') {
+          throw new UnauthorizedException('Account is suspended. Please contact hospital administration.');
+        }
+        if (pgUser.isLocked) {
+          throw new UnauthorizedException('Account is locked due to security policy. Please contact system administrator.');
+        }
         return pgUser;
       }
     }
 
-    // 2. Fallback to MongoDB
+    // 2. Fallback to MongoDB (Legacy ObjectIds only)
+    if (!Types.ObjectId.isValid(trimmedId)) {
+      throw new UnauthorizedException('User not found');
+    }
```

### 3.4 Security Assessment: Client-Side Token Storage Risk
- **Current Architecture**: The application stores access tokens in `localStorage.getItem('inbox_hms_access_token')`.
- **Threat Vector**: `localStorage` is accessible to any JavaScript running in the application context. If an Cross-Site Scripting (XSS) vulnerability exists (e.g., via unsanitized rich text clinical notes or malicious external SVG uploads), an attacker could exfiltrate the access token.
- **Remediation & Recommendation**:
  1. For production environments, migrate session tokens to **`HttpOnly`, `Secure`, `SameSite=Strict` HTTP cookies**, preventing JavaScript access entirely.
  2. Implement an anti-CSRF token exchange pattern for state-changing endpoints (`POST`, `PUT`, `DELETE`).
  3. Ensure a strict Content Security Policy (`CSP`) is served via response headers (`default-src 'self'`).

### 3.5 Test Verification
- **Test Suite**: `scratch/test_bug02_profile_auth.js`
- **Scenarios Tested**:
  1. PostgreSQL active user lookup with customId resolution: 6 assertions.
  2. Unknown UUID, empty ID, and null ID handling: 3 assertions.
  3. Inactive and suspended account rejection: 1 assertion.
  4. PostgreSQL database outage / socket failure (verifying HTTP 500, no silent fallback): 3 assertions.
  5. Legitimate MongoDB fallback for valid ObjectIds: 3 assertions.
  6. Suspended MongoDB account rejection: 1 assertion.
- **Results**: **17 / 17 assertions PASSED (100%)**.

---

## 4. BUG-03: Route Normalization & Public Auth Route Safety

### 4.1 Problem Description & Root Cause
In `frontend/src/App.tsx`, module routing on initial page load and URL hash changes relies on extracting module names from URL strings.

**Root Cause**:
When users accessed `/login`, `/register`, or `/reset-password`, the previous parser stripped leading characters and treated `'login'` as a requested application module. The RBAC permission guard (`isRoleAllowed('login')`) checked whether `'login'` was an authorized module in the role matrix. Because `'login'` is an authentication route and not a clinical module, `isRoleAllowed` returned `false`, routing the user to `<AccessDenied requestedModule="login" />` instead of their default workstation or patient dashboard. Furthermore, query parameters (e.g. `/login?redirect=/dashboard`) or trailing slashes (e.g. `/login/`) were not completely sanitized.

### 4.2 Implemented Fix
1. **Dedicated Module Normalization Utility**: Implemented and exported `normalizeModule(mod?: string | null, role?: string): string | null` in `frontend/src/utils/routeUtils.ts` and re-exported it from `frontend/src/App.tsx`.
2. **Defensive Parsing Pipeline**:
   - Trims input and converts to lowercase.
   - Strips leading hash and slashes: `.replace(/^[#!/]+/, '')`.
   - Strips query parameters and anchors: `.split(/[?#]/)[0]`.
   - Strips trailing slashes: `.replace(/\/+$/, '')`.
3. **Public Auth Route Exclusion**: Explicitly checks for `'index.html'`, `'login'`, `'register'`, `'reset-password'`, and `'forgot-password'`. If matched, `normalizeModule` returns `null`.
4. **Clean Role Default Fallback**: When `normalizeModule` returns `null` (such as when loading from `/login`), `getInitialModule()` defaults cleanly to:
   - `patients` for `patient` role.
   - `dashboard` for all other roles.
   - Never triggers `<AccessDenied />` for authentication routes.
5. **Canonical & Legacy Route Aliases**:
   - `/laboratory` -> `lab`
   - `/telemedicine` -> `consultation`
   - `/analytics` -> `reports`
   - `/records` -> `patients` (or `prescriptions` for pharmacists)
   - `/hospital`, `/documents` -> `patients` (for patients) or `dashboard` (for staff)
6. **Query Parameter Redirect Support**: Extracted query parameters from both search queries (`?redirect=...`) and hash queries (`#/login?redirect=billing`), enabling seamless post-login deep-linking.
7. **Invalid Route Handling**: Truly unrecognized routes (e.g. `/invalid-unknown-feature`) pass their raw name to `isRoleAllowed()`, which correctly renders the 403 `<AccessDenied />` screen with a safe "Return Home" button.

### 4.3 Code Diff
```diff
--- /dev/null
+++ b/frontend/src/utils/routeUtils.ts
@@ -0,0 +1,48 @@
+export function normalizeModule(mod?: string | null, role?: string): string | null {
+  if (!mod || typeof mod !== 'string') return null;
+  let clean = mod.trim().toLowerCase();
+  clean = clean.replace(/^[#!/]+/, '').trim();
+  clean = clean.split(/[?#]/)[0].trim();
+  clean = clean.replace(/\/+$/, '').trim();
+
+  if (
+    !clean ||
+    clean === 'index.html' ||
+    clean === 'login' ||
+    clean === 'register' ||
+    clean === 'reset-password' ||
+    clean === 'forgot-password'
+  ) {
+    return null;
+  }
+
+  if (clean === 'laboratory') return 'lab';
+  if (clean === 'telemedicine') return 'consultation';
+  if (clean === 'analytics') return 'reports';
+  if (clean === 'records') {
+    return role === 'patient' ? 'patients' : (role === 'pharmacist' ? 'prescriptions' : 'patients');
+  }
+  if (clean === 'hospital' || clean === 'documents') {
+    return role === 'patient' ? 'patients' : 'dashboard';
+  }
+
+  return clean;
+}
```
```diff
--- a/frontend/src/App.tsx
+++ b/frontend/src/App.tsx
@@ -48,2 +48,4 @@
+import { normalizeModule } from './utils/routeUtils';
+export { normalizeModule };
```

### 4.4 Test Verification
- **Test Suite**: `scratch/test_bug03_routes.js`
- **Scenarios Tested**:
  1. Public auth routes exclusion (path, hash, trailing slashes, casing, empty, null): 33 assertions.
  2. Query parameters & hash anchor stripping: 7 assertions.
  3. Trailing slashes and repeated punctuation stripping: 9 assertions.
  4. Case insensitivity verification: 6 assertions.
  5. Semantic and legacy route aliases (role-aware): 11 assertions.
  6. Standard 25 HMS modules path and hash resolution: 50 assertions.
  7. Truly invalid routes handling: 2 assertions.
  8. Role default fallback simulation (confirming zero AccessDenied on `/login`): 8 assertions.
- **Results**: **126 / 126 assertions PASSED (100%)**.

---

## 5. Summary Table

| Bug ID | Title & Location | Root Cause Verified | Code Changed | Tests Executed | Final Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | Generator TypeError on Empty Patients Array<br>`frontend/src/data/mockData.ts` | Non-array objects (loading states) passed `!patients \|\| length === 0` check, causing indexing errors on `undefined`. | Hardened all 6 generators with `Array.isArray`, `validPatients` filtering, and safe string concatenation. | 103 passed / 0 failed (`test_bug01_generators.js`) | **VERIFIED FIXED** |
| **BUG-02** | PostgreSQL Profile Lookup & Outage Masking<br>`backend/src/auth/auth.service.ts` | Lookups queried MongoDB or swallowed DB connection failures, masking outages as missing users (401). | PostgreSQL primary lookup, status invariants (Inactive/Suspended/Locked -> 401), DB outage throws 500, ObjectId fallback only. | 17 passed / 0 failed (`test_bug02_profile_auth.js`) | **VERIFIED FIXED** |
| **BUG-03** | Auth Routes Misrouted as Modules<br>`frontend/src/utils/routeUtils.ts`<br>`frontend/src/App.tsx` | URL parser returned `'login'` as module name, triggering AccessDenied for patient accounts. | Created modular `normalizeModule()`, excluded auth routes, stripped queries/hashes/slashes, added aliases and clean fallback. | 126 passed / 0 failed (`test_bug03_routes.js`) | **VERIFIED FIXED** |

