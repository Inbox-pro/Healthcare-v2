/**
 * Inbox Health HMS - Spike Test Scenario
 * Evaluates backend resilience and recovery during extreme, sudden traffic surges (jump to 80 VUs in seconds).
 */
import http from 'k6/http';
import { sleep, group } from 'k6';
import { BASE_URL, STAGES, THRESHOLDS, assertSafeTargetUrl } from '../config/load-test.config.js';
import { getAuthHeaders } from '../helpers/auth.js';
import { checkSuccess } from '../helpers/checks.js';
import { createSummaryHandler } from '../helpers/reporter.js';

assertSafeTargetUrl(BASE_URL);

export const options = {
  stages: STAGES.spike.stages,
  thresholds: THRESHOLDS.spike,
};

export const handleSummary = createSummaryHandler('spike', 'Spike Test');

export default function () {
  const headers = getAuthHeaders('admin');

  group('Surge Traffic - Emergency, Patient Registration & Booking', function () {
    // Simultaneous hits on critical emergency, appointments, and patient registration paths
    const resEr = http.get(`${BASE_URL}/emergency/cases`, { headers, tags: { name: 'SPIKE /emergency/cases' } });
    checkSuccess(resEr, 'SPIKE /emergency/cases', 4000);

    const resAppts = http.get(`${BASE_URL}/appointments?limit=10`, { headers, tags: { name: 'SPIKE /appointments' } });
    checkSuccess(resAppts, 'SPIKE /appointments', 4000);

    const resPatients = http.get(`${BASE_URL}/patients?limit=10`, { headers, tags: { name: 'SPIKE /patients' } });
    checkSuccess(resPatients, 'SPIKE /patients', 4000);
  });

  sleep(0.3);
}

