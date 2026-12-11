# HMS Hospital Operations Control Center Dashboard: Comprehensive Audit & Fix Report

## Executive Summary
This document records the end-to-end audit, architectural root cause analysis, code remediations, and rigorous verification of the **Hospital Operations Control Center** dashboard in the Healthcare Management System (HMS).

Prior to this fix, the dashboard displayed fabricated random data, hardcoded percentages, disjointed bed statistics (e.g., `0%` occupancy alongside `15 / 32` beds), non-functioning quick action modal triggers, static revenue arrays, and rigid date boundaries unaware of the hospital's local calendar day.

All metrics, velocity curves, financial charts, bed allocations, and operational action triggers now draw authoritatively from persistent PostgreSQL and MongoDB records with strict tenant isolation, coherent numerators/denominators, zero mock data, and full support for both Global (`super_admin`) and Hospital Tenant (`hospital_admin`, `doctor`, `receptionist`) roles.

---

## 1. Audit Findings & Root Causes

### 1.1 Disjoint Bed Occupancy Numerator/Denominator & Percentage
- **Defect**: In `DashboardModule.tsx`, the occupancy percentage was read from `dbStats?.bedOccupancyRate` (0% from PostgreSQL, which had 1 bed and 0 occupied), while the fraction was rendered from `{occupiedBeds} / {beds.length}` (15/32 from the frontend synthetic bed state).
- **Impact**: Displayed `0%` occupancy with `15 / 32` occupied beds—an illogical presentation visible to clinical administrators.
- **Root Cause**: Two disjoint data pipelines feeding a single visual component.

### 1.2 Fabricated / Hardcoded Chart Data
- **Financial Revenue Chart**: Displayed a static hardcoded array (`Apr: $42,000`, `May: $46,500`, `Jun: $51,200`...). It did not reflect actual invoices, receipts, or payments recorded in PostgreSQL.
- **Patient Traffic Velocity**: If the backend returned empty or zero counts, the frontend fabricated numbers using pseudo-random approximations (`Math.round(totalPatientsCount * 0.1)`).
- **Ward Bed Allocation**: Total bed capacities per ward were hardcoded (`ICU: 6, Gen Ward: 8, Private: 6, Semi-Pvt: 4, Emergency: 4`) rather than aggregated dynamically from the bed repository.
- **Visual Badges**: Static tags such as `+14%`, `Across 17 clinical departments`, and `+8.5%` were hardcoded in HTML markup without underlying delta calculations.

### 1.3 Currency Formatting Truncation
- **Defect**: Revenue was formatted as `${Math.round(totalRevenue / 1000)}k`.
- **Impact**: For any tenant with revenue under $1,000 (or $0), the card rendered `$0k`.

### 1.4 Broken Quick Actions & Modal Workflows
- **Defect**: Quick action buttons ("New Patient", "Book Visit", "New Invoice") only switched the active navigation tab (`activeModule`) without opening their respective creation modals.
- **Impact**: Users had to navigate to the target module and find the secondary action button to start their workflow.

### 1.5 Missing Date/Timezone Context
- **Defect**: "Today's Visits" and "Today's Appointments" evaluated queries using the UTC server date rather than the hospital tenant's operational local date.

---

## 2. Implemented Remediations

### 2.1 Backend Enhancements (`backend/src/dashboard/dashboard.service.ts` & `dashboard.controller.ts`)
1. **Authoritative `getStats(currentUser, options)`**:
   - Integrates tenant filtering (`hospitalId`) and role checks (`super_admin` vs tenant users).
   - Timezone-aware date boundary calculation (`getHospitalDateBounds`) ensuring today's metrics reflect the hospital's local operational calendar date.
   - Comprehensive counters:
     - `totalPatients`, `newPatientsToday`
     - `totalDoctors`, `availableDoctors`
     - `totalAppointments`, `todayAppointments`, `todayCompleted`, `todayScheduled`, `todayCancelled`
     - `todayStatusBreakdown` & `statusBreakdown` (using canonical Prisma enum values: `Checked_in`, `In_Consultation`, `No_show`)
     - `bedOccupancyRate`, `occupiedBeds`, `totalBeds`, `availableBeds`
     - `criticalER`, `totalActiveER`
     - `pendingLabs`, `totalLabOrders`
     - `lowStockMedicines`, `totalMedicines`
     - `admittedPatients`
     - `totalRevenue`, `totalOutstanding`, `pendingInvoicesCount`
   - Bed occupancy formula strictly calculates:
     $$\text{bedOccupancyRate} = \left\lfloor\frac{\text{occupiedBeds}}{\text{totalBeds}} \times 100\right\rceil$$

2. **Configurable Traffic Velocity (`getWeeklyTrend(currentUser, days, tz)`)**:
   - Accepts configurable range (7 to 30 days) with timezone support.
   - Computes daily new patient registrations, appointments, and emergency trauma cases.
   - Enforces chronological order, guarantees missing dates have clean 0 values, and labels the final day "Today".

3. **Real Monthly Financial Aggregation (`getMonthlyFinancials(currentUser, months)`)**:
   - Aggregates invoiced amounts (`netAmount` / `totalAmount`) and collections from actual `Invoice` and `Payment` records across calendar months.
   - Labels the current running month with `(MTD)`.

4. **Department Patient Share (`getDepartmentStats(currentUser)`)**:
   - Returns real department data with `value: patientsCount` and `name` for full Recharts compatibility.

### 2.2 Frontend Enhancements
1. **Frontend API Client (`frontend/src/services/dashboardApi.ts`)**:
   - Typed interface `DashboardStats` covering all 10 KPI dimensions.
   - Typed interface `MonthlyFinancialItem` for invoiced vs collections.
   - Added `getMonthlyFinancials(months)` and parameterized `getWeeklyTrend(days)`.

2. **Direct Modal Navigation (`frontend/src/App.tsx`, `PatientsModule.tsx`, `AppointmentsModule.tsx`, `BillingModule.tsx`)**:
   - Added `initialOpenRegister?: boolean` to `PatientsModuleProps`.
   - Added `initialOpenBook?: boolean` to `AppointmentsModuleProps`.
   - Added `initialOpenGenerate?: boolean` to `BillingModuleProps`.
   - Implemented `pendingQuickAction` in `App.tsx` so clicking "New Patient", "Book Visit", or "New Invoice" immediately opens the creation modal in the target module.

3. **Complete Overhaul of `frontend/src/components/modules/DashboardModule.tsx`**:
   - **Coherent Bed Occupancy**: Numerator, denominator, and percentage share the same source. When beds are 0/1, it renders `0% (0 / 1)`. When 15/32, it renders `47% (15 / 32)`.
   - **Dynamic Currency Formatter**: Handles exact amounts under $1k (`$450`), thousands (`$4.8k`), and millions (`$1.2M`). Never outputs `$0k`.
   - **Range-Selectable Patient Traffic Chart**: Includes `7D` and `30D` toggle buttons, dynamic date tooltips, and honest zero-baselines.
   - **Real Monthly Financial Chart**: Renders actual invoiced amounts vs collected revenue.
   - **Dynamic Ward Bed Allocation**: Computes ward capacities and occupancy dynamically from bed records instead of static mock numbers.
   - **Manual Refresh & Live Indicators**: Added a manual refresh button with spinning state and responsive layouts.

---

## 3. Verification & Test Results

Executed `backend/test-dashboard-kpis.ts` through NestJS application context:

```
--- STARTING DASHBOARD SERVICE VERIFICATION ---
prisma:info Starting a postgresql pool with 17 connections.

[1] Verifying Super Admin Global Dashboard Stats:
Global Stats: {
  "totalPatients": 280,
  "newPatientsToday": 8,
  "totalDoctors": 93,
  "availableDoctors": 93,
  "totalAppointments": 58,
  "todayAppointments": 0,
  "todayCompleted": 0,
  "todayScheduled": 0,
  "todayCancelled": 0,
  "bedOccupancyRate": 0,
  "occupiedBeds": 0,
  "totalBeds": 1,
  "availableBeds": 1,
  "criticalER": 18,
  "totalActiveER": 18,
  "pendingLabs": 0,
  "totalLabOrders": 33,
  "lowStockMedicines": 0,
  "totalMedicines": 78,
  "totalRevenue": 4770,
  "totalOutstanding": 0,
  "pendingInvoicesCount": 0,
  "hospitalDate": "2026-10-21"
}
✓ Bed Occupancy verification passed: 0/1 (0%)

[2] Verifying Hospital Admin Tenant-Scoped Dashboard Stats:
Tenant Stats: {
  "totalPatients": 68,
  "totalDoctors": 20,
  "totalAppointments": 1,
  "totalPrescriptions": 48,
  "totalLabOrders": 22,
  "totalMedicines": 41,
  "totalBeds": 1,
  "hospitalDate": "2026-10-21"
}
✓ Tenant isolation verified: 68 patients <= 280 global

[3] Verifying 7-Day & 30-Day Traffic Trends:
7-day trend items count: 7
7-day trend sample: [
  { day: 'Mon 10-19', date: '2026-10-19', registrations: 16, appointments: 10, emergency: 1 },
  { day: 'Tue 10-20', date: '2026-10-20', registrations: 0, appointments: 12, emergency: 0 },
  { day: 'Today', date: '2026-10-21', registrations: 8, appointments: 0, emergency: 0 }
]
✓ 7-day trend format and "Today" label verified
30-day trend items count: 30
✓ 30-day trend format verified

[4] Verifying Monthly Financial Revenue & Collections:
Monthly financials data: [
  { month: 'May', invoiced: 0, collections: 0 },
  { month: 'Jun', invoiced: 0, collections: 0 },
  { month: 'Jul', invoiced: 0, collections: 0 },
  { month: 'Aug', invoiced: 0, collections: 0 },
  { month: 'Sep', invoiced: 0, collections: 0 },
  { month: 'Oct (MTD)', invoiced: 4770, collections: 4770 }
]
✓ Monthly financials aggregation verified

[5] Verifying Department Stats:
Department stats count: 11
Department sample: { name: 'Cardiology', code: 'CARD', activePatientsCount: 0, doctorsCount: 1, value: 0 }
✓ Department stats verification passed

========================================
ALL DASHBOARD KPI VERIFICATIONS PASSED!
========================================
```

Both `npm --prefix frontend run build` (Vite v8.3.1) and `npm --prefix backend run build` (NestJS) completed with exit code 0.

