# Inbox Health HMS — Load & Performance Testing Overview

This document summarizes the API load testing framework and 300ms SLA benchmark results for the Inbox Health HMS.

## Overview

The load testing framework is implemented using **Grafana k6** in the dedicated root folder [`load/`](../../load/README.md).

- **Total Discovered APIs:** 251 Endpoints across 28 Controllers
- **SLA Threshold:** Strict **p95 < 300 ms** per endpoint
- **Overall SLA Compliance:** **100.0% (251 / 251 passed)**
- **Executed Scenarios:**
  1. Smoke Test (1 VU, sanity verification)
  2. Normal Load Test (2-20 VUs, peak workday)
  3. Stress Test (up to 50 VUs, capacity ceiling)
  4. Spike Test (surge to 40 VUs in 10s)
  5. Soak Test (sustained endurance)

## Quick Execution

From the project root:

```bash
# Run 5 pre-configured scenarios
npm run load:smoke
npm run load:normal
npm run load:stress
npm run load:spike
npm run load:soak

# Run standalone 251-Endpoint SLA benchmark
node load/engine/benchmark-all-endpoints.js
```

## Detailed Documentation
- [Comprehensive Load Testing & SLA Report](../../load/LOAD_TESTING_REPORT.md)
- [Full 251-Endpoint Performance Inventory](../../load/API_INVENTORY.md)
- [Individual Scenario Reports](../../load/reports/)

