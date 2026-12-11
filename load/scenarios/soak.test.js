/**
 * Inbox Health HMS - Soak (Endurance) Test Scenario
 * Evaluates memory stability, database connection leaks, and sustained performance over time.
 */
import http from 'k6/http';
import { sleep, group } from 'k6';
import { BASE_URL, STAGES, THRESHOLDS, assertSafeTargetUrl } from '../config/load-test.config.js';
import { getAuthHeaders } from '../helpers/auth.js';
import { checkSuccess } from '../helpers/checks.js';
import { createSummaryHandler } from '../helpers/reporter.js';

assertSafeTargetUrl(BASE_URL);

export const options = {
  stages: STAGES.soak.stages,
  thresholds: THRESHOLDS.soak,
};

export const handleSummary = createSummaryHandler('soak', 'Soak Test (Endurance)');

export default function () {
  const headers = getAuthHeaders('admin');

  group('Sustained Endurance Workflows', function () {
    // 1. Health check to monitor steady-state health
    const resHealth = http.get(`${BASE_URL}/health`, { tags: { name: 'SOAK /health' } });
    checkSuccess(resHealth, 'SOAK /health', 1000);

    // 2. High-frequency queries
    const resPatients = http.get(`${BASE_URL}/patients?limit=25`, { headers, tags: { name: 'SOAK /patients' } });
    checkSuccess(resPatients, 'SOAK /patients', 1500);

    const resAppts = http.get(`${BASE_URL}/appointments?limit=25`, { headers, tags: { name: 'SOAK /appointments' } });
    checkSuccess(resAppts, 'SOAK /appointments', 1500);

    const resBilling = http.get(`${BASE_URL}/billing/invoices?limit=25`, { headers, tags: { name: 'SOAK /billing/invoices' } });
    checkSuccess(resBilling, 'SOAK /billing/invoices', 1500);

    const resPharmacy = http.get(`${BASE_URL}/pharmacy/medicines?limit=25`, { headers, tags: { name: 'SOAK /pharmacy/medicines' } });
    checkSuccess(resPharmacy, 'SOAK /pharmacy/medicines', 1500);
  });

  // Realistic human think-time pacing between repeated user transactions
  sleep(1.5);
}

