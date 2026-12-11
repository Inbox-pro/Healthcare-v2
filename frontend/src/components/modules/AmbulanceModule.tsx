import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { tStatus, tPriority } from '../../i18n';
import { Ambulance } from '../../types/hms';
import {
  Siren,
  Phone,
  MapPin,
  CheckCircle2,
  AlertCircle,
  Truck,
  Plus,
  Send,
  Radio,
  Search,
  Wrench,
  Clock,
  UserCheck
} from 'lucide-react';

export const AmbulanceModule: React.FC = () => {
  const { t } = useTranslation();
  const { ambulances, updateAmbulanceStatus, dispatchAmbulance, emergencyCases } = useHMS();
  const { showToast } = useToast();

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  // Chosen when the dispatch modal opens (ambulances may still be loading at first render).
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState<string>('');
  const [isDispatching, setIsDispatching] = useState(false);
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null);

  // Dispatch Form
  const [dispatchForm, setDispatchForm] = useState({
    pickupLocation: '842 Metro Boulevard, Downtown',
    destination: 'Inbox Health Emergency Trauma Center',
    patientCondition: 'Acute chest pain & dyspnea (Suspected STEMI)',
    priority: 'Critical / Code Red',
    callerPhone: '+1 (555) 911-2041',
  });

  const filteredAmbulances = ambulances.filter((a) => {
    return filterStatus === 'all' || a.status === filterStatus;
  });

  const availableCount = ambulances.filter(a => a.status === 'Available').length;
  const onTripCount = ambulances.filter(a => a.status === 'On Trip' || a.status === 'Emergency Dispatched').length;
  const maintenanceCount = ambulances.filter(a => a.status === 'Maintenance').length;

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDispatching) return;
    if (!selectedAmbulanceId) {
      showToast({
        type: 'error',
        title: 'Selection Required',
        message: 'Please select an ambulance to dispatch',
      });
      return;
    }

    const amb = ambulances.find(a => a.id === selectedAmbulanceId);
    if (!amb) return;

    setIsDispatching(true);
    try {
      // The dispatch endpoint checks the unit is still Available and records the trip.
      const notes = [
        `Condition: ${dispatchForm.patientCondition}`,
        `Priority: ${dispatchForm.priority}`,
        `Caller: ${dispatchForm.callerPhone}`,
        `Transport to: ${dispatchForm.destination}`,
      ].join(' | ');
      if (dispatchAmbulance) {
        await dispatchAmbulance(amb.id, { destination: dispatchForm.pickupLocation, notes });
      } else {
        await updateAmbulanceStatus(amb.id, 'Emergency Dispatched', dispatchForm.pickupLocation);
      }
      showToast({
        type: 'success',
        title: 'Ambulance Dispatched',
        message: `Ambulance ${amb.vehicleNumber} dispatched to ${dispatchForm.pickupLocation}!`,
      });
      setIsDispatchModalOpen(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Dispatch Failed',
        message: err?.message || `Ambulance ${amb.vehicleNumber} could not be dispatched.`,
      });
    } finally {
      setIsDispatching(false);
    }
  };

  const handleQuickStatusChange = async (ambId: string, newStatus: Ambulance['status']) => {
    if (statusUpdatingId) return;
    setStatusUpdatingId(ambId);
    try {
      await updateAmbulanceStatus(ambId, newStatus);
      showToast({
        type: 'info',
        title: 'Status Updated',
        message: `Ambulance status updated to ${newStatus}`,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Status Update Failed',
        message: err?.message || 'The ambulance status could not be updated.',
      });
    } finally {
      setStatusUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Siren className="w-7 h-7 text-red-600 animate-pulse" />
            {t('Ambulance Fleet & Emergency Dispatch')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('24/7 Mobile Emergency Response System, fleet positioning, and paramedic assignments.')}
          </p>
        </div>

        <button
          onClick={() => {
            const avail = ambulances.find(a => a.status === 'Available');
            setSelectedAmbulanceId(avail?.id || '');
            setIsDispatchModalOpen(true);
          }}
          className="px-4 py-2.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md flex items-center space-x-2"
        >
          <Send className="w-4 h-4" />
          <span>{t('Dispatch Ambulance')}</span>
        </button>
      </div>

      {/* Fleet KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Total Fleet Size')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{ambulances.length} {t('Units')}</h3>
          <p className="text-xs text-slate-500 mt-1">{t('ACLS & BLS Equipped')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Ready for Dispatch')}</p>
          <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{availableCount} {t('Available')}</h3>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">{t('Standby at Bay')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Active Runs')}</p>
          <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{onTripCount} {t('En Route')}</h3>
          <p className="text-xs text-amber-500 mt-1">{t('Emergency transit')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Maintenance')}</p>
          <h3 className="text-2xl font-bold text-slate-600 dark:text-slate-300 mt-1">{maintenanceCount} {t('Units')}</h3>
          <p className="text-xs text-slate-500 mt-1">{t('Scheduled service')}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex space-x-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        {['all', 'Available', 'Emergency Dispatched', 'On Trip', 'Maintenance'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
              filterStatus === st
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {st === 'all' ? t('All Fleet Units') : tStatus(st)}
          </button>
        ))}
      </div>

      {/* Ambulance Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredAmbulances.map((amb) => {
          const isAvail = amb.status === 'Available';
          const isDispatched = amb.status === 'Emergency Dispatched' || amb.status === 'On Trip';
          return (
            <div
              key={amb.id}
              className={`bg-white dark:bg-slate-800 rounded-2xl border p-5 shadow-sm transition-all ${
                isDispatched
                  ? 'border-red-300 dark:border-red-900/60 ring-2 ring-red-500/20'
                  : 'border-slate-200 dark:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center space-x-3">
                  <div className={`p-2.5 rounded-xl ${
                    isAvail ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400' :
                    isDispatched ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400 animate-pulse' :
                    'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  }`}>
                    <Truck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white font-mono">{amb.vehicleNumber}</h3>
                    <p className="text-xs text-slate-500">{amb.equipmentLevel}</p>
                  </div>
                </div>

                <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                  isAvail ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' :
                  isDispatched ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' :
                  'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                }`}>
                  {tStatus(amb.status)}
                </span>
              </div>

              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 py-3 border-y border-slate-100 dark:border-slate-700/60">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-slate-400" /> {t('Driver:')}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{amb.driverName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" /> {t('Driver Phone:')}
                  </span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{amb.driverPhone}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-slate-400" /> {t('Paramedic:')}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{amb.paramedicName}</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" /> {t('Location:')}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[180px]">
                    {amb.currentLocation}
                  </span>
                </div>
              </div>

              {/* Status Action Buttons */}
              <div className="mt-4 flex items-center justify-between gap-2">
                {isAvail ? (
                  <button
                    onClick={() => {
                      setSelectedAmbulanceId(amb.id);
                      setIsDispatchModalOpen(true);
                    }}
                    className="w-full py-2 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{t('Dispatch')}</span>
                  </button>
                ) : isDispatched ? (
                  <button
                    disabled={statusUpdatingId === amb.id}
                    onClick={() => handleQuickStatusChange(amb.id, 'Available')}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition-colors flex items-center justify-center space-x-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t('Complete Trip & Clear')}</span>
                  </button>
                ) : (
                  <button
                    disabled={statusUpdatingId === amb.id}
                    onClick={() => handleQuickStatusChange(amb.id, 'Available')}
                    className="w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 font-semibold rounded-xl text-xs transition-colors"
                  >
                    {t('Return to Service')}
                  </button>
                )}

                <button
                  disabled={statusUpdatingId === amb.id}
                    onClick={() => handleQuickStatusChange(amb.id, amb.status === 'Maintenance' ? 'Available' : 'Maintenance')}
                  className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl"
                  title={t('Toggle Maintenance')}
                >
                  <Wrench className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL: Dispatch Emergency Ambulance */}
      {isDispatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
              <Siren className="w-5 h-5 text-red-600" />
              {t('Emergency Ambulance Dispatch')}
            </h3>
            <p className="text-xs text-slate-500 mb-4">{t('Authorize immediate emergency mobilization.')}</p>

            <form onSubmit={handleDispatch} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Select Unit')}</label>
                <select
                  value={selectedAmbulanceId}
                  onChange={(e) => setSelectedAmbulanceId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono"
                >
                  <option value="" disabled>{t('Select an available unit')}</option>
                  {ambulances.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.status !== 'Available'}>
                      {a.vehicleNumber} ({a.equipmentLevel}) — {t('Status')}: {tStatus(a.status)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Pickup Address / Scene Location')}</label>
                <input
                  type="text"
                  required
                  value={dispatchForm.pickupLocation}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, pickupLocation: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Priority')}</label>
                  <select
                    value={dispatchForm.priority}
                    onChange={(e) => setDispatchForm({ ...dispatchForm, priority: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="Critical / Code Red">{t('Critical / Code Red')}</option>
                    <option value="Urgent / Code Yellow">{t('Urgent / Code Yellow')}</option>
                    <option value="Scheduled Medical Transport">{t('Scheduled Medical Transport')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Caller / On-scene Contact')}</label>
                  <input
                    type="tel"
                    value={dispatchForm.callerPhone}
                    onChange={(e) => setDispatchForm({ ...dispatchForm, callerPhone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Patient Condition / Complaint')}</label>
                <textarea
                  rows={2}
                  required
                  value={dispatchForm.patientCondition}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, patientCondition: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm resize-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsDispatchModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isDispatching || !selectedAmbulanceId}
                  className="px-5 py-2 text-sm font-semibold bg-red-600 hover:bg-red-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl shadow-md flex items-center space-x-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{t('Authorize & Dispatch')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
