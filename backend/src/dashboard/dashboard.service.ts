import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

const DAY_MS = 86_400_000;
const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Matches no rows on any model: used for callers who may see nothing. */
const MATCH_NONE = { id: { in: [] as string[] } };

/** Whole number from a query value, or the fallback when missing / not a finite number. */
export function toFiniteInt(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

/** A valid IANA time zone, or 'UTC' for anything missing or unknown. */
export function resolveTimeZone(tz?: string): string {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return 'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function dateInZone(instant: Date, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
}

/** Calendar arithmetic on a YYYY-MM-DD string (no time zone involved). */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Offset of a time zone from UTC at an instant, in ms (e.g. +19_800_000 for Asia/Kolkata). */
function zoneOffsetMs(instantMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instantMs));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

/** The instant local midnight starts on a date in a time zone (DST-safe). */
function zonedMidnight(dateStr: string, tz: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - zoneOffsetMs(guess, tz);
  return guess - zoneOffsetMs(first, tz);
}

/** Start and end instants of a calendar day in a time zone. */
export function zonedDayBounds(dateStr: string, tz: string): { start: Date; end: Date } {
  const start = zonedMidnight(dateStr, tz);
  const end = zonedMidnight(addDays(dateStr, 1), tz) - 1;
  return { start: new Date(start), end: new Date(end) };
}

/** Labels come from the calendar date itself, never from the server's local time zone. */
export function dayLabelFor(dateStr: string, isToday: boolean, longRange: boolean): string {
  if (isToday) return 'Today';
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  return longRange
    ? `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`
    : `${WEEKDAY_NAMES[d.getUTCDay()]} ${dateStr.slice(5)}`;
}

function getHospitalDateBounds(dateStr?: string, tz?: string) {
  const zone = resolveTimeZone(tz);
  let date: string;
  if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && !Number.isNaN(Date.parse(`${dateStr}T00:00:00Z`))
    && new Date(`${dateStr}T00:00:00Z`).toISOString().slice(0, 10) === dateStr) {
    date = dateStr;
  } else {
    date = dateInZone(new Date(), zone);
  }

  const { start: startOfDay, end: endOfDay } = zonedDayBounds(date, zone);

  return { date, startOfDay, endOfDay, zone };
}

@Injectable()
export class DashboardService {
  private readonly logger = new Logger(DashboardService.name);
  private readonly statsCache = new Map<string, { timestamp: number; data: any }>();
  private readonly STATS_CACHE_TTL_MS = 5000;
  /** Upper bound on cached entries; keys vary by hospital, role, date and zone. */
  static readonly MAX_CACHE_ENTRIES = 500;

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private cacheGet(key: string): any | undefined {
    const entry = this.statsCache.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.timestamp >= this.STATS_CACHE_TTL_MS) {
      this.statsCache.delete(key);
      return undefined;
    }
    return entry.data;
  }

  /**
   * Stores an entry, first dropping expired ones and then, if still full, the oldest
   * (Map iteration order is insertion order). The cache can never grow past the cap.
   */
  private cacheSet(key: string, data: any) {
    const now = Date.now();
    this.statsCache.delete(key);
    if (this.statsCache.size >= DashboardService.MAX_CACHE_ENTRIES) {
      for (const [k, v] of this.statsCache) {
        if (now - v.timestamp >= this.STATS_CACHE_TTL_MS) this.statsCache.delete(k);
      }
    }
    while (this.statsCache.size >= DashboardService.MAX_CACHE_ENTRIES) {
      const oldest = this.statsCache.keys().next().value;
      if (oldest === undefined) break;
      this.statsCache.delete(oldest);
    }
    this.statsCache.set(key, { timestamp: now, data });
  }

  /**
   * Hospital filter for every aggregate. Fails closed: outside Super Admin a user without a
   * hospital (or no user at all) matches nothing instead of every hospital.
   */
  private hospitalFilter(currentUser: any): Record<string, any> {
    if (currentUser?.role === 'super_admin') return {};
    if (!currentUser?.hospitalId) return { ...MATCH_NONE };
    return { hospitalId: currentUser.hospitalId.toString() };
  }

  private scopeKey(currentUser: any): string {
    const role = currentUser?.role ? String(currentUser.role) : 'user';
    if (role === 'super_admin') return 'all_super_admin';
    return `${currentUser?.hospitalId ? String(currentUser.hospitalId) : 'none'}_${role}`;
  }

  /**
   * Retrieves high-level operational KPI metrics aggregated from live database records.
   */
  async getStats(
    currentUser: any,
    options?: { date?: string; tz?: string },
  ): Promise<{
    totalPatients: number;
    newPatientsToday: number;
    totalDoctors: number;
    availableDoctors: number;
    totalAppointments: number;
    todayAppointments: number;
    todayCompleted: number;
    todayScheduled: number;
    todayCancelled: number;
    totalPrescriptions?: number;
    todayPrescriptions?: number;
    statusBreakdown: Record<string, number>;
    todayStatusBreakdown?: Record<string, number>;
    bedOccupancyRate: number;
    occupiedBeds: number;
    totalBeds: number;
    availableBeds?: number;
    cleaningBeds?: number;
    maintenanceBeds?: number;
    activeAdmissions: number;
    criticalER: number;
    totalActiveER: number;
    pendingLabs: number;
    totalLabOrders?: number;
    lowStockMedicines?: number;
    totalMedicines?: number;
    totalRevenue: number;
    totalOutstanding: number;
    pendingInvoicesCount: number;
    availableAmbulances?: number;
    bloodStockUnits?: number;
    hospitalDate: string;
  }> {
    const { date: todayStr, startOfDay: todayStart, endOfDay: todayEnd, zone } =
      getHospitalDateBounds(options?.date, options?.tz);

    const cacheKey = `stats_${this.scopeKey(currentUser)}_${todayStr}_${zone}`;
    const cached = this.cacheGet(cacheKey);
    if (cached) {
      return cached;
    }

    // 1. Primary PostgreSQL aggregation
    try {
      const pgHospFilter: any = this.hospitalFilter(currentUser);

      const [
        pgTotalPatients,
        pgNewPatientsToday,
        pgTotalDoctors,
        pgAvailableDoctors,
        pgTotalAppointments,
        pgTodayAppointments,
        pgTodayCompleted,
        pgTodayScheduled,
        pgTodayCancelled,
        pgAppointmentsList,
        pgTodayAppointmentsList,
        pgTotalPrescriptions,
        pgTodayPrescriptions,
        pgTotalBeds,
        pgOccupiedBeds,
        pgAvailableBeds,
        pgCleaningBeds,
        pgMaintenanceBeds,
        pgActiveAdmissions,
        pgCriticalER,
        pgTotalActiveER,
        pgInvoices,
        pgPaymentsAggregate,
        pgPendingLabs,
        pgTotalLabOrders,
        pgTotalMedicines,
        pgMedicinesList,
        pgAvailableAmbulances,
        pgBloodStock,
      ] = await this.prisma.withTenantContext((tx) =>
        Promise.all([
          tx.patient.count({ where: { ...pgHospFilter, isActive: true } }),
          tx.patient.count({
            where: { ...pgHospFilter, createdAt: { gte: todayStart, lte: todayEnd } },
          }),
          tx.doctor.count({ where: { ...pgHospFilter, status: 'Active' } }),
          tx.doctor.count({
            where: {
              ...pgHospFilter,
              status: 'Active',
              isAvailable: true,
              isBlocked: false,
            },
          }),
          tx.appointment.count({ where: pgHospFilter }),
          tx.appointment.count({ where: { ...pgHospFilter, date: todayStr } }),
          tx.appointment.count({
            where: { ...pgHospFilter, date: todayStr, status: 'Completed' },
          }),
          tx.appointment.count({
            where: {
              ...pgHospFilter,
              date: todayStr,
              status: { in: ['Scheduled', 'Confirmed', 'Checked_in'] as any },
            },
          }),
          tx.appointment.count({
            where: { ...pgHospFilter, date: todayStr, status: 'Cancelled' as any },
          }),
          tx.appointment.findMany({ where: pgHospFilter, select: { status: true } }),
          tx.appointment.findMany({
            where: { ...pgHospFilter, date: todayStr },
            select: { status: true },
          }),
          tx.prescription.count({ where: pgHospFilter }),
          tx.prescription.count({ where: { ...pgHospFilter, date: todayStr } }),
          tx.bed.count({ where: pgHospFilter }),
          tx.bed.count({ where: { ...pgHospFilter, status: 'Occupied' } }),
          tx.bed.count({ where: { ...pgHospFilter, status: 'Available' } }),
          tx.bed.count({ where: { ...pgHospFilter, status: 'Cleaning' } }),
          tx.bed.count({ where: { ...pgHospFilter, status: 'Maintenance' } }),
          tx.iPDAdmission.count({
            where: {
              ...pgHospFilter,
              status: {
                in: [
                  'Admitted',
                  'Bed_Assigned',
                  'Under_Treatment',
                  'Under_Observation',
                  'Ready_for_Discharge',
                ],
              },
            },
          }),
          tx.emergency.count({
            where: {
              ...pgHospFilter,
              triagePriority: { in: ['Critical', 'High'] },
              status: { not: 'Discharged' },
            },
          }),
          tx.emergency.count({
            where: {
              ...pgHospFilter,
              status: { not: 'Discharged' },
            },
          }),
          tx.invoice.findMany({
            where: pgHospFilter,
            select: {
              paidAmount: true,
              balanceAmount: true,
              paymentStatus: true,
              totalAmount: true,
              netAmount: true,
            },
          }),
          tx.payment.aggregate({
            where: pgHospFilter,
            _sum: { amount: true },
          }),
          tx.labOrder.count({
            where: {
              ...pgHospFilter,
              status: { in: ['Ordered', 'Sample Collected', 'In Progress', 'Processing'] },
            },
          }),
          tx.labOrder.count({ where: pgHospFilter }),
          tx.medicine.count({ where: { ...pgHospFilter, isActive: true } }),
          tx.medicine.findMany({
            where: { ...pgHospFilter, isActive: true },
            select: { stockQuantity: true, minStockLevel: true },
          }),
          tx.ambulance.count({ where: { ...pgHospFilter, status: 'Available' } }),
          tx.bloodBank.aggregate({
            where: pgHospFilter,
            _sum: { unitsAvailable: true },
          }),
        ]),
      );

      const statusBreakdown: Record<string, number> = {
        Scheduled: 0,
        Confirmed: 0,
        'Checked-in': 0,
        'In Consultation': 0,
        Completed: 0,
        Cancelled: 0,
        'No-show': 0,
      };

      for (const appt of pgAppointmentsList) {
        const s = appt.status as string;
        if (s === 'Scheduled') statusBreakdown['Scheduled']++;
        else if (s === 'Confirmed') statusBreakdown['Confirmed']++;
        else if (s === 'Checked_in' || s === 'Checked-in') statusBreakdown['Checked-in']++;
        else if (s === 'In_Consultation' || s === 'In Consultation') statusBreakdown['In Consultation']++;
        else if (s === 'Completed') statusBreakdown['Completed']++;
        else if (s === 'Cancelled') statusBreakdown['Cancelled']++;
        else if (s === 'No_show' || s === 'No-show') statusBreakdown['No-show']++;
      }

      const todayStatusBreakdown: Record<string, number> = {
        Scheduled: 0,
        Confirmed: 0,
        'Checked-in': 0,
        'In Consultation': 0,
        Completed: 0,
        Cancelled: 0,
        'No-show': 0,
      };

      for (const appt of pgTodayAppointmentsList) {
        const s = appt.status as string;
        if (s === 'Scheduled') todayStatusBreakdown['Scheduled']++;
        else if (s === 'Confirmed') todayStatusBreakdown['Confirmed']++;
        else if (s === 'Checked_in' || s === 'Checked-in') todayStatusBreakdown['Checked-in']++;
        else if (s === 'In_Consultation' || s === 'In Consultation') todayStatusBreakdown['In Consultation']++;
        else if (s === 'Completed') todayStatusBreakdown['Completed']++;
        else if (s === 'Cancelled') todayStatusBreakdown['Cancelled']++;
        else if (s === 'No_show' || s === 'No-show') todayStatusBreakdown['No-show']++;
      }

      const bedOccupancyRate =
        pgTotalBeds > 0 ? Math.round((pgOccupiedBeds / pgTotalBeds) * 100) : 0;

      const invoicesWithBalance = pgInvoices.filter(
        (inv) => inv.paymentStatus !== 'Paid' && (inv.balanceAmount || 0) > 0,
      );
      const totalOutstanding = invoicesWithBalance.reduce(
        (acc, inv) => acc + Math.max(0, inv.balanceAmount || 0),
        0,
      );
      const pendingInvoicesCount = invoicesWithBalance.length;

      const totalRevenue =
        pgPaymentsAggregate._sum?.amount ??
        pgInvoices.reduce((acc, inv) => acc + (inv.paidAmount || 0), 0);

      const lowStockMedicines = pgMedicinesList.filter(
        (m) => m.stockQuantity <= m.minStockLevel,
      ).length;

      const bloodStockUnits = pgBloodStock._sum?.unitsAvailable || 0;

      const statsResult = {
        totalPatients: pgTotalPatients,
        newPatientsToday: pgNewPatientsToday,
        totalDoctors: pgTotalDoctors,
        availableDoctors: pgAvailableDoctors,
        totalAppointments: pgTotalAppointments,
        todayAppointments: pgTodayAppointments,
        todayCompleted: pgTodayCompleted,
        todayScheduled: pgTodayScheduled,
        todayCancelled: pgTodayCancelled,
        totalPrescriptions: pgTotalPrescriptions,
        todayPrescriptions: pgTodayPrescriptions,
        statusBreakdown,
        todayStatusBreakdown,
        bedOccupancyRate,
        occupiedBeds: pgOccupiedBeds,
        totalBeds: pgTotalBeds,
        availableBeds: pgAvailableBeds,
        cleaningBeds: pgCleaningBeds,
        maintenanceBeds: pgMaintenanceBeds,
        activeAdmissions: pgActiveAdmissions,
        criticalER: pgCriticalER,
        totalActiveER: pgTotalActiveER,
        pendingLabs: pgPendingLabs,
        totalLabOrders: pgTotalLabOrders,
        lowStockMedicines,
        totalMedicines: pgTotalMedicines,
        totalRevenue,
        totalOutstanding,
        pendingInvoicesCount,
        availableAmbulances: pgAvailableAmbulances,
        bloodStockUnits,
        hospitalDate: todayStr,
      };
      this.cacheSet(cacheKey, statsResult);
      return statsResult;
    } catch (err: any) {
      this.logger.error(`Postgres KPI computation error: ${err?.message}`);
      throw err;
    }
  }

  /**
   * Retrieves real daily trend data for the last N days (7 or 30 days).
   */
  async getWeeklyTrend(
    currentUser: any,
    daysCount = 7,
    tz?: string,
  ): Promise<
    Array<{
      day: string;
      date: string;
      registrations: number;
      appointments: number;
      emergency: number;
    }>
  > {
    // NaN / missing / out-of-range values fall back to a valid range instead of producing
    // an empty series (which used to be cached too).
    const safeDays = Math.min(Math.max(toFiniteInt(daysCount, 7), 7), 30);
    const zone = resolveTimeZone(tz);
    const todayStr = dateInZone(new Date(), zone);

    const trendKey = `trend_${this.scopeKey(currentUser)}_${safeDays}_${zone}_${todayStr}`;
    const cachedTrend = this.cacheGet(trendKey);
    if (cachedTrend) {
      return cachedTrend;
    }

    const pgHospFilter: any = this.hospitalFilter(currentUser);

    const days: Array<{
      day: string;
      date: string;
      registrations: number;
      appointments: number;
      emergency: number;
    }> = [];

    for (let i = safeDays - 1; i >= 0; i--) {
      // Step back by calendar days from the hospital's "today" (not by 24h of server time,
      // which skips or repeats a date across DST changes).
      const dateStr = addDays(todayStr, -i);
      const dayLabel = dayLabelFor(dateStr, i === 0, safeDays > 7);

      // The day as the hospital sees it: local midnight to midnight in its time zone.
      const { start: dayStart, end: dayEnd } = zonedDayBounds(dateStr, zone);

      let registrations = 0;
      let appointments = 0;
      let emergency = 0;

      try {
        const [regCount, apptCount, erCount] = await Promise.all([
          this.prisma.patient.count({
            where: { ...pgHospFilter, createdAt: { gte: dayStart, lte: dayEnd } },
          }),
          this.prisma.appointment.count({
            where: { ...pgHospFilter, date: dateStr },
          }),
          this.prisma.emergency.count({
            where: { ...pgHospFilter, createdAt: { gte: dayStart, lte: dayEnd } },
          }),
        ]);
        registrations = regCount;
        appointments = apptCount;
        emergency = erCount;
      } catch (err: any) {
        this.logger.warn(`Prisma trend query error: ${err.message}`);
      }

      days.push({
        day: dayLabel,
        date: dateStr,
        registrations,
        appointments,
        emergency,
      });
    }

    this.cacheSet(trendKey, days);
    return days;
  }

  /**
   * Aggregates real invoiced amounts vs collected payments by calendar month.
   */
  async getMonthlyFinancials(
    currentUser: any,
    monthsCount = 6,
  ): Promise<
    Array<{
      month: string;
      monthKey: string;
      invoiced: number;
      collections: number;
      balance: number;
    }>
  > {
    const safeMonths = Math.min(Math.max(toFiniteInt(monthsCount, 6), 3), 12);
    const pgHospFilter: any = this.hospitalFilter(currentUser);
    const result: Array<{
      month: string;
      monthKey: string;
      invoiced: number;
      collections: number;
      balance: number;
    }> = [];

    // Months are UTC calendar months, so the result does not depend on the server's zone.
    const now = new Date();
    const currentYear = now.getUTCFullYear();

    for (let i = safeMonths - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(currentYear, now.getUTCMonth() - i, 1));
      const year = d.getUTCFullYear();
      const month = d.getUTCMonth();
      const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
      const monthLabel = `${MONTH_NAMES[month]} ${year !== currentYear ? year : ''}`.trim();

      const startOfMonth = new Date(Date.UTC(year, month, 1));
      const endOfMonth = new Date(Date.UTC(year, month + 1, 1) - 1);

      let invoiced = 0;
      let collections = 0;

      try {
        const [monthInvoices, monthPayments] = await Promise.all([
          // Each invoice belongs to exactly one month: the month of its issue date. (Matching
          // issueDate OR createdAt counted a back-dated invoice in two months.) Voided
          // invoices were never owed and are left out.
          this.prisma.invoice.aggregate({
            where: {
              ...pgHospFilter,
              issueDate: { startsWith: `${monthKey}-` },
              paymentStatus: { not: 'Cancelled' },
            },
            _sum: { netAmount: true },
          }),
          this.prisma.payment.aggregate({
            where: {
              ...pgHospFilter,
              paymentDate: { gte: startOfMonth, lte: endOfMonth },
            },
            _sum: { amount: true },
          }),
        ]);

        invoiced = monthInvoices._sum?.netAmount ?? 0;
        // Collections are payments received in the month. No payments means 0, not the paid
        // amounts of that month's invoices (which may have been paid in other months).
        collections = monthPayments._sum?.amount ?? 0;
      } catch (err: any) {
        this.logger.warn(`Failed to aggregate monthly financials: ${err.message}`);
      }

      result.push({
        month: i === 0 ? `${monthLabel} (MTD)` : monthLabel,
        monthKey,
        invoiced: Math.round(invoiced),
        collections: Math.round(collections),
        balance: Math.max(0, Math.round(invoiced - collections)),
      });
    }

    return result;
  }

  /**
   * Retrieves department patient share and staff distribution from live records.
   */
  async getDepartmentStats(currentUser: any): Promise<
    Array<{
      id: string;
      name: string;
      code: string;
      activePatientsCount: number;
      doctorsCount: number;
      value: number;
    }>
  > {
    // 1. Primary PostgreSQL aggregation
    try {
      const pgHospFilter: any = this.hospitalFilter(currentUser);

      return await this.prisma.withTenantContext(async (tx) => {
        const departments = await tx.department.findMany({
          where: { ...pgHospFilter, isActive: true },
          orderBy: { name: 'asc' },
        });

        if (departments.length === 0) {
          return [];
        }

        const deptIds = departments.map((d) => d.id);
        const [patientGroups, doctorGroups] = await Promise.all([
          tx.patient.groupBy({
            by: ['departmentId'],
            where: { ...pgHospFilter, departmentId: { in: deptIds } },
            _count: { _all: true },
          }),
          tx.doctor.groupBy({
            by: ['departmentId'],
            where: { ...pgHospFilter, departmentId: { in: deptIds }, status: 'Active' },
            _count: { _all: true },
          }),
        ]);

        const patientCountByDept = new Map<string, number>();
        for (const row of patientGroups) {
          if (row.departmentId) {
            patientCountByDept.set(row.departmentId, row._count._all);
          }
        }

        const doctorCountByDept = new Map<string, number>();
        for (const row of doctorGroups) {
          if (row.departmentId) {
            doctorCountByDept.set(row.departmentId, row._count._all);
          }
        }

        return departments.map((dept) => {
          const patientsCount = patientCountByDept.get(dept.id) ?? 0;
          const doctorsCount = doctorCountByDept.get(dept.id) ?? 0;
          return {
            id: dept.id,
            name: dept.name,
            code: dept.code || '',
            activePatientsCount: patientsCount,
            doctorsCount,
            value: patientsCount,
          };
        });
      });
    } catch (err: any) {
      this.logger.error(`Postgres department stats error: ${err?.message}`);
      throw err;
    }
  }
}
