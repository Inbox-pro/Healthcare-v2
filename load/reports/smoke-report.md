# Inbox Health HMS — Smoke Test Performance Report

**Execution Date:** 2026-11-02T11:48:02.326Z
**Overall Status:** 🟢 **PASSED**

## Key Performance Metrics

| Metric | Value |
|---|:---:|
| **Scenario** | Smoke Test |
| **Virtual Users (VUs)** | 1 |
| **Total HTTP Requests** | **127** |
| **Throughput (Req/s)** | **5.62 req/s** |
| **HTTP Failure Rate** | **0.00%** |
| **Average Latency** | 12.29 ms |
| **Median (p50) Latency** | 13.15 ms |
| **p90 Latency** | 21.55 ms |
| **p95 Latency** | **28.91 ms** |
| **p99 Latency** | **0 ms** |
| **Min / Max Latency** | 0.50 ms / 76.68 ms |

## SLA Thresholds Evaluation

| Metric | Configured SLA | Status |
|---|---|:---:|
| `http_req_duration` | `p(95)<300` | **PASSED** |
| `http_req_duration` | `p(99)<500` | **PASSED** |
| `http_req_duration` | `avg<200` | **PASSED** |
| `http_req_failed` | `rate<0.01` | **PASSED** |

## Observations & Next Steps

- All response times and error rate thresholds were satisfied within target parameters.
- System demonstrated stable throughput with no unhandled connection drops.
