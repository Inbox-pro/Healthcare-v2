import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError, tryRefreshToken } from '../services/apiClient';

const json = (body: any, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const authHeader = (init?: RequestInit) => (init?.headers as Record<string, string> | undefined)?.Authorization;

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.setItem('inbox_hms_access_token', 'old-token');
});
afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** Backend stub: the refresh endpoint issues 'new-token'; other URLs accept only 'new-token'. */
function stubBackend(options: { failRetry?: boolean } = {}) {
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/refresh') {
      await new Promise((r) => setTimeout(r, 5));
      return json({ success: true, data: { accessToken: 'new-token' } });
    }
    if (authHeader(init) === 'Bearer new-token') {
      if (options.failRetry) throw new TypeError('Failed to fetch');
      return json({ data: { url } });
    }
    return json({ message: 'Unauthorized' }, 401);
  });
  vi.stubGlobal('fetch', fetchMock);
}

const refreshCalls = () => fetchMock.mock.calls.filter(([url]) => url === '/api/auth/refresh').length;

describe('apiClient token refresh', () => {
  it('renews once and retries every request that got a 401 at the same time', async () => {
    stubBackend();
    const results = await Promise.all([
      apiClient.get('/patients'),
      apiClient.get('/doctors'),
      apiClient.post('/billing', { a: 1 }),
    ]);
    expect(refreshCalls()).toBe(1);
    expect(results.map((r: any) => r.data.url)).toEqual(['/api/patients', '/api/doctors', '/api/billing']);
    expect(localStorage.getItem('inbox_hms_access_token')).toBe('new-token');
  });

  it('shares the refresh with a direct tryRefreshToken() call (e.g. AuthContext session restore)', async () => {
    stubBackend();
    const [token] = await Promise.all([tryRefreshToken(), apiClient.get('/patients')]);
    expect(token).toBe('new-token');
    expect(refreshCalls()).toBe(1);
  });

  it('reports a network failure on the retry instead of the stale 401', async () => {
    stubBackend({ failRetry: true });
    const err = await apiClient.get('/patients').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
  });

  it('throws the 401 when the session cannot be renewed', async () => {
    fetchMock = vi.fn(async (url: string) =>
      url === '/api/auth/refresh' ? json({ message: 'expired' }, 401) : json({ message: 'Unauthorized' }, 401),
    );
    vi.stubGlobal('fetch', fetchMock);
    const err = await apiClient.get('/patients').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
  });

  it('starts a new refresh after the previous one has finished', async () => {
    stubBackend();
    await tryRefreshToken();
    await tryRefreshToken();
    expect(refreshCalls()).toBe(2);
  });
});

describe('apiClient refresh failure', () => {
  const stubRefreshStatus = (status: number, onRefresh?: () => void) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/refresh') {
          onRefresh?.();
          return json({ message: 'nope' }, status);
        }
        return json({ message: 'Unauthorized' }, 401);
      }),
    );
  };

  it('clears the rejected token when the session cannot be renewed (401)', async () => {
    stubRefreshStatus(401);
    expect(await tryRefreshToken()).toBeNull();
    expect(localStorage.getItem('inbox_hms_access_token')).toBeNull();
  });

  it('keeps the token on a temporary server error (503)', async () => {
    stubRefreshStatus(503);
    expect(await tryRefreshToken()).toBeNull();
    expect(localStorage.getItem('inbox_hms_access_token')).toBe('old-token');
  });

  it('does not clear a token another tab stored while the refresh was running', async () => {
    stubRefreshStatus(401, () => localStorage.setItem('inbox_hms_access_token', 'other-tab-token'));
    await tryRefreshToken();
    expect(localStorage.getItem('inbox_hms_access_token')).toBe('other-tab-token');
  });
});
