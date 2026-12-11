# Inbox Health HMS — Production API Load Testing System

A comprehensive, production-grade API load testing system built for the **Inbox Health HMS** backend using **k6**.

---

## 1. Directory Structure

```text
load/
├── README.md                      # Architecture, setup guide & operational instructions
├── API_INVENTORY.md               # Complete audit of 251 discovered endpoints & test mappings
├── LOAD_TESTING_REPORT.md         # Comprehensive test execution & benchmark report
├── runner.js                      # Cross-platform k6 invocation wrapper
├── bin/
│   └── k6.exe                     # Bundled k6 binary (v0.56.0, windows-amd64)
├── config/
│   └── load-test.config.js        # Base URL, credentials, safety guard, stages & SLA thresholds
├── scenarios/
│   ├── smoke.test.js              # Low-traffic probe (availability, auth, core reads)
│   ├── load.test.js               # Multi-role normal hospital traffic simulation
│   ├── stress.test.js             # High-concurrency capacity boundary test (up to 100 VUs)
│   ├── spike.test.js              # Extreme surge resilience test (instant jump to 80 VUs)
│   └── soak.test.js               # Sustained endurance test (memory leak & connection pool audit)
├── helpers/
│   ├── auth.js                    # JWT acquisition, cached token management & 401 validation
│   ├── data.js                    # Synthetic, tagged (`LOAD_TEST_`) non-destructive data fixtures
│   ├── checks.js                  # SLA latency, HTTP 2xx, JSON integrity & custom metrics
│   └── reporter.js                # Custom k6 summary handler (JSON results & Markdown reports)
├── fixtures/
│   └── payloads.json              # Reusable clinical & administrative request payloads
├── reports/                       # Generated human-readable Markdown performance reports
└── results/                       # Generated machine-readable JSON execution summaries
```

---

## 2. k6 Installation & Setup

This repository includes a standalone k6 binary in `load/bin/k6.exe` and npm shims in `node_modules/.bin/`, allowing `npm run load:*` commands to execute immediately without manual installations.

### Official System-Wide Installation Options:

- **Windows (Winget):**
  ```powershell
  winget install k6 --source winget
  ```

- **Windows (Chocolatey):**
  ```powershell
  choco install k6
  ```

- **macOS (Homebrew):**
  ```bash
  brew install k6
  ```

- **Linux (Debian/Ubuntu):**
  ```bash
  sudo gpg -k
  sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
  echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
  sudo apt-get update && sudo apt-get install k6
  ```

- **Docker:**
  ```bash
  docker run --rm -i -v ${PWD}:/app -w /app grafana/k6 run load/scenarios/smoke.test.js
  ```

---

## 3. Environment Variables & Safety Guard

Load tests read configuration dynamically via environment variables:

| Variable | Default Value | Description |
|---|---|---|
| `BASE_URL` | `http://127.0.0.1:5000/api` | Target backend API base URL |
| `TEST_ADMIN_EMAIL` | `admin@hms.local` | Admin user email for authenticated scenarios |
| `TEST_ADMIN_PASSWORD`| `Admin@123456` | Admin user password |
| `TEST_USER_EMAIL` | `doctor@hms.local` | Practitioner user email |
| `TEST_USER_PASSWORD` | `Doctor@123456` | Practitioner user password |
| `SMOKE_DURATION` | `20s` | Smoke test execution duration |
| `SOAK_DURATION` | `5m` | Soak test sustained duration |
| `ALLOW_PRODUCTION_LOAD_TEST` | `false` | **Production Safety Override** |

### Strict Production Safety Guard:
By default, `load/config/load-test.config.js` inspects `BASE_URL`. If the URL points to a non-local domain (e.g. `.com`, `.org`, cloud IPs, staging/production URLs), execution is **immediately blocked with an exception**, protecting production databases from accidental stress traffic. To run against a remote environment, you must explicitly pass:
```powershell
$env:ALLOW_PRODUCTION_LOAD_TEST="true"
```

---

## 4. Test Scenarios

### 1. Smoke Test (`load/scenarios/smoke.test.js`)
- **Traffic:** 1 VU for 20 seconds.
- **Scope:** Liveness (`/health/live`), readiness (`/health/ready`), system health (`/health`), public bootstrap status (`/auth/bootstrap/status`), unauthenticated access rejection (401 checks), and core module query probes.
- **Thresholds:** HTTP errors < 1%, p95 latency < 500ms.

### 2. Normal Load Test (`load/scenarios/load.test.js`)
- **Traffic:** Ramps up to 25 VUs over 2 minutes.
- **Scope:** Multi-role operational simulation across Outpatient (OPD), Inpatient (IPD), Consultations, Pharmacy stock queries, Laboratory orders, Radiology, Emergency, and Billing. Includes safe synthetic patient creation.
- **Thresholds:** HTTP errors < 2%, p95 latency < 800ms, throughput > 10 req/s.

### 3. Stress Test (`load/scenarios/stress.test.js`)
- **Traffic:** Scaled in stages: 20 VUs &rarr; 50 VUs &rarr; 100 VUs.
- **Scope:** High-concurrency heavy queries, pagination load, concurrent database filtering, and resource boundary identification.
- **Thresholds:** HTTP errors < 5%, p95 latency < 1500ms.

### 4. Spike Test (`load/scenarios/spike.test.js`)
- **Traffic:** Immediate surge from 5 VUs to 80 VUs in 15 seconds, sustained for 30s, then drops back to 5.
- **Scope:** Simulates sudden surges (e.g. mass casualty incident or morning appointment rush). Tests connection pool starvation and recovery.
- **Thresholds:** HTTP errors < 10%, p95 latency < 2500ms.

### 5. Soak / Endurance Test (`load/scenarios/soak.test.js`)
- **Traffic:** Sustained 15 VUs for 5 to 30 minutes.
- **Scope:** Detects Node.js memory leaks, MongoDB/PostgreSQL connection pool exhaustion, file descriptor leaks, and latency degradation over extended operation.
- **Thresholds:** HTTP errors < 2%, p95 latency < 800ms, average latency < 400ms.

---

## 5. Running the Tests

### Using Root npm Scripts (Windows PowerShell / CMD / Bash):

```powershell
# 1. Run Smoke Test
npm run load:smoke

# 2. Run Normal Load Test
npm run load:normal

# 3. Run Stress Test
npm run load:stress

# 4. Run Spike Test
npm run load:spike

# 5. Run Soak (Endurance) Test
npm run load:soak
```

### Direct k6 Invocations (Customizing flags & duration):

```powershell
# Custom target URL and duration
k6 run -e BASE_URL=http://127.0.0.1:5000/api -e SMOKE_DURATION=30s load/scenarios/smoke.test.js

# Custom VUs and duration for Load Test
k6 run --vus 15 --duration 1m load/scenarios/load.test.js

# Cross-platform runner fallback
node load/runner.js load/scenarios/smoke.test.js
```

---

## 6. Output Reports & Metrics

After every scenario run, reports are automatically written:
- **Machine-readable JSON Summary:** `load/results/<scenario>-summary.json`
- **Human-readable Markdown Report:** `load/reports/<scenario>-report.md`
- **CLI Summary:** Printed directly to console.

