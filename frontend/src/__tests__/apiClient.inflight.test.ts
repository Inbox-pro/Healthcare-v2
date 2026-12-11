import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, ApiError } from '../services/apiClient';

const json = (body: any, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.setItem('inbox_hms_access_token', 'test-token');
  fetchMock = vi.fn(async () => json({ data: [{ id: 'x1' }] }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

describe('apiClient in-flight GET sharing', () => {
  it('sends one request for identical GETs made at the same time', async () => {
    const [a, b] = await Promise.all([apiClient.get('/patients?page=1&limit=10'), apiClient.get('/patients?page=1&limit=10')]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(a).not.toBe(b); // each caller gets its own copy
  });

  it('does not share different URLs', async () => {
    await Promise.all([apiClient.get('/patients?page=1'), apiClient.get('/patients?page=2')]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not cache: a GET after the first finished is sent again', async () => {
    await apiClient.get('/patients');
    await apiClient.get('/patients');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('never shares writes', async () => {
    await Promise.all([apiClient.post('/patients', { a: 1 }), apiClient.post('/patients', { a: 1 })]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not share requests made with different tokens', async () => {
    const first = apiClient.get('/auth/me');
    localStorage.setItem('inbox_hms_access_token', 'other-user-token');
    const second = apiClient.get('/auth/me');
    await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives every sharer the same error', async () => {
    fetchMock.mockImplementation(async () => json({ message: 'Forbidden' }, 403));
    const results = await Promise.allSettled([apiClient.get('/patients'), apiClient.get('/patients')]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    for (const r of results) {
      expect(r.status).toBe('rejected');
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(ApiError);
    }
  });
});
