import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

// ---- controllable context state -------------------------------------------------
const hms: Record<string, any> = {};
const resetHms = () => {
  Object.assign(hms, {
    patients: [], doctors: [], appointments: [], admissions: [], beds: [], emergencyCases: [],
    labOrders: [], invoices: [], medicines: [], departments: [], settings: { currencySymbol: '$' },
    refreshDepartments: vi.fn(async () => {}),
  });
};
vi.mock('../context/HMSContext', () => ({ useHMS: () => ({ ...hms }) }));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    currentUser: { id: 'u1', role: 'hospital_admin', name: 'Test Admin' },
    role: 'hospital_admin',
    isRoleAllowed: () => true,
    canCreatePatient: () => true,
  }),
}));

// ---- API spy: this is what the test counts ----------------------------------------
const api = vi.hoisted(() => ({
  getStats: vi.fn(async () => ({})),
  getWeeklyTrend: vi.fn(async () => []),
  getMonthlyFinancials: vi.fn(async () => []),
  getDepartmentStats: vi.fn(async () => []),
}));
vi.mock('../services/dashboardApi', () => ({ dashboardApi: api }));

// ---- presentation-only dependencies --------------------------------------------
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string, d?: any) => (typeof d === 'string' ? d : k) }) }));
vi.mock('../i18n', () => ({ tStatus: (s: string) => s, tRole: (s: string) => s, tPriority: (s: string) => s, tModule: (s: string) => s }));
vi.mock('recharts', () => {
  const Stub = ({ children }: any) => <div>{children}</div>;
  const names = ['AreaChart', 'Area', 'BarChart', 'Bar', 'XAxis', 'YAxis', 'CartesianGrid', 'Tooltip',
    'ResponsiveContainer', 'PieChart', 'Pie', 'Cell', 'Legend'];
  return Object.fromEntries(names.map((n) => [n, Stub]));
});

import { DashboardModule } from '../components/modules/DashboardModule';

// Dummy records (no real data): only the fields the dashboard reads.
const list = (n: number) => Array.from({ length: n }, (_, i) => ({
  id: `x${i}`, name: `Dept ${i}`, date: '2000-01-01', status: 'Scheduled', isAvailable: true,
  activePatientsCount: 0, patientName: `P${i}`, doctorName: `D${i}`, time: '09:00',
}));
const totalCalls = () =>
  api.getStats.mock.calls.length + api.getWeeklyTrend.mock.calls.length +
  api.getMonthlyFinancials.mock.calls.length + api.getDepartmentStats.mock.calls.length;

const ui = () => <DashboardModule onNavigate={() => {}} />;
const flush = () => act(async () => { await Promise.resolve(); });

beforeEach(() => { resetHms(); Object.values(api).forEach((f) => f.mockClear()); });
afterEach(cleanup);

describe('DashboardModule dashboard API requests', () => {
  it('loads each dashboard endpoint once while the context loads its lists after login', async () => {
    const { rerender } = render(ui());
    await flush();
    // Same order as measured in Phase 0: lists arrive one by one
    for (const [key, n] of [['patients', 3], ['appointments', 1], ['doctors', 3], ['departments', 9]] as const) {
      hms[key] = list(n);
      rerender(ui());
      await flush();
    }
    // /auth/me replaces currentUser -> context re-fetches the same lists
    hms.patients = list(3);
    rerender(ui());
    await flush();

    expect(api.getStats).toHaveBeenCalledTimes(1);
    expect(api.getWeeklyTrend).toHaveBeenCalledTimes(1);
    expect(api.getMonthlyFinancials).toHaveBeenCalledTimes(1);
    expect(api.getDepartmentStats).toHaveBeenCalledTimes(1);
    expect(totalCalls()).toBe(4);
  });

  it('still reloads all four endpoints when data changes after loading', async () => {
    Object.assign(hms, { patients: list(3), appointments: list(1), doctors: list(3), departments: list(9) });
    const { rerender } = render(ui());
    await flush();
    expect(totalCalls()).toBe(4);

    hms.patients = list(4); // a patient was added
    rerender(ui());
    await flush();
    expect(api.getStats).toHaveBeenCalledTimes(2);
    expect(totalCalls()).toBe(8);
  });

  it('loads once when mounted with lists already loaded (returning to the dashboard)', async () => {
    Object.assign(hms, { patients: list(3), appointments: list(1), doctors: list(3), departments: list(9) });
    render(ui());
    await flush();
    expect(totalCalls()).toBe(4);
  });
});
