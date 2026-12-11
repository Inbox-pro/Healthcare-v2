# Inbox Health Hospital Management System (HMS)

> Production-grade, multi-tenant healthcare information and hospital management platform built with modern TypeScript, NestJS, React, and PostgreSQL (with Row-Level Security).

---

## Repository Structure

```text
Inbox-Managment-main/
├── README.md                           # Main repository overview & quick start
├── docs/                               # Centralized project documentation
│   ├── README.md                       # Master documentation directory
│   ├── architecture/                   # Architecture blueprints & foundation
│   ├── api/                            # API specs, inventories & test registers
│   ├── database/                       # Schema design, migrations & RLS policies
│   ├── setup/                          # Local setup & environment configuration
│   ├── testing/                        # Quality assurance & regression audits
│   ├── performance/                    # Performance benchmarks & response audits
│   ├── deployment/                     # Production readiness & container deployment
│   ├── security/                       # RBAC, auth audits & vulnerability triage
│   └── reports/                        # Historical milestone & implementation reports
├── frontend/                           # React + Vite + Tailwind CSS web application
├── backend/                            # NestJS + TypeScript REST API backend
├── unit-tests/                         # Complete backend unit testing suite (Jest)
├── load/                               # Production k6 API load & performance testing
├── scripts/                            # Repository maintenance & automation scripts
├── docker/                             # Containerization configurations
└── docker-compose.yml                  # Production & development container definitions
```

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS, Lucide Icons, i18next (English, German, Dutch)
- **Backend:** NestJS 10, TypeScript, Prisma ORM, Passport JWT, Bcrypt
- **Primary Database:** PostgreSQL 15+ (with native Row-Level Security for tenant isolation)
- **Testing:** Jest (Unit Testing), Grafana k6 (Load & Performance Testing)

---

## Quick Start

### 1. Prerequisites
- Node.js (v18+)
- PostgreSQL (port `5432`)

### 2. Configure Environment
```bash
cp .env.example .env
cp backend/.env.example backend/.env
```

### 3. Run Backend
```bash
cd backend
npm install
npx prisma generate
npm run start:dev
```
Backend API will be live at `http://127.0.0.1:5000/api`.

### 4. Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend application will be accessible at `http://localhost:3000`.

---

## Quality Assurance & Testing

### Backend Unit Testing (251 Endpoints Covered)
```bash
# Run all unit test suites
npm run test:unit

# Run with coverage report
npm run test:unit:cov
```
For details, see [`unit-tests/README.md`](./unit-tests/README.md) and [`docs/testing/`](./docs/testing/unit-testing-overview.md).

### API Load Testing & 300ms SLA Verification
```bash
# Baseline sanity check (1 VU)
npm run load:smoke

# Peak workday simulation (up to 20 VUs)
npm run load:normal

# Stress capacity test (up to 50 VUs)
npm run load:stress

# Standalone 251-Endpoint benchmark
node load/engine/benchmark-all-endpoints.js
```
For details, see [`load/README.md`](./load/README.md) and [`docs/performance/`](./docs/performance/load-testing-overview.md).

---

## Documentation Center

Comprehensive documentation is organized inside [`docs/`](./docs/README.md):
- [Architecture Specifications](./docs/architecture/)
- [Database & Row-Level Security](./docs/database/)
- [Role-Based Access Control (RBAC)](./docs/security/rbac-specification.md)
- [Deployment & Production Readiness](./docs/deployment/)


## For testing (backend)

- npm run benchmark:all
- npm run load:normal
- npm run load:stress
- npm run load:spike
- npm run load:soak


FOR VIEWING RESULT : start ..\load\reports\api-response-times.html
