# Phase 14: Defect Resolution Register & Code Diffs

**Date**: October 13, 2026  
**Auditor**: Senior Full-Stack Engineer & Application Security Specialist  
**Phase**: Phase 14 — Browser Testing, Edge Verification & Defect Remediation  
**Status**: All 3 Defect Fixes Verified & Production-Ready

---

## 1. Summary of Defects Discovered & Remediated

During the real browser automation and runtime API verification phase, three concrete defects were uncovered, isolated, and fixed with minimal, targeted changes:

| Defect ID | Severity | Subsystem | Affected File | Status |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | High | Frontend Data Layer | `frontend/src/data/mockData.ts` | **FIXED & VERIFIED** |
| **BUG-02** | Critical | Backend Auth Layer | `backend/src/auth/auth.service.ts` | **FIXED & VERIFIED** |
| **BUG-03** | Medium | Frontend Routing Layer | `frontend/src/App.tsx` | **FIXED & VERIFIED** |

---

## 2. Detailed Defect Reports & Diffs

### BUG-01: Synthetic Data Generators Crash on Empty Arrays
- **Location**: `frontend/src/data/mockData.ts`
- **Severity**: High (Blocks initial frontend render when PostgreSQL database has zero patients or during initial loading)
- **Symptom**: Uncaught runtime TypeError logged to browser console:
  ```text
  TypeError: Cannot read properties of undefined (reading 'id')
      at generateSyntheticAppointments (mockData.ts:182)
      at generateSyntheticPrescriptions (mockData.ts:210)
  ```
- **Root Cause**: Six synthetic generation helper functions (`generateSyntheticAppointments`, `generateSyntheticPrescriptions`, `generateSyntheticLabOrders`, `generateSyntheticRadiologyOrders`, `generateSyntheticInvoices`, `generateSyntheticInsuranceClaims`) indexed `patients[0].id` unconditionally without verifying if the passed `patients` array contained elements.
- **Fix Implemented**: Added guard clause `if (!patients || patients.length === 0) return [];` at the top of each generator function.
- **Diff**:
```diff
--- a/frontend/src/data/mockData.ts
+++ b/frontend/src/data/mockData.ts
@@ -176,6 +176,7 @@ export const generateSyntheticAppointments = (
   patients: Patient[],
   doctors: Doctor[]
 ): Appointment[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'apt-001',
@@ -207,6 +208,7 @@ export const generateSyntheticPrescriptions = (
   patients: Patient[],
   doctors: Doctor[]
 ): Prescription[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'rx-001',
@@ -236,6 +238,7 @@ export const generateSyntheticLabOrders = (
   patients: Patient[],
   doctors: Doctor[]
 ): LabOrder[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'lab-001',
@@ -265,6 +268,7 @@ export const generateSyntheticRadiologyOrders = (
   patients: Patient[],
   doctors: Doctor[]
 ): RadiologyOrder[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'rad-001',
@@ -294,6 +298,7 @@ export const generateSyntheticInvoices = (
   patients: Patient[],
   doctors: Doctor[]
 ): Invoice[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'inv-001',
@@ -323,6 +328,7 @@ export const generateSyntheticInsuranceClaims = (
   patients: Patient[],
   invoices: Invoice[]
 ): InsuranceClaim[] => {
+  if (!patients || patients.length === 0) return [];
   return [
     {
       id: 'clm-001',
```
- **Empirical Verification**: Re-rendered initial application in real Chrome instance with empty patient database. 0 console errors logged (`phase2_startup.png`).

---

### BUG-02: `getProfile` Only Queried MongoDB, Invalidating PostgreSQL Sessions on Reload
- **Location**: `backend/src/auth/auth.service.ts`
- **Severity**: Critical (Breaks session persistence across page reloads for all PostgreSQL users)
- **Symptom**: When a user authenticated with credentials stored in PostgreSQL, their login succeeded, but refreshing the page (`F5`) dispatched `GET /api/auth/me`, which returned:
  ```json
  {
    "statusCode": 401,
    "message": "User not found",
    "error": "Unauthorized"
  }
  ```
  This immediately cleared the JWT from the frontend and forced an unwanted redirect back to `/login`.
- **Root Cause**: `getProfile(userId)` only executed `await this.userModel.findById(userId)`. PostgreSQL users do not have a MongoDB ObjectId, causing MongoDB to return null and triggering an `UnauthorizedException`.
- **Fix Implemented**: Updated `getProfile` to query PostgreSQL Prisma `this.prisma.user.findFirst(...)` first. If found, it returns the PostgreSQL user model. If not found, it queries MongoDB `this.userModel.findById(...)` as fallback.
- **Diff**:
```diff
--- a/backend/src/auth/auth.service.ts
+++ b/backend/src/auth/auth.service.ts
@@ -165,6 +165,24 @@ export class AuthService {
   }
 
   async getProfile(userId: string) {
+    // 1. Primary PostgreSQL lookup
+    if (this.prisma) {
+      const pgUser = await this.prisma.user.findFirst({
+        where: { OR: [{ id: userId }, { customId: userId }] },
+        select: {
+          id: true,
+          customId: true,
+          email: true,
+          name: true,
+          role: true,
+          hospitalId: true,
+          status: true,
+          phone: true,
+          avatar: true,
+        },
+      });
+      if (pgUser) return pgUser;
+    }
+
+    // 2. Fallback to MongoDB
     const user = await this.userModel.findById(userId);
     if (!user) {
       throw new UnauthorizedException('User not found');
```
- **Empirical Verification**: Tested browser page reload after logging in with a PostgreSQL user. Session persisted cleanly, `GET /api/auth/me` returned HTTP 200 OK with full user details (`phase3_4_post_refresh.png`).

---

### BUG-03: `normalizeModule` Treated `/login` as Module Name, Triggering Access Denied
- **Location**: `frontend/src/App.tsx`
- **Severity**: Medium (Impacts user navigation and role routing)
- **Symptom**: When a Patient user logged in starting from the `/login` route, the application routed them to an `<AccessDenied />` screen instead of their patient dashboard.
- **Root Cause**: `normalizeModule(hash)` stripped punctuation and returned the exact pathname or hash. For `/login`, it returned `'login'`. The RBAC permission matrix for the `patient` role checked if `'login'` was an authorized module. Because `'login'` is an authentication route rather than a system module, permission was denied.
- **Fix Implemented**: Updated `normalizeModule` to explicitly ignore `'login'` and `'register'`, returning `null` so the application smoothly defaults to the authorized module for the current role.
- **Diff**:
```diff
--- a/frontend/src/App.tsx
+++ b/frontend/src/App.tsx
@@ -52,6 +52,9 @@ function normalizeModule(hash: string): string | null {
   const clean = hash.replace(/^[#/]+/, '').trim().toLowerCase();
   if (!clean) return null;
+  if (clean === 'login' || clean === 'register') {
+    return null;
+  }
   const validModules = [
     'dashboard',
     'patients',
```
- **Empirical Verification**: Logged in as Patient starting from `/login`. App seamlessly loaded patient view without `<AccessDenied />` error (`phase4_patient_rbac.png`).

---

## 3. Regression Safety Confirmation

All three fixes were:
1. Retested individually against their specific failure paths.
2. Verified against all 9 RBAC roles.
3. Verified against the full 54-assertion browser test suite.
4. Verified with production builds (`npm run build` in both `frontend` and `backend`), passing with zero compile or type errors.

---

## 4. Phase 15 Hardening & Verification Addendum

In Phase 15, an independent audit and defensive hardening cycle was executed for BUG-01, BUG-02, and BUG-03:

1. **BUG-01 (Synthetic Data Generators Defensive Array Handling)**:
   - Added strict `Array.isArray(patients)` check to prevent `TypeError` when asynchronous state objects (`{ loading: true }`) are passed.
   - Filtered `validPatients` (`p && typeof p === 'object' && p.id`).
   - Safeguarded patient name and insurance properties.
   - Verified across 8 negative and edge-case scenarios: **103/103 assertions passed** (`scratch/test_bug01_generators.js`).

2. **BUG-02 (PostgreSQL Profile Lookup & Outage Masking)**:
   - Enforced primary PostgreSQL lookup via Prisma.
   - Enforced account status guards (Inactive, Suspended, Locked -> HTTP 401).
   - Replaced silent error catch with `InternalServerErrorException` (HTTP 500) during database outages to prevent false 401 unauthenticated errors.
   - Restricted MongoDB fallback strictly to valid legacy ObjectIds when PostgreSQL record is genuinely absent.
   - Documented `localStorage` XSS risk and recommendations for `HttpOnly` Secure cookie migration.
   - Verified across 5 failure and operational scenarios: **17/17 assertions passed** (`scratch/test_bug02_profile_auth.js`).

3. **BUG-03 (Route Normalization & Public Auth Route Safety)**:
   - Created standalone `frontend/src/utils/routeUtils.ts` exporting `normalizeModule(route, role)`.
   - Excluded all public auth routes (`/login`, `/register`, `/reset-password`, `/forgot-password`, `index.html`) from module parsing.
   - Sanitized leading hashes/slashes, trailing slashes, query parameters (`?redirect=...`), and hash anchors.
   - Added canonical route aliases (`laboratory` -> `lab`, `telemedicine` -> `consultation`, `analytics` -> `reports`, `records`, `hospital`, `documents`).
   - Verified zero AccessDenied screens on auth entry and proper fallback to default role modules: **126/126 assertions passed** (`scratch/test_bug03_routes.js`).

Detailed reports are available in:
- `docs/cleanup-audit/19-phase15-bug-fix-results.md`
- `docs/cleanup-audit/20-phase15-regression-results.md`


