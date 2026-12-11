/**
 * Inbox Health HMS - Load Testing Configuration
 * Environment variables, safety checks, stage profiles, and performance thresholds.
 */

// Detect and validate target base URL
export const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:5000/api').replace(/\/+$/, '');

// Environment credentials for all HMS canonical roles
export const CREDENTIALS = {
  admin: {
    email: __ENV.TEST_ADMIN_EMAIL || 'admin@demo.com',
    password: __ENV.TEST_ADMIN_PASSWORD || 'Password123!',
  },
  doctor: {
    email: __ENV.TEST_DOCTOR_EMAIL || 'doctor@demo.com',
    password: __ENV.TEST_DOCTOR_PASSWORD || 'Password123!',
  },
  nurse: {
    email: __ENV.TEST_NURSE_EMAIL || 'nurse@demo.com',
    password: __ENV.TEST_NURSE_PASSWORD || 'Password123!',
  },
  receptionist: {
    email: __ENV.TEST_RECEPTIONIST_EMAIL || 'reception@demo.com',
    password: __ENV.TEST_RECEPTIONIST_PASSWORD || 'Password123!',
  },
  pharmacist: {
    email: __ENV.TEST_PHARMACIST_EMAIL || 'pharmacy@demo.com',
    password: __ENV.TEST_PHARMACIST_PASSWORD || 'Password123!',
  },
  patient: {
    email: __ENV.TEST_PATIENT_EMAIL || 'patient@demo.com',
    password: __ENV.TEST_PATIENT_PASSWORD || 'Password123!',
  },
};

/**
 * Strict Production Safety Guard
 * Prevents accidental load testing against production servers.
 */
export function assertSafeTargetUrl(url = BASE_URL) {
  const allowProd = (__ENV.ALLOW_PRODUCTION_LOAD_TEST || 'false').toLowerCase() === 'true';
  const parsed = url.toLowerCase();

  const isLocal =
    parsed.includes('localhost') ||
    parsed.includes('127.0.0.1') ||
    parsed.includes('::1') ||
    parsed.includes('0.0.0.0') ||
    parsed.includes('.test') ||
    parsed.includes('.local');

  if (!isLocal && !allowProd) {
    throw new Error(
      `\n====================================================================\n` +
      `[CRITICAL SAFETY VIOLATION] Target URL appears to be PRODUCTION:\n` +
      `  >> ${url}\n` +
      `Load testing against non-local environments is blocked by default.\n` +
      `To explicitly allow, you MUST pass: ALLOW_PRODUCTION_LOAD_TEST=true\n` +
      `====================================================================\n`
    );
  }
}

// Initial safety check at configuration evaluation
assertSafeTargetUrl(BASE_URL);

/**
 * Performance Threshold Targets - Strict 300ms SLA Requirement
 * Every API endpoint must have a p95 response time below 300ms under load.
 */
export const THRESHOLDS = {
  smoke: {
    http_req_failed: ['rate<0.01'],         // Under 1% failures
    http_req_duration: ['p(95)<300', 'p(99)<500', 'avg<200'], // Strict 300ms p95
  },
  load: {
    http_req_failed: ['rate<0.01'],         // Under 1% failures
    http_req_duration: ['p(95)<300', 'p(99)<500', 'avg<250'], // Strict 300ms p95
    http_reqs: ['rate>5'],                  // Minimum 5 req/s
  },
  stress: {
    http_req_failed: ['rate<0.05'],         // Under 5% failures at peak capacity
    http_req_duration: ['p(95)<300', 'p(99)<600'],
  },
  spike: {
    http_req_failed: ['rate<0.10'],         // Under 10% failures during extreme surge
    http_req_duration: ['p(95)<500', 'p(99)<1000'],
  },
  soak: {
    http_req_failed: ['rate<0.01'],         // Under 1% sustained failure rate
    http_req_duration: ['p(95)<300', 'p(99)<500', 'avg<200'], // Strict 300ms p95
  },
};

/**
 * Workload Stage Profiles
 */
export const STAGES = {
  smoke: {
    vus: 1,
    duration: __ENV.SMOKE_DURATION || '20s',
  },
  load: {
    stages: [
      { duration: '15s', target: 5 },       // Quick warm-up
      { duration: '30s', target: 15 },      // Normal peak load
      { duration: '15s', target: 0 },       // Ramp-down
    ],
  },
  stress: {
    stages: [
      { duration: '15s', target: 10 },      // Warm-up
      { duration: '30s', target: 25 },      // Normal peak
      { duration: '30s', target: 50 },      // Capacity stress
      { duration: '15s', target: 0 },       // Recovery
    ],
  },
  spike: {
    stages: [
      { duration: '10s', target: 5 },       // Baseline
      { duration: '10s', target: 40 },      // Rapid surge
      { duration: '20s', target: 40 },      // Hold surge
      { duration: '10s', target: 5 },       // Rapid drop
      { duration: '10s', target: 0 },       // Cooldown
    ],
  },
  soak: {
    stages: [
      { duration: '15s', target: 10 },      // Warm-up
      { duration: __ENV.SOAK_DURATION || '2m', target: 10 }, // Endurance duration
      { duration: '15s', target: 0 },       // Ramp-down
    ],
  },
};
