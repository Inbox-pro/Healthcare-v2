/**
 * Custom Checks and Metrics Helper for k6
 */
import { check } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom aggregated metrics
export const failureRate = new Rate('custom_failure_rate');
export const successRate = new Rate('custom_success_rate');
export const apiDuration = new Trend('custom_api_duration');
export const errorCounter = new Counter('custom_http_errors');

/**
 * Standard Status 200/201 check
 * @param {object} res k6 response object
 * @param {string} endpointName label for reporting
 * @param {number} maxLatencyMs maximum acceptable latency in ms
 */
export function checkSuccess(res, endpointName = 'API', maxLatencyMs = 2000) {
  const is2xx = res.status >= 200 && res.status < 300;
  const underLimit = res.timings.duration <= maxLatencyMs;

  const passed = check(res, {
    [`${endpointName}: status is 2xx (${res.status})`]: () => is2xx,
    [`${endpointName}: latency <= ${maxLatencyMs}ms (${Math.round(res.timings.duration)}ms)`]: () => underLimit,
  });

  if (is2xx) {
    successRate.add(1);
    failureRate.add(0);
  } else {
    successRate.add(0);
    failureRate.add(1);
    errorCounter.add(1);
  }

  apiDuration.add(res.timings.duration);
  return passed;
}

/**
 * Validates that response is valid JSON
 * @param {object} res k6 response object
 */
export function checkJson(res) {
  return check(res, {
    'response body is valid JSON': (r) => {
      try {
        r.json();
        return true;
      } catch (e) {
        return false;
      }
    },
  });
}

