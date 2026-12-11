# HMS Cleanup & Action Register

**Project:** Healthcare Management System (HMS)  
**Created:** 2026-10-13  
**Updated:** 2026-10-13T10:50:00+05:30  
**Status:** Phase 4 (Files) & Phase 5 (Packages) Executed; Rehydration & Testing Underway  

---

## 1. Register Overview

This register tracks all proposed, approved, executed, and rejected cleanup operations across files and dependencies.

* Status Definitions:
  * `PROPOSED` — Identified during audit, awaiting user decision.
  * `APPROVED` — Explicitly approved by user for deletion/uninstallation.
  * `REJECTED` — User elected to retain or deemed unsafe.
  * `COMPLETED` — Safely executed and verified against regression suites.
  * `ROLLED_BACK` — Reverted due to unexpected regression.

---

## 2. File Cleanup Action Register

| Action ID | Target Path | Classification | Proposed Action | User Approval | Execution Status | Notes |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `FILE-001` | `backend/src/prisma/prisma.module.ts` | `CONFIRMED_UNUSED` | Delete re-export stub | **APPROVED** | **COMPLETED** | 0 references found in 378 files. Safely removed. |
| `FILE-002` | `backend/src/prisma/prisma.service.ts` | `CONFIRMED_UNUSED` | Delete re-export stub | **APPROVED** | **COMPLETED** | 0 references found in 378 files. Safely removed. |
| `FILE-003` | `backend/test/app.e2e-spec.ts` | `POTENTIALLY_UNUSED` | Delete or retain stub | **REJECTED** | **RETAINED** | Retained per user instruction. |
| `FILE-004` | `frontend/dist/` | `GENERATED` | Clean or Retain | Retained | **RETAINED** | Rebuilt during build verification. |
| `FILE-005` | `backend/dist/` | `GENERATED` | Clean or Retain | Retained | **RETAINED** | Rebuilt during build verification. |
| `FILE-006` | `extracted_phrases.json` | `POTENTIALLY_UNUSED` | Review and retain | **REVIEWED** | **RETAINED** | Preserved alongside `extract-phrases.cjs`. |
| `FILE-007` | `extract-phrases.cjs` | `POTENTIALLY_UNUSED` | Archive or Retain | **REJECTED** | **RETAINED** | Preserved per user instruction. |
| `FILE-008` | `build-i18n-dictionaries.cjs` | `POTENTIALLY_UNUSED` | Archive or Retain | **REJECTED** | **RETAINED** | Preserved per user instruction. |
| `FILE-009` | `frontend/scripts/*` (5 files) | `POTENTIALLY_UNUSED` | Archive or Retain | **REJECTED** | **RETAINED** | Preserved per user instruction. |
| `FILE-010` | Root `test-*.cjs` (5 files) | `REQUIRED` | **RETAIN** | N/A | **RETAINED** | Standalone verification test suites. |
| `FILE-011` | All `*.md` documentation files | `REQUIRED` | **RETAIN (PROTECTED)** | N/A | **RETAINED** | Mandatory markdown protection rule. |

---

## 3. Dependency Cleanup Action Register

| Action ID | Package Name | Scope | Current Version | Proposed Action | User Approval | Execution Status | Notes |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: | :--- |
| `DEP-FE-01` | `@google/genai` | Frontend Dependencies | `^2.4.0` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-02` | `express` | Frontend Dependencies | `^4.21.2` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-03` | `@types/express` | Frontend DevDependencies | `^4.17.21` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-04` | `dotenv` | Frontend Dependencies | `^17.2.3` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-05` | `motion` | Frontend Dependencies | `^12.23.24` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-06` | `tsx` | Frontend DevDependencies | `^4.21.0` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-07` | `esbuild` | Frontend DevDependencies | `^0.28.0` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-FE-08` | `autoprefixer` | Frontend DevDependencies | `^10.4.21` | Uninstall | **APPROVED** | **COMPLETED** | Uninstalled via `npm uninstall`. |
| `DEP-BE-01` | Backend Runtime Deps (16 pkgs) | Backend Dependencies | Various | **RETAIN ALL** | **RETAINED** | **RETAINED** | Zero backend dependencies modified. |
| `DEP-BE-02` | `@nestjs/schematics` | Backend DevDependencies | `^10.2.3` | Retain | **RETAINED** | **RETAINED** | Preserved untouched. |
