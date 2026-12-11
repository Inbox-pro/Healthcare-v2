import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// ---- surroundings ---------------------------------------------------------------
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'u1', role: 'hospital_admin', name: 'Test Admin', hospitalId: 'h1' } }),
}));
vi.mock('../context/HMSContext', () => ({
  useHMS: () => ({ appointments: [], prescriptions: [], invoices: [], labOrders: [], admissions: [] }),
}));
vi.mock('../context/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));

// ---- API spy: this is what the tests count ----------------------------------------
const api = vi.hoisted(() => ({ listPatients: vi.fn(), getPatientById: vi.fn() }));
vi.mock('../services/patientsApi', () => ({ patientsApi: api }));

import { PatientsModule } from '../components/modules/PatientsModule';

// Dummy records only (no real data)
const patient = (i: number) => ({
  id: `p${i}`, customId: `TST${i}`, firstName: `Test${i}`, lastName: 'Dummy', name: `Test${i} Dummy`,
  age: 30, gender: 'Other', bloodGroup: 'O+', phone: '000', city: 'Nowhere', status: 'Active',
  visitCount: 0, balanceDue: 0,
});
const page = (n: number, total = n, totalPages = 1, p = 1) => ({
  data: Array.from({ length: n }, (_, i) => patient(i)), pagination: { page: p, limit: 10, total, totalPages },
});
const deferred = <T,>() => { let resolve!: (v: T) => void; const promise = new Promise<T>((r) => (resolve = r)); return { promise, resolve }; };
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const advance = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); await Promise.resolve(); });
const ui = () => <PatientsModule />;
const rowsShown = () => document.querySelectorAll('table tbody tr').length;
const search = () => document.querySelector('#patient-search-input') as HTMLInputElement;

beforeEach(() => {
  vi.useFakeTimers();
  api.listPatients.mockReset();
  api.getPatientById.mockReset();
  api.listPatients.mockResolvedValue(page(3));
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('PatientsModule list requests', () => {
  it('loads the first page exactly once when opened', async () => {
    render(ui());
    await flush();
    await advance(1000); // past the 350 ms search debounce
    expect(api.listPatients).toHaveBeenCalledTimes(1);
    expect(api.listPatients.mock.calls[0][0]).toMatchObject({ page: 1, limit: 10 });
  });

  it('searches once, 350 ms after typing, on page 1', async () => {
    render(ui());
    await flush();
    await advance(1000);
    fireEvent.change(search(), { target: { value: 'Te' } });
    fireEvent.change(search(), { target: { value: 'Test' } });
    await advance(349);
    expect(api.listPatients).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(api.listPatients).toHaveBeenCalledTimes(2);
    expect(api.listPatients.mock.calls[1][0]).toMatchObject({ page: 1, search: 'Test' });
  });

  it('does not search when the text is changed back before the debounce ends', async () => {
    render(ui());
    await flush();
    await advance(1000);
    fireEvent.change(search(), { target: { value: 'x' } });
    fireEvent.change(search(), { target: { value: '' } });
    await advance(1000);
    expect(api.listPatients).toHaveBeenCalledTimes(1);
  });

  it('fetches once when a filter changes while on a later page, and resets to page 1', async () => {
    api.listPatients.mockResolvedValue(page(10, 30, 3));
    render(ui());
    await flush();
    await advance(1000);
    fireEvent.click(screen.getByText('Next'));
    await flush();
    expect(api.listPatients).toHaveBeenCalledTimes(2);
    expect(api.listPatients.mock.calls[1][0]).toMatchObject({ page: 2 });

    fireEvent.change(search(), { target: { value: 'Test' } });
    await advance(1000);
    expect(api.listPatients).toHaveBeenCalledTimes(3);
    expect(api.listPatients.mock.calls[2][0]).toMatchObject({ page: 1, search: 'Test' });
  });

  it('ignores an older response that arrives after a newer one', async () => {
    const first = deferred<any>();
    const second = deferred<any>();
    api.listPatients.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(ui());
    await flush();
    fireEvent.change(search(), { target: { value: 'Test' } });
    await advance(400);
    expect(api.listPatients).toHaveBeenCalledTimes(2);

    second.resolve(page(1)); // newer request answers first
    await flush();
    first.resolve(page(3)); // older, slower answer arrives last
    await flush();
    expect(rowsShown()).toBe(1);
  });
});
