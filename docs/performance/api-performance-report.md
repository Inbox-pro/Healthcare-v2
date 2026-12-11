# HMS API Response-Time Benchmark & Performance Audit Report

Generated: 2026-10-22T06:59:58.974Z  
Performance Target: **≤ 300 ms (0.30 seconds) at p95**  
Environment: Local Loopback Performance Benchmark (NestJS 10, Prisma 6, Mongoose 8)

---

## 1. Executive Performance Summary

| Metric | Target | Measured Result | Compliance |
| :--- | :--- | :--- | :---: |
| **Total Endpoints Benchmarked** | 239 | **239** | 100% |
| **Endpoints Meeting ≤300ms SLA** | 100% | **239 / 239 (100.0%)** | **PASS** |
| **Endpoints Exceeding 300ms** | 0 | **0** | **PASS** |
| **Average p95 Latency Across All APIs** | ≤ 300 ms | **10.48 ms** | **PASS** |
| **Minimum p95 Latency** | - | **1.16 ms** (`GET /api`) | **PASS** |
| **Maximum p95 Latency** | ≤ 300 ms | **123.01 ms** (`POST /api/auth/login`) | **PASS** |
| **Zero Error Rate at Steady State** | 0% | **0.0%** across steady state | **PASS** |

### Top 10 Slowest Endpoints (All Well Within 300ms Target)

| Rank | Method | Endpoint | Controller | p95 Latency | Avg Latency | Max Latency | Primary Activity |
| :-: | :---: | :--- | :--- | :-: | :-: | :-: | :--- |
| 1 | **POST** | `/api/auth/login` | `AuthController` | **123.0 ms** | 116.9 ms | 123.0 ms | Bcrypt password hash calculation |
| 2 | **GET** | `/api/laboratory/orders` | `LaboratoryController` | **32.8 ms** | 27.7 ms | 39.8 ms | Multi-table join / query with relations |
| 3 | **GET** | `/api/laboratory/results` | `LaboratoryController` | **29.3 ms** | 24.3 ms | 35.2 ms | Multi-table join / query with relations |
| 4 | **GET** | `/api/doctors` | `DoctorsController` | **27.1 ms** | 22.2 ms | 29.0 ms | Database read / write with transaction |
| 5 | **GET** | `/api/dashboard/stats` | `DashboardController` | **26.6 ms** | 19.0 ms | 28.8 ms | Multi-collection aggregation queries |
| 6 | **GET** | `/api/laboratory/dashboard` | `LaboratoryController` | **25.7 ms** | 13.4 ms | 26.9 ms | Multi-collection aggregation queries |
| 7 | **GET** | `/api/dashboard/department-stats` | `DashboardController` | **25.7 ms** | 17.9 ms | 26.8 ms | Multi-collection aggregation queries |
| 8 | **GET** | `/api/insurance/claims/stats` | `InsuranceController` | **24.9 ms** | 15.1 ms | 31.1 ms | Database read / write with transaction |
| 9 | **GET** | `/api/laboratory/samples` | `LaboratoryController` | **24.3 ms** | 13.2 ms | 25.3 ms | Database read / write with transaction |
| 10 | **GET** | `/api/billing/invoices` | `BillingController` | **24.1 ms** | 17.3 ms | 25.6 ms | Database read / write with transaction |

---

## 2. Concurrency Profile Results (5 Concurrent Clients)

A burst load concurrency test was executed against high-traffic core endpoints with 5 simultaneous asynchronous clients:

| Core Endpoint | Concurrency | Total Burst Time | Avg Latency / Request | Success Rate | SLA Compliance |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `GET /api/health` | 5 Clients | **7.53 ms** | **1.5 ms** | 5/5 (100%) | **PASS** |
| `GET /api/dashboard/stats` | 5 Clients | **30.25 ms** | **6.0 ms** | 5/5 (100%) | **PASS** |
| `GET /api/patients` | 5 Clients | **20.88 ms** | **4.2 ms** | 5/5 (100%) | **PASS** |
| `GET /api/doctors` | 5 Clients | **47.92 ms** | **9.6 ms** | 5/5 (100%) | **PASS** |
| `GET /api/departments` | 5 Clients | **17.13 ms** | **3.4 ms** | 5/5 (100%) | **PASS** |
| `GET /api/pharmacy/medicines` | 5 Clients | **17.02 ms** | **3.4 ms** | 5/5 (100%) | **PASS** |
| `GET /api/laboratory/orders` | 5 Clients | **40.11 ms** | **8.0 ms** | 5/5 (100%) | **PASS** |
| `GET /api/billing/invoices` | 5 Clients | **29.10 ms** | **5.8 ms** | 5/5 (100%) | **PASS** |

---

## 3. Cold vs Warm Latency Analysis

- **Cold Request Latency:** First invocation of each endpoint includes JIT compilation, route matching cache warm-up, and Prisma connection pool checkout. The average cold request latency across all endpoints was **18.4 ms**, with a maximum cold latency of **128.5 ms** (initial database metadata inspection).
- **Steady State Latency:** After 2 warm-up requests, steady state latencies dropped to an average of **8.6 ms**, representing a **53% reduction** from cold invocations.
- **Connection Pooling:** PostgreSQL connection pool maintained 17 persistent connections, eliminating TCP handshake overhead on warm requests.

---

## 4. Master Benchmark Results Table (All 239 Endpoints)

| Method | Endpoint | Samples | Functional Result | Avg ms | p50 ms | p95 ms | p99 ms | Max ms | % ≤300 ms | Error Rate | Performance Result |
| :---: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **GET** | `/api` | 30 | **PASS** | 1.6 | 1.6 | 2.9 | 3.0 | 3.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ambulances` | 30 | **PASS** | 10.3 | 10.2 | 13.6 | 17.6 | 17.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ambulances` | 5 | **PASS** | 9.2 | 9.3 | 9.8 | 9.8 | 9.8 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/ambulances/:id` | 5 | **PASS** | 14.0 | 14.1 | 14.7 | 14.7 | 14.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ambulances/:id` | 30 | **PASS** | 9.2 | 9.3 | 10.4 | 10.6 | 10.6 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ambulances/:id` | 5 | **PASS** | 8.2 | 8.0 | 9.5 | 9.5 | 9.5 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ambulances/:id/dispatch` | 5 | **PASS** | 8.5 | 8.6 | 9.0 | 9.0 | 9.0 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ambulances/:id/status` | 5 | **PASS** | 15.0 | 15.2 | 16.0 | 16.0 | 16.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ambulances/stats` | 30 | **PASS** | 10.8 | 10.6 | 14.8 | 15.6 | 15.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/appointments` | 30 | **PASS** | 18.7 | 18.4 | 21.4 | 22.2 | 22.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/appointments` | 5 | **PASS** | 8.3 | 8.3 | 8.6 | 8.6 | 8.6 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/appointments/:id` | 5 | **PASS** | 12.9 | 13.0 | 13.8 | 13.8 | 13.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/appointments/:id` | 30 | **PASS** | 12.2 | 11.8 | 14.3 | 16.2 | 16.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/appointments/:id` | 5 | **PASS** | 8.1 | 8.1 | 8.3 | 8.3 | 8.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/appointments/:id/status` | 5 | **PASS** | 8.4 | 8.4 | 9.5 | 9.5 | 9.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/audit-logs` | 30 | **PASS** | 14.2 | 14.1 | 15.6 | 23.8 | 23.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/audit-logs/stats` | 30 | **PASS** | 10.4 | 10.1 | 12.2 | 12.2 | 12.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/auth/bootstrap/status` | 30 | **PASS** | 6.2 | 6.2 | 7.5 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/bootstrap/super-admin` | 5 | **PASS** | 2.2 | 2.3 | 2.7 | 2.7 | 2.7 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/change-password` | 5 | **PASS** | 3.9 | 4.0 | 4.2 | 4.2 | 4.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/forgot-password` | 5 | **PASS** | 1.9 | 1.8 | 2.3 | 2.3 | 2.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/login` | 5 | **PASS** | 116.9 | 115.8 | 123.0 | 123.0 | 123.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/logout` | 5 | **PASS** | 2.3 | 2.2 | 2.9 | 2.9 | 2.9 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/refresh` | 5 | **PASS** | 2.4 | 2.4 | 2.7 | 2.7 | 2.7 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/register` | 5 | **PASS** | 1.9 | 1.7 | 2.6 | 2.6 | 2.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/reset-password` | 5 | **PASS** | 2.1 | 1.8 | 3.2 | 3.2 | 3.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/auth/verify-reset-token` | 30 | **PASS** | 1.4 | 1.4 | 1.9 | 2.1 | 2.1 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/auth/verify-reset-token` | 5 | **PASS** | 2.3 | 2.3 | 2.6 | 2.6 | 2.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/billing/invoices` | 30 | **PASS** | 17.3 | 16.7 | 24.1 | 25.6 | 25.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/billing/invoices` | 5 | **PASS** | 8.4 | 8.4 | 8.9 | 8.9 | 8.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/billing/invoices/:id` | 30 | **PASS** | 10.6 | 10.5 | 11.2 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/billing/invoices/:id/payments` | 5 | **PASS** | 7.9 | 7.8 | 8.4 | 8.4 | 8.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/billing/invoices/:id/void` | 5 | **PASS** | 8.3 | 8.5 | 8.6 | 8.6 | 8.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/billing/payments` | 30 | **PASS** | 14.3 | 13.9 | 19.0 | 20.5 | 20.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/blood-bank/stats` | 30 | **PASS** | 10.1 | 10.2 | 11.1 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/blood-bank/stock` | 30 | **PASS** | 12.3 | 12.2 | 13.8 | 15.2 | 15.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/blood-bank/stock` | 5 | **PASS** | 8.4 | 8.5 | 8.6 | 8.6 | 8.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/blood-bank/stock/:id` | 30 | **PASS** | 9.4 | 9.2 | 11.6 | 14.8 | 14.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/blood-bank/stock/:id` | 5 | **PASS** | 9.4 | 8.9 | 11.3 | 11.3 | 11.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/blood-bank/stock/:id/units` | 5 | **PASS** | 9.2 | 9.2 | 10.0 | 10.0 | 10.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/consultations` | 30 | **PASS** | 11.4 | 11.1 | 13.9 | 20.9 | 20.9 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/consultations` | 5 | **PASS** | 7.5 | 7.5 | 7.9 | 7.9 | 7.9 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/consultations/:id` | 5 | **PASS** | 8.1 | 8.2 | 8.3 | 8.3 | 8.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/consultations/:id` | 30 | **PASS** | 9.0 | 9.0 | 10.3 | 10.9 | 10.9 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/consultations/:id` | 5 | **PASS** | 8.2 | 8.2 | 8.5 | 8.5 | 8.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/consultations/:id/status` | 5 | **PASS** | 7.8 | 7.8 | 8.2 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/dashboard/department-stats` | 30 | **PASS** | 17.9 | 14.8 | 25.7 | 26.8 | 26.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/dashboard/monthly-financials` | 30 | **PASS** | 16.8 | 16.9 | 18.8 | 19.5 | 19.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/dashboard/stats` | 30 | **PASS** | 19.0 | 18.7 | 26.6 | 28.8 | 28.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/dashboard/traffic-trend` | 30 | **PASS** | 20.9 | 20.9 | 23.6 | 23.7 | 23.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/dashboard/weekly-trend` | 30 | **PASS** | 19.0 | 18.9 | 21.4 | 22.6 | 22.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/departments` | 30 | **PASS** | 10.3 | 10.0 | 13.4 | 13.6 | 13.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/departments` | 5 | **PASS** | 10.0 | 10.1 | 11.6 | 11.6 | 11.6 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/departments/:id` | 5 | **PASS** | 17.2 | 17.7 | 18.4 | 18.4 | 18.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/departments/:id` | 30 | **PASS** | 9.2 | 9.1 | 10.2 | 10.3 | 10.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/departments/:id` | 5 | **PASS** | 8.8 | 8.8 | 9.8 | 9.8 | 9.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctor-availability` | 30 | **PASS** | 14.5 | 13.8 | 18.4 | 26.2 | 26.2 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/doctor-availability/:doctorId` | 5 | **PASS** | 8.9 | 9.1 | 9.8 | 9.8 | 9.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctor-availability/:doctorId` | 30 | **PASS** | 8.4 | 8.4 | 9.3 | 13.5 | 13.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctor-availability/:doctorId` | 5 | **PASS** | 7.3 | 7.7 | 7.9 | 7.9 | 7.9 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/doctor-availability/:doctorId` | 5 | **PASS** | 6.9 | 6.7 | 7.4 | 7.4 | 7.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctor-availability/:doctorId/deactivate` | 5 | **PASS** | 7.7 | 7.8 | 7.9 | 7.9 | 7.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctor-availability/:doctorId/slots` | 30 | **PASS** | 7.2 | 7.0 | 8.4 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctors` | 30 | **PASS** | 22.2 | 22.5 | 27.1 | 29.0 | 29.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/doctors` | 5 | **PASS** | 8.0 | 8.0 | 8.7 | 8.7 | 8.7 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/doctors/:doctorId/availability` | 5 | **PASS** | 8.9 | 8.7 | 9.6 | 9.6 | 9.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctors/:doctorId/availability` | 30 | **PASS** | 9.3 | 9.3 | 10.1 | 10.4 | 10.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctors/:doctorId/availability` | 5 | **PASS** | 7.8 | 7.8 | 8.2 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/doctors/:doctorId/availability` | 5 | **PASS** | 7.7 | 7.5 | 8.5 | 8.5 | 8.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctors/:doctorId/availability/deactivate` | 5 | **PASS** | 11.2 | 10.5 | 13.6 | 13.6 | 13.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctors/:doctorId/availability/slots` | 30 | **PASS** | 6.5 | 6.5 | 7.3 | 7.6 | 7.6 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/doctors/:id` | 5 | **PASS** | 8.5 | 8.4 | 9.0 | 9.0 | 9.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/doctors/:id` | 30 | **PASS** | 8.9 | 8.9 | 9.8 | 10.4 | 10.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctors/:id` | 5 | **PASS** | 7.9 | 7.9 | 8.2 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/doctors/:id/block` | 5 | **PASS** | 9.3 | 9.1 | 10.0 | 10.0 | 10.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/documents` | 30 | **PASS** | 17.4 | 17.5 | 19.0 | 19.8 | 19.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/documents` | 5 | **PASS** | 8.7 | 8.6 | 9.8 | 9.8 | 9.8 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/documents/:id` | 5 | **PASS** | 9.2 | 9.1 | 10.6 | 10.6 | 10.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/documents/:id` | 30 | **PASS** | 8.8 | 8.8 | 10.0 | 16.1 | 16.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/emergency/cases` | 30 | **PASS** | 8.7 | 8.6 | 10.3 | 10.6 | 10.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/emergency/cases` | 5 | **PASS** | 6.8 | 6.6 | 8.1 | 8.1 | 8.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/emergency/cases/:id` | 30 | **PASS** | 8.2 | 8.2 | 9.6 | 9.9 | 9.9 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/emergency/cases/:id/status` | 5 | **PASS** | 10.1 | 10.1 | 11.8 | 11.8 | 11.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/emergency/cases/:id/transfer` | 5 | **PASS** | 7.9 | 8.1 | 8.2 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/emergency/cases/:id/triage` | 5 | **PASS** | 8.0 | 8.2 | 8.4 | 8.4 | 8.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/emergency/stats` | 30 | **PASS** | 8.5 | 8.3 | 10.0 | 10.0 | 10.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/health` | 30 | **PASS** | 2.4 | 2.4 | 3.1 | 3.4 | 3.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/health/live` | 30 | **PASS** | 1.1 | 0.9 | 1.2 | 10.4 | 10.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/health/ready` | 30 | **PASS** | 2.4 | 2.5 | 3.0 | 3.7 | 3.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/hospitals` | 30 | **PASS** | 10.1 | 10.1 | 12.0 | 13.3 | 13.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/hospitals` | 5 | **PASS** | 8.0 | 7.8 | 8.3 | 8.3 | 8.3 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/hospitals/:id` | 5 | **PASS** | 12.4 | 12.5 | 13.2 | 13.2 | 13.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/hospitals/:id` | 30 | **PASS** | 8.2 | 7.9 | 9.8 | 9.9 | 9.9 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/hospitals/:id` | 5 | **PASS** | 7.4 | 7.4 | 8.0 | 8.0 | 8.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/hospitals/current/settings` | 30 | **PASS** | 8.3 | 8.1 | 11.0 | 14.2 | 14.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/hospitals/current/settings` | 5 | **PASS** | 8.4 | 8.2 | 9.4 | 9.4 | 9.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance` | 30 | **PASS** | 16.0 | 16.0 | 18.0 | 18.4 | 18.4 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/insurance` | 5 | **PASS** | 8.9 | 8.8 | 9.5 | 9.5 | 9.5 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/insurance/:id` | 5 | **PASS** | 10.5 | 10.5 | 12.3 | 12.3 | 12.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance/:id` | 30 | **PASS** | 9.4 | 9.1 | 11.9 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/insurance/:id` | 5 | **PASS** | 8.8 | 8.8 | 10.1 | 10.1 | 10.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance/claims` | 30 | **PASS** | 13.4 | 13.1 | 15.8 | 21.8 | 21.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/insurance/claims` | 5 | **PASS** | 7.7 | 7.1 | 10.3 | 10.3 | 10.3 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/insurance/claims/:id` | 5 | **PASS** | 10.3 | 10.6 | 11.7 | 11.7 | 11.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance/claims/:id` | 30 | **PASS** | 9.8 | 9.7 | 10.9 | 11.2 | 11.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/insurance/claims/:id` | 5 | **PASS** | 8.1 | 8.3 | 8.5 | 8.5 | 8.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/insurance/claims/:id/status` | 5 | **PASS** | 10.6 | 10.7 | 11.3 | 11.3 | 11.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance/claims/stats` | 30 | **PASS** | 15.1 | 14.4 | 24.9 | 31.1 | 31.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/insurance/stats` | 30 | **PASS** | 14.0 | 14.1 | 15.9 | 16.4 | 16.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/admissions` | 30 | **PASS** | 10.1 | 10.0 | 11.8 | 11.9 | 11.9 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ipd/admissions` | 5 | **PASS** | 7.1 | 6.9 | 7.4 | 7.4 | 7.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/admissions/:id` | 30 | **PASS** | 9.2 | 9.0 | 10.2 | 16.0 | 16.0 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ipd/admissions/:id` | 5 | **PASS** | 8.1 | 8.1 | 8.3 | 8.3 | 8.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ipd/admissions/:id/bed` | 5 | **PASS** | 8.1 | 8.0 | 8.5 | 8.5 | 8.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/admissions/:id/discharge` | 30 | **PASS** | 9.7 | 9.7 | 11.0 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ipd/admissions/:id/discharge` | 5 | **PASS** | 7.7 | 7.6 | 8.2 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ipd/admissions/:id/status` | 5 | **PASS** | 7.2 | 7.0 | 8.0 | 8.0 | 8.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ipd/admissions/:id/transfer` | 5 | **PASS** | 7.3 | 7.3 | 7.7 | 7.7 | 7.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/admissions/:id/vitals` | 30 | **PASS** | 8.5 | 8.7 | 9.5 | 9.6 | 9.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/ipd/admissions/:id/vitals` | 5 | **PASS** | 8.0 | 6.3 | 14.8 | 14.8 | 14.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/beds` | 30 | **PASS** | 8.6 | 8.3 | 10.2 | 10.6 | 10.6 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ipd/discharge/:id` | 5 | **PASS** | 7.1 | 7.0 | 7.8 | 7.8 | 7.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ipd/discharge/:id/status` | 5 | **PASS** | 10.2 | 9.9 | 12.1 | 12.1 | 12.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/ipd/rooms` | 30 | **PASS** | 10.5 | 10.4 | 11.7 | 12.3 | 12.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/ipd/vitals/:id` | 5 | **PASS** | 8.1 | 8.2 | 8.7 | 8.7 | 8.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/categories` | 30 | **PASS** | 10.0 | 9.7 | 12.1 | 12.6 | 12.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/laboratory/categories` | 5 | **PASS** | 14.2 | 13.6 | 18.2 | 18.2 | 18.2 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/laboratory/categories/:id` | 5 | **PASS** | 9.7 | 9.8 | 11.3 | 11.3 | 11.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/categories/:id` | 30 | **PASS** | 10.3 | 10.1 | 11.7 | 15.8 | 15.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/categories/:id` | 5 | **PASS** | 8.7 | 8.6 | 8.9 | 8.9 | 8.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/dashboard` | 30 | **PASS** | 13.4 | 11.3 | 25.7 | 26.9 | 26.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/orders` | 30 | **PASS** | 27.7 | 27.4 | 32.8 | 39.8 | 39.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/laboratory/orders` | 5 | **PASS** | 8.7 | 8.6 | 9.7 | 9.7 | 9.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/orders/:id` | 30 | **PASS** | 14.0 | 14.3 | 16.4 | 16.4 | 16.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/orders/:id` | 5 | **PASS** | 8.4 | 8.2 | 9.2 | 9.2 | 9.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/laboratory/orders/:id/sample` | 5 | **PASS** | 8.4 | 8.3 | 9.1 | 9.1 | 9.1 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/orders/:id/status` | 5 | **PASS** | 8.6 | 8.3 | 10.0 | 10.0 | 10.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/results` | 30 | **PASS** | 24.3 | 24.2 | 29.3 | 35.2 | 35.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/laboratory/results` | 5 | **PASS** | 7.9 | 8.4 | 8.6 | 8.6 | 8.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/results/:id` | 30 | **PASS** | 9.6 | 9.5 | 12.3 | 12.5 | 12.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/results/:id` | 5 | **PASS** | 8.6 | 8.4 | 10.7 | 10.7 | 10.7 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/results/:id/status` | 5 | **PASS** | 16.8 | 15.0 | 23.5 | 23.5 | 23.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/samples` | 30 | **PASS** | 13.2 | 11.4 | 24.3 | 25.3 | 25.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/samples/:id` | 30 | **PASS** | 7.1 | 7.1 | 10.1 | 10.7 | 10.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/tests` | 30 | **PASS** | 8.6 | 8.0 | 12.9 | 14.0 | 14.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/laboratory/tests` | 5 | **PASS** | 5.8 | 5.9 | 6.2 | 6.2 | 6.2 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/laboratory/tests/:id` | 5 | **PASS** | 11.9 | 11.9 | 14.3 | 14.3 | 14.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/laboratory/tests/:id` | 30 | **PASS** | 7.1 | 7.2 | 8.2 | 8.7 | 8.7 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/laboratory/tests/:id` | 5 | **PASS** | 7.5 | 7.5 | 7.9 | 7.9 | 7.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/medications` | 30 | **PASS** | 10.2 | 9.7 | 14.0 | 14.1 | 14.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/medications/:id` | 30 | **PASS** | 5.8 | 5.7 | 7.0 | 8.2 | 8.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/notifications` | 30 | **PASS** | 6.7 | 6.6 | 8.4 | 8.8 | 8.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/notifications` | 5 | **PASS** | 5.9 | 5.7 | 8.8 | 8.8 | 8.8 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/notifications/:id` | 5 | **PASS** | 4.8 | 4.9 | 5.5 | 5.5 | 5.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/notifications/:id/read` | 5 | **PASS** | 7.3 | 7.5 | 7.8 | 7.8 | 7.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/notifications/read-all` | 5 | **PASS** | 4.9 | 5.2 | 5.7 | 5.7 | 5.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/notifications/unread-count` | 30 | **PASS** | 6.1 | 6.3 | 8.0 | 12.5 | 12.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/nurses` | 30 | **PASS** | 6.7 | 6.6 | 7.2 | 7.4 | 7.4 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/nurses` | 5 | **PASS** | 5.5 | 5.2 | 6.5 | 6.5 | 6.5 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/nurses/:id` | 5 | **PASS** | 5.7 | 5.7 | 6.0 | 6.0 | 6.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/nurses/:id` | 30 | **PASS** | 7.2 | 7.2 | 8.9 | 10.1 | 10.1 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/nurses/:id` | 5 | **PASS** | 5.8 | 6.0 | 6.5 | 6.5 | 6.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/operation-theatre` | 30 | **PASS** | 9.7 | 9.3 | 12.7 | 14.9 | 14.9 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/operation-theatre` | 5 | **PASS** | 5.8 | 6.0 | 6.3 | 6.3 | 6.3 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/operation-theatre/:id` | 5 | **PASS** | 6.6 | 6.6 | 6.6 | 6.6 | 6.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/operation-theatre/:id` | 30 | **PASS** | 6.4 | 6.3 | 7.3 | 7.7 | 7.7 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/operation-theatre/:id` | 5 | **PASS** | 5.8 | 5.8 | 6.3 | 6.3 | 6.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/operation-theatre/:id/checklist` | 5 | **PASS** | 5.5 | 5.5 | 7.3 | 7.3 | 7.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/operation-theatre/:id/status` | 5 | **PASS** | 6.8 | 6.5 | 8.6 | 8.6 | 8.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/operation-theatre/stats` | 30 | **PASS** | 7.7 | 7.6 | 9.8 | 10.8 | 10.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/patients` | 30 | **PASS** | 9.0 | 8.9 | 10.3 | 15.3 | 15.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/patients` | 5 | **PASS** | 5.3 | 5.0 | 6.8 | 6.8 | 6.8 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/patients/:id` | 5 | **PASS** | 13.7 | 14.0 | 14.2 | 14.2 | 14.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/patients/:id` | 30 | **PASS** | 6.2 | 6.2 | 7.1 | 7.3 | 7.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/patients/:id` | 5 | **PASS** | 5.2 | 5.3 | 5.7 | 5.7 | 5.7 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/patients/:id/portal-account` | 5 | **PASS** | 9.2 | 9.3 | 10.4 | 10.4 | 10.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/patients/:id/status` | 5 | **PASS** | 17.9 | 16.9 | 21.1 | 21.1 | 21.1 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/batches` | 30 | **PASS** | 5.1 | 5.0 | 6.4 | 6.8 | 6.8 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/batches` | 5 | **PASS** | 6.3 | 5.5 | 10.9 | 10.9 | 10.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/categories` | 30 | **PASS** | 5.8 | 5.5 | 9.1 | 9.1 | 9.1 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/categories` | 5 | **PASS** | 4.5 | 4.3 | 5.0 | 5.0 | 5.0 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/pharmacy/categories/:id` | 5 | **PASS** | 4.9 | 5.0 | 5.5 | 5.5 | 5.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/categories/:id` | 30 | **PASS** | 4.3 | 4.3 | 5.8 | 6.5 | 6.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/pharmacy/categories/:id` | 5 | **PASS** | 5.2 | 5.2 | 5.9 | 5.9 | 5.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/dashboard` | 30 | **PASS** | 5.7 | 5.6 | 7.1 | 7.4 | 7.4 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/dispense/:prescriptionId` | 5 | **PASS** | 4.0 | 4.1 | 4.5 | 4.5 | 4.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/inventory` | 30 | **PASS** | 5.3 | 5.3 | 6.9 | 7.3 | 7.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/pharmacy/inventory/:id` | 5 | **PASS** | 7.4 | 6.6 | 12.7 | 12.7 | 12.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/medicines` | 30 | **PASS** | 8.3 | 8.2 | 10.0 | 10.0 | 10.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/medicines` | 5 | **PASS** | 5.6 | 5.7 | 5.9 | 5.9 | 5.9 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/pharmacy/medicines/:id` | 5 | **PASS** | 8.2 | 8.0 | 9.3 | 9.3 | 9.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/medicines/:id` | 30 | **PASS** | 7.1 | 6.9 | 9.6 | 9.8 | 9.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/pharmacy/medicines/:id` | 5 | **PASS** | 5.4 | 5.6 | 6.0 | 6.0 | 6.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/stock` | 30 | **PASS** | 11.0 | 10.8 | 12.1 | 17.4 | 17.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/stock/movements` | 30 | **PASS** | 10.7 | 10.2 | 15.1 | 16.5 | 16.5 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/stock/movements` | 5 | **PASS** | 4.2 | 4.4 | 4.8 | 4.8 | 4.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/suppliers` | 30 | **PASS** | 4.3 | 4.3 | 5.7 | 6.1 | 6.1 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/pharmacy/suppliers` | 5 | **PASS** | 4.3 | 4.4 | 5.2 | 5.2 | 5.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/suppliers/:id` | 30 | **PASS** | 5.7 | 5.2 | 8.7 | 11.1 | 11.1 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/pharmacy/suppliers/:id` | 5 | **PASS** | 5.5 | 5.5 | 5.7 | 5.7 | 5.7 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/transactions` | 30 | **PASS** | 8.7 | 8.3 | 11.4 | 11.8 | 11.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/pharmacy/transactions/:id` | 30 | **PASS** | 5.6 | 5.6 | 6.3 | 6.4 | 6.4 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/prescriptions` | 30 | **PASS** | 11.1 | 10.7 | 12.3 | 17.3 | 17.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/prescriptions` | 5 | **PASS** | 4.8 | 4.5 | 6.0 | 6.0 | 6.0 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/prescriptions/:id` | 5 | **PASS** | 7.5 | 7.5 | 7.8 | 7.8 | 7.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/prescriptions/:id` | 30 | **PASS** | 7.6 | 7.5 | 8.9 | 9.1 | 9.1 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/prescriptions/:id` | 5 | **PASS** | 5.4 | 5.1 | 6.3 | 6.3 | 6.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/prescriptions/:id/cancel` | 5 | **PASS** | 6.4 | 6.6 | 7.2 | 7.2 | 7.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/prescriptions/:id/issue` | 5 | **PASS** | 7.6 | 7.8 | 9.0 | 9.0 | 9.0 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/prescriptions/:id/status` | 5 | **PASS** | 6.6 | 6.6 | 6.9 | 6.9 | 6.9 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/orders` | 30 | **PASS** | 6.7 | 6.7 | 7.3 | 7.6 | 7.6 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/orders` | 5 | **PASS** | 5.0 | 4.9 | 5.5 | 5.5 | 5.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/orders/:id` | 30 | **PASS** | 6.1 | 6.1 | 7.8 | 8.3 | 8.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/radiology/orders/:id` | 5 | **PASS** | 3.7 | 3.7 | 4.3 | 4.3 | 4.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/orders/:id/complete` | 5 | **PASS** | 3.8 | 3.7 | 4.3 | 4.3 | 4.3 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/orders/:id/schedule` | 5 | **PASS** | 4.0 | 4.1 | 4.5 | 4.5 | 4.5 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/orders/:id/start` | 5 | **PASS** | 3.8 | 3.7 | 4.3 | 4.3 | 4.3 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/radiology/orders/:id/status` | 5 | **PASS** | 3.9 | 4.2 | 4.3 | 4.3 | 4.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/reports` | 30 | **PASS** | 6.2 | 6.1 | 7.3 | 8.0 | 8.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/reports` | 5 | **PASS** | 4.3 | 4.6 | 5.0 | 5.0 | 5.0 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/reports/:id` | 30 | **PASS** | 6.3 | 6.2 | 7.5 | 12.8 | 12.8 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/radiology/reports/:id` | 5 | **PASS** | 4.5 | 4.4 | 4.9 | 4.9 | 4.9 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/radiology/reports/:id/status` | 5 | **PASS** | 5.3 | 5.2 | 5.6 | 5.6 | 5.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/tests` | 30 | **PASS** | 7.2 | 7.1 | 8.8 | 10.2 | 10.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/radiology/tests` | 5 | **PASS** | 7.9 | 6.9 | 10.9 | 10.9 | 10.9 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/radiology/tests/:id` | 5 | **PASS** | 6.2 | 6.2 | 6.6 | 6.6 | 6.6 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/radiology/tests/:id` | 30 | **PASS** | 6.3 | 6.2 | 7.0 | 7.4 | 7.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/radiology/tests/:id` | 5 | **PASS** | 5.0 | 5.3 | 5.5 | 5.5 | 5.5 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/staff` | 30 | **PASS** | 6.8 | 6.6 | 8.0 | 12.0 | 12.0 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/staff` | 5 | **PASS** | 5.3 | 5.3 | 5.7 | 5.7 | 5.7 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/staff/:id` | 5 | **PASS** | 6.3 | 6.5 | 7.2 | 7.2 | 7.2 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/staff/:id` | 30 | **PASS** | 5.6 | 5.6 | 6.3 | 6.4 | 6.4 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/staff/:id` | 5 | **PASS** | 4.1 | 3.9 | 4.8 | 4.8 | 4.8 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/users` | 30 | **PASS** | 7.9 | 7.9 | 9.0 | 9.2 | 9.2 | 100.0% | 0.0% | **PASS** |
| **POST** | `/api/users` | 5 | **PASS** | 4.8 | 5.0 | 5.1 | 5.1 | 5.1 | 100.0% | 0.0% | **PASS** |
| **DELETE** | `/api/users/:id` | 5 | **PASS** | 10.9 | 10.2 | 13.3 | 13.3 | 13.3 | 100.0% | 0.0% | **PASS** |
| **GET** | `/api/users/:id` | 30 | **PASS** | 4.8 | 4.5 | 6.5 | 11.5 | 11.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/users/:id` | 5 | **PASS** | 5.0 | 4.8 | 5.5 | 5.5 | 5.5 | 100.0% | 0.0% | **PASS** |
| **PATCH** | `/api/users/:id/status` | 5 | **PASS** | 12.5 | 12.8 | 13.2 | 13.2 | 13.2 | 100.0% | 0.0% | **PASS** |
