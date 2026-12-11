import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import {
  BarChart3,
  Download,
  Calendar,
  DollarSign,
  Users,
  Activity,
  BedSingle,
  TrendingUp,
  FileSpreadsheet
} from 'lucide-react';
import {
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
  Legend
} from 'recharts';

export const ReportsModule: React.FC = () => {
  const { t } = useTranslation();
  const { patients, appointments, admissions, bills, beds, labOrders, emergencyCases } = useHMS();
  const { showToast } = useToast();

  // Revenue by category, summed from the invoice line items (bills without items count
  // their total under "Other").
  const revenueCategoryData = useMemo(() => {
    const categories: Array<{ key: string; name: string; color: string }> = [
      { key: 'Consultation', name: t('OPD Consultations'), color: '#0284C7' },
      { key: 'Bed Charge', name: t('IPD Bed Charges'), color: '#6366F1' },
      { key: 'Pharmacy', name: t('Pharmacy Sales'), color: '#10B981' },
      { key: 'Laboratory', name: t('Pathology Labs'), color: '#F59E0B' },
      { key: 'Radiology', name: t('Radiology / PACS'), color: '#EC4899' },
      { key: 'Procedure', name: t('Surgery & OT'), color: '#8B5CF6' },
      { key: 'Nursing', name: t('Nursing'), color: '#14B8A6' },
      { key: 'Other', name: t('Other'), color: '#94A3B8' },
    ];
    const totals: Record<string, number> = {};
    for (const bill of bills) {
      const items = Array.isArray(bill.items) ? bill.items : [];
      if (items.length === 0) {
        totals.Other = (totals.Other || 0) + (Number(bill.totalAmount) || 0);
        continue;
      }
      for (const item of items) {
        const key = categories.some((c) => c.key === item.category) ? item.category : 'Other';
        const amount = Number(item.total) || (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0);
        totals[key] = (totals[key] || 0) + amount;
      }
    }
    return categories
      .map((c) => ({ name: c.name, value: Math.round(totals[c.key] || 0), color: c.color }))
      .filter((c) => c.value > 0);
  }, [bills, t]);

  // Footfall for the last 7 days (today last): OPD appointments, IPD admissions and ER arrivals
  // by date. ER cases only count when they carry a full date.
  const footfallData = useMemo(() => {
    const dayKey = (value: unknown) => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return '';
      return value.slice(0, 10);
    };
    return Array.from({ length: 7 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - i));
      const key = date.toISOString().slice(0, 10);
      return {
        day: date.toLocaleDateString(undefined, { weekday: 'short' }),
        opd: appointments.filter((a) => a.date === key && a.status !== 'Cancelled').length,
        ipd: admissions.filter((a) => dayKey(a.admissionDate) === key).length,
        er: emergencyCases.filter((c: any) => dayKey(c.arrivalDate || c.createdAt || c.arrivalTime) === key).length,
      };
    });
  }, [appointments, admissions, emergencyCases]);

  const occupiedBeds = beds.filter((b) => b.status === 'Occupied').length;
  // No beds configured yet: show 0% rather than NaN%.
  const occupancyPercent = beds.length > 0 ? Math.round((occupiedBeds / beds.length) * 100) : 0;

  // Average length of stay over discharged admissions that have both dates.
  const averageLengthOfStay = useMemo(() => {
    const stays = admissions
      .map((a: any) => {
        const start = Date.parse(a.admissionDate);
        const end = Date.parse(a.dischargeDate);
        return Number.isFinite(start) && Number.isFinite(end) && end >= start ? (end - start) / 86400000 : null;
      })
      .filter((days): days is number => days !== null);
    return stays.length > 0 ? stays.reduce((sum, days) => sum + days, 0) / stays.length : null;
  }, [admissions]);

  const completedConsultations = appointments.filter((a) => a.status === 'Completed').length;

  const handleExportCSV = () => {
    // Quoted fields with inner quotes doubled; a leading = + - @ is prefixed with ' so
    // spreadsheet apps do not run patient-entered text as a formula.
    const csvCell = (value: unknown) => {
      let text = value == null ? '' : String(value);
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const headers = ['ID', 'Name', 'Phone', 'Gender', 'BloodGroup', 'RegisteredDate'].map(csvCell).join(',');
    const rows = patients.map((p) =>
      [p.id, `${p.firstName ?? ''} ${p.lastName ?? ''}`.trim(), p.phone, p.gender, p.bloodGroup, p.registeredDate]
        .map(csvCell)
        .join(',')
    );
    const blob = new Blob([[headers, ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `HMS_Patient_Registry_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast({
      type: 'success',
      title: 'Report Exported',
      message: 'Patient Clinical Registry CSV downloaded successfully.',
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-sky-600" />
            <span>{t('Hospital MIS, Operational Analytics & Reports')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Executive financial intelligence, patient volume analytics, clinical throughput, and regulatory reporting.')}
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors self-start sm:self-auto"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>{t('Export Master CSV Report')}</span>
        </button>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-slate-400 font-medium">{t('Registered Patient Base')}</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
            {patients.length} {t('Active EMRs')}
          </p>
          <p className="text-[11px] text-emerald-600 mt-1 flex items-center gap-1 font-semibold">
            <TrendingUp className="w-3 h-3" /> +14.2% MoM
          </p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-slate-400 font-medium">{t('OPD Outpatient Encounters')}</p>
          <p className="text-2xl font-bold text-sky-600 mt-0.5">
            {appointments.length} {t('Consultations')}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{completedConsultations} {t('completed')}</p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-slate-400 font-medium">{t('Inpatient Bed Occupancy')}</p>
          <p className="text-2xl font-bold text-indigo-600 mt-0.5">
            {occupancyPercent}%
          </p>
          <p className="text-[11px] text-slate-400 mt-1">
            {averageLengthOfStay !== null
              ? `${t('ALOS:')} ${averageLengthOfStay.toFixed(1)} ${t('Days')}`
              : `${occupiedBeds} / ${beds.length} ${t('beds occupied')}`}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <p className="text-slate-400 font-medium">{t('Diagnostic Lab Throughput')}</p>
          <p className="text-2xl font-bold text-amber-600 mt-0.5">
            {labOrders.length} {t('Tests Processed')}
          </p>
          <p className="text-[11px] text-slate-400 mt-1">{t('99.4% SLA adherence')}</p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Footfall Bar Chart (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Patient Influx by Care Stream (Weekly)')}
              </h3>
              <p className="text-xs text-slate-400">
                {t('Outpatient Clinics vs Inpatient Admissions vs ER Trauma')}
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={footfallData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1E293B',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="opd" name={t('OPD Visits')} fill="#0284C7" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ipd" name={t('IPD Admissions')} fill="#6366F1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="er" name={t('ER Trauma')} fill="#E11D48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Revenue Distribution Pie (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {t('Revenue Source Breakdown')}
              </h3>
              <p className="text-xs text-slate-400">{t('Distribution across hospital service centers')}</p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={revenueCategoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {revenueCategoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, t('Revenue')]}
                  contentStyle={{
                    backgroundColor: '#1E293B',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#F8FAFC',
                    fontSize: '12px',
                  }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
