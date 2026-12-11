import React, { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { LabOrder, LabTestStatus } from '../../types/hms';
import { EmptyState } from '../common/EmptyState';
import { useEnsureSelection } from '../../hooks/useEnsureSelection';
import {
  laboratoryApi,
  LaboratoryDashboardMetrics,
  LabTestItem,
} from '../../services/laboratoryApi';
import {
  FlaskConical,
  Search,
  Plus,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  User,
  Stethoscope,
  X,
  FileText,
  Activity,
  CheckCircle,
  RefreshCw,
} from 'lucide-react';

interface LabModuleProps {
  onPrintDocument: (type: any, data: any, title: string) => void;
}

export const LabModule: React.FC<LabModuleProps> = ({ onPrintDocument }) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const { labOrders, patients, doctors } = useHMS();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [activeOrder, setActiveOrder] = useState<LabOrder | null>(null);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [liveOrders, setLiveOrders] = useState<LabOrder[] | null>(null);
  const [metrics, setMetrics] = useState<LaboratoryDashboardMetrics | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Map API order to HMS LabOrder model
  const mapApiOrderToLabOrder = (o: any): LabOrder => ({
    id: o.customId || o.id,
    patientId: o.patientId || o.patient?.id || '',
    patientName: o.patient ? `${o.patient.firstName || ''} ${o.patient.lastName || ''}`.trim() : (o.patientName || 'Patient'),
    doctorId: o.doctorId || o.doctor?.id || '',
    doctorName: o.doctor ? (o.doctor.name || `${o.doctor.firstName || ''} ${o.doctor.lastName || ''}`.trim()) : (o.doctorName || 'Physician'),
    testCategory: (o.items?.[0]?.labTest?.category || o.testCategory || 'Hematology') as any,
    testName: o.items?.[0]?.testName || o.testName || 'Laboratory Panel',
    orderDate: o.orderDate ? new Date(o.orderDate).toISOString().split('T')[0] : (o.createdAt ? new Date(o.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]),
    status: o.status,
    sampleCollectedAt: o.samples?.[0]?.collectedAt || o.sampleCollectedAt,
    results: o.results?.[0]?.items?.map((it: any) => ({
      parameter: it.parameterName || it.parameter,
      value: String(it.value),
      unit: it.unit || '',
      referenceRange: it.referenceRange || '',
      isAbnormal: !!it.isAbnormal,
    })) || o.results || [],
    notes: o.clinicalNotes || o.notes,
    priority: o.priority || 'Normal',
  });

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [ordersRes, metricsRes] = await Promise.allSettled([
        laboratoryApi.getOrders({ limit: 100 }),
        laboratoryApi.getDashboardMetrics(),
      ]);

      if (ordersRes.status === 'fulfilled' && ordersRes.value && Array.isArray(ordersRes.value.data)) {
        setLiveOrders(ordersRes.value.data.map(mapApiOrderToLabOrder));
      }
      if (metricsRes.status === 'fulfilled') {
        setMetrics(metricsRes.value);
      }
    } catch {
      // Graceful fallback to context
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // New order state
  const [newOrder, setNewOrder] = useState({
    patientId: patients[0]?.id || '',
    doctorId: doctors[0]?.id || '',
    testId: '',
    testName: 'Complete Blood Count (CBC)',
    testCategory: 'Hematology',
    priority: 'Normal' as const,
  });
  // Patients and doctors load after the first render; keep the order pointing at real ones.
  useEnsureSelection(newOrder.patientId, (patientId) => setNewOrder((prev) => ({ ...prev, patientId })), patients, (p) => p.id);
  useEnsureSelection(newOrder.doctorId, (doctorId) => setNewOrder((prev) => ({ ...prev, doctorId })), doctors, (d) => d.id);

  // The hospital's test catalogue, so an order names a real test. If it cannot be loaded the
  // form falls back to the built-in list of test names (sent as testName).
  const [catalogTests, setCatalogTests] = useState<LabTestItem[]>([]);
  useEffect(() => {
    let active = true;
    laboratoryApi
      .getTests({ limit: 200 } as any)
      .then((res) => {
        if (!active) return;
        const tests = (res?.data || []).filter((test) => test.isActive !== false && !test.isArchived);
        setCatalogTests(tests);
        if (tests[0]) {
          setNewOrder((prev) =>
            prev.testId ? prev : { ...prev, testId: tests[0].id, testName: tests[0].name, testCategory: tests[0].category || prev.testCategory }
          );
        }
      })
      .catch((err: any) => console.warn('[LabModule] Could not load the test catalogue:', err?.message || err));
    return () => {
      active = false;
    };
  }, []);

  // Order ids whose status change is in flight, so a double click cannot advance an order twice.
  const [progressingIds, setProgressingIds] = useState<Set<string>>(() => new Set());

  const ordersToFilter = liveOrders !== null ? liveOrders : [];

  const filteredOrders = ordersToFilter.filter((order) => {
    const matchesSearch =
      search === '' ||
      [order.patientName, order.testName, order.testCategory, order.id].some((field) =>
        String(field ?? '').toLowerCase().includes(search.toLowerCase())
      );

    const matchesStatus = selectedStatus === 'all' || order.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  const handleStatusProgress = async (orderId: string, currentStatus: LabTestStatus) => {
    if (progressingIds.has(orderId)) return;
    let nextStatus: LabTestStatus = 'Sample Collected';
    if (currentStatus === 'Ordered') nextStatus = 'Sample Collected';
    else if (currentStatus === 'Sample Collected') nextStatus = 'In Analysis';
    else if (currentStatus === 'In Analysis') nextStatus = 'Completed';
    else if (currentStatus === 'Completed') nextStatus = 'Verified';

    setProgressingIds((prev) => new Set(prev).add(orderId));
    try {
      if (currentStatus === 'Ordered') {
        await laboratoryApi.collectSample(orderId, {
          sampleType: 'Blood Specimen',
          collectorName: currentUser?.name || 'Phlebotomist',
        });
      }
      await laboratoryApi.updateOrderStatus(orderId, nextStatus);

      setLiveOrders((prev) =>
        prev ? prev.map((o) => (o.id === orderId ? { ...o, status: nextStatus } : o)) : prev,
      );

      showToast({
        type: 'info',
        title: 'Lab Order Progressed',
        message: `Order #${orderId} moved to stage: ${nextStatus}.`,
      });

      await loadData();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        message: err?.message || 'Failed to update order status on the server.',
      });
    } finally {
      setProgressingIds((prev) => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === newOrder.patientId);
    const doc = doctors.find((d) => d.id === newOrder.doctorId);
    if (!pat || !doc) {
      showToast({ type: 'error', title: 'Selection Required', message: 'Select the patient and the requesting doctor.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const createdApiOrder = await laboratoryApi.createOrder({
        patientId: pat.id,
        doctorId: doc.id,
        priority: newOrder.priority,
        // The test itself, so the order is not recorded as a generic 'General Diagnostic Profile'.
        testId: newOrder.testId || undefined,
        testIds: newOrder.testId ? [newOrder.testId] : undefined,
        testName: newOrder.testName,
        testCategory: newOrder.testCategory,
        clinicalNotes: `Requested ${newOrder.testName} (${newOrder.testCategory})`,
      });

      showToast({
        type: 'success',
        title: 'Lab Order Requisition Placed',
        message: `Specimen tube barcode requisition #${createdApiOrder?.customId || createdApiOrder?.id || 'new'} issued.`,
      });

      setIsNewOrderModalOpen(false);
      await loadData();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Order Placement Failed',
        message: err?.message || 'Failed to create laboratory requisition on server.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FlaskConical className="w-6 h-6 text-sky-600" />
            <span>{isPatient ? t('My Laboratory Tests & Pathology Reports') : t('Pathology & Clinical Laboratory Management')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isPatient
              ? t('Observed specimen values, blood work panels, reference intervals, and certified pathology reports.')
              : t('Specimen phlebotomy tracking, hematology analyzer results, reference ranges, and verified pathology reports.')}
          </p>
        </div>

        {!isPatient && (
          <button
            onClick={() => setIsNewOrderModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Order Laboratory Test')}</span>
          </button>
        )}
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">{t('Total Requisitions')}</span>
            <FlaskConical className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {metrics?.totalOrders ?? ordersToFilter.length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{t('PostgreSQL Recorded')}</p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">{t('Pending Specimen')}</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-amber-600 dark:text-amber-400">
            {metrics?.pendingSamples ?? ordersToFilter.filter((o) => o.status === 'Ordered').length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{t('Awaiting phlebotomy')}</p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">{t('In Analysis')}</span>
            <Activity className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-xl font-bold text-purple-600 dark:text-purple-400">
            {metrics?.inAnalysis ?? ordersToFilter.filter((o) => o.status === 'In Analysis' || o.status === 'Sample Collected').length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{t('On analyzer bench')}</p>
        </div>

        <div className="bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-xs font-medium">{t('Verified & Ready')}</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {metrics?.verifiedOrders ?? ordersToFilter.filter((o) => o.status === 'Verified' || o.status === 'Completed').length}
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{t('Validated reports')}</p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search test name, patient, category, requisition ID...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden font-medium"
          >
            <option value="all">{t('All Pathology Requisitions')}</option>
            <option value="Ordered">{t('Ordered (Sample Pending)')}</option>
            <option value="Sample Collected">{t('Sample Collected')}</option>
            <option value="In Analysis">{t('In Analysis')}</option>
            <option value="Completed">{t('Completed')}</option>
            <option value="Verified">{t('Verified by Pathologist')}</option>
          </select>
        </div>
      </div>

      {/* Lab Orders List Cards */}
      <div className="space-y-4">
        {isLoading && (
          <div className="flex items-center justify-center p-6 text-xs text-slate-500 gap-2 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800">
            <RefreshCw className="w-4 h-4 animate-spin text-sky-600" />
            <span>{t('Loading laboratory orders from database...')}</span>
          </div>
        )}
        {!isLoading && filteredOrders.length === 0 && (
          <EmptyState
            icon={FlaskConical}
            title={search || selectedStatus !== 'all' ? t('No matching laboratory orders') : t('No laboratory orders')}
            description={
              search || selectedStatus !== 'all'
                ? t('Try adjusting your search criteria or status filter.')
                : t('No diagnostic pathology orders in this hospital database. Requisition a new test to get started.')
            }
            actionLabel={
              search || selectedStatus !== 'all'
                ? t('Reset Filters')
                : !isPatient
                ? t('Requisition Lab Test')
                : undefined
            }
            onAction={
              search || selectedStatus !== 'all'
                ? () => {
                    setSearch('');
                    setSelectedStatus('all');
                  }
                : !isPatient
                ? () => setIsNewOrderModalOpen(true)
                : undefined
            }
            actionIcon={search || selectedStatus !== 'all' ? undefined : Plus}
          />
        )}
        {!isLoading && filteredOrders.map((order) => {
          const isVerified = order.status === 'Verified';
          const isCritical = order.priority === 'Urgent';

          return (
            <div
              key={order.id}
              className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-sky-300 dark:hover:border-sky-700 transition-all text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs font-bold px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                    {order.id}
                  </span>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                      {order.testName}
                    </h3>
                    <p className="text-slate-500 text-[11px]">
                      {t('Patient')}: <span className="font-semibold text-slate-700 dark:text-slate-300">{order.patientName}</span> ({order.patientId}) &bull; {t('Doctor')}: {order.doctorName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      isVerified
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : order.status === 'In Analysis'
                        ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                        : order.status === 'Sample Collected'
                        ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {tStatus(order.status)}
                  </span>

                  {!isPatient && !isVerified && (
                    <button
                      onClick={() => handleStatusProgress(order.id, order.status)}
                      disabled={progressingIds.has(order.id)}
                      className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-xs shadow-xs"
                    >
                      {order.status === 'Ordered'
                        ? t('Collect Specimen')
                        : order.status === 'Sample Collected'
                        ? t('Send to Analyzer')
                        : order.status === 'In Analysis'
                        ? t('Record Values')
                        : t('Verify by Pathologist')}
                    </button>
                  )}

                  <button
                    onClick={() => onPrintDocument('lab', order, `Lab Report #${order.id}`)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs"
                    title="Print Pathology Report"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{t('Print Report')}</span>
                  </button>
                </div>
              </div>

              {/* Lab Parameters Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px]">
                      <th className="pb-1 font-semibold">{t('Test Parameter')}</th>
                      <th className="pb-1 font-semibold text-center">{t('Observed Result')}</th>
                      <th className="pb-1 font-semibold text-center">{t('Unit')}</th>
                      <th className="pb-1 font-semibold text-center">{t('Reference Range')}</th>
                      <th className="pb-1 font-semibold text-right">{t('Flag')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {order.results?.map((res, i) => (
                      <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="py-2 font-medium text-slate-800 dark:text-slate-200">
                          {res.parameter}
                        </td>
                        <td className="py-2 text-center font-mono font-bold">
                          <span className={res.isAbnormal ? 'text-rose-600' : 'text-slate-900 dark:text-slate-100'}>
                            {res.value}
                          </span>
                        </td>
                        <td className="py-2 text-center text-slate-500 font-mono text-[11px]">
                          {res.unit}
                        </td>
                        <td className="py-2 text-center text-slate-500 font-mono text-[11px]">
                          {res.referenceRange}
                        </td>
                        <td className="py-2 text-right">
                          {res.isAbnormal ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300">
                              {t('ABNORMAL (HIGH)')}
                            </span>
                          ) : (
                            <span className="text-[10px] font-semibold text-emerald-600">
                              {t('NORMAL')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* New Lab Order Modal */}
      {isNewOrderModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsNewOrderModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <FlaskConical className="w-5 h-5 text-sky-600" />
                <span>{t('Requisition New Diagnostic Pathology Test')}</span>
              </h2>
              <button
                onClick={() => setIsNewOrderModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Select Patient *')}
                </label>
                <select
                  value={newOrder.patientId}
                  onChange={(e) => setNewOrder({ ...newOrder, patientId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Ordering Physician *')}
                </label>
                <select
                  value={newOrder.doctorId}
                  onChange={(e) => setNewOrder({ ...newOrder, doctorId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} &bull; {d.department}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Pathology Test Profile *')}
                </label>
                {catalogTests.length > 0 ? (
                <select
                  value={newOrder.testId}
                  onChange={(e) => {
                    const test = catalogTests.find((item) => item.id === e.target.value);
                    if (test) {
                      setNewOrder({ ...newOrder, testId: test.id, testName: test.name, testCategory: test.category || newOrder.testCategory });
                    }
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  {catalogTests.map((test) => (
                    <option key={test.id} value={test.id}>
                      {test.name}
                      {test.code ? ` (${test.code})` : ''}
                    </option>
                  ))}
                </select>
                ) : (
                <select
                  value={newOrder.testName}
                  onChange={(e) => setNewOrder({ ...newOrder, testId: '', testName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                >
                  <option value="Complete Blood Count (CBC)">Complete Blood Count (CBC)</option>
                  <option value="Comprehensive Metabolic Panel (CMP)">Comprehensive Metabolic Panel (CMP)</option>
                  <option value="Lipid Profile with Apolipoproteins">Lipid Profile with Apolipoproteins</option>
                  <option value="Glycated Hemoglobin (HbA1c)">Glycated Hemoglobin (HbA1c)</option>
                  <option value="Serum Electrolytes (Na, K, Cl)">Serum Electrolytes (Na, K, Cl)</option>
                  <option value="Thyroid Profile (TSH, Free T3, Free T4)">Thyroid Profile (TSH, FT3, FT4)</option>
                  <option value="Coagulation PT / INR">Coagulation PT / INR</option>
                </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Department Category')}
                  </label>
                  <select
                    value={newOrder.testCategory}
                    onChange={(e) => setNewOrder({ ...newOrder, testCategory: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Hematology">Hematology</option>
                    <option value="Biochemistry">Biochemistry</option>
                    <option value="Microbiology">Microbiology</option>
                    <option value="Immunology">Immunology</option>
                    <option value="Serology">Serology</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Priority Requisition')}
                  </label>
                  <select
                    value={newOrder.priority}
                    onChange={(e) => setNewOrder({ ...newOrder, priority: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Normal">{t('Routine (Turnaround ~4h)')}</option>
                    <option value="Urgent">{t('STAT / Urgent (Turnaround <1h)')}</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold transition-opacity"
                >
                  {isSubmitting ? t('Submitting...') : t('Issue Lab Requisition')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
