/**
 * Core API Client for Inbox Health HMS.
 * Handles HTTP requests, JWT header attachment, and standardized error parsing.
 */

export class ApiError extends Error {
  status: number;
  data: any;

  constructor(message: string, status: number, data?: any) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export const AUTH_TOKEN_KEY = 'inbox_hms_access_token';

export function getStoredAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch (e) {
    console.error('Failed to set auth token:', e);
  }
}

export interface ApiRequestOptions extends RequestInit {
  params?: Record<string, any>;
}

// The one refresh request in flight, shared by every caller (the 401 interceptor below and
// AuthContext's session restore). Two parallel refreshes would send the same refresh cookie
// twice; with rotating refresh tokens the second would fail and log the user out.
let refreshInFlight: Promise<string | null> | null = null;

// The refresh token lives only in the backend's HttpOnly `inbox_hms_refresh_token` cookie,
// so page scripts (and any injected XSS payload) cannot read it. Older builds kept a copy in
// localStorage; remove it so it does not linger in existing browsers.
const LEGACY_REFRESH_TOKEN_KEY = 'inbox_hms_refresh_token';
try {
  localStorage.removeItem(LEGACY_REFRESH_TOKEN_KEY);
} catch {
  // storage unavailable (e.g. privacy mode); nothing to clean up
}

/**
 * Gets a new access token from the refresh cookie, or null if the session cannot be renewed.
 * Concurrent calls share one request.
 */
export function tryRefreshToken(): Promise<string | null> {
  if (!refreshInFlight) {
    refreshInFlight = requestNewAccessToken().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function requestNewAccessToken(): Promise<string | null> {
  // The token that was rejected. If the server refuses to renew the session, that token is
  // dead and is cleared, unless another tab has stored a new one in the meantime.
  const rejectedToken = getStoredAuthToken();
  const clearRejectedToken = () => {
    if (getStoredAuthToken() === rejectedToken) setStoredAuthToken(null);
  };
  try {
    // The HttpOnly refresh cookie is sent automatically on this same-origin request.
    const res = await fetch('/api/auth/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({}),
    });
    if (res.ok) {
      const body = await res.json();
      if (body.success && body.data?.accessToken) {
        setStoredAuthToken(body.data.accessToken);
        return body.data.accessToken;
      }
      // 200 without a token: nothing usable came back.
      clearRejectedToken();
    } else if (res.status === 400 || res.status === 401 || res.status === 403) {
      // The refresh cookie is missing, expired or revoked: the session is over.
      clearRejectedToken();
    }
    // Other failures (5xx, 429) may be temporary, so the token is kept: the request still
    // fails now, but a later retry can renew the session once the server recovers.
  } catch (err) {
    // Network failure or unreadable response: the session is treated as not renewable.
    console.warn('Access token refresh failed:', err);
  }
  return null;
}

export async function apiRequest<T = any>(
  endpointOrFn: string | (() => Promise<T>),
  options: ApiRequestOptions = {},
): Promise<T> {
  if (typeof endpointOrFn === 'function') {
    return endpointOrFn();
  }

  const token = getStoredAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  // Ensure endpoint starts with /api if not specified
  let url = endpointOrFn.startsWith('/api')
    ? endpointOrFn
    : `/api${endpointOrFn.startsWith('/') ? '' : '/'}${endpointOrFn}`;

  if (options.params) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(options.params)) {
      if (v !== undefined && v !== null && v !== '') {
        q.set(k, String(v));
      }
    }
    const qs = q.toString();
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
    }
  }

  // Share identical GET requests that are in flight at the same moment (for example a page
  // effect that React runs twice, or two components loading the same list). The browser would
  // otherwise send the second copy only after the first finishes, doubling the wait.
  // Nothing is cached: the entry is removed as soon as the response arrives.
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && options.body == null && !options.signal) {
    const key = `${url}\n${JSON.stringify(headers)}`;
    const pending = inflightGets.get(key);
    if (pending) {
      return pending.then(copyData) as Promise<T>;
    }
    const request = sendRequest<T>(url, options, headers).finally(() => inflightGets.delete(key));
    inflightGets.set(key, request);
    return request.then(copyData) as Promise<T>;
  }

  return sendRequest<T>(url, options, headers);
}

const inflightGets = new Map<string, Promise<any>>();

// Every caller gets its own copy, so one caller changing the data cannot affect another.
function copyData<T>(data: T): T {
  if (data === null || typeof data !== 'object') return data;
  try {
    return structuredClone(data);
  } catch {
    return JSON.parse(JSON.stringify(data));
  }
}

async function fetchOrThrow(
  url: string,
  options: ApiRequestOptions,
  headers: Record<string, string>,
): Promise<Response> {
  try {
    return await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers,
    });
  } catch (err: any) {
    throw new ApiError(
      'Network failure: Unable to reach backend server. Please verify your connection.',
      0,
      err,
    );
  }
}

async function sendRequest<T>(
  url: string,
  options: ApiRequestOptions,
  headers: Record<string, string>,
): Promise<T> {
  let response = await fetchOrThrow(url, options, headers);

  // Automatic token renewal interceptor on 401 Unauthorized
  if (response.status === 401 && !url.includes('/api/auth/')) {
    // If another request already renewed the token since this one was sent, just retry with
    // it; otherwise refresh (sharing any refresh already in flight).
    const stored = getStoredAuthToken();
    const newToken =
      stored && headers['Authorization'] !== `Bearer ${stored}` ? stored : await tryRefreshToken();
    if (newToken) {
      headers['Authorization'] = `Bearer ${newToken}`;
      // A network failure on the retry is reported as one, not hidden behind the old 401.
      response = await fetchOrThrow(url, options, headers);
    }
  }

  let data: any = null;
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    try {
      data = await response.json();
    } catch {
      data = null;
    }
  } else {
    try {
      data = await response.text();
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const errorMessage =
      (data && typeof data === 'object' && (data.message || data.error)) ||
      (typeof data === 'string' && data) ||
      `Request failed with status ${response.status}`;

    const formattedMessage = Array.isArray(errorMessage)
      ? errorMessage.join(', ')
      : String(errorMessage);

    throw new ApiError(formattedMessage, response.status, data);
  }

  return data as T;
}

export const apiClient = {
  get: <T = any>(endpoint: string, options?: ApiRequestOptions) =>
    apiRequest<T>(endpoint, { method: 'GET', ...options }),
  post: <T = any>(endpoint: string, body?: any, options?: ApiRequestOptions) =>
    apiRequest<T>(endpoint, {
      method: 'POST',
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      ...options,
    }),
  patch: <T = any>(endpoint: string, body?: any, options?: ApiRequestOptions) =>
    apiRequest<T>(endpoint, {
      method: 'PATCH',
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
      ...options,
    }),
  delete: <T = any>(endpoint: string, options?: ApiRequestOptions) =>
    apiRequest<T>(endpoint, { method: 'DELETE', ...options }),
};

