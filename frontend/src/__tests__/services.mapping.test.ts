import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizePatient } from '../services/patientsApi';
import { bloodBankApi } from '../services/bloodBankApi';
import { billingApi } from '../services/billingApi';
import { radiologyApi } from '../services/radiologyApi';

const json = (body: any) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('normalizePatient registeredDate', () => {
  it('uses registeredDate when createdAt is missing (used to throw RangeError)', () => {
    expect(normalizePatient({ id: 'p1', registeredDate: '2026-03-04' }).registeredDate).toBe('2026-03-04');
  });

  it('prefers registeredDate over createdAt', () => {
    const p = normalizePatient({ id: 'p1', registeredDate: '2026-03-04', createdAt: '2026-05-06T10:00:00Z' });
    expect(p.registeredDate).toBe('2026-03-04');
  });

  it('falls back to createdAt, then today, and tolerates invalid dates', () => {
    expect(normalizePatient({ id: 'p1', createdAt: '2026-05-06T10:00:00Z' }).registeredDate).toBe('2026-05-06');
    const today = new Date().toISOString().slice(0, 10);
    expect(normalizePatient({ id: 'p1' }).registeredDate).toBe(today);
    expect(normalizePatient({ id: 'p1', registeredDate: 'not a date' }).registeredDate).toBe(today);
  });
});

describe('query params are sent', () => {
  it('billingApi.getPayments and radiologyApi.listReports pass their filters', async () => {
    const fetchMock = vi.fn(async (_url: string) => json({ payments: [], total: 0 }));
    vi.stubGlobal('fetch', fetchMock);
    await billingApi.getPayments({ patientId: 'P001', limit: 5 });
    await radiologyApi.listReports({ status: 'Final', page: 2 });
    expect(fetchMock.mock.calls[0][0]).toBe('/api/billing/payments?patientId=P001&limit=5');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/radiology/reports?status=Final&page=2');
  });
});

describe('bloodBankApi.listStock donorCount', () => {
  it('counts distinct recorded donors per blood group instead of a fixed number', async () => {
    const row = (id: string, bloodGroup: string, donorId?: string) => ({
      id, hospitalId: 'h1', bloodGroup, unitsAvailable: 10, donorId, storageLocation: 'x', status: 'Available',
    });
    vi.stubGlobal('fetch', vi.fn(async () => json([
      row('1', 'A+', 'D1'), row('2', 'A+', 'D2'), row('3', 'A+', 'D1'), row('4', 'B+'),
    ])));
    const stock = await bloodBankApi.listStock();
    // One entry per group: the three A+ records are merged.
    expect(stock.map((s) => [s.bloodGroup, s.donorCount, s.unitsAvailable])).toEqual([['A+', 2, 30], ['B+', 0, 10]]);
  });
});
