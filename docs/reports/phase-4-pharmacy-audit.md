# Phase 4: Pharmacy Module Audit & Migration Strategy

## 1. Executive Summary

This document constitutes the comprehensive Phase 4 audit of the existing Pharmacy and Prescription workflows in the Healthcare Management System (HMS). It maps all frontend components, backend controllers, services, database models, RBAC rules, and tenant boundaries, detailing the transition path from static mock/MongoDB structures to an authoritative **PostgreSQL + Prisma + Row-Level Security (RLS)** architecture.

---

## 2. Current Pharmacy Architecture

The current application handles pharmacy and prescribing across two separate front-end modules and two backend modules:

```
┌────────────────────────────────────────────────────────┐
│                        FRONTEND                        │
├───────────────────────────┬────────────────────────────┤
│      PharmacyModule       │     PrescriptionsModule    │
│ (Formulary, Stock, Cat)   │  (E-Rx Ledger, Dispense)   │
└─────────────┬─────────────┴─────────────┬──────────────┘
              │                           │
              ▼                           ▼
┌────────────────────────────────────────────────────────┐
│                  HMSContext State                      │
│ - medicines: Medicine[] (generateSyntheticMedicines)   │
│ - prescriptions: Prescription[] (generateSynthetic...) │
│ - localStorage caching ('inbox_health_hms_state_v1')   │
└───────────────────────────┬────────────────────────────┘
                            │ (partial/mock)
                            ▼
┌────────────────────────────────────────────────────────┐
│                    NESTJS BACKEND                      │
├───────────────────────────┬────────────────────────────┤
│      PharmacyModule       │     PrescriptionsModule    │
│  - /api/pharmacy/medicines│  - /api/prescriptions      │
│  - /api/pharmacy/dispense │  - /api/prescriptions/:id  │
└─────────────┬─────────────┴─────────────┬──────────────┘
              │                           │
              ▼                           ▼
┌────────────────────────────────────────────────────────┐
│                    DATABASE TIER                       │
│ - MongoDB: medicines, prescriptions, transactions      │
│ - PostgreSQL: Prisma models ready for activation       │
└────────────────────────────────────────────────────────┘
```

---

## 3. Current Data Sources

| Domain Entity | Primary Source of Truth (Live) | Secondary Source / Fallback |
|---|---|---|
| **Medicines Formulary** | `HMSContext.tsx` (`medicines` array) | `src/data/mockData.ts` (`generateSyntheticMedicines()`) |
| **Prescriptions** | `HMSContext.tsx` (`prescriptions` array) | `src/data/mockData.ts` (`generateSyntheticPrescriptions()`) |
| **Categories** | Hardcoded array in `PharmacyModule.tsx` (`10` categories) | None |
| **Suppliers** | Ad-hoc strings in `mockData.ts` (`Pfizer Health`, `Novartis`, etc.) | None |
| **Stock Adjustments** | In-memory `updateMedicineStock` mutating Context | None (persisted only to localStorage) |
| **Dispensing** | In-memory `dispensePrescription` in `HMSContext.tsx` | None (persisted only to localStorage) |

---

## 4. Existing MongoDB Schemas & Backend Implementation

1. **`Medicine`** (`backend/src/database/schemas/medicine.schema.ts`):
   - Mongoose collection: `medicines`
   - Fields: `customId`, `name`, `genericName`, `category`, `manufacturer`, `batchNumber`, `expiryDate`, `purchasePrice`, `sellingPrice`, `unitPrice`, `stockQuantity`, `minStockLevel`, `unit`, `hospitalId`, `isArchived`.
2. **`Prescription`** (`backend/src/database/schemas/prescription.schema.ts`):
   - Mongoose collection: `prescriptions`
   - Fields: `customId`, `hospitalId`, `patientId`, `patientName`, `doctorId`, `doctorName`, `date`, `diagnosis`, `notes`, `status`, `dispensed`, `dispensedAt`, `dispensedBy`, subdocuments `medicines` (`medicineId`, `medicineName`, `dosage`, `frequency`, `duration`, `route`, `instructions`).
3. **`PharmacyTransaction`** (`backend/src/database/schemas/pharmacy-transaction.schema.ts`):
   - Mongoose collection: `pharmacy_transactions`
   - Fields: `customId`, `prescriptionId`, `patientId`, `patientName`, `hospitalId`, `dispensedByUserId`, `pharmacistName`, `items`, `totalAmount`, `transactionDate`.
4. **`Inventory`** (`backend/src/database/schemas/inventory.schema.ts`):
   - General medical equipment & supply inventory.

---

## 5. Existing Frontend Components

1. **`PharmacyModule.tsx`** (`src/components/modules/PharmacyModule.tsx`):
   - Formulary Catalog table (Medicines, Brand, Generic, Category, Manufacturer, Batch, Expiry, Prices, Stock).
   - Metrics cards: Total Formulary Count, Low-Stock Warning, Total Stock Value, Active Stock.
   - Restock / Quantity adjustment modal (`updateMedicineStock`).
   - Add / Edit Medicine modal (`addMedicine`, `updateMedicine`).
   - Archive / Delete confirmation modal (`deleteMedicine`).
   - Category filtering & Search inputs.
2. **`PrescriptionsModule.tsx`** (`src/components/modules/PrescriptionsModule.tsx`):
   - Electronic Prescriptions Ledger.
   - Status filters (`Active`, `Completed`, `Dispensed`, `All`).
   - Dispense button triggering `dispensePrescription`.
   - Print Rx document dialog (`onPrintDocument`).
3. **`PatientPortalModule.tsx`** (`src/components/modules/PatientPortalModule.tsx`):
   - Displays filtered prescriptions where `p.patientId === currentPatientId`.

---

## 6. Mock Data & LocalStorage References

- **`src/data/mockData.ts`**:
  - `generateSyntheticMedicines()`: Generates 50 synthetic medicines with prices, dosages, and stock levels.
  - `generateSyntheticPrescriptions()`: Generates 50 synthetic prescriptions linked to patients.
- **`src/context/HMSContext.tsx`**:
  - Initializes `initialMeds` from `generateSyntheticMedicines()`.
  - Initializes `initialPrescriptions` from `generateSyntheticPrescriptions()`.
  - Serializes `medicines` and `prescriptions` into `localStorage` under `inbox_health_hms_state_v1`.
  - Mutates `data.medicines` and `data.prescriptions` in-memory.

---

## 7. RBAC & Security Structure

The permission matrix defines the following institutional policies for Pharmacy:

| Role | Module: `pharmacy` Permissions | Module: `prescriptions` Permissions | Scope |
|---|---|---|---|
| **SUPER_ADMIN** | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `DISPENSE` | `VIEW`, `CREATE`, `EDIT`, `DELETE` | Global (All Hospitals) |
| **HOSPITAL_ADMIN** | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `DISPENSE` | `VIEW`, `CREATE`, `EDIT`, `DELETE` | Hospital Tenant |
| **PHARMACIST** | `VIEW`, `CREATE`, `EDIT`, `DISPENSE` | `VIEW` | Hospital Tenant |
| **DOCTOR** | `VIEW` (no stock mutation) | `VIEW`, `CREATE`, `EDIT` | Hospital Tenant / Assigned Patients |
| **NURSE** | `VIEW` (read formulary only) | `VIEW` | Hospital Tenant |
| **RECEPTIONIST** | None | None | None |
| **PATIENT** | None | `VIEW` (own records only) | Own Patient ID |

---

## 8. Hospital Tenant Isolation

- Currently, MongoDB schemas contain `hospitalId: Types.ObjectId`.
- Backend controllers use `ScopeGuard` and `OwnershipService` to filter by `currentUser.hospitalId`.
- In Phase 4, **PostgreSQL Row-Level Security (RLS)** will enforce this at the database engine level via `current_app_hospital_id()`.
- Application-level validation via `TenantSafetyValidator` will prevent cross-hospital medicine, patient, and doctor references in prescriptions and dispensing.

---

## 9. Migration Risks & Mitigations

| Risk | Impact | Mitigation Strategy |
|---|---|---|
| **Negative Stock Dispensing** | Inconsistent inventory state | Database-level check constraints and transactional validation: `stockQuantity - requestedQty >= 0`. |
| **Dispensing Expired Batches** | Clinical risk / Patient harm | Mandatory check against `expiryDate >= today` prior to stock deduction. |
| **Race Conditions during Dispense** | Over-dispensing simultaneous prescriptions | Atomic Prisma transactions (`prisma.$transaction`) with optimistic concurrency checks. |
| **Cross-Tenant Entity Reference** | Leakage of Hospital A medicines in Hospital B prescriptions | Enforce `TenantSafetyValidator.validatePrescriptionConsistency` ensuring all IDs share `hospitalId`. |
| **Frontend UI Breakage** | Broken formulary views during cutover | Maintain exact field naming compatibility in `pharmacyApi.ts` and `Medicine` interface. |

---

## 10. Target PostgreSQL + Prisma Architecture

```
                                  Hospital (Tenant)
                                         │
                 ┌───────────────────────┼───────────────────────┐
                 │ 1:N                   │ 1:N                   │ 1:N
                 ▼                       ▼                       ▼
          MedicineCategory            Supplier                Patient
                 │                       │                       │
                 │ 1:N                   │ 0..1:N                │ 1:N
                 ▼                       ▼                       │
              Medicine ─────────► MedicineBatch                  │
                 │                       │                       │
                 │ 1:N                   │ 0..1:N                │
                 ├───────────────────────┴───────────────┐       │
                 ▼                                       ▼       ▼
           StockMovement                            Prescription
         (Audit trail of all                             │
         stock in/out/dispense)                          │ 1:N
                                                         ▼
                                                  PrescriptionItem
                                                         ▲
                                                         │
                                                  PharmacyDispense
                                            (Atomic Dispense Record)
```

The database models, API endpoints, RLS policies, and tests defined in subsequent sections fulfill this target architecture.
