# Phase 2: Frontend Package Audit Report

**Audit Target:** `frontend/package.json` & `frontend/package-lock.json`  
**Status:** **AUDIT COMPLETE — STOPPED FOR USER APPROVAL (NO PACKAGES UNINSTALLED)**  

---

## 1. Executive Summary

A comprehensive dependency usage audit was performed for the frontend single-page application by cross-referencing all 13 runtime `dependencies` and 9 `devDependencies` against all source files (`frontend/src/**/*.ts`, `frontend/src/**/*.tsx`), configuration files (`vite.config.ts`, `tsconfig.json`, `index.html`), and package scripts.

* **Total Frontend Direct Dependencies:** 22 packages (13 runtime + 9 dev).
* **Confirmed Unused / Redundant Packages:** 8 packages.
  * 4 runtime dependencies completely unreferenced in client code (`@google/genai`, `express`, `dotenv`, `motion`).
  * 4 dev dependencies unneeded or redundant (`@types/express`, `tsx`, `esbuild`, `autoprefixer`).
* **Confirmed Essential / Required Packages:** 14 packages (React 19, Vite, Tailwind v4, Recharts, Lucide, i18next, TypeScript).
* **Estimated Bundle / Install Savings:** Removal of these unused packages eliminates unnecessary node server binaries and unreferenced GenAI SDKs from the frontend workspace.

---

## 2. Proposed Dependency Removals (Candidate Analysis)

### Candidate 1: `@google/genai`
* **Installed Version in `package.json`:** `^2.4.0`
* **Dependency Type:** Direct runtime dependency (`dependencies`)
* **Why it appears unused:** Zero imports or references across `frontend/src`, `frontend/public`, and `frontend/vite.config.ts`. The HMS application interacts with the hospital backend API; no client-side Gemini direct calls exist.
* **Files and Configurations Searched:**
  * `frontend/src/**/*.{ts,tsx}` $\rightarrow$ 0 matches
  * `frontend/vite.config.ts` $\rightarrow$ 0 matches
  * `frontend/index.html` $\rightarrow$ 0 matches
* **Risk & Potential Impact:** **Zero Risk**. No code depends on this package.
* **Recommended Action:** **Uninstall** (`npm uninstall @google/genai` in `frontend/`).

---

### Candidate 2: `express` & `@types/express`
* **Installed Version in `package.json`:** `express: ^4.21.2`, `@types/express: ^4.17.21`
* **Dependency Type:** Direct runtime (`express`) and dev dependency (`@types/express`)
* **Why it appears unused:** `express` is a Node.js HTTP server framework. The frontend is a static Vite Single-Page Application running in the browser. There is no Node server file in `frontend/`.
* **Files and Configurations Searched:**
  * `frontend/src/**/*.{ts,tsx}` $\rightarrow$ 0 matches
  * `frontend/vite.config.ts` $\rightarrow$ 0 matches
  * `frontend/package.json` scripts: `"clean": "rm -rf dist server.js"` contains a reference to non-existent `server.js`.
* **Risk & Potential Impact:** **Zero Risk**. Express cannot run in a browser client bundle.
* **Recommended Action:** **Uninstall** (`npm uninstall express @types/express` in `frontend/`).

---

### Candidate 3: `dotenv`
* **Installed Version in `package.json`:** `^17.2.3`
* **Dependency Type:** Direct runtime dependency (`dependencies`)
* **Why it appears unused:** Vite has built-in environment variable loading (`import.meta.env`). Browser applications do not load `dotenv` at runtime.
* **Files and Configurations Searched:**
  * `frontend/src/**/*.{ts,tsx}` $\rightarrow$ 0 matches
  * `frontend/vite.config.ts` $\rightarrow$ 0 matches
* **Risk & Potential Impact:** **Zero Risk**. Native Vite handles all client environment loading.
* **Recommended Action:** **Uninstall** (`npm uninstall dotenv` in `frontend/`).

---

### Candidate 4: `motion`
* **Installed Version in `package.json`:** `^12.23.24`
* **Dependency Type:** Direct runtime dependency (`dependencies`)
* **Why it appears unused:** No components import `motion` or `AnimatePresence`. UI transitions are handled through Tailwind CSS utility classes (e.g. `transition-all`, `duration-200`, `ease-in-out`).
* **Files and Configurations Searched:**
  * `frontend/src/**/*.{ts,tsx}` $\rightarrow$ 0 matches (only one CSS class `motion-reduce:transition-none` in `Topbar.tsx`, which is a native Tailwind modifier).
* **Risk & Potential Impact:** **Zero Risk**. Verified 0 JavaScript imports.
* **Recommended Action:** **Uninstall** (`npm uninstall motion` in `frontend/`).

---

### Candidate 5: `tsx`
* **Installed Version in `package.json`:** `^4.21.0`
* **Dependency Type:** Direct dev dependency (`devDependencies`)
* **Why it appears unused:** `tsx` is a TypeScript execution CLI for Node.js (`npx tsx script.ts`). None of the frontend scripts in `frontend/package.json` use `tsx` (`dev` uses `vite`, `build` uses `vite build`, `lint` uses `tsc`).
* **Files and Configurations Searched:**
  * `frontend/package.json` scripts $\rightarrow$ 0 matches
* **Risk & Potential Impact:** **Zero Risk**.
* **Recommended Action:** **Uninstall** (`npm uninstall -D tsx` in `frontend/`).

---

### Candidate 6: `esbuild`
* **Installed Version in `package.json`:** `^0.28.0`
* **Dependency Type:** Direct dev dependency (`devDependencies`)
* **Why it appears unused:** Vite already bundles and manages its own internal compatible version of `esbuild`. Having an explicit top-level `esbuild` entry in `devDependencies` is redundant and can cause version lock conflicts.
* **Files and Configurations Searched:**
  * `frontend/package.json` scripts $\rightarrow$ 0 matches
  * `frontend/vite.config.ts` $\rightarrow$ 0 matches
* **Risk & Potential Impact:** **Zero Risk**. Vite uses its internal bundler.
* **Recommended Action:** **Uninstall** (`npm uninstall -D esbuild` in `frontend/`).

---

### Candidate 7: `autoprefixer`
* **Installed Version in `package.json`:** `^10.4.21`
* **Dependency Type:** Direct dev dependency (`devDependencies`)
* **Why it appears unused:** The project uses Tailwind CSS v4 (`tailwindcss@^4.3.3` with `@tailwindcss/vite@^4.3.3`). Tailwind v4 includes the Lightning CSS engine which performs vendor prefixing automatically without PostCSS `autoprefixer`.
* **Files and Configurations Searched:**
  * `frontend/vite.config.ts` $\rightarrow$ only imports `@tailwindcss/vite`, no PostCSS or autoprefixer config.
* **Risk & Potential Impact:** **Zero Risk**.
* **Recommended Action:** **Uninstall** (`npm uninstall -D autoprefixer` in `frontend/`).

---

## 3. Confirmed Required Frontend Dependencies (DO NOT REMOVE)

| Package | Version | Type | Where It Is Used / Purpose |
| :--- | :--- | :---: | :--- |
| `react` | `^19.0.1` | runtime | Core React UI library. Used across all 46 components. |
| `react-dom` | `^19.0.1` | runtime | React DOM renderer. Used in `frontend/src/main.tsx`. |
| `@vitejs/plugin-react` | `^6.1.1` | runtime | Vite plugin for React Fast Refresh and JSX transform (`vite.config.ts`). |
| `@tailwindcss/vite` | `^4.3.3` | runtime | Vite plugin for Tailwind CSS v4 integration (`vite.config.ts`). |
| `tailwindcss` | `^4.3.3` | dev | Core Tailwind CSS v4 engine. |
| `vite` | `^8.3.0` | runtime | Frontend dev server, proxy, and production bundler. |
| `lucide-react` | `^0.546.0` | runtime | Comprehensive medical, clinical, and navigation icon set. |
| `recharts` | `^3.10.1` | runtime | Charting library for `DashboardModule`, `ReportsModule`, `OPDModule`. |
| `i18next` | `^26.4.2` | runtime | Core internationalization engine (`frontend/src/i18n/index.ts`). |
| `react-i18next` | `^17.0.16` | runtime | React hooks (`useTranslation`) for multilingual support (ENG, GER, DUT). |
| `typescript` | `^7.0.2` | dev | TypeScript compiler for type checking (`npm run lint` $\rightarrow$ `tsc --noEmit`). |
| `@types/react` | `^19.3.0` | dev | TypeScript type definitions for React 19. |
| `@types/react-dom` | `^19.3.0` | dev | TypeScript type definitions for React DOM 19. |
| `@types/node` | `^22.14.0` | dev | Node types for `vite.config.ts` (`path.resolve`, `__dirname`). |

---

## 4. Master Frontend Package Action Plan

| Package | Current Type | Proposed Action | Reason | Risk |
| :--- | :--- | :--- | :--- | :---: |
| `@google/genai` | `dependencies` | **Uninstall** | Unused client-side; zero imports | None |
| `express` | `dependencies` | **Uninstall** | Node server framework in static SPA | None |
| `@types/express` | `devDependencies` | **Uninstall** | Unused types | None |
| `dotenv` | `dependencies` | **Uninstall** | Unused client-side; native Vite used | None |
| `motion` | `dependencies` | **Uninstall** | Zero imports; CSS transitions used | None |
| `tsx` | `devDependencies` | **Uninstall** | Unused in frontend scripts | None |
| `esbuild` | `devDependencies` | **Uninstall** | Redundant; bundled internally by Vite | None |
| `autoprefixer` | `devDependencies` | **Uninstall** | Redundant in Tailwind v4 engine | None |

---

## STOP NOTICE
**No packages have been uninstalled.** Removals will only be executed in Phase 5 after your explicit approval.

