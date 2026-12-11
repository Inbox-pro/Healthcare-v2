# Inbox Health HMS — Documentation Center

Welcome to the centralized documentation repository for the **Inbox Health Hospital Management System (HMS)**.

---

## Documentation Categories

```text
docs/
├── architecture/   # System blueprints, data models, and component designs
├── api/            # API inventories, endpoints, contracts, and test registers
├── database/       # Schema migrations, RLS policies, PostgreSQL & MongoDB guides
├── setup/          # Local development, environment variables, and initial bootstrap
├── testing/        # Unit testing architecture, regression safety, and browser validation
├── performance/    # k6 load profiles, response-time benchmarks, and SLA compliance
├── deployment/     # Production readiness gates, Docker containers, and CI/CD checklists
├── security/       # RBAC matrix, auth audits, least-privilege policies, and CVE triage
└── reports/        # Historical audit logs, module resolution reports, and change registers
```

---

## 1. Architecture (`docs/architecture/`)
- [Database Architecture & Multi-Tenant Foundation](./architecture/database-architecture.md)
- [Backend Database Architecture Reference](./architecture/backend-database-architecture.md)
- [Prisma Architecture Guide](./architecture/prisma-database-architecture.md)
- [Frontend Changes Specification](./architecture/frontend-changes-specification.md)
- [Project Baseline & Discovery](./architecture/project-baseline.md)

## 2. API Specifications (`docs/api/`)
- [API Endpoint Inventory](./api/api-endpoint-inventory.md)
- [API Remediation Summary](./api/api-remediation-summary.md)
- [API Test Results Register](./api/api-test-results.md)
- [251-Endpoint Performance Inventory (in load/)](../load/API_INVENTORY.md)
- [Complete API Checklist (in unit-tests/)](../unit-tests/API-CHECKLIST.md)

## 3. Database & Storage (`docs/database/`)
- [PostgreSQL Row-Level Security (RLS) Design](./database/database-rls-design.md)
- [PostgreSQL Least-Privilege Role Setup & Tenant Isolation](./database/postgres-least-privilege-rls.md)
- [PostgreSQL & Prisma Data Migration Plan](./database/postgres-data-migration-plan.md)
- [Database Migration Audit Report](./database/database-migration-audit.md)
- [Phase 3 Database Implementation Report](./database/phase-3-database-foundation-report.md)
- [RLS Integration Validation](./database/phase-5.3-rls-integration-validation.md)
- [Production RLS Deployment Review](./database/phase-5.6b-production-rls-review.md)
- [Database Backup Audit](./database/database-backup-audit.md)
- [Database Restore Verification](./database/database-restore-verification.md)
- [Independent RLS Verification](./database/independent-rls-verification.md)

## 4. Setup & Configuration (`docs/setup/`)
- [Local Development Setup Guide](./setup/development-setup.md)
- [Environment Configuration Specification](./setup/environment-configuration.md)

## 5. Testing & Quality Assurance (`docs/testing/`)
- [Backend Unit Testing Overview](./testing/unit-testing-overview.md)
- [Integration Test Resolution & Verification](./testing/integration-regression-verification.md)
- [API Functional Test Report](./testing/api-functional-test-report.md)
- [Regression Safety Verification](./testing/regression-safety.md)
- [Browser Workflow Testing Results](./testing/browser-workflow-results.md)
- [Phase 15 Regression Results](./testing/phase15-regression-results.md)
- [Phase 18 Regression Results](./testing/phase18-regression-results.md)
- [Independent Verification Audit](./testing/independent-verification.md)

## 6. Performance & Scalability (`docs/performance/`)
- [Load & Performance Testing Overview](./performance/load-testing-overview.md)
- [Frontend Performance & Responsiveness](./performance/frontend-performance.md)
- [API Performance Benchmark Report](./performance/api-performance-report.md)
- [Full Load Testing Report (in load/)](../load/LOAD_TESTING_REPORT.md)

## 7. Deployment & Operations (`docs/deployment/`)
- [Production Deployment Checklist](./deployment/production-deployment-checklist.md)
- [Production Readiness Audit](./deployment/production-readiness.md)
- [Phase 24 Production Readiness Audit](./deployment/phase24-production-readiness-audit.md)
- [Docker Runtime Verification](./deployment/docker-runtime-verification.md)
- [Container Build Results](./deployment/container-build-results.md)
- [Phase 22 Deployment Plan](./deployment/phase22-deployment-plan.md)
- [Staging Readiness Report](./deployment/staging-readiness.md)
- [Phase 5.5 Production Readiness Gate](./deployment/phase-5.5-production-readiness-gate.md)
- [Phase 5.6 Change Approval Plan](./deployment/phase-5.6-change-approval-plan.md)
- [Phase 5.6 Final Execution Gate](./deployment/phase-5.6-final-execution-gate.md)

## 8. Security & Compliance (`docs/security/`)
- [Role-Based Access Control (RBAC) Specification](./security/rbac-specification.md)
- [Authentication Audit Report](./security/authentication-audit-report.md)
- [Authentication Implementation Report](./security/authentication-implementation-report.md)
- [Complete Security & Quality Remediation Report](./security/complete-security-quality-remediation-report.md)
- [Production Security Audit](./security/production-security-audit.md)
- [Security Hardening Report](./security/phase-5.4-security-hardening.md)
- [Security Scan Triage Report](./security/phase-5.4-security-scan-triage.md)
- [Compose Security Hardening](./security/compose-security-hardening.md)
- [MongoDB Authentication Hardening](./security/mongodb-authentication.md)
- [Phase 19 Independent Security Verification](./security/phase19-independent-security-verification.md)

## 9. Historical Reports & Registers (`docs/reports/`)
- [Phase 1: Functional Code Audit](./reports/phase1-functional-code-audit.md)
- [Phase 2: Real Data Implementation Report](./reports/phase-2-real-data-implementation-report.md)
- [Phase 3: Backend Reliability Audit](./reports/phase3-backend-reliability.md)
- [Phase 4: Pharmacy Module Audit](./reports/phase-4-pharmacy-audit.md)
- [Phase 4: Pharmacy Implementation Report](./reports/phase-4-pharmacy-implementation-report.md)
- [Phase 5: Laboratory Module Audit](./reports/phase-5-laboratory-audit.md)
- [Phase 5: Laboratory Implementation Report](./reports/phase-5-laboratory-implementation-report.md)
- [Phase 14: Final Master Report](./reports/phase14-final-report.md)
- [Phase 16: Independent Final Audit](./reports/phase16-independent-final-audit.md)
- [Phase 18: Remediation Plan](./reports/phase18-remediation-plan.md)
- [Phase 18: Fix Results](./reports/phase18-fix-results.md)
- [Cleanup Action Register](./reports/cleanup-register.md)
- [HMS Module Functionality Report](./reports/hms-module-functionality-report.md)

