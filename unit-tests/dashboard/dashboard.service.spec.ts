import {
  DashboardService,
  addDays,
  dayLabelFor,
  resolveTimeZone,
  zonedDayBounds,
} from '../../backend/src/dashboard/dashboard.service';
import { createMockPrismaService } from '../test-mocks';

describe('DashboardService', () => {
  let svc: DashboardService;
  let prisma: any;
  const admin = { id: 'u-a', role: 'hospital_admin', hospitalId: 'hosp-1' };
  const NONE = { id: { in: [] } };

  beforeEach(() => {
    prisma = createMockPrismaService();
    svc = new DashboardService(prisma);
  });

  describe('tenant isolation fails closed', () => {
    it('a user without a hospital gets zeroed stats, not every hospital', async () => {
      const noHosp = { id: 'u-n', role: 'doctor' };
      const stats = await svc.getStats(noHosp);
      expect(prisma.patient.count.mock.calls[0][0].where).toMatchObject(NONE);
      expect(prisma.invoice.findMany.mock.calls[0][0].where).toEqual(NONE);
      expect(stats.totalRevenue).toBe(0);
    });

    it('a missing user does not crash and sees nothing', async () => {
      await expect(svc.getStats(undefined)).resolves.toBeDefined();
      await svc.getWeeklyTrend(undefined, 7);
      expect(prisma.patient.count.mock.calls.at(-1)[0].where).toMatchObject(NONE);
      await svc.getMonthlyFinancials(undefined, 3);
      expect(prisma.invoice.aggregate.mock.calls[0][0].where).toMatchObject(NONE);
      await expect(svc.getDepartmentStats(undefined)).resolves.toEqual([]);
      expect(prisma.department.findMany.mock.calls[0][0].where).toMatchObject(NONE);
    });

    it('scopes a hospital user and leaves super admin unscoped', async () => {
      await svc.getMonthlyFinancials(admin, 3);
      expect(prisma.invoice.aggregate.mock.calls[0][0].where.hospitalId).toBe('hosp-1');
      prisma.invoice.aggregate.mockClear();
      await svc.getMonthlyFinancials({ id: 's', role: 'super_admin' }, 3);
      expect(prisma.invoice.aggregate.mock.calls[0][0].where.hospitalId).toBeUndefined();
    });

    it('does not share a cache entry between a scoped user and one without a hospital', async () => {
      await svc.getStats(admin, { date: '2026-12-09' });
      prisma.patient.count.mockClear();
      await svc.getStats({ id: 'x', role: 'hospital_admin' }, { date: '2026-12-09' });
      expect(prisma.patient.count).toHaveBeenCalled();
    });
  });

  describe('days / months parameters', () => {
    it('NaN days falls back to 7 days instead of an empty, cached series', async () => {
      const res = await svc.getWeeklyTrend(admin, Number.NaN, 'UTC');
      expect(res).toHaveLength(7);
      expect(res[6].day).toBe('Today');
    });

    it('clamps days to 7..30', async () => {
      expect(await svc.getWeeklyTrend(admin, 1000, 'UTC')).toHaveLength(30);
      expect(await svc.getWeeklyTrend(admin, 2, 'UTC')).toHaveLength(7);
    });

    it('NaN months falls back to 6 months', async () => {
      expect(await svc.getMonthlyFinancials(admin, Number.NaN)).toHaveLength(6);
      expect(await svc.getMonthlyFinancials(admin, 99)).toHaveLength(12);
    });

    it('an unknown time zone falls back to UTC', () => {
      expect(resolveTimeZone('Mars/Olympus')).toBe('UTC');
      expect(resolveTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata');
      expect(resolveTimeZone(undefined)).toBe('UTC');
    });
  });

  describe('statsCache is bounded', () => {
    it('never holds more than MAX_CACHE_ENTRIES', async () => {
      const cache: Map<string, any> = (svc as any).statsCache;
      const max = DashboardService.MAX_CACHE_ENTRIES;
      for (let i = 0; i < max + 25; i++) {
        (svc as any).cacheSet(`k${i}`, i);
      }
      expect(cache.size).toBe(max);
      expect(cache.has('k0')).toBe(false);
      expect(cache.has(`k${max + 24}`)).toBe(true);
    });

    it('expired entries are dropped when read', () => {
      (svc as any).statsCache.set('old', { timestamp: Date.now() - 60_000, data: 1 });
      expect((svc as any).cacheGet('old')).toBeUndefined();
      expect((svc as any).statsCache.has('old')).toBe(false);
    });
  });

  describe('time zones', () => {
    it('day labels come from the calendar date, not the server time zone', () => {
      // 2026-12-07 is a Monday everywhere.
      expect(dayLabelFor('2026-12-07', false, false)).toBe('Mon 12-07');
      expect(dayLabelFor('2026-12-07', false, true)).toBe('Dec 7');
      expect(dayLabelFor('2026-12-07', true, false)).toBe('Today');
    });

    it('every label in a trend matches its own date', async () => {
      const res = await svc.getWeeklyTrend(admin, 7, 'Pacific/Kiritimati'); // UTC+14
      for (const row of res.slice(0, -1)) {
        const weekday = new Date(`${row.date}T00:00:00Z`).toUTCString().slice(0, 3);
        expect(row.day).toBe(`${weekday} ${row.date.slice(5)}`);
      }
      // Consecutive calendar dates, no gaps or repeats.
      for (let i = 1; i < res.length; i++) expect(res[i].date).toBe(addDays(res[i - 1].date, 1));
    });

    it('day bounds are local midnight to midnight in the hospital zone', () => {
      const { start, end } = zonedDayBounds('2026-12-09', 'Asia/Kolkata'); // UTC+05:30
      expect(start.toISOString()).toBe('2026-12-08T18:30:00.000Z');
      expect(end.toISOString()).toBe('2026-12-09T18:29:59.999Z');
      const utc = zonedDayBounds('2026-12-09', 'UTC');
      expect(utc.start.toISOString()).toBe('2026-12-09T00:00:00.000Z');
    });

    it('a DST day is 23 hours long', () => {
      const { start, end } = zonedDayBounds('2026-03-08', 'America/New_York');
      expect(end.getTime() + 1 - start.getTime()).toBe(23 * 3600_000);
    });
  });

  describe('getMonthlyFinancials', () => {
    it('counts each invoice once, by issue date, excluding voided ones', async () => {
      await svc.getMonthlyFinancials(admin, 3);
      for (const [args] of prisma.invoice.aggregate.mock.calls) {
        expect(args.where.OR).toBeUndefined();
        expect(args.where.issueDate.startsWith).toMatch(/^\d{4}-\d{2}-$/);
        expect(args.where.paymentStatus).toEqual({ not: 'Cancelled' });
      }
      const keys = prisma.invoice.aggregate.mock.calls.map(([a]: any) => a.where.issueDate.startsWith);
      expect(new Set(keys).size).toBe(3);
    });

    it('uses summed amounts and 0 collections when there are no payments', async () => {
      prisma.invoice.aggregate.mockResolvedValue({ _sum: { netAmount: 1200.4 } });
      prisma.payment.aggregate.mockResolvedValue({ _sum: { amount: null } });
      const res = await svc.getMonthlyFinancials(admin, 3);
      expect(res[2]).toMatchObject({ invoiced: 1200, collections: 0, balance: 1200 });
    });
  });
});
