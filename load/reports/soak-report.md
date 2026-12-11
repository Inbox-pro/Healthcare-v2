# Inbox Health HMS — Soak Test (Endurance) Performance Report

**Execution Date:** 2026-11-03T12:12:56.086Z
**Overall Status:** 🟢 **PASSED**

## Key Performance Metrics

| Metric | Value |
|---|:---:|
| **Scenario** | Soak Test (Endurance) |
| **Virtual Users (VUs)** | 1 |
| **Total HTTP Requests** | **3750** |
| **Throughput (Req/s)** | **24.74 req/s** |
| **HTTP Failure Rate** | **0.00%** |
| **Average Latency** | 65.30 ms |
| **Median (p50) Latency** | 67.86 ms |
| **p90 Latency** | 101.09 ms |
| **p95 Latency** | **110.30 ms** |
| **p99 Latency** | **0 ms** |
| **Min / Max Latency** | 4.80 ms / 287.44 ms |

## SLA Thresholds Evaluation

| Metric | Configured SLA | Status |
|---|---|:---:|
| `http_req_failed` | `rate<0.01` | **PASSED** |
| `http_req_duration` | `p(95)<300` | **PASSED** |
| `http_req_duration` | `p(99)<500` | **PASSED** |
| `http_req_duration` | `avg<200` | **PASSED** |

## Observations & Next Steps

- All response times and error rate thresholds were satisfied within target parameters.
- System demonstrated stable throughput with no unhandled connection drops.
