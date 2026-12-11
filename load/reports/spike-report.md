# Inbox Health HMS — Spike Test Performance Report

**Execution Date:** 2026-11-03T12:09:18.625Z
**Overall Status:** 🟢 **PASSED**

## Key Performance Metrics

| Metric | Value |
|---|:---:|
| **Scenario** | Spike Test |
| **Virtual Users (VUs)** | 1 |
| **Total HTTP Requests** | **4090** |
| **Throughput (Req/s)** | **67.72 req/s** |
| **HTTP Failure Rate** | **0.00%** |
| **Average Latency** | 223.16 ms |
| **Median (p50) Latency** | 276.99 ms |
| **p90 Latency** | 323.33 ms |
| **p95 Latency** | **331.56 ms** |
| **p99 Latency** | **0 ms** |
| **Min / Max Latency** | 36.80 ms / 477.16 ms |

## SLA Thresholds Evaluation

| Metric | Configured SLA | Status |
|---|---|:---:|
| `http_req_duration` | `p(95)<500` | **PASSED** |
| `http_req_duration` | `p(99)<1000` | **PASSED** |
| `http_req_failed` | `rate<0.10` | **PASSED** |

## Observations & Next Steps

- All response times and error rate thresholds were satisfied within target parameters.
- System demonstrated stable throughput with no unhandled connection drops.
