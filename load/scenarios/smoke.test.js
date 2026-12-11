/**
 * Inbox Health HMS - Smoke Test Scenario
 * Low-intensity verification of system availability, health probes, authentication, and core APIs.
 */
import http from 'k6/http';
import { sleep, group } from 'k6';
import { BASE_URL, THRESHOLDS, assertSafeTargetUrl } from '../config/load-test.config.js';
import { getAuthHeaders, assertUnauthorized } from '../helpers/auth.js';
import { checkSuccess, checkJson } from '../helpers/checks.js';
import { createSummaryHandler } from '../helpers/reporter.js';

// Preflight safety verification
assertSafeTargetUrl(BASE_URL);

export const options = {
  vus: 1,
  duration: __ENV.SMOKE_DURATION || '20s',
  thresholds: THRESHOLDS.smoke,
};

export const handleSummary = createSummaryHandler('smoke', 'Smoke Test');

export default function () {
  // 1. Health & Core Infrastructure Probes
  group('01. Core Health Probes', function () {
    const resRoot = http.get(`${BASE_URL}`, { tags: { name: 'GET /' } });
    checkSuccess(resRoot, 'Root Status');

    const resHealth = http.get(`${BASE_URL}/health`, { tags: { name: 'GET /health' } });
    checkSuccess(resHealth, 'Health Check');

    const resLive = http.get(`${BASE_URL}/health/live`, { tags: { name: 'GET /health/live' } });
    checkSuccess(resLive, 'Liveness Probe');

    const resReady = http.get(`${BASE_URL}/health/ready`, { tags: { name: 'GET /health/ready' } });
    checkSuccess(resReady, 'Readiness Probe');
  });

  // 2. Authentication & Authorization Boundaries
  group('02. Auth Security Boundaries', function () {
    // Verify protected endpoints reject unauthenticated requests
    assertUnauthorized('/patients');
    assertUnauthorized('/doctors');
    assertUnauthorized('/appointments');

    // Bootstrap status check (public)
    const resBootstrap = http.get(`${BASE_URL}/auth/bootstrap/status`, { tags: { name: 'GET /auth/bootstrap/status' } });
    checkSuccess(resBootstrap, 'Bootstrap Status');
  });

  // 3. Authenticated Core Module Queries
  group('03. Core Read Endpoints', function () {
    const headers = getAuthHeaders('admin');

    const endpoints = [
      { path: '/departments', name: 'GET /departments' },
      { path: '/patients?limit=10', name: 'GET /patients' },
      { path: '/doctors?limit=10', name: 'GET /doctors' },
      { path: '/appointments?limit=10', name: 'GET /appointments' },
      { path: '/billing/invoices?limit=10', name: 'GET /billing/invoices' },
      { path: '/pharmacy/medicines?limit=10', name: 'GET /pharmacy/medicines' },
      { path: '/laboratory/tests?limit=10', name: 'GET /laboratory/tests' },
      { path: '/ambulances/stats', name: 'GET /ambulances/stats' },
      { path: '/blood-bank/stock', name: 'GET /blood-bank/stock' },
      { path: '/dashboard/stats', name: 'GET /dashboard/stats' },
    ];

    for (const ep of endpoints) {
      const res = http.get(`${BASE_URL}${ep.path}`, { headers, tags: { name: ep.name } });
      checkSuccess(res, ep.name);
      checkJson(res);
      sleep(0.2);
    }
  });

  sleep(1);
}

