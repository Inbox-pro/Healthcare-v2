/**
 * Authentication and Token Management Helper for k6
 */
import http from 'k6/http';
import { check } from 'k6';
import { BASE_URL, CREDENTIALS } from '../config/load-test.config.js';

// Per-VU token cache to avoid logging in on every single request
const tokenCache = {};

/**
 * Obtain JWT token for a specific role
 * @param {string} role 'admin' | 'user' | 'patient'
 * @returns {string|null} JWT access token or null
 */
export function getAccessToken(role = 'admin') {
  if (tokenCache[role]) {
    return tokenCache[role];
  }

  // Allow pre-injected token via environment variable
  const envToken = __ENV[`TEST_${role.toUpperCase()}_TOKEN`];
  if (envToken) {
    tokenCache[role] = envToken;
    return envToken;
  }

  const creds = CREDENTIALS[role] || CREDENTIALS.admin;
  const loginUrl = `${BASE_URL}/auth/login`;
  const payload = JSON.stringify({
    email: creds.email,
    password: creds.password,
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
    },
    tags: { name: 'POST /auth/login' },
  };

  const res = http.post(loginUrl, payload, params);

  if (res.status === 200 || res.status === 201) {
    try {
      const data = res.json();
      const token = data.accessToken || data.token || (data.data && data.data.accessToken);
      if (token) {
        tokenCache[role] = token;
        return token;
      }
    } catch (e) {
      // JSON parse error
    }
  }

  return null;
}

/**
 * Returns standard JSON headers with Bearer token
 * @param {string} role 'admin' | 'user' | 'patient'
 * @returns {object} headers object
 */
export function getAuthHeaders(role = 'admin') {
  const token = getAccessToken(role);
  const headers = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

/**
 * Verify that protected endpoints reject requests without tokens
 * @param {string} path API path relative to BASE_URL (e.g. '/patients')
 * @returns {boolean} whether 401/403 was correctly returned
 */
export function assertUnauthorized(path) {
  const url = `${BASE_URL}${path.startsWith('/') ? path : '/' + path}`;
  const res = http.get(url, {
    headers: { 'Accept': 'application/json' },
    responseCallback: http.expectedStatuses(401, 403),
    tags: { name: `AUTH_REJECT ${path}` },
  });

  return check(res, {
    'unauthenticated request is rejected (401 or 403)': (r) => r.status === 401 || r.status === 403,
  });
}
