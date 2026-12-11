import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { tStatus } from '../../i18n';
import {
  Pill,
  Search,
  Printer,
  ShoppingBag,
  RefreshCw,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
  PackagePlus,
  CheckCircle2,
  X,
  ArrowRight,
} from 'lucide-react';
import { prescriptionsApi } from '../../services/prescriptionsApi';
import { pharmacyApi } from '../../services/pharmacyApi';
import { Prescription } from '../../types/hms';

interface PrescriptionsModuleProps {
  onPrintDocument: (type: any, data: any, title: string) => void;
}

interface RestockTarget {
  medicineId: string;
  medicineName: string;
  availableStock: number;
  shortage: number;
  rxId: string;
}

export const PrescriptionsModule: React.FC<PrescriptionsModuleProps> = ({ onPrintDocument }) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const isDoctor = currentUser?.role === 'doctor';
  const isAdmin = currentUser?.role === 'hospital_admin' || currentUser?.role === 'super_admin';
  const isPharmacist = currentUser?.role === 'pharmacist';
  const { showToast } = useToast();

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDispensing, setIsDispensing] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // Partial Dispense Confirmation Modal State
  const [partialDispenseModalRx, setPartialDispenseModalRx] = useState<Prescription | null>(null);

  // Quick Restock Modal State
  const [restockTarget, setRestockTarget] = useState<RestockTarget | null>(null);
  const [restockQty, setRestockQty] = useState<number>(10);
  const [restockNotes, setRestockNotes] = useState<string>('');
  const [isRestocking, setIsRestocking] = useState(false);

  // Search is sent 300 ms after typing stops, not on every keystroke.
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Only the latest fetch may update the list, so a slow earlier response cannot overwrite a newer one.
  const latestFetchRef = useRef(0);

  const fetchLivePrescriptions = async () => {
    const fetchId = ++latestFetchRef.current;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const resp = await prescriptionsApi.listPrescriptions({
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
        search: debouncedSearch.trim() || undefined,
      });
      if (fetchId !== latestFetchRef.current) return;
      if (resp && Array.isArray(resp.data)) {
        setPrescriptions(resp.data);
      } else {
        setPrescriptions([]);
      }
    } catch (err: any) {
      if (fetchId !== latestFetchRef.current) return;
      console.warn('Prescriptions fetch error:', err);
      setErrorMessage(err.message || 'Unable to load prescriptions from server.');
      setPrescriptions([]);
    } finally {
      if (fetchId === latestFetchRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLivePrescriptions();
  }, [selectedStatus, debouncedSearch]);

  const handleDispense = async (rxId: string, allowPartial = false) => {
    try {
      setIsDispensing(rxId);
      const res = await pharmacyApi.dispensePrescription(rxId, { allowPartial });
      await fetchLivePrescriptions();
      setPartialDispenseModalRx(null);
      showToast({
        type: 'success',
        title: allowPartial ? t('Partial Dispense Completed') : t('Medications Dispensed'),
        message:
          res?.message ||
          `Prescription #${rxId} dispensed and pharmacy stock updated in database.`,
      });
    } catch (err: any) {
      const msg = err.message || 'Failed to dispense prescription.';
      // Check if error is due to stock shortage
      if (msg.toLowerCase().includes('insufficient stock') || msg.toLowerCase().includes('shortage')) {
        const targetRx = prescriptions.find((p) => p.id === rxId);
        if (targetRx && !allowPartial) {
          // Open partial dispensing dialog so user can confirm partial dispense or replenish
          setPartialDispenseModalRx(targetRx);
        }
        showToast({
          type: 'warning',
          title: t('Stock Shortage Detected'),
          message: msg,
        });
      } else {
        showToast({
          type: 'error',
          title: t('Dispense Failed'),
          message: msg,
        });
      }
    } finally {
      setIsDispensing(null);
    }
  };

  const handleCancel = async (rxId: string) => {
    const reason = window.prompt('Please enter the reason for prescription cancellation:');
    if (reason === null) return;
    try {
      setCancellingId(rxId);
      await prescriptionsApi.cancelPrescription(rxId, reason || 'Cancelled by clinician');
      await fetchLivePrescriptions();
      showToast({
        type: 'success',
        title: t('Prescription Cancelled'),
        message: `Prescription #${rxId} has been cancelled in PostgreSQL.`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Cancellation Failed'),
        message: err.message || 'Failed to cancel prescription.',
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockTarget) return;

    if (restockQty <= 0) {
      showToast({
        type: 'error',
        title: t('Invalid Quantity'),
        message: t('Replenishment quantity must be at least 1 unit.'),
      });
      return;
    }

    setIsRestocking(true);
    try {
      await pharmacyApi.createStockMovement({
        medicineId: restockTarget.medicineId,
        movementType: 'STOCK_IN',
        quantity: restockQty,
        notes: restockNotes.trim() || `Replenishment for Prescription #${restockTarget.rxId}`,
      });

      showToast({
        type: 'success',
        title: t('Inventory Replenished'),
        message: `Successfully received ${restockQty} units of ${restockTarget.medicineName}.`,
      });

      setRestockTarget(null);
      await fetchLivePrescriptions();
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Restock Failed'),
        message: err.message || 'Failed to record inventory replenishment.',
      });
    } finally {
      setIsRestocking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Pill className="w-6 h-6 text-sky-600" />
            <span>{isPatient ? t('My Prescriptions (Rx)') : t('E-Prescriptions Master Ledger')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isPatient
              ? t('Active and completed medications prescribed by your attending physicians, dosage schedules, and printable slips.')
              : t('Electronic prescriptions, partial dispensing, pharmacy stock tracking, and printable slips.')}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => fetchLivePrescriptions()}
            title={t('Refresh Prescriptions')}
            disabled={isLoading}
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <span className="px-3 py-1.5 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300 font-semibold border border-sky-200 dark:border-sky-800">
            {prescriptions.length} {t('Total')}
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 font-semibold border border-amber-200 dark:border-amber-800">
            {prescriptions.filter((p) => p.status === 'Issued' || p.status === 'Active' || p.status === 'Partially Dispensed').length} {t('Pending Dispense')}
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search by Rx ID, patient, doctor, diagnosis...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">{t('All Statuses')} ({prescriptions.length})</option>
            <option value="Issued">{t('Issued / Pending Dispense')}</option>
            <option value="Partially Dispensed">{t('Partially Dispensed')}</option>
            <option value="Dispensed">{t('Dispensed')}</option>
            <option value="Cancelled">{t('Cancelled')}</option>
          </select>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-16 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-500">
          <Loader2 className="w-8 h-8 text-sky-600 animate-spin mb-3" />
          <p className="text-sm font-semibold">{t('Loading prescriptions from PostgreSQL database...')}</p>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && (
        <div className="flex flex-col items-center justify-center py-12 px-6 bg-red-50 dark:bg-red-950/30 rounded-2xl border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-center">
          <AlertCircle className="w-8 h-8 mb-2" />
          <p className="font-semibold text-sm">{t('Unable to load prescriptions')}</p>
          <p className="text-xs mt-1 text-red-600 dark:text-red-400">{errorMessage}</p>
          <button
            onClick={() => fetchLivePrescriptions()}
            className="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold text-xs rounded-lg transition-colors"
          >
            {t('Retry Loading')}
          </button>
        </div>
      )}

      {/* Prescriptions List Cards */}
      {!isLoading && !errorMessage && (
        <div className="space-y-4">
          {prescriptions.map((rx) => {
            const items = rx.medicines || rx.items || [];
            // Check if any item has a stock shortage
            const hasShortage = items.some((it: any) => {
              // Still to dispense: the API's remainingQuantity, else prescribed minus already dispensed.
              const prescribed = Number(it.quantity ?? 1);
              const dispensed = Number(it.dispensedQuantity ?? 0);
              const remaining = it.remainingQuantity ?? (it.isDispensed ? 0 : Math.max(0, prescribed - dispensed));
              const available = it.availableStock ?? 0;
              return remaining > 0 && available < remaining;
            });

            return (
              <div
                key={rx.id}
                className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-sky-300 dark:hover:border-sky-700 transition-all text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
                      {rx.customId || rx.id}
                    </span>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                        {rx.patientName}{' '}
                        <span className="font-mono text-[11px] text-slate-400">({rx.patientId})</span>
                      </div>
                      <p className="text-slate-500 text-[11px]">
                        {t('Prescribed by:')}{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{rx.doctorName}</span>{' '}
                        &bull; {t('Date:')} {rx.date}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        rx.status === 'Dispensed' || rx.isDispensed
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                          : rx.status === 'Partially Dispensed'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-700'
                          : rx.status === 'Cancelled'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                      }`}
                    >
                      {tStatus(rx.status)}
                    </span>

                    {(isPharmacist || isAdmin) &&
                      !rx.isDispensed &&
                      rx.status !== 'Cancelled' &&
                      rx.status !== 'Completed' && (
                        <button
                          onClick={() => handleDispense(rx.id, false)}
                          disabled={
                            isDispensing === rx.id ||
                            Boolean(
                              currentUser?.hospitalId &&
                                rx.hospitalId &&
                                rx.hospitalId !== currentUser.hospitalId &&
                                currentUser.role !== 'super_admin',
                            )
                          }
                          title={
                            currentUser?.hospitalId &&
                            rx.hospitalId &&
                            rx.hospitalId !== currentUser.hospitalId &&
                            currentUser.role !== 'super_admin'
                              ? t('Prescription belongs to a different hospital facility')
                              : rx.status === 'Partially Dispensed'
                              ? t('Dispense remaining medications')
                              : t('Dispense medications and update stock')
                          }
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-colors disabled:opacity-50"
                        >
                          <ShoppingBag className={`w-3.5 h-3.5 ${isDispensing === rx.id ? 'animate-bounce' : ''}`} />
                          <span>
                            {isDispensing === rx.id
                              ? t('Dispensing...')
                              : rx.status === 'Partially Dispensed'
                              ? t('Dispense Remaining')
                              : t('Dispense from Pharmacy')}
                          </span>
                        </button>
                      )}

                    {(isDoctor || isAdmin) && rx.status !== 'Cancelled' && !rx.isDispensed && (
                      <button
                        onClick={() => handleCancel(rx.id)}
                        disabled={cancellingId === rx.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold text-xs transition-colors disabled:opacity-50"
                        title={t('Cancel Prescription')}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{cancellingId === rx.id ? t('Cancelling...') : t('Cancel')}</span>
                      </button>
                    )}

                    <button
                      onClick={() =>
                        onPrintDocument('prescription', rx, `${t('Prescription')} #${rx.customId || rx.id}`)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium text-xs transition-colors"
                      title={t('Print Rx')}
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>{t('Print Rx')}</span>
                    </button>
                  </div>
                </div>

                {/* Stock Shortage Alert Banner */}
                {hasShortage && !rx.isDispensed && rx.status !== 'Cancelled' && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 mb-3 text-xs">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        <strong>{t('Stock Shortage Detected:')}</strong>{' '}
                        {t('Available pharmacy inventory is less than the requested prescribed quantity.')}
                      </span>
                    </div>
                    {(isPharmacist || isAdmin) && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setPartialDispenseModalRx(rx)}
                          className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition-colors"
                        >
                          {t('Partial Dispense Options')}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Diagnosis and Notes */}
                <div className="mb-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                  <span className="font-bold text-slate-900 dark:text-slate-100">{t('Diagnosis:')} </span>
                  <span className="text-sky-700 dark:text-sky-300 font-semibold">{rx.diagnosis}</span>
                  {rx.notes && (
                    <p className="mt-1 text-slate-500 italic whitespace-pre-line">
                      <span className="not-italic font-semibold">{t("Doctor's Advice:")}</span> {rx.notes}
                    </p>
                  )}
                </div>

                {/* Prescribed Medicines Line items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 text-[11px]">
                        <th className="pb-1 font-semibold">{t('Medicine & Strength')}</th>
                        <th className="pb-1 font-semibold">{t('Dosage')}</th>
                        <th className="pb-1 font-semibold">{t('Frequency')}</th>
                        <th className="pb-1 font-semibold">{t('Duration')}</th>
                        <th className="pb-1 font-semibold text-center">{t('Prescribed')}</th>
                        <th className="pb-1 font-semibold text-center">{t('Dispensed')}</th>
                        <th className="pb-1 font-semibold text-center">{t('Remaining')}</th>
                        <th className="pb-1 font-semibold text-center">{t('Available Stock')}</th>
                        <th className="pb-1 font-semibold text-center">{t('Status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                      {items.map((item: any, idx: number) => {
                        const prescribed = item.prescribedQuantity ?? item.quantity ?? 1;
                        const dispensed = item.dispensedQuantity ?? (item.isDispensed ? prescribed : 0);
                        const remaining = item.remainingQuantity ?? (item.isDispensed ? 0 : prescribed - dispensed);
                        const available = item.availableStock !== undefined ? item.availableStock : null;
                        const isShortage = available !== null && remaining > 0 && available < remaining;

                        return (
                          <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                            <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200">
                              <div>{item.medicineName}</div>
                              {item.instructions && (
                                <div className="text-[10px] font-normal text-slate-400 italic">
                                  {item.instructions}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 text-slate-600 dark:text-slate-400">{item.dosage}</td>
                            <td className="py-2.5 font-semibold text-sky-700 dark:text-sky-300">
                              {item.frequency}
                            </td>
                            <td className="py-2.5 text-slate-600 dark:text-slate-400">{item.duration}</td>
                            <td className="py-2.5 text-center font-bold text-slate-900 dark:text-slate-100">
                              {prescribed}
                            </td>
                            <td className="py-2.5 text-center font-semibold text-emerald-700 dark:text-emerald-400">
                              {dispensed}
                            </td>
                            <td className="py-2.5 text-center font-bold text-slate-700 dark:text-slate-300">
                              {remaining}
                            </td>
                            <td className="py-2.5 text-center">
                              {available !== null ? (
                                isShortage ? (
                                  <div className="flex flex-col items-center">
                                    <span className="font-bold text-rose-600 dark:text-rose-400">
                                      {available} {t('units')}
                                    </span>
                                    <span className="text-[10px] text-rose-500 font-semibold">
                                      {t('Shortage')}: {remaining - available}
                                    </span>
                                    {(isPharmacist || isAdmin) && item.medicineId && (
                                      <button
                                        onClick={() =>
                                          setRestockTarget({
                                            medicineId: item.medicineId,
                                            medicineName: item.medicineName,
                                            availableStock: available,
                                            shortage: remaining - available,
                                            rxId: rx.id,
                                          })
                                        }
                                        className="text-[10px] text-sky-600 hover:text-sky-700 underline font-semibold flex items-center gap-0.5 mt-0.5"
                                      >
                                        <PackagePlus className="w-3 h-3" />
                                        {t('Replenish')}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                    {available} {t('in stock')}
                                  </span>
                                )
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 text-center">
                              {item.isDispensed || remaining === 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                  {t('Fulfilled')}
                                </span>
                              ) : dispensed > 0 ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                                  {t('Partial')} ({dispensed}/{prescribed})
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {t('Pending')}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          {prescriptions.length === 0 && (
            <div className="text-center py-16 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400 text-xs">
              <Pill className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="font-semibold text-slate-600 dark:text-slate-400">{t('No prescriptions found')}</p>
              <p className="text-slate-400 mt-1">
                {t('There are no prescriptions matching the current criteria in the database.')}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Partial Dispensing Confirmation Modal */}
      {partialDispenseModalRx && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base">
                  {t('Partial Dispensing Authorization')}
                </h3>
              </div>
              <button
                onClick={() => setPartialDispenseModalRx(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t(
                'Available pharmacy stock is insufficient to fulfill the entire prescription. You can dispense available units now and record the remaining balance as pending, or receive additional stock first.',
              )}
            </p>

            {/* Item Breakdown */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
              <table className="w-full text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold">
                  <tr>
                    <th className="p-2.5">{t('Medicine')}</th>
                    <th className="p-2.5 text-center">{t('Prescribed')}</th>
                    <th className="p-2.5 text-center">{t('Available')}</th>
                    <th className="p-2.5 text-center">{t('Dispense Now')}</th>
                    <th className="p-2.5 text-center">{t('Pending After')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(partialDispenseModalRx.medicines || partialDispenseModalRx.items || []).map((it: any, idx) => {
                    const prescribed = it.prescribedQuantity ?? it.quantity ?? 1;
                    const dispensed = it.dispensedQuantity ?? (it.isDispensed ? prescribed : 0);
                    const remaining = it.remainingQuantity ?? (it.isDispensed ? 0 : prescribed - dispensed);
                    const available = it.availableStock !== undefined ? it.availableStock : 0;
                    const dispenseNow = Math.min(remaining, available);
                    const pendingAfter = Math.max(0, remaining - dispenseNow);

                    return (
                      <tr key={idx}>
                        <td className="p-2.5 font-bold text-slate-800 dark:text-slate-200">
                          {it.medicineName}
                        </td>
                        <td className="p-2.5 text-center">{prescribed}</td>
                        <td className="p-2.5 text-center font-semibold text-rose-600 dark:text-rose-400">
                          {available}
                        </td>
                        <td className="p-2.5 text-center font-bold text-emerald-600 dark:text-emerald-400">
                          {dispenseNow}
                        </td>
                        <td className="p-2.5 text-center font-semibold text-amber-600 dark:text-amber-400">
                          {pendingAfter}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPartialDispenseModalRx(null)}
                className="w-full sm:w-auto px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors"
              >
                {t('Cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleDispense(partialDispenseModalRx.id, true)}
                disabled={isDispensing === partialDispenseModalRx.id}
                className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shadow-xs transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isDispensing === partialDispenseModalRx.id
                    ? t('Dispensing...')
                    : t('Confirm Partial Dispense')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Replenish Inventory Modal */}
      {restockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRestockSubmit}
            className="bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <PackagePlus className="w-5 h-5 text-sky-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm sm:text-base">
                  {t('Replenish Pharmacy Inventory')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
              <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {restockTarget.medicineName}
              </div>
              <div className="text-slate-500">
                {t('Current Available Stock:')}{' '}
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {restockTarget.availableStock} {t('units')}
                </span>
              </div>
              <div className="text-rose-600 dark:text-rose-400 font-semibold">
                {t('Prescription Shortage:')} {restockTarget.shortage} {t('units')}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Quantity to Receive into Stock')} *
              </label>
              <input
                type="number"
                min="1"
                required
                value={restockQty}
                onChange={(e) => setRestockQty(Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-hidden font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Receipt Notes / Reason')}
              </label>
              <input
                type="text"
                placeholder={t('e.g. Stock replenishment for Rx fulfillment')}
                value={restockNotes}
                onChange={(e) => setRestockNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestockTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold transition-colors"
              >
                {t('Cancel')}
              </button>
              <button
                type="submit"
                disabled={isRestocking}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold shadow-xs transition-colors disabled:opacity-50"
              >
                {isRestocking ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('Receiving...')}</span>
                  </>
                ) : (
                  <>
                    <PackagePlus className="w-4 h-4" />
                    <span>{t('Receive Stock')}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
