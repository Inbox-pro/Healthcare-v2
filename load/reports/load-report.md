# Inbox Health HMS — Normal Load Test Performance Report

**Execution Date:** 2026-11-03T12:02:51.600Z
**Overall Status:** 🟢 **PASSED**

## Key Performance Metrics

| Metric | Value |
|---|:---:|
| **Scenario** | Normal Load Test |
| **Virtual Users (VUs)** | 2 |
| **Total HTTP Requests** | **4112** |
| **Throughput (Req/s)** | **67.87 req/s** |
| **HTTP Failure Rate** | **0.80%** |
| **Average Latency** | 48.58 ms |
| **Median (p50) Latency** | 45.23 ms |
| **p90 Latency** | 71.96 ms |
| **p95 Latency** | **78.04 ms** |
| **p99 Latency** | **0 ms** |
| **Min / Max Latency** | 15.99 ms / 545.02 ms |

## SLA Thresholds Evaluation

| Metric | Configured SLA | Status |
|---|---|:---:|
| `http_req_failed` | `rate<0.01` | **PASSED** |
| `http_req_duration` | `p(95)<300` | **PASSED** |
| `http_req_duration` | `p(99)<500` | **PASSED** |
| `http_req_duration` | `avg<250` | **PASSED** |
| `http_reqs` | `rate>5` | **PASSED** |

## Observations & Next Steps

- All response times and error rate thresholds were satisfied within target parameters.
- System demonstrated stable throughput with no unhandled connection drops.
