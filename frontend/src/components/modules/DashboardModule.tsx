import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useAuth } from '../../context/AuthContext';
import { dashboardApi, DashboardStats, MonthlyFinancialItem } from '../../services/dashboardApi';
import { tStatus, tRole, tPriority, tModule } from '../../i18n';
import { useReloadOnDataChange } from '../../hooks/useReloadOnDataChange';
import {
  Users,
  Calendar,
  Stethoscope,
  BedSingle,
  Siren,
  FlaskConical,
  CreditCard,
  Pill,
  TrendingUp,
  Hotel,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  PlusCircle,
  FileText,
  CheckCircle2,
  Shield,
  Eye,
  RefreshCw,
  Activity,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

interface DashboardModuleProps {
  onNavigate: (module: string) => void;
  onQuickAction?: (action: string) => void;
  onStartConsultation?: (appointment: any) => void;
}

const PIE_COLORS = ['#0288D1', '#7CB342', '#E64A19', '#8E24AA', '#F57C00', '#00897B', '#0284C7', '#10B981'];

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  onNavigate,
  onQuickAction = () => {},
  onStartConsultation,
}) => {
  const { t } = useTranslation();
  const {
    patients,
    doctors,
    appointments,
    admissions,
    beds,
    emergencyCases,
    labOrders,
    invoices,
    medicines,
    departments,
    settings,
    refreshDepartments,
  } = useHMS();

  const { currentUser, role, isRoleAllowed, canCreatePatient } = useAuth();
  const isDoctor = role === 'doctor';
  const currencySymbol = settings?.currencySymbol || '$';

  // Server-side authoritative statistics
  const [dbStats, setDbStats] = useState<DashboardStats | null>(null);
  const [weeklyTrend, setWeeklyTrend] = useState<any[]>([]);
  const [monthlyFinancials, setMonthlyFinancials] = useState<MonthlyFinancialItem[]>([]);
  const [deptStats, setDeptStats] = useState<any[]>([]);

  // UI state
  const [trendDays, setTrendDays] = useState<number>(7);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  // Ensure clinical departments are populated for department metric cards
  useEffect(() => {
    if (departments.length === 0) {
      refreshDepartments();
    }
  }, [departments.length, refreshDepartments]);

  // Load all dashboard metrics
  const loadDashboardData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) {
      setIsRefreshing(true);
    }

    try {
      const [statsRes, trendRes, finRes, deptRes] = await Promise.allSettled([
        dashboardApi.getStats(),
        dashboardApi.getWeeklyTrend({ days: trendDays }),
        dashboardApi.getMonthlyFinancials({ months: 6 }),
        dashboardApi.getDepartmentStats(),
      ]);

      if (statsRes.status === 'fulfilled' && statsRes.value) {
        setDbStats(statsRes.value);
      }
      if (trendRes.status === 'fulfilled' && Array.isArray(trendRes.value)) {
        setWeeklyTrend(trendRes.value);
      }
      if (finRes.status === 'fulfilled' && Array.isArray(finRes.value)) {
        setMonthlyFinancials(finRes.value);
      }
      if (deptRes.status === 'fulfilled' && Array.isArray(deptRes.value)) {
        setDeptStats(deptRes.value);
      }
    } catch (err) {
      console.error('Failed to load dashboard metrics:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [trendDays]);

  // Load on mount and when the trend range changes.
  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Reload when patients, appointments, doctors or departments change, but not for
  // the context's initial load of those lists after login (that caused 5x requests).
  useReloadOnDataChange(
    [patients.length, appointments.length, doctors.length, departments.length],
    loadDashboardData,
  );

  // Currency Formatter: handles small amounts, thousands ($4.5k), millions ($1.2M), never $0k
  const formatCurrency = useCallback((val: number, symbol = currencySymbol) => {
    if (val === undefined || val === null || isNaN(val)) return `${symbol}0`;
    const abs = Math.abs(val);
    const sign = val < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}${symbol}${(abs / 1_000_000).toFixed(1)}M`;
    if (abs >= 10_000) return `${sign}${symbol}${Math.round(abs / 1000)}k`;
    if (abs >= 1_000) return `${sign}${symbol}${(abs / 1000).toFixed(1)}k`;
    return `${sign}${symbol}${abs.toLocaleString()}`;
  }, [currencySymbol]);

  // Normalized local/hospital date string
  const todayStr = useMemo(() => {
    if (dbStats?.hospitalDate) return dbStats.hospitalDate;
    return new Date().toISOString().split('T')[0];
  }, [dbStats?.hospitalDate]);

  // Appointments for today
  const todayAppts = useMemo(() => {
    return appointments.filter((a) => a.date === todayStr);
  }, [appointments, todayStr]);

  const displayAppts = useMemo(() => {
    return todayAppts.length > 0 ? todayAppts : appointments.slice(0, 6);
  }, [todayAppts, appointments]);

  // Authoritative KPI Computations
  const totalPatientsCount = dbStats?.totalPatients ?? patients.length;
  const totalDoctorsCount = dbStats?.totalDoctors ?? doctors.length;
  const availableDoctors = dbStats?.availableDoctors ?? doctors.filter((d) => d.isAvailable).length;
  // The stats endpoint does not return a department total; count the loaded departments.
  const departmentsCount = departments.length;

  const todayVisitsCount = dbStats?.todayAppointments ?? todayAppts.length;
  const todayCompletedCount = dbStats?.todayCompleted ?? todayAppts.filter((a) => a.status === 'Completed').length;
  const todayScheduledCount = dbStats?.todayScheduled ?? todayAppts.filter((a) => a.status === 'Scheduled' || a.status === 'Confirmed').length;

  // Bed Occupancy: Ensure fraction and percentage are strictly calculated from the same authoritative source
  const totalBedsCount = useMemo(() => {
    if (dbStats?.totalBeds !== undefined && dbStats.totalBeds > 0) {
      return dbStats.totalBeds;
    }
    return beds.length;
  }, [dbStats?.totalBeds, beds.length]);

  const occupiedBedsCount = useMemo(() => {
    if (dbStats?.totalBeds !== undefined && dbStats.totalBeds > 0 && dbStats.occupiedBeds !== undefined) {
      return dbStats.occupiedBeds;
    }
    return beds.filter((b) => b.status === 'Occupied').length;
  }, [dbStats?.totalBeds, dbStats?.occupiedBeds, beds]);

  const bedOccupancyRate = useMemo(() => {
    if (totalBedsCount === 0) return 0;
    return Math.round((occupiedBedsCount / totalBedsCount) * 100);
  }, [totalBedsCount, occupiedBedsCount]);

  // Emergency & Clinical Counts
  const criticalER = dbStats?.criticalER ?? emergencyCases.filter((c) => c.triagePriority === 'Critical' || c.triagePriority === 'High').length;
  const totalActiveER = dbStats?.totalActiveER ?? emergencyCases.length;

  const pendingLabs = dbStats?.pendingLabs ?? labOrders.filter((l) => l.status === 'Ordered' || l.status === 'Sample Collected').length;
  const totalLabOrders = dbStats?.totalLabOrders ?? labOrders.length;

  const lowStockCount = dbStats?.lowStockMedicines ?? medicines.filter((m) => m.stockQuantity <= m.minStockLevel).length;
  const totalMedicinesCount = dbStats?.totalMedicines ?? medicines.length;

  // "In Wards": the server's activeAdmissions counts every in-ward status
  // (Admitted, Bed_Assigned, Under_Treatment, Under_Observation, Ready_for_Discharge).
  // Fall back to the locally loaded admissions only when stats are unavailable.
  const admittedIPDCount = dbStats?.activeAdmissions ?? admissions.filter((a) => a.status === 'Admitted').length;

  // Financial Counts
  const pendingInvoices = useMemo(() => {
    return invoices.filter((inv) => inv.paymentStatus === 'Pending' || inv.paymentStatus === 'Partial');
  }, [invoices]);

  const totalRevenue = dbStats?.totalRevenue ?? invoices.reduce((acc, curr) => acc + (curr.paidAmount || 0), 0);
  const totalOutstanding = dbStats?.totalOutstanding ?? pendingInvoices.reduce((acc, curr) => acc + (curr.balanceAmount || 0), 0);
  const pendingInvoicesCount = dbStats?.pendingInvoicesCount ?? pendingInvoices.length;

  // Chart Data 1: Traffic & Velocity Trend
  const trafficTrendData = useMemo(() => {
    if (weeklyTrend.length > 0) return weeklyTrend;
    // Honest empty baseline for 7 days
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Today'];
    return days.map((day) => ({
      day,
      registrations: 0,
      appointments: 0,
      emergency: 0,
    }));
  }, [weeklyTrend]);

  // Chart Data 2: Monthly Financials
  const financialChartData = useMemo(() => {
    if (monthlyFinancials.length > 0) return monthlyFinancials;
    return [
      { month: 'Current', invoiced: totalRevenue + totalOutstanding, collections: totalRevenue },
    ];
  }, [monthlyFinancials, totalRevenue, totalOutstanding]);

  // Chart Data 3: Department Patient Share
  const departmentPieData = useMemo(() => {
    if (deptStats.length > 0) return deptStats;
    if (departments.length > 0) {
      return departments.slice(0, 6).map((dep) => ({
        name: dep.name.replace(/ Department| Clinic/gi, ''),
        value: dep.activePatientsCount || 1,
      }));
    }
    return [{ name: 'General', value: 1 }];
  }, [deptStats, departments]);

  // Chart Data 4: Ward Bed Occupancy Breakdown (Dynamically computed from beds list)
  const wardBedData = useMemo(() => {
    if (!beds || beds.length === 0) {
      return [
        { ward: 'ICU', total: 0, occupied: 0 },
        { ward: 'General', total: 0, occupied: 0 },
        { ward: 'Private', total: 0, occupied: 0 },
      ];
    }
    const grouped: Record<string, { total: number; occupied: number }> = {};
    beds.forEach((b) => {
      const ward = b.wardType || 'General Ward';
      if (!grouped[ward]) grouped[ward] = { total: 0, occupied: 0 };
      grouped[ward].total += 1;
      if (b.status === 'Occupied') grouped[ward].occupied += 1;
    });
    return Object.entries(grouped).map(([ward, counts]) => ({
      ward: ward.replace(/ Ward| Room/gi, ''),
      total: counts.total,
      occupied: counts.occupied,
    }));
  }, [beds]);

  return (
    <div className="space-y-6">
      {/* Top Welcome & Quick Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              {t('Hospital Operations Control Center')}
            </h1>
            <button
              onClick={() => loadDashboardData(true)}
              disabled={isRefreshing}
              title={t('Refresh Data')}
              className={`p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ${
                isRefreshing ? 'animate-spin text-sky-600' : ''
              }`}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Real-time clinical census, OPD appointments, ICU beds, emergency triage, and billing.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDoctor ? (
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs border border-slate-200 dark:border-slate-700">
              <Shield className="w-4 h-4 text-sky-600" />
              <span>{t('Clinical Dashboard • View Only')}</span>
            </div>
          ) : (
            <>
              {canCreatePatient() && (
                <button
                  onClick={() => onQuickAction('register_patient')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs shadow-xs transition-colors"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{t('New Patient')}</span>
                </button>
              )}
              {isRoleAllowed('appointments') && (
                <button
                  onClick={() => onQuickAction('book_appointment')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-medium text-xs shadow-xs transition-colors"
                >
                  <Calendar className="w-4 h-4" />
                  <span>{t('Book Visit')}</span>
                </button>
              )}
              {isRoleAllowed('billing') && (
                <button
                  onClick={() => onQuickAction('create_invoice')}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium text-xs border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  <FileText className="w-4 h-4 text-sky-600" />
                  <span>{t('New Invoice')}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* KPI Cards Grid (10 Authoritative Metrics) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* 1. Total Patients */}
        <div
          onClick={() => isRoleAllowed('patients') && onNavigate('patients')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('patients') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Total Patients')}</span>
            <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 group-hover:scale-105 transition-transform">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {totalPatientsCount}
            </span>
            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
              {t('Registered')}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">{t('Active electronic health records')}</p>
        </div>

        {/* 2. Today's Appointments */}
        <div
          onClick={() => isRoleAllowed('appointments') && onNavigate('appointments')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('appointments') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t("Today's Visits")}</span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {todayVisitsCount}
            </span>
            <span className="text-[11px] font-medium text-slate-500">
              {todayScheduledCount > 0 ? `${todayScheduledCount} ${t('Scheduled')}` : t('Total')}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {todayCompletedCount} {t('consultations completed')}
          </p>
        </div>

        {/* 3. Available Doctors */}
        <div
          onClick={() => isRoleAllowed('doctors') && onNavigate('doctors')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('doctors') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('On-Duty Doctors')}</span>
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform">
              <Stethoscope className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {availableDoctors}{' '}
              <span className="text-sm font-normal text-slate-400">/ {totalDoctorsCount}</span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-600">{t('Available')}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {departmentsCount > 0
              ? `${t('Across')} ${departmentsCount} ${t('departments')}`
              : t('Clinical medical staff')}
          </p>
        </div>

        {/* 4. Bed Occupancy */}
        <div
          onClick={() => isRoleAllowed('beds') && onNavigate('beds')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('beds') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Bed Occupancy')}</span>
            <div className="p-2 rounded-lg bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
              <Hotel className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {bedOccupancyRate}%
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              {occupiedBedsCount} / {totalBedsCount}
            </span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-700 h-1.5 rounded-full mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                bedOccupancyRate > 85 ? 'bg-rose-500' : 'bg-purple-600'
              }`}
              style={{ width: `${Math.min(100, bedOccupancyRate)}%` }}
            />
          </div>
        </div>

        {/* 5. Emergency Triage */}
        <div
          onClick={() => isRoleAllowed('emergency') && onNavigate('emergency')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${isRoleAllowed('emergency') ? 'cursor-pointer' : 'cursor-default opacity-90'} hover:border-red-300 dark:hover:border-red-800 transition-all group`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Emergency ER')}</span>
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform">
              <Siren className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {criticalER}
            </span>
            <span className="text-[11px] font-semibold text-rose-600 bg-rose-50 dark:bg-rose-950 px-1.5 py-0.5 rounded">
              {t('High Triage')}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {totalActiveER} {t('total active ER cases')}
          </p>
        </div>

        {/* 6. Pending Lab Tests */}
        <div
          onClick={() => isRoleAllowed('lab') && onNavigate('lab')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${isRoleAllowed('lab') ? 'cursor-pointer' : 'cursor-default opacity-90'} hover:border-sky-300 dark:hover:border-sky-700 transition-all group`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Pending Lab Tests')}</span>
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
              <FlaskConical className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {pendingLabs}
            </span>
            <span className="text-[11px] font-medium text-amber-600">{t('Processing')}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {totalLabOrders} {t('total orders registered')}
          </p>
        </div>

        {/* 7. Pharmacy Low Stock */}
        <div
          onClick={() => isRoleAllowed('pharmacy') && onNavigate('pharmacy')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${isRoleAllowed('pharmacy') ? 'cursor-pointer' : 'cursor-default opacity-90'} hover:border-sky-300 dark:hover:border-sky-700 transition-all group`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Low Stock Medicines')}</span>
            <div className="p-2 rounded-lg bg-orange-50 dark:bg-orange-950/60 text-orange-600 dark:text-orange-400 group-hover:scale-105 transition-transform">
              <Pill className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {lowStockCount}
            </span>
            <span className={`text-[11px] font-semibold ${lowStockCount > 0 ? 'text-orange-600' : 'text-emerald-600'}`}>
              {lowStockCount > 0 ? t('Reorder Alert') : t('Optimal')}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {totalMedicinesCount} {t('catalogue master items')}
          </p>
        </div>

        {/* 8. Inpatient Admissions */}
        <div
          onClick={() => isRoleAllowed('ipd') && onNavigate('ipd')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs ${isRoleAllowed('ipd') ? 'cursor-pointer' : 'cursor-default opacity-90'} hover:border-sky-300 dark:hover:border-sky-700 transition-all group`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Admitted IPD')}</span>
            <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 group-hover:scale-105 transition-transform">
              <BedSingle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {admittedIPDCount}
            </span>
            <span className="text-[11px] font-medium text-teal-600">{t('In Wards')}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">{t('Rounds & continuous nursing care')}</p>
        </div>

        {/* 9. Month Revenue */}
        <div
          onClick={() => isRoleAllowed('billing') && onNavigate('billing')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('billing') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Recorded Revenue')}</span>
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {formatCurrency(totalRevenue)}
            </span>
            <span className="text-[11px] font-semibold text-emerald-600">
              {t('Collected')}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">{t('Paid consultations, IPD & labs')}</p>
        </div>

        {/* 10. Outstanding Receivables */}
        <div
          onClick={() => isRoleAllowed('billing') && onNavigate('billing')}
          className={`bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-all group ${
            isRoleAllowed('billing') ? 'cursor-pointer hover:border-sky-300 dark:hover:border-sky-700' : 'cursor-default opacity-90'
          }`}
        >
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>{t('Pending Balance')}</span>
            <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              {formatCurrency(totalOutstanding)}
            </span>
            <span className="text-[11px] font-medium text-rose-600">{t('Receivable')}</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {pendingInvoicesCount} {t('invoices with balance')}
          </p>
        </div>
      </div>

      {/* Charts Section: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Chart 1: Appointments & Registrations Trend */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Patient Traffic & Appointments Velocity')}
              </h3>
              <p className="text-xs text-slate-400">
                {t('Daily appointment visits vs new registrations')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {/* Range Toggle */}
              <div className="flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setTrendDays(7)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    trendDays === 7
                      ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setTrendDays(30)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    trendDays === 30
                      ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  30D
                </button>
              </div>

              {isRoleAllowed('appointments') && (
                <button
                  onClick={() => onNavigate('appointments')}
                  className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium"
                >
                  {t('View Schedule')} &rarr;
                </button>
              )}
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" debounce={150}>
              <AreaChart data={trafficTrendData}>
                <defs>
                  <linearGradient id="colorAppts" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0288D1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0288D1" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="colorRegs" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#7CB342" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#7CB342" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1E293B',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  labelFormatter={(label, payload) => {
                    const item = payload?.[0]?.payload;
                    return item?.fullDate ? `${label} (${item.fullDate})` : label;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="appointments"
                  name={t('Appointments')}
                  stroke="#0288D1"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorAppts)"
                />
                <Area
                  type="monotone"
                  dataKey="registrations"
                  name={t('Registrations')}
                  stroke="#7CB342"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRegs)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Revenue vs Collections */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Financial Revenue & Payment Collections')}
              </h3>
              <p className="text-xs text-slate-400">
                {t('Total invoiced billing vs actual collection')} ({currencySymbol})
              </p>
            </div>
            {isRoleAllowed('billing') && (
              <button
                onClick={() => onNavigate('billing')}
                className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium"
              >
                {t('Finance Hub')} &rarr;
              </button>
            )}
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%" debounce={150}>
              <BarChart data={financialChartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(val) => formatCurrency(val, currencySymbol)} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1E293B',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                  formatter={(val: any) => [`${currencySymbol}${Number(val).toLocaleString()}`, '']}
                />
                <Bar dataKey="invoiced" name={t('Billed Amount')} fill="#0288D1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="collections" name={t('Collected')} fill="#7CB342" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Department Distribution, Ward Occupancy, Emergency Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pie: Department Distribution */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="mb-2">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              {t('Clinical Patient Volume')}
            </h3>
            <p className="text-xs text-slate-400">{t('Patients distribution across specialties')}</p>
          </div>

          <div className="h-56 w-full flex items-center gap-4">
            <div className="w-5/12 h-full flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%" debounce={150}>
                <PieChart>
                  <Pie
                    data={departmentPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={36}
                    outerRadius={56}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {departmentPieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="w-7/12 h-full overflow-y-auto pr-1">
              <div className="space-y-1.5 py-1">
                {departmentPieData.map((entry, index) => (
                  <div
                    key={`dept-item-${index}`}
                    className="flex items-center justify-between text-xs gap-2 py-0.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }}
                      />
                      <span
                        className="text-slate-700 dark:text-slate-300 truncate font-medium text-[11px]"
                        title={entry.name}
                      >
                        {entry.name}
                      </span>
                    </div>
                    {entry.value !== undefined && (
                      <span className="text-slate-400 dark:text-slate-500 font-semibold text-[11px] shrink-0">
                        {entry.value}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bar: Ward Bed Occupancy Breakdown */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Ward Bed Allocation')}
              </h3>
              <p className="text-xs text-slate-400">{t('Occupied vs capacity')}</p>
            </div>
            {isRoleAllowed('beds') && (
              <button
                onClick={() => onNavigate('beds')}
                className="text-xs text-sky-600 dark:text-sky-400 hover:underline"
              >
                {t('Bed Map')} &rarr;
              </button>
            )}
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%" debounce={150}>
              <BarChart data={wardBedData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis type="number" tick={{ fontSize: 10 }} allowDecimals={false} />
                <YAxis dataKey="ward" type="category" tick={{ fontSize: 10 }} width={75} />
                <Tooltip />
                <Bar dataKey="occupied" name={t('Occupied Beds')} fill="#E64A19" radius={[0, 4, 4, 0]} />
                <Bar dataKey="total" name={t('Total Capacity')} fill="#CBD5E1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Emergency Triage Queue Widget */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Siren className="w-4 h-4 text-rose-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  {t('Emergency Trauma Queue')}
                </h3>
              </div>
              {isRoleAllowed('emergency') && (
                <button
                  onClick={() => onNavigate('emergency')}
                  className="text-xs text-rose-600 hover:underline font-semibold"
                >
                  {t('ER Console')} &rarr;
                </button>
              )}
            </div>

            <div className="space-y-2">
              {emergencyCases.slice(0, 3).map((er) => (
                <div
                  key={er.id}
                  className="p-2.5 rounded-lg border border-slate-100 dark:border-slate-700/60 bg-slate-50 dark:bg-slate-800/60 flex items-start justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span>{er.patientName}</span>
                      <span className="text-[10px] text-slate-400">{er.age}y</span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate max-w-[200px] mt-0.5">
                      {er.chiefComplaint}
                    </p>
                    <div className="text-[10px] text-slate-400 mt-1">
                      BP: <span className="font-semibold text-slate-700 dark:text-slate-300">{er.vitals?.bp || 'N/A'}</span> | SpO2:{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{er.vitals?.spo2 ? `${er.vitals.spo2}%` : 'N/A'}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      er.triagePriority === 'Critical'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        : er.triagePriority === 'High'
                        ? 'bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {tPriority(er.triagePriority)}
                  </span>
                </div>
              ))}

              {emergencyCases.length === 0 && (
                <div className="text-center py-6 text-slate-400 text-xs">
                  {t('No active emergency trauma cases.')}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between text-[11px] text-slate-500">
            <span>{t('Trauma Bay Resuscitation: Active')}</span>
            <span className="font-semibold text-rose-600">{criticalER} {t('High Priority')}</span>
          </div>
        </div>
      </div>

      {/* Row 4: Today's Appointments Table & Pharmacy Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Appointments List (2 Columns) */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t("Today's Outpatient Appointments")} ({todayVisitsCount})
              </h3>
              <p className="text-xs text-slate-400">{t('Live consultation queue and token tracker')}</p>
            </div>
            {isRoleAllowed('appointments') && (
              <button
                onClick={() => onNavigate('appointments')}
                className="text-xs text-sky-600 dark:text-sky-400 hover:underline font-medium"
              >
                {t('Full Calendar')} &rarr;
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px]">
                  <th className="pb-2 font-medium">{t('Token')}</th>
                  <th className="pb-2 font-medium">{t('Patient')}</th>
                  <th className="pb-2 font-medium">{t('Doctor / Dept')}</th>
                  <th className="pb-2 font-medium">{t('Time')}</th>
                  <th className="pb-2 font-medium">{t('Reason')}</th>
                  <th className="pb-2 font-medium text-right">{t('Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {displayAppts.slice(0, 6).map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 font-bold font-mono text-sky-600 dark:text-sky-400">
                      #{appt.tokenNumber || '—'}
                    </td>
                    <td className="py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                      {appt.patientName}
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-400">
                      <div>{appt.doctorName}</div>
                      <div className="text-[10px] text-slate-400">{appt.department}</div>
                    </td>
                    <td className="py-2.5 text-slate-500 font-mono text-[11px]">{appt.time}</td>
                    <td className="py-2.5 text-slate-500 truncate max-w-[150px]">{appt.reason}</td>
                    <td className="py-2.5 text-right">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                          appt.status === 'In Consultation' || (appt.status as string) === 'In_Consultation'
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                            : appt.status === 'Checked-in' || (appt.status as string) === 'Checked_in'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                            : appt.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300'
                        }`}
                      >
                        {tStatus(appt.status)}
                      </span>
                    </td>
                  </tr>
                ))}

                {displayAppts.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-400 text-xs">
                      {t('No appointments recorded for this period.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock Medicine & Inventory Alerts (1 Column) */}
        <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Pill className="w-4 h-4 text-orange-600" />
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Pharmacy Reorder Alerts')}
              </h3>
            </div>
            {isRoleAllowed('pharmacy') && (
              <button
                onClick={() => onNavigate('pharmacy')}
                className="text-xs text-orange-600 hover:underline font-medium"
              >
                {t('Pharmacy')} &rarr;
              </button>
            )}
          </div>

          <div className="space-y-3">
            {medicines
              .filter((m) => m.stockQuantity <= m.minStockLevel)
              .slice(0, 4)
              .map((med) => (
                <div
                  key={med.id}
                  className="p-2.5 rounded-lg border border-orange-200 dark:border-orange-950/60 bg-orange-50/50 dark:bg-orange-950/20 flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{med.name}</p>
                    <p className="text-[10px] text-slate-500">
                      {med.category} • {t('Batch')}: {med.batchNumber}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-rose-600">
                      {med.stockQuantity} {med.unit} {t('left')}
                    </span>
                    <p className="text-[9px] text-slate-400">{t('Min')}: {med.minStockLevel}</p>
                  </div>
                </div>
              ))}

            {medicines.filter((m) => m.stockQuantity <= m.minStockLevel).length === 0 && (
              <div className="text-center py-8 text-slate-400 text-xs">
                {t('All medications are currently well-stocked.')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
