# Inbox Health HMS - Backend Unit Testing Suite

Comprehensive unit test suite for the NestJS backend of the Inbox Health Hospital Management System (HMS).

All unit tests are isolated, deterministic, and execute against a mocked data layer (Prisma ORM), ensuring zero dependency on live databases or external services.

---

## Folder Structure

The unit testing framework is organized in the root directory under `unit-tests/`:

```text
Inbox-Managment-main/
├── unit-tests/
│   ├── README.md                      # Architecture, conventions, and execution guide
│   ├── UNIT-TESTING-REPORT.md         # Comprehensive coverage and verification report
│   ├── jest.config.js                 # Dedicated root Jest configuration
│   ├── tsconfig.spec.json             # TypeScript configuration for unit test compilation
│   ├── test-mocks.ts                  # Centralized Prisma and RBAC mock utilities
│   ├── rbac/
│   │   ├── roles.guard.spec.ts        # RBAC roles authorization guard tests (6 tests)
│   │   └── scope.guard.spec.ts        # Multi-facility & ownership scope guard tests (5 tests)
│   ├── auth/
│   │   └── auth.service.spec.ts       # Authentication, tokens, and credential tests (15 tests)
│   ├── patients/
│   │   └── patients.service.spec.ts   # Patient demographics & medical records tests (11 tests)
│   ├── appointments/
│   │   └── appointments.service.spec.ts # Scheduling, conflict detection & status tests (12 tests)
│   ├── doctors/
│   │   └── doctors.service.spec.ts    # Doctor profiles & availability scheduling tests (9 tests)
│   ├── billing/
│   │   └── billing.service.spec.ts    # Invoicing, discounts, and payment lifecycle tests (9 tests)
│   ├── pharmacy/
│   │   └── pharmacy.service.spec.ts   # Inventory, batch tracking, & dispensing tests (11 tests)
│   ├── laboratory/
│   │   └── laboratory.service.spec.ts # Lab orders, status workflow, & sample tests (12 tests)
│   ├── ipd/
│   │   └── ipd.service.spec.ts        # Inpatient admissions, bed transfers & discharge tests (9 tests)
│   ├── consultations/
│   │   └── consultations.service.spec.ts # Clinical encounters & consultation workflow (8 tests)
│   ├── emergency/
│   │   └── emergency.service.spec.ts  # Triage, emergency admissions & vital tracking (7 tests)
│   ├── ambulance/
│   │   └── ambulance.service.spec.ts  # Fleet dispatch, trips & driver assignments (7 tests)
│   ├── blood-bank/
│   │   └── blood-bank.service.spec.ts # Blood donor screening, inventory & compatibility (7 tests)
│   └── radiology/
│       └── radiology.service.spec.ts  # Imaging test orders, modalities & reports (8 tests)
```

---

## Execution Commands

You can run the unit test suite directly from the project root:

| Command | Description |
|---|---|
| `npm run test:unit` | Executes all 15 unit test suites (140 tests) in sequential, deterministic order (`--runInBand`). |
| `npm run test:unit:watch` | Runs Jest in interactive watch mode for rapid test-driven development. |
| `npm run test:unit:cov` | Executes all unit test suites and outputs a complete code coverage report to `unit-tests/coverage/`. |

*(The backend directory `backend/` also provides identical proxy scripts: `npm run test:unit`, `npm run test:unit:watch`, and `npm run test:unit:cov`)*.

---

## Architecture & Mocking Strategies

### 1. Zero Database Connectivity
Unit tests **never** connect to PostgreSQL. All data persistence interactions are completely mocked via `unit-tests/test-mocks.ts`.

### 2. Centralized Mocks (`unit-tests/test-mocks.ts`)
- `createMockPrismaService()`: Returns a full mock object implementing all Prisma delegates (`patient`, `user`, `appointment`, `invoice`, `medicine`, `admission`, etc.) with `findUnique`, `findFirst`, `findMany`, `create`, `update`, `delete`, `count`, and `$transaction` handlers.
- `createMockConfigService()`: Returns environment and JWT secret mappings for predictable token generation.
- `createMockJwtService()`: Fast, deterministic token signing and decoding without cryptographic overhead.
- `createMockOwnershipService()`: Simulates hospital boundary verification and tenant isolation checks.

---

## Conventions for Adding New Tests

1. **Test Location**: Place new unit test files inside their respective module folder in `unit-tests/<module>/<name>.spec.ts`.
2. **Naming Convention**:
   - Services: `<feature>.service.spec.ts`
   - Guards: `<guard-name>.guard.spec.ts`
3. **Module Compilation**:
   Always initialize the testing module using NestJS's `Test.createTestingModule(...)`:
   ```typescript
   const module: TestingModule = await Test.createTestingModule({
     providers: [
       MyFeatureService,
       { provide: PrismaService, useValue: mockPrismaService },
     ],
   }).compile();
   ```
4. **State Isolation**: Reset mock histories in `beforeEach(() => { jest.clearAllMocks(); });` to ensure test independence.

