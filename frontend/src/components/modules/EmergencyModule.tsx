import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus, tPriority } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { EmergencyCase, TriagePriority, Bed } from '../../types/hms';
import { getCryptoRandomInt } from '../../utils/cryptoRandom';
import { EmptyState } from '../common/EmptyState';
import {
  Siren,
  AlertTriangle,
  HeartPulse,
  Plus,
  Clock,
  User,
  Activity,
  BedSingle,
  CheckCircle2,
  X,
  Search,
  UserCheck,
  RotateCcw
} from 'lucide-react';

interface EmergencyModuleProps {
  onAdmitToIPD?: (patient: any) => void;
}

export const EmergencyModule: React.FC<EmergencyModuleProps> = ({ onAdmitToIPD }) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const {
    emergencyCases,
    addEmergencyCase,
    updateEmergencyTriage,
    transferEmergencyCase,
    beds,
    doctors,
    patients,
  } = useHMS();
  const { showToast } = useToast();

  const [selectedPriority, setSelectedPriority] = useState<string>('all');

  // Intake Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmittingIntake, setIsSubmittingIntake] = useState(false);
  const [intakeMode, setIntakeMode] = useState<'existing' | 'new'>('existing');
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [patientSearch, setPatientSearch] = useState<string>('');
  const [intakeError, setIntakeError] = useState<string | null>(null);

  const [newCase, setNewCase] = useState({
    patientName: '',
    age: 35,
    gender: 'Male',
    triagePriority: 'High' as TriagePriority,
    chiefComplaint: 'Acute chest pain radiating to left arm',
    vitals: { bp: '150/95', hr: 110, temp: 98.6, spo2: 92, rr: 24 },
    attendingDoctor: 'Dr. Marcus Vance',
    bedNumber: 'ER-02',
  });

  // Transfer Modal state (Transfer to IPD / Transfer to ICU)
  const [transferModal, setTransferModal] = useState<{
    isOpen: boolean;
    erCase: EmergencyCase | null;
    destination: 'IPD' | 'ICU' | null;
  }>({
    isOpen: false,
    erCase: null,
    destination: null,
  });

  const [selectedBedId, setSelectedBedId] = useState<string>('');
  const [transferDoctorId, setTransferDoctorId] = useState<string>('');
  const [transferNotes, setTransferNotes] = useState<string>('');
  const [isTransferring, setIsTransferring] = useState<boolean>(false);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [simulateError, setSimulateError] = useState<boolean>(false);

  // Safe helper to format clinical vital signs without fabricating values
  const formatVital = (
    value: string | number | undefined | null,
    suffix: string = '',
    options?: { isAlert?: boolean; fallback?: string }
  ) => {
    if (value === undefined || value === null || value === '') {
      return (
        <span className="text-xs font-normal text-slate-400 italic">
          {options?.fallback ?? t('Not recorded')}
        </span>
      );
    }
    return (
      <span className={`text-sm font-bold ${options?.isAlert ? 'text-rose-400' : ''}`}>
        {value}{suffix}
      </span>
    );
  };

  // Handle Escape key dismissal for modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (transferModal.isOpen && !isTransferring) {
          handleCancelTransfer();
        }
        if (isModalOpen && !isSubmittingIntake) {
          setIsModalOpen(false);
          setIntakeError(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transferModal.isOpen, isTransferring, isModalOpen, isSubmittingIntake]);

  // Handle patient selection in intake modal
  const handleSelectExistingPatient = (patientId: string) => {
    setSelectedPatientId(patientId);
    const pat = patients.find((p) => p.id === patientId);
    if (pat) {
      setNewCase((prev) => ({
        ...prev,
        patientName: `${pat.firstName} ${pat.lastName}`,
        age: pat.age,
        gender: pat.gender,
      }));
    }
  };

  const filteredPatientsForIntake = patients.filter((p) => {
    if (!patientSearch.trim()) return true;
    const q = patientSearch.toLowerCase();
    return (
      String(p.id ?? '').toLowerCase().includes(q) ||
      `${p.firstName ?? ''} ${p.lastName ?? ''}`.toLowerCase().includes(q) ||
      String(p.phone ?? '').includes(q)
    );
  });

  const filteredCases = emergencyCases.filter(
    (c) => selectedPriority === 'all' || c.triagePriority === selectedPriority
  );

  // Submit emergency intake
  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingIntake) return;

    if (!newCase.patientName.trim() || !newCase.chiefComplaint.trim()) {
      setIntakeError(t('Please provide both patient name and chief complaint.'));
      showToast({ type: 'warning', title: t('Missing details'), message: t('Enter patient name & chief complaint.') });
      return;
    }

    try {
      setIsSubmittingIntake(true);
      setIntakeError(null);

      const assignedPatientId =
        intakeMode === 'existing' && selectedPatientId
          ? selectedPatientId
          : `PAT-${getCryptoRandomInt(1000, 10000)}`;

      addEmergencyCase({
        patientId: assignedPatientId,
        patientName: newCase.patientName.trim(),
        age: Number(newCase.age),
        gender: newCase.gender as any,
        triagePriority: newCase.triagePriority,
        chiefComplaint: newCase.chiefComplaint.trim(),
        arrivalTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        assignedDoctor: newCase.attendingDoctor,
        assignedBed: newCase.bedNumber,
        vitals: {
          bp: newCase.vitals.bp,
          pulse: newCase.vitals.hr,
          spo2: newCase.vitals.spo2,
          temp: newCase.vitals.temp,
          hr: newCase.vitals.hr,
          rr: newCase.vitals.rr,
        },
        attendingDoctor: newCase.attendingDoctor,
        bedNumber: newCase.bedNumber,
        status: 'In Treatment',
      });

      showToast({
        type: 'success',
        title: t('ER Case Created'),
        message: `${t('Emergency trauma admission registered for')} ${newCase.patientName} (${tPriority(newCase.triagePriority)} ${t('priority).')}`,
      });

      // Reset and close modal
      setIsModalOpen(false);
      setIsSubmittingIntake(false);
      setSelectedPatientId('');
      setPatientSearch('');
      setIntakeError(null);
    } catch (err: any) {
      setIsSubmittingIntake(false);
      setIntakeError(err?.message || t('Failed to create emergency case.'));
      showToast({ type: 'error', title: t('Registration Failed'), message: err?.message || t('Failed to create ER record.') });
    }
  };

  const handleUpdatePriority = (id: string, prio: TriagePriority) => {
    updateEmergencyTriage(id, prio);
    showToast({
      type: 'info',
      title: t('Triage Changed'),
      message: `${t('Case:')} ${id} ${t('updated to')} ${tPriority(prio)} ${t('priority.')}`,
    });
  };

  // Open Transfer Modal for IPD or ICU
  const handleOpenTransferModal = (erCase: EmergencyCase, destination: 'IPD' | 'ICU') => {
    const targetWard = destination === 'ICU' ? 'ICU' : 'General Ward';
    const matchingBeds = beds.filter((b) => b.wardType === targetWard && b.status === 'Available');
    const fallbackBed = beds.find((b) => b.status === 'Available');

    setSelectedBedId(matchingBeds[0]?.id || fallbackBed?.id || '');
    setTransferDoctorId(
      erCase.attendingDoctor || erCase.assignedDoctor || doctors[0]?.name || 'Dr. Sarah Jenkins'
    );
    setTransferNotes(
      destination === 'ICU'
        ? `Emergency ICU Resuscitation: ${erCase.chiefComplaint}`
        : `Emergency IPD Admission: ${erCase.chiefComplaint}`
    );
    setTransferError(null);
    setSimulateError(false);
    setIsTransferring(false);

    setTransferModal({
      isOpen: true,
      erCase,
      destination,
    });
  };

  // Cancel Transfer Modal
  const handleCancelTransfer = () => {
    setTransferModal({ isOpen: false, erCase: null, destination: null });
    setSelectedBedId('');
    setTransferNotes('');
    setTransferDoctorId('');
    setSimulateError(false);
    setTransferError(null);
    setIsTransferring(false);
  };

  // Confirm Admission / Transfer Handler with double-click protection & state reset
  const handleConfirmAdmission = async () => {
    if (isTransferring) return; // Prevent multiple rapid clicks
    if (!transferModal.erCase || !transferModal.destination) return;

    setIsTransferring(true);
    setTransferError(null);

    try {
      // Allow testing error handling behavior (Test 8)
      if (simulateError) {
        throw new Error(
          t('Simulated transfer failure: Target ward unit is temporarily unavailable. Please retry or choose an alternate bed.')
        );
      }

      const caseId = transferModal.erCase.id;
      const destination = transferModal.destination;
      const patName = transferModal.erCase.patientName;

      // Execute existing HMSContext transfer logic
      const success = await transferEmergencyCase(caseId, destination, selectedBedId || undefined, {
        doctorId: transferDoctorId || undefined,
        notes: transferNotes,
      });

      if (!success) {
        throw new Error(
          `${t('Unable to complete transfer to')} ${destination}. ${t('Please ensure emergency record and bed availability are valid.')}`
        );
      }

      // CONFIRM SUCCESS:
      // 1. Close modal automatically
      // 2. Reset temporary modal state
      setTransferModal({ isOpen: false, erCase: null, destination: null });
      setSelectedBedId('');
      setTransferNotes('');
      setTransferDoctorId('');
      setSimulateError(false);
      setTransferError(null);
      setIsTransferring(false);

      // 3. Show success notification/toast
      showToast({
        type: 'success',
        title: destination === 'ICU' ? t('Transferred to ICU') : t('Admitted to IPD'),
        message:
          destination === 'ICU'
            ? `${t('Critical patient')} ${patName} ${t('transferred to ICU successfully.')}`
            : `${t('Patient')} ${patName} ${t('transferred and admitted to Inpatient Department (IPD) successfully.')}`,
      });
    } catch (err: any) {
      // CONFIRM FAILURE:
      // 1. Keep modal open so user can fix/retry
      // 2. Show error
      // 3. Reset loading state
      setIsTransferring(false);
      setTransferError(err?.message || t('Transfer operation failed. Please check inputs and retry.'));
      showToast({
        type: 'error',
        title: t('Transfer Failed'),
        message: err?.message || t('Unable to complete transfer. Please retry.'),
      });
    }
  };

  // Aliases for explicit workflow handling
  const handleTransferToIPD = () => handleConfirmAdmission();
  const handleTransferToICU = () => handleConfirmAdmission();

  // Destination available beds
  const destinationWard = transferModal.destination === 'ICU' ? 'ICU' : 'General Ward';
  const availableDestinationBeds = beds.filter(
    (b) => b.wardType === destinationWard && b.status === 'Available'
  );
  const otherAvailableBeds = beds.filter(
    (b) => b.wardType !== destinationWard && b.status === 'Available'
  );

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-r from-red-700 via-rose-600 to-red-800 text-white p-6 rounded-2xl shadow-md">
        <div>
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-rose-200">
            <Siren className="w-4 h-4 animate-bounce" />
            <span>{t('Emergency & Trauma Resuscitation Center')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            {isPatient ? t('My Emergency Room (ER) Records & Triage') : t('Emergency Triage Console')}
          </h1>
          <p className="text-xs sm:text-sm text-rose-100 mt-1">
            {isPatient
              ? t('Emergency department admission history, acute presentation logs, and emergency triage vitals.')
              : t('Rapid patient intake, continuous hemodynamics monitoring, priority classification, and trauma intervention.')}
          </p>
        </div>

        {!isPatient && (
          <button
            onClick={() => {
              setIsModalOpen(true);
              setIntakeError(null);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-rose-700 font-bold text-xs hover:bg-rose-50 shadow-lg transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Intake Emergency Patient')}</span>
          </button>
        )}
      </div>

      {/* Priority Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedPriority('all')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              selectedPriority === 'all'
                ? 'bg-slate-900 text-white dark:bg-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {t('All ER Cases')} ({emergencyCases.length})
          </button>
          <button
            onClick={() => setSelectedPriority('Critical')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              selectedPriority === 'Critical'
                ? 'bg-rose-600 text-white'
                : 'text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
            }`}
          >
            {tPriority('Critical')} ({emergencyCases.filter((c) => c.triagePriority === 'Critical').length})
          </button>
          <button
            onClick={() => setSelectedPriority('High')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              selectedPriority === 'High'
                ? 'bg-orange-600 text-white'
                : 'text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/40'
            }`}
          >
            {tPriority('High')} ({emergencyCases.filter((c) => c.triagePriority === 'High').length})
          </button>
          <button
            onClick={() => setSelectedPriority('Medium')}
            className={`px-3 py-1.5 rounded-lg font-semibold transition-colors ${
              selectedPriority === 'Medium'
                ? 'bg-amber-600 text-white'
                : 'text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40'
            }`}
          >
            {tPriority('Medium')} ({emergencyCases.filter((c) => c.triagePriority === 'Medium').length})
          </button>
        </div>

        <div className="text-xs text-slate-400 flex items-center gap-2">
          <span>{t('Crash cart & defibrillator:')}</span>
          <span className="text-emerald-600 font-bold">{t('READY')}</span>
        </div>
      </div>

      {/* Cases Cards Grid */}
      {filteredCases.length === 0 ? (
        <EmptyState
          icon={Siren}
          title={
            selectedPriority === 'all'
              ? t('No Emergency Cases Found')
              : t('No {{priority}} Emergency Cases', { priority: tPriority(selectedPriority) })
          }
          description={
            isPatient
              ? t('You currently have no emergency room admissions or trauma triage records.')
              : t('No emergency cases match the selected filter. Incoming trauma intake cases will appear here.')
          }
          actionLabel={!isPatient ? t('Intake Emergency Patient') : undefined}
          onAction={
            !isPatient
              ? () => {
                  setIsModalOpen(true);
                  setIntakeError(null);
                }
              : undefined
          }
          actionIcon={Plus}
          secondaryActionLabel={selectedPriority !== 'all' ? t('Show All ER Cases') : undefined}
          onSecondaryAction={selectedPriority !== 'all' ? () => setSelectedPriority('all') : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCases.map((er) => {
            const isCritical = er.triagePriority === 'Critical';
            const isHigh = er.triagePriority === 'High';
            const isTransferredToIPD = er.status === 'Admitted';
            const isTransferredToICU = er.status === 'Admitted to ICU';

            return (
              <div
                key={er.id}
                className={`rounded-2xl border p-5 shadow-xs transition-all flex flex-col justify-between ${
                  isCritical
                    ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900 ring-1 ring-rose-500/50'
                    : isHigh
                    ? 'bg-orange-50/40 dark:bg-orange-950/20 border-orange-300 dark:border-orange-900'
                    : 'bg-white dark:bg-slate-850 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  {/* Header info */}
                  <div className="flex items-start justify-between gap-2 border-b border-black/5 dark:border-white/5 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                          {er.patientName}
                        </h3>
                        <span className="font-mono text-xs text-slate-500 font-semibold">
                          {er.bedNumber || er.assignedBed}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {er.patientId && <span className="font-mono font-semibold">{er.patientId} &bull; </span>}
                        {er.age}y &bull; {er.gender} &bull; {t('Arrived:')} {er.arrivalTime}
                      </p>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isCritical
                          ? 'bg-rose-600 text-white animate-pulse'
                          : isHigh
                          ? 'bg-orange-600 text-white'
                          : 'bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100'
                      }`}
                    >
                      {tPriority(er.triagePriority)}
                    </span>
                  </div>

                  {/* Complaint */}
                  <div className="mt-3">
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {t('Chief Complaint:')}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 font-medium">
                      {er.chiefComplaint}
                    </p>
                  </div>

                  {/* Hemodynamic Vitals Monitor */}
                  <div className="mt-3 p-3 rounded-xl bg-slate-900 text-emerald-400 font-mono text-xs grid grid-cols-3 gap-2 border border-slate-800 shadow-inner">
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase">{t('Blood Pressure')}</span>
                      {formatVital(er.vitals?.bp)}
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase">{t('Heart Rate')}</span>
                      {formatVital(er.vitals?.hr ?? er.vitals?.pulse, ' bpm')}
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase">{t('SpO2')}</span>
                      {formatVital(
                        er.vitals?.spo2,
                        '%',
                        { isAlert: er.vitals?.spo2 != null && er.vitals.spo2 < 95 }
                      )}
                    </div>
                    <div>
                      <span className="text-[9px] text-slate-400 block uppercase">{t('Temp')}</span>
                      {formatVital(er.vitals?.temp, '°F')}
                    </div>
                    <div className="col-span-2">
                      <span className="text-[9px] text-slate-400 block uppercase">{t('Resp Rate')}</span>
                      {formatVital(er.vitals?.rr, ' /min')}
                    </div>
                  </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <div>
                    <span>{t('Attending:')} </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {er.attendingDoctor || er.assignedDoctor}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{t('Case:')} {er.id}</span>
                </div>
              </div>

              {/* Bottom Actions: Triage & Transfer */}
              <div className="mt-4 pt-3 border-t border-black/5 dark:border-white/5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 font-medium">{t('Triage:')}</span>
                    {isPatient ? (
                      <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold">
                        {tPriority(er.triagePriority)}
                      </span>
                    ) : (
                      <select
                        value={er.triagePriority}
                        onChange={(e) => handleUpdatePriority(er.id, e.target.value as any)}
                        className="px-2 py-1 rounded bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold outline-hidden"
                      >
                        <option value="Critical">{tPriority('Critical')}</option>
                        <option value="High">{tPriority('High')}</option>
                        <option value="Medium">{tPriority('Medium')}</option>
                        <option value="Low">{tPriority('Low')}</option>
                      </select>
                    )}
                  </div>

                  {/* Status Indicator */}
                  {isTransferredToIPD ? (
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      <span>{t('Admitted to IPD')}</span>
                    </span>
                  ) : isTransferredToICU ? (
                    <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-300 dark:border-purple-800 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-purple-600" />
                      <span>{t('Admitted to ICU')}</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                      {tStatus(er.status || 'In Treatment')}
                    </span>
                  )}
                </div>

                {/* Transfer Action Buttons */}
                {!isPatient && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleOpenTransferModal(er, 'IPD')}
                      className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <BedSingle className="w-3.5 h-3.5" />
                      <span>{t('Transfer to IPD')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenTransferModal(er, 'ICU')}
                      className="flex-1 flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <HeartPulse className="w-3.5 h-3.5" />
                      <span>{t('Transfer to ICU')}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* CONFIRMATION / ADMISSION MODAL FOR ICU / IPD TRANSFER */}
      {transferModal.isOpen && transferModal.erCase && (
        <div
          id="transfer-admission-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => {
            if (!isTransferring) handleCancelTransfer();
          }}
        >
          <div
            id="transfer-admission-modal-card"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              className={`px-6 py-4 border-b flex items-center justify-between ${
                transferModal.destination === 'ICU'
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60'
                  : 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900/60'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    transferModal.destination === 'ICU'
                      ? 'bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-300'
                      : 'bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300'
                  }`}
                >
                  {transferModal.destination === 'ICU' ? (
                    <HeartPulse className="w-5 h-5" />
                  ) : (
                    <BedSingle className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {transferModal.destination === 'ICU'
                      ? t('Transfer to ICU — Confirmation & Critical Admission')
                      : t('Transfer to IPD — Confirmation & Ward Admission')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {transferModal.destination === 'ICU'
                      ? t('Admit acute trauma patient to the Intensive Care Unit.')
                      : t('Admit stabilized emergency patient to Inpatient Department ward.')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCancelTransfer}
                disabled={isTransferring}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4 text-xs overflow-y-auto max-h-[75vh]">
              {/* Error banner if transfer operation fails */}
              {transferError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex items-start gap-2.5 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">{t('Transfer Error:')}</div>
                    <div>{transferError}</div>
                    <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                      {t('Modal remains open so you can review details, adjust bed selection, and retry.')}
                    </div>
                  </div>
                </div>
              )}

              {/* Patient Emergency Record Summary */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">{t('Patient Record')}</span>
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {transferModal.erCase.patientName}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">{t('Master ID')}</span>
                    <span className="font-mono font-bold text-sky-600 dark:text-sky-400">
                      {transferModal.erCase.patientId || t('Auto-assigning ID')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Age / Gender')}</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {transferModal.erCase.age}y &bull; {transferModal.erCase.gender}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Triage Priority')}</span>
                    <span
                      className={`font-bold ${
                        transferModal.erCase.triagePriority === 'Critical'
                          ? 'text-rose-600'
                          : transferModal.erCase.triagePriority === 'High'
                          ? 'text-orange-600'
                          : 'text-amber-600'
                      }`}
                    >
                      {tPriority(transferModal.erCase.triagePriority)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Current ER Bay')}</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {transferModal.erCase.bedNumber || transferModal.erCase.assignedBed}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">{t('Arrival Vitals')}</span>
                    <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {transferModal.erCase.vitals?.bp ? (
                        `BP: ${transferModal.erCase.vitals.bp}`
                      ) : (
                        <span className="italic text-slate-400 font-normal">
                          {t('BP: Not recorded')}
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-700/60">
                  <span className="text-[10px] text-slate-400 block">{t('Chief Complaint')}</span>
                  <p className="font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                    {transferModal.erCase.chiefComplaint}
                  </p>
                </div>
              </div>

              {/* Admission & Destination Details */}
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('Destination Department & Service:')}
                    </label>
                    <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold text-slate-900 dark:text-slate-100">
                      {transferModal.destination === 'ICU'
                        ? t('Intensive Care Unit (ICU)')
                        : t('Inpatient Department (IPD) — General Ward')}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t('Attending Physician:')}
                    </label>
                    <select
                      value={transferDoctorId}
                      onChange={(e) => setTransferDoctorId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                    >
                      <option value="">{t('Keep current attending physician')}</option>
                      {doctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} ({doc.department})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bed Assignment Dropdown */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      {t('Assign Target Bed *')}
                    </label>
                    <span className="text-[10px] text-slate-500">
                      {availableDestinationBeds.length} {t('available in')} {destinationWard}
                    </span>
                  </div>

                  <select
                    value={selectedBedId}
                    onChange={(e) => setSelectedBedId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-semibold"
                  >
                    <option value="">{t('-- Auto-assign first available bed in')} {destinationWard} --</option>
                    {availableDestinationBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bedNumber} &bull; {b.wardType} &bull; {t('Room')} {b.roomNumber} ({tStatus('Available')})
                      </option>
                    ))}
                    {otherAvailableBeds.length > 0 && (
                      <optgroup label={t('Other Hospital Beds')}>
                        {otherAvailableBeds.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.bedNumber} &bull; {b.wardType} &bull; {t('Room')} {b.roomNumber}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* Admission Diagnosis / Clinical Reason */}
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Admission Diagnosis & Clinical Reason *')}
                  </label>
                  <textarea
                    rows={2}
                    value={transferNotes}
                    onChange={(e) => setTransferNotes(e.target.value)}
                    placeholder={t('Enter clinical indication for transfer...')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                  />
                </div>

                {/* Test error handling toggle (for Test 8) */}
                <div className="pt-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300">
                    <input
                      type="checkbox"
                      checked={simulateError}
                      onChange={(e) => setSimulateError(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                    />
                    <span>{t('Simulate transfer failure (for verifying error handling and retry functionality)')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleCancelTransfer}
                disabled={isTransferring}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-xs transition-colors disabled:opacity-50"
              >
                {t('Cancel')}
              </button>

              <button
                type="button"
                onClick={handleConfirmAdmission}
                disabled={isTransferring}
                className={`px-5 py-2 rounded-xl text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 ${
                  isTransferring
                    ? 'opacity-70 cursor-not-allowed bg-slate-500'
                    : transferModal.destination === 'ICU'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-sky-600 hover:bg-sky-700'
                }`}
              >
                {isTransferring ? (
                  <>
                    <Clock className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('Processing...')}</span>
                  </>
                ) : (
                  <span>
                    {transferModal.destination === 'ICU'
                      ? t('Confirm ICU Transfer')
                      : t('Confirm Admission')}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMERGENCY INTAKE MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => {
            if (!isSubmittingIntake) setIsModalOpen(false);
          }}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-rose-50 dark:bg-rose-950/40">
              <h2 className="text-base font-bold text-rose-900 dark:text-rose-100 flex items-center gap-2">
                <Siren className="w-5 h-5 text-rose-600" />
                <span>{t('Immediate Emergency Intake Registration')}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!isSubmittingIntake) setIsModalOpen(false);
                }}
                disabled={isSubmittingIntake}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4 text-xs">
              {intakeError && (
                <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 text-rose-700 dark:text-rose-300">
                  {intakeError}
                </div>
              )}

              {/* Intake Mode Switcher */}
              <div className="flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setIntakeMode('existing')}
                  className={`flex-1 py-1.5 rounded-md font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    intakeMode === 'existing'
                      ? 'bg-white dark:bg-slate-900 text-sky-600 dark:text-sky-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>{t('Existing Hospital Patient')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIntakeMode('new');
                    setSelectedPatientId('');
                    setNewCase((prev) => ({ ...prev, patientName: '', age: 30, gender: 'Male' }));
                  }}
                  className={`flex-1 py-1.5 rounded-md font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors ${
                    intakeMode === 'new'
                      ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>{t('New Trauma / Unknown Walk-in')}</span>
                </button>
              </div>

              {intakeMode === 'existing' && (
                <div className="p-3 bg-sky-50 dark:bg-sky-950/40 rounded-xl border border-sky-200 dark:border-sky-900/60 space-y-2">
                  <label className="block font-semibold text-slate-800 dark:text-slate-200">
                    {t('Search & Select Existing Patient Record:')}
                  </label>
                  <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700">
                    <Search className="w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder={t('Filter by name, ID, or phone...')}
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400 text-xs"
                    />
                  </div>

                  <select
                    value={selectedPatientId}
                    onChange={(e) => handleSelectExistingPatient(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium"
                  >
                    <option value="">{t('-- Choose Patient from Hospital Directory --')}</option>
                    {filteredPatientsForIntake.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName} ({p.id}) &bull; {p.age}y &bull; {p.bloodGroup} &bull; {p.phone}
                      </option>
                    ))}
                  </select>

                  {selectedPatientId && (
                    <div className="flex items-center gap-2 text-[11px] text-sky-700 dark:text-sky-300 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{t('Linked to master record:')} <strong>{selectedPatientId}</strong></span>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Patient Full Name *')}
                </label>
                <input
                  type="text"
                  required
                  value={newCase.patientName}
                  onChange={(e) => setNewCase({ ...newCase, patientName: e.target.value })}
                  placeholder="e.g. Thomas Wayne"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Age')}
                  </label>
                  <input
                    type="number"
                    value={newCase.age}
                    onChange={(e) => setNewCase({ ...newCase, age: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Gender')}
                  </label>
                  <select
                    value={newCase.gender}
                    onChange={(e) => setNewCase({ ...newCase, gender: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Male">{t('Male')}</option>
                    <option value="Female">{t('Female')}</option>
                    <option value="Other">{t('Other')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Triage Priority *')}
                  </label>
                  <select
                    value={newCase.triagePriority}
                    onChange={(e) => setNewCase({ ...newCase, triagePriority: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-slate-800 text-rose-900 dark:text-rose-200 font-bold"
                  >
                    <option value="Critical">{tPriority('Critical')}</option>
                    <option value="High">{tPriority('High')}</option>
                    <option value="Medium">{tPriority('Medium')}</option>
                    <option value="Low">{tPriority('Low')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Chief Complaint / Trauma Mechanism *')}
                </label>
                <textarea
                  rows={2}
                  required
                  value={newCase.chiefComplaint}
                  onChange={(e) => setNewCase({ ...newCase, chiefComplaint: e.target.value })}
                  placeholder="e.g. Blunt abdominal trauma from motor vehicle accident..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Initial Vitals Grid */}
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('On-Arrival Hemodynamic Vitals:')}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400">{t('BP (mmHg)')}</label>
                    <input
                      type="text"
                      value={newCase.vitals.bp}
                      onChange={(e) =>
                        setNewCase({ ...newCase, vitals: { ...newCase.vitals, bp: e.target.value } })
                      }
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">{t('HR (bpm)')}</label>
                    <input
                      type="number"
                      value={newCase.vitals.hr}
                      onChange={(e) =>
                        setNewCase({ ...newCase, vitals: { ...newCase.vitals, hr: Number(e.target.value) } })
                      }
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">{t('SpO2 (%)')}</label>
                    <input
                      type="number"
                      value={newCase.vitals.spo2}
                      onChange={(e) =>
                        setNewCase({ ...newCase, vitals: { ...newCase.vitals, spo2: Number(e.target.value) } })
                      }
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">{t('Bay / Bed')}</label>
                    <input
                      type="text"
                      value={newCase.bedNumber}
                      onChange={(e) => setNewCase({ ...newCase, bedNumber: e.target.value })}
                      className="w-full px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={isSubmittingIntake}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 transition-colors"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingIntake}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold shadow-md transition-colors disabled:opacity-50"
                >
                  {isSubmittingIntake ? t('Registering...') : t('Confirm Emergency Triage')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
