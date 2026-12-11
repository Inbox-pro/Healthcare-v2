/**
 * Inbox Health HMS - Stress Test Scenario
 * Evaluates performance thresholds, degradation boundaries, and concurrency bottlenecks up to 100 VUs.
 */
import http from 'k6/http';
import { sleep, group } from 'k6';
import { BASE_URL, STAGES, THRESHOLDS, assertSafeTargetUrl } from '../config/load-test.config.js';
import { getAuthHeaders } from '../helpers/auth.js';
import { checkSuccess } from '../helpers/checks.js';
import { createSummaryHandler } from '../helpers/reporter.js';

assertSafeTargetUrl(BASE_URL);

export const options = {
  stages: STAGES.stress.stages,
  thresholds: THRESHOLDS.stress,
};

export const handleSummary = createSummaryHandler('stress', 'Stress Test');

export default function () {
  const headers = getAuthHeaders('admin');

  // Concurrently hit the top resource-intensive read endpoints
  group('High-Concurrency Stress Queries', function () {
    const endpoints = [
      '/dashboard/stats',
      '/patients?limit=50',
      '/appointments?limit=50',
      '/billing/invoices?limit=50',
      '/pharmacy/medicines?limit=50',
      '/laboratory/orders?limit=50',
      '/radiology/orders?limit=50',
      '/ipd/admissions?limit=50',
      '/audit-logs?limit=50',
    ];

    // Pick 3 pseudo-random endpoints per iteration to distribute concurrent query pressure
    for (let i = 0; i < 3; i++) {
      const idx = Math.floor(Math.random() * endpoints.length);
      const ep = endpoints[idx];
      const res = http.get(`${BASE_URL}${ep}`, {
        headers,
        tags: { name: `STRESS ${ep.split('?')[0]}` },
      });
      checkSuccess(res, `STRESS ${ep.split('?')[0]}`, 3000);
    }
  });

  // Short pause to maintain high request pressure without overwhelming client socket pools
  sleep(0.5);
}

