# Phase 1: Authentication & Security Audit Report

**System:** Healthcare Management System (HMS)  
**Date:** October 8, 2026  
**Status:** Audit Completed — Pre-Implementation Baseline  

---

## 1. Executive Summary

This comprehensive audit evaluates the authentication mechanisms across both the Frontend (React 19 / Vite / TypeScript) and the Backend (NestJS / Mongoose / Prisma) of the Healthcare Management System.

The objective of **Phase 1** is to transition the application from demo/mock authentication remnants into a **real, hardened backend-driven authentication architecture**, removing mock shortcuts, fake unlocks, demo user arrays, and hardcoded credentials, while preserving existing clinical modules, UI designs, database records, and hierarchical RBAC rules.

---

## 2. Inventory of Authentication Components

### 2.1 Architecture Overview

| Component | Technology | File Path | Current Status |
| :--- | :--- | :--- | :--- |
| **Frontend Auth Context** | React Context API | `src/context/AuthContext.tsx` | Real backend login (`/api/auth/login`) implemented; contains leftover mock interfaces (`demoUsers`, `switchRole`, `switchUser`, `loginAs`, `ALLOWED_DEMO_ROLES`), mock `unlockSession` (> 4 chars bypass), and graceful failure vulnerability in `bootstrapAuth`. |
| **Frontend Login Page** | React / Tailwind CSS | `src/components/auth/LoginPage.tsx` | Connects to `useAuth().login(...)`; no mock login bypass, but displays demo email placeholders (`admin@demo.com`). |
| **Session Lock Modal** | React Modal | `src/components/auth/SessionLockModal.tsx` | Contains mock bypass: `"Quick Demo Unlock"`, hardcoded credentials `"demoPass2026!"` / PIN `"1234"`, and mock disclaimer text. |
| **Role Switcher Modal** | React Modal | `src/components/layout/RoleSwitcherModal.tsx` | Displays static informational role cards; references `demoUsers` and fallback to `patient@demo.com`. |
| **Topbar Persona Switcher** | React Component | `src/components/layout/Topbar.tsx` | Contains `[DEV ONLY] Switch Role Persona` button triggering `RoleSwitcherModal`. |
| **Patient Isolation & RBAC** | Utility Functions | `src/utils/patientIsolation.ts`, `src/utils/rbac.ts` | Contains hardcoded mock fallbacks: `patient@demo.com` -> `P001`, `patient2@demo.com` -> `P002`, `DEFAULT_DEMO_PATIENT_ID = 'P001'`. |
| **Mock Data Definitions** | Static TS Arrays | `src/data/mockData.ts` | Exports `DEMO_USERS` with 9 mock user records. |
| **API Client & Token Store** | Fetch Wrapper | `src/services/apiClient.ts` | Manages `inbox_hms_access_token` in `localStorage`; attaches `Bearer <token>` to all HTTP requests. |
| **Backend Auth Controller** | NestJS Controller | `backend/src/auth/auth.controller.ts` | Implements `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/me`. Blocks `/api/auth/register` with `403 Forbidden`. |
| **Backend Auth Service** | NestJS Service | `backend/src/auth/auth.service.ts` | Validates credentials via `bcrypt.compare(dto.password, user.passwordHash)`. Issues 15-min JWT access token and 7-day refresh token. Hashed refresh tokens stored in MongoDB `authSessionModel`. Contains dead `register()` method. |
| **Backend JWT Strategy** | Passport JWT | `backend/src/auth/strategies/jwt.strategy.ts` | Validates JWT Bearer tokens; extracts `sub` claim and confirms user is active, unlocked, and non-suspended in DB. |
| **Backend Users Service** | NestJS Service | `backend/src/users/users.service.ts` | Enforces hierarchical tenant-scoped user management. Strips sensitive fields via `sanitizeUser()`. |
| **Backend Bootstrap Seeding** | NestJS Bootstrap | `backend/src/main.ts` | `ensureAuthAccounts()` creates default roles with `Password123!` if missing in MongoDB & PostgreSQL. |
| **Database Prisma Seed** | Prisma Seeder | `backend/prisma/seed.ts` | Seeds default institutional roles with `Password123!` into PostgreSQL. |

---

## 3. Search Findings & Audit Analysis

### 3.1 `DEMO_USERS` & `demoUsers`
* **`src/data/mockData.ts` (lines 35–108)**: Defines `export const DEMO_USERS: User[] = [ ... ]` containing 9 demo accounts (`admin@demo.com`, `hospadmin@demo.com`, `doctor@demo.com`, `nurse@demo.com`, `reception@demo.com`, `pharmacy@demo.com`, `accountant@demo.com`, `insurance@demo.com`, `patient@demo.com`).
* **`src/context/AuthContext.tsx` (lines 169, 532)**: `AuthContextType` defines `demoUsers: User[]` and provides `demoUsers: []`.
* **`src/components/layout/RoleSwitcherModal.tsx` (lines 12, 74–77)**: Consumes `demoUsers` and filters for staff and patient.
* **`src/components/modules/SettingsModule.tsx` (line 111)**: Destructures `demoUsers` from `useAuth()` (unused).

### 3.2 Demo Emails (`@demo.com`)
* **`admin@demo.com`**:
  * `src/data/mockData.ts` (line 39)
  * `src/components/auth/LoginPage.tsx` (lines 48, 291)
  * `backend/src/main.ts` (line 68)
  * `backend/prisma/seed.ts` (line 280)
  * `backend/test-rbac-hierarchy.ts` (line 92)
* **`hospadmin@demo.com`**:
  * `src/data/mockData.ts` (line 47)
  * `backend/src/main.ts` (line 69)
  * `backend/prisma/seed.ts` (line 281)
  * `backend/test-rbac-hierarchy.ts` (line 99)
* **`doctor@demo.com`, `nurse@demo.com`, `reception@demo.com`, `pharmacy@demo.com`, `accountant@demo.com`, `insurance@demo.com`**:
  * Present in `src/data/mockData.ts`, `backend/src/main.ts`, `backend/prisma/seed.ts`.
* **`patient@demo.com` & `patient2@demo.com`**:
  * `src/data/mockData.ts` (lines 100, 311)
  * `src/components/layout/RoleSwitcherModal.tsx` (lines 76, 80)
  * `src/utils/patientIsolation.ts` (lines 20–21)
  * `src/utils/rbac.ts` (lines 418, 460, 498, 552)
  * `backend/src/main.ts` (line 76)
  * `backend/prisma/seed.ts` (lines 201, 223, 288, 289)

### 3.3 Hardcoded Passwords & Secret Credentials
* **`Password123!`**:
  * Found in `backend/src/main.ts` (line 79) — bcrypt hashed during startup auto-seeding.
  * Found in `backend/prisma/seed.ts` (line 278) — bcrypt hashed during database seed.
  * Found in `backend/test-rbac-hierarchy.ts` and `backend/test-auth.js` for automated test credentials.
* **`demoPass2026!` & PIN `1234`**:
  * Found in `src/components/auth/SessionLockModal.tsx` (lines 26, 35, 39, 144) — hardcoded mock credentials for workstation unlocking.

### 3.4 Storage & Token Usage (`localStorage` / `sessionStorage`)
* **Session Storage**: Not utilized anywhere in the codebase.
* **Cookies**: Not utilized for auth; pure Bearer JWT token strategy.
* **Local Storage Keys**:
  * `inbox_hms_access_token`: Active JWT access token stored by `src/services/apiClient.ts`.
  * `inbox_hms_refresh_token`: Active JWT refresh token stored by `src/context/AuthContext.tsx`.
  * `inbox_hms_auth`: `'true'` or `'false'` string tracking authentication state.
  * `inbox_hms_auth_user`: Serialized `AuthUser` object caching active user profile.
  * `inbox_hms_theme`: Dark/light mode preference (`'dark'` / `'light'`).
  * `inbox_hms_state_v2`: Offline cache of non-authoritative client modules (specifically excluding appointments, patients, doctors, departments).
  * `inbox_hms_doctor_permissions`: Stale legacy key purged on startup in `src/utils/rbac.ts`.

### 3.5 Mock Authentication Functions & Vulnerabilities Found
1. **Mock Session Unlock Bypass (`unlockSession`)**:
   In `src/context/AuthContext.tsx`:
   ```ts
   const unlockSession = (credential: string): boolean => {
     const cred = credential ? credential.trim() : '';
     if (cred.length >= 4) { // ANY input >= 4 characters unlocks the session!
       setIsLocked(false);
       return true;
     }
     return false;
   };
   ```
   Coupled with `SessionLockModal.tsx` having a `"Quick Demo Unlock"` button (`handleQuickUnlock`), any user could bypass session security without backend credential verification.

2. **Unverified Cached Session Retention on Bootstrap**:
   In `src/context/AuthContext.tsx` `bootstrapAuth`:
   ```ts
   try {
     const res = await fetch('/api/auth/me', ...);
     if (res.ok) { ... }
     else if (isMounted) { logout(); }
   } catch (err) {
     console.warn('[AuthContext] Verification error:', err);
     // VULNERABILITY: If network fails or server is offline, logout() is NOT called!
     // The application remained marked as isAuthenticated: true with unverified localStorage data!
   }
   ```

3. **Mock Role Switching Stubs**:
   `switchRole`, `switchUser`, `loginAs`, and `ALLOWED_DEMO_ROLES` remain exposed in `AuthContextType`, giving the impression that persona switching is possible on the client.

4. **Hardcoded Patient Fallbacks in RBAC & Isolation**:
   In `src/utils/rbac.ts` and `src/utils/patientIsolation.ts`:
   Checking if `user.email === 'patient2@demo.com' ? 'P002' : 'P001'` bypasses the real database `patientId` attribute stored on the user record.

5. **Topbar DEV Role Switcher**:
   `src/components/layout/Topbar.tsx` displays `[DEV ONLY] Switch Role Persona`, which opens `RoleSwitcherModal`.

---

## 4. Remediation Plan for Phase 1

1. **Remove Frontend Demo Authentication & Bypasses**:
   * Ensure `LoginPage.tsx` validates strictly against the NestJS backend `POST /api/auth/login`. Remove `admin@demo.com` examples and replace with neutral organizational placeholders (`staff@hospital.org`).
   * Remove `handleQuickUnlock`, `demoPass2026!`, and mock PIN references from `SessionLockModal.tsx`.
   * Update `unlockSession` in `AuthContext.tsx` to authenticate against backend credentials (`POST /api/auth/login` using `currentUser.email` and entered password) rather than accepting arbitrary 4-character strings.
   * Harden `bootstrapAuth` in `AuthContext.tsx`: if verification against `/api/auth/me` fails or throws a network exception, invalidate the unverified session and force login.
   * Remove mock switching stubs (`switchRole`, `switchUser`, `loginAs`, `demoUsers`) or cleanly deprecate them without breaking component interfaces.
   * Clean up `RoleSwitcherModal.tsx` to serve purely as an informational RBAC Architecture guide without mock patient/staff fallback objects.
   * Remove `[DEV ONLY] Switch Role Persona` shortcut from `Topbar.tsx`.
   * Clean up mock email checks in `src/utils/patientIsolation.ts` and `src/utils/rbac.ts`, relying strictly on `user.patientId` / `user.patientCode`.
   * Keep `DEMO_USERS` in `mockData.ts` disconnected from frontend authentication flow (or safely mark as legacy sample data), ensuring no authentication path connects to it.
   * Verify all tests and builds pass cleanly on both frontend and backend.

