# Inbox Health HMS — Stress Test Performance Report

**Execution Date:** 2026-11-03T12:06:37.147Z
**Overall Status:** 🟢 **PASSED**

## Key Performance Metrics

| Metric | Value |
|---|:---:|
| **Scenario** | Stress Test |
| **Virtual Users (VUs)** | 2 |
| **Total HTTP Requests** | **9098** |
| **Throughput (Req/s)** | **100.82 req/s** |
| **HTTP Failure Rate** | **0.00%** |
| **Average Latency** | 63.81 ms |
| **Median (p50) Latency** | 58.75 ms |
| **p90 Latency** | 102.09 ms |
| **p95 Latency** | **115.36 ms** |
| **p99 Latency** | **0 ms** |
| **Min / Max Latency** | 16.48 ms / 296.52 ms |

## SLA Thresholds Evaluation

| Metric | Configured SLA | Status |
|---|---|:---:|
| `http_req_duration` | `p(95)<300` | **PASSED** |
| `http_req_duration` | `p(99)<600` | **PASSED** |
| `http_req_failed` | `rate<0.05` | **PASSED** |

## Observations & Next Steps

- All response times and error rate thresholds were satisfied within target parameters.
- System demonstrated stable throughput with no unhandled connection drops.
