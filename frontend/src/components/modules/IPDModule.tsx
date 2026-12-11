import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { InpatientAdmission, WardType, DischargeSummary } from '../../types/hms';
import { ConfirmDialog } from '../common/ConfirmDialog';
import {
  BedSingle,
  Search,
  Plus,
  Hotel,
  Clock,
  LogOut,
  User,
  Stethoscope,
  X,
  Printer,
  CheckCircle2,
  FileText,
  AlertTriangle,
  Calendar,
  Sparkles
} from 'lucide-react';

interface IPDModuleProps {
  onInitiateDischarge?: (admission: any) => void;
  onPrintDocument: (type: any, data: any, title: string) => void;
  initialAdmissionData?: any;
}

export const IPDModule: React.FC<IPDModuleProps> = ({
  onInitiateDischarge,
  onPrintDocument,
  initialAdmissionData,
}) => {
  const { t } = useTranslation();
  const { currentUser } = useAuth();
  const isPatient = currentUser?.role === 'patient';
  const { admissions, admitPatient, dischargeInpatient, beds, patients, doctors } = useHMS();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [selectedWard, setSelectedWard] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Admitted' | 'Discharged'>('Admitted');

  // New Admission modal state
  const [isAdmitModalOpen, setIsAdmitModalOpen] = useState(false);
  const [newAdmission, setNewAdmission] = useState({
    patientId: patients[0]?.id || '',
    doctorId: doctors[0]?.id || '',
    wardType: 'General Ward' as WardType,
    bedId: '',
    admissionDiagnosis: 'Post-operative recovery and IV antibiotic therapy',
    initialDeposit: 500,
    attendantName: 'Family Attendant',
    attendantPhone: '+1 (555) 019-9988',
    insuranceCovered: true,
  });

  // Discharge modal state
  const [dischargingAdmission, setDischargingAdmission] = useState<any | null>(null);
  const [dischargeForm, setDischargeForm] = useState({
    dischargeDate: new Date().toISOString().slice(0, 10),
    conditionAtDischarge: 'Recovered' as DischargeSummary['conditionAtDischarge'],
    finalDiagnosis: '',
    summaryNotes: 'Patient has completed clinical stabilization course. Vitals within normal limits.',
    medications: 'Amoxicillin 500mg TDS x 5 days, Paracetamol 650mg SOS',
    followUpDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    attendingDoctor: 'Dr. Sarah Jenkins, MD',
  });

  // Confirm discharge dialog state
  const [showConfirmDischarge, setShowConfirmDischarge] = useState(false);

  // Available beds for selected ward in admit modal
  const availableBeds = beds.filter(
    (b) => b.wardType === newAdmission.wardType && b.status === 'Available'
  );

  // Auto-fill initial bedId when ward changes or beds change
  useEffect(() => {
    if (availableBeds.length > 0 && !newAdmission.bedId) {
      setNewAdmission((prev) => ({ ...prev, bedId: availableBeds[0].id }));
    }
  }, [newAdmission.wardType, availableBeds.length]);

  // Handle initialAdmissionData from ER transfer
  useEffect(() => {
    if (initialAdmissionData) {
      const pat = patients.find((p) => p.id === initialAdmissionData.patientId) || patients[0];
      setNewAdmission({
        patientId: pat ? pat.id : '',
        doctorId: doctors[0]?.id || '',
        wardType: 'ICU',
        bedId: '',
        admissionDiagnosis: `Emergency Trauma Admission: ${initialAdmissionData.chiefComplaint || 'Acute presentation'}`,
        initialDeposit: 1000,
        attendantName: pat?.emergencyContact?.name || 'Emergency Contact',
        attendantPhone: pat?.emergencyContact?.phone || pat?.phone || '+1 (555) 911-0000',
        insuranceCovered: true,
      });
      setIsAdmitModalOpen(true);
    }
  }, [initialAdmissionData, patients, doctors]);

  // Handle Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isAdmitModalOpen) setIsAdmitModalOpen(false);
        if (dischargingAdmission) {
          setDischargingAdmission(null);
          setShowConfirmDischarge(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAdmitModalOpen, dischargingAdmission]);

  const filtered = admissions.filter((adm) => {
    const matchesSearch =
      search === '' ||
      [adm.patientName, adm.doctorName, adm.admissionDiagnosis || adm.reasonForAdmission, adm.bedNumber, adm.id].some(
        (field) => String(field ?? '').toLowerCase().includes(search.toLowerCase())
      );

    const matchesWard = selectedWard === 'all' || (adm.wardType || adm.ward) === selectedWard;
    const matchesStatus = statusFilter === 'all' || adm.status === statusFilter;

    return matchesSearch && matchesWard && matchesStatus;
  });

  const activeAdmissionsCount = admissions.filter((a) => a.status === 'Admitted').length;
  const dischargedCount = admissions.filter((a) => a.status === 'Discharged').length;

  const handleOpenAdmitModal = () => {
    const defaultPat = patients[0];
    const defaultDoc = doctors[0];
    const firstAvail = beds.find((b) => b.wardType === 'General Ward' && b.status === 'Available') || beds[0];

    setNewAdmission({
      patientId: defaultPat?.id || '',
      doctorId: defaultDoc?.id || '',
      wardType: 'General Ward',
      bedId: firstAvail ? firstAvail.id : '',
      admissionDiagnosis: 'Post-operative recovery and IV antibiotic therapy',
      initialDeposit: 500,
      attendantName: defaultPat?.emergencyContact?.name || 'Attendant',
      attendantPhone: defaultPat?.emergencyContact?.phone || defaultPat?.phone || '+1 (555) 019-9988',
      insuranceCovered: true,
    });
    setIsAdmitModalOpen(true);
  };

  const handleAdmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const pat = patients.find((p) => p.id === newAdmission.patientId);
    const doc = doctors.find((d) => d.id === newAdmission.doctorId);

    if (!pat || !doc) {
      showToast({ type: 'error', title: 'Error', message: 'Please select a valid patient and doctor.' });
      return;
    }

    const targetBed = beds.find((b) => b.id === newAdmission.bedId) || availableBeds[0];
    if (!targetBed) {
      showToast({ type: 'error', title: 'No Bed Available', message: 'Please select an available bed in this ward.' });
      return;
    }

    try {
      await admitPatient({
        patientId: pat.id,
        doctorId: doc.id,
        wardType: newAdmission.wardType,
        bedId: targetBed.id,
        reason: newAdmission.admissionDiagnosis,
        attendantName: newAdmission.attendantName,
        attendantPhone: newAdmission.attendantPhone,
        insuranceCovered: newAdmission.insuranceCovered,
      });

      showToast({
        type: 'success',
        title: 'Inpatient Admitted',
        message: `${pat.firstName} admitted to ${newAdmission.wardType} (${targetBed.bedNumber}).`,
      });

      setIsAdmitModalOpen(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Admission Failed'),
        message: err?.message || t('Failed to admit patient.'),
      });
    }
  };

  // Open Discharge Form
  const handleStartDischarge = (adm: any) => {
    setDischargingAdmission(adm);
    setDischargeForm({
      dischargeDate: new Date().toISOString().slice(0, 10),
      conditionAtDischarge: 'Recovered',
      // Prefilled from the admission so the clinician confirms or corrects it; never invented.
      finalDiagnosis: adm.admissionDiagnosis || adm.reasonForAdmission || '',
      summaryNotes: `Inpatient course completed for ${adm.admissionDiagnosis || adm.reasonForAdmission || 'admission'}. Vital signs stable.`,
      medications: 'Oral medications as prescribed in discharge prescription.',
      followUpDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      attendingDoctor: adm.doctorName || 'Dr. Sarah Jenkins, MD',
    });
    setShowConfirmDischarge(false);
  };

  // Execute Discharge
  const handleConfirmDischarge = async () => {
    if (!dischargingAdmission) return;

    // The backend requires a non-empty final diagnosis on every discharge summary.
    const finalDiagnosis = dischargeForm.finalDiagnosis.trim();
    if (!finalDiagnosis) {
      setShowConfirmDischarge(false);
      showToast({
        type: 'error',
        title: t('Final diagnosis required'),
        message: t('Enter the final diagnosis before discharging the patient.'),
      });
      return;
    }

    // No fallback to another bed: freeing an unrelated bed would be worse than freeing none.
    const targetBed = beds.find(
      (b) => b.bedNumber === dischargingAdmission.bedNumber || b.patientId === dischargingAdmission.patientId
    );

    // Field names follow DischargeSummary (and the discharge print view): treatmentSummary and
    // postDischargeMedications; the old summary/medications keys were dropped and replaced
    // by boilerplate text.
    try {
      await dischargeInpatient(dischargingAdmission.id, targetBed?.id || '', {
        patientId: dischargingAdmission.patientId,
        patientName: dischargingAdmission.patientName,
        admissionDate: dischargingAdmission.admissionDate,
        dischargeDate: dischargeForm.dischargeDate,
        attendingDoctor: dischargeForm.attendingDoctor,
        conditionAtDischarge: dischargeForm.conditionAtDischarge,
        finalDiagnosis,
        dischargeDiagnosis: finalDiagnosis,
        treatmentSummary: dischargeForm.summaryNotes,
        summary: dischargeForm.summaryNotes,
        postDischargeMedications: dischargeForm.medications,
        followUpAdvice: `Review in OPD on ${dischargeForm.followUpDate}. Seek emergency attention if pain or fever occurs.`,
        followUpDate: dischargeForm.followUpDate,
      });

      showToast({
        type: 'success',
        title: 'Inpatient Discharged',
        message: `${dischargingAdmission.patientName} has been discharged. Bed ${dischargingAdmission.bedNumber} marked for cleaning.`,
      });
    } catch (err: any) {
      setShowConfirmDischarge(false);
      showToast({
        type: 'error',
        title: t('Discharge Failed'),
        message: err?.message || t('Failed to discharge patient.'),
      });
      return;
    }

    const dischargedData = {
      ...dischargingAdmission,
      status: 'Discharged',
      dischargeDate: dischargeForm.dischargeDate,
      conditionAtDischarge: dischargeForm.conditionAtDischarge,
      finalDiagnosis,
      treatmentSummary: dischargeForm.summaryNotes,
      summary: dischargeForm.summaryNotes,
      postDischargeMedications: dischargeForm.medications,
      followUpDate: dischargeForm.followUpDate,
      doctorName: dischargeForm.attendingDoctor,
    };

    setDischargingAdmission(null);
    setShowConfirmDischarge(false);

    // Prompt print discharge summary
    onPrintDocument('discharge_summary', dischargedData, `Discharge Summary - ${dischargedData.patientName}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <BedSingle className="w-6 h-6 text-sky-600" />
            <span>
              {isPatient
                ? t('My Inpatient (IPD) Admissions & Bed Stays')
                : t('Inpatient Department (IPD) Admissions')}
            </span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {isPatient
              ? t('Hospitalization records, attending physician, assigned room/bed, and discharge summaries.')
              : t('Active ward stays, consultant physician rounds, clinical vitals, and formal discharge processing.')}
          </p>
        </div>

        {!isPatient && (
          <button
            onClick={handleOpenAdmitModal}
            id="btn-new-admission"
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-xs transition-colors self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t('New Inpatient Admission')}</span>
          </button>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-850 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="flex items-center gap-2 flex-1 min-w-[240px] max-w-sm bg-slate-50 dark:bg-slate-800 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder={t('Search inpatient by name, doctor, bed, diagnosis...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent border-none outline-hidden text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Tabs */}
          <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
            <button
              onClick={() => setStatusFilter('Admitted')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-colors ${
                statusFilter === 'Admitted'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {t('Active Inpatients')} ({activeAdmissionsCount})
            </button>
            <button
              onClick={() => setStatusFilter('Discharged')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-colors ${
                statusFilter === 'Discharged'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {t('Discharged')} ({dischargedCount})
            </button>
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md font-semibold text-xs transition-colors ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white dark:bg-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {t('All')} ({admissions.length})
            </button>
          </div>

          <select
            value={selectedWard}
            onChange={(e) => setSelectedWard(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 outline-hidden"
          >
            <option value="all">{t('All Wards')}</option>
            <option value="ICU">ICU</option>
            <option value="General Ward">{t('General Ward')}</option>
            <option value="Private Room">{t('Private Rooms')}</option>
            <option value="Semi-Private">{t('Semi-Private')}</option>
          </select>
        </div>
      </div>

      {/* Inpatient Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 text-xs">
        {filtered.length === 0 ? (
          <div className="col-span-full text-center py-12 bg-white dark:bg-slate-850 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400">
            {t('No inpatient admissions found matching current filter criteria.')}
          </div>
        ) : (
          filtered.map((adm) => (
            <div
              key={adm.id}
              className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow"
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <span className="font-mono text-[10px] text-slate-400">{adm.id}</span>
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
                      {adm.patientName}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {adm.age}y &bull; {t(adm.gender)} &bull; {t('ID')}: {adm.patientId}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-mono font-bold text-xs inline-block">
                      {adm.bedNumber}
                    </span>
                    <p className="text-[10px] text-slate-400 mt-1">{t(adm.ward || adm.wardType || '')}</p>
                  </div>
                </div>

                {/* Details */}
                <div className="mt-3 space-y-2">
                  <div>
                    <span className="text-[10px] text-slate-400">{t('Primary Admission Diagnosis')}</span>
                    <p className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                      {adm.admissionDiagnosis || adm.reasonForAdmission}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    <Stethoscope className="w-3.5 h-3.5 text-sky-600 flex-shrink-0" />
                    <span>{t('Attending:')} <strong>{adm.doctorName}</strong></span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div>
                      <span className="text-[10px] text-slate-400">{t('Admission Date')}</span>
                      <p className="font-mono text-slate-700 dark:text-slate-300">
                        {adm.admissionDate}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400">{t('Initial Deposit')}</span>
                      <p className="font-mono font-bold text-emerald-600">
                        ${adm.initialDeposit || 500}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                    adm.status === 'Admitted'
                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  }`}
                >
                  {tStatus(adm.status)}
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      onPrintDocument(
                        'discharge_summary',
                        adm,
                        `Inpatient Record - ${adm.patientName}`
                      )
                    }
                    title={t('Print Admission Summary')}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Printer className="w-3.5 h-3.5" />
                  </button>

                  {!isPatient && adm.status === 'Admitted' && (
                    <button
                      onClick={() => handleStartDischarge(adm)}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold text-xs shadow-xs transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{t('Initiate Discharge')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* New Inpatient Admission Modal */}
      {isAdmitModalOpen && (
        <div
          id="admit-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setIsAdmitModalOpen(false)}
        >
          <div
            id="admit-modal-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <BedSingle className="w-5 h-5 text-sky-600" />
                <span>{t('Inpatient Ward Admission Form')}</span>
              </h2>
              <button
                onClick={() => setIsAdmitModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdmitSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Select Patient *')}
                  </label>
                  <select
                    value={newAdmission.patientId}
                    onChange={(e) => setNewAdmission({ ...newAdmission, patientId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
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
                    {t('Attending Physician *')}
                  </label>
                  <select
                    value={newAdmission.doctorId}
                    onChange={(e) => setNewAdmission({ ...newAdmission, doctorId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.specialization})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Ward Department')}
                  </label>
                  <select
                    value={newAdmission.wardType}
                    onChange={(e) =>
                      setNewAdmission({
                        ...newAdmission,
                        wardType: e.target.value as WardType,
                        bedId: '',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="General Ward">{t('General Ward')}</option>
                    <option value="ICU">ICU</option>
                    <option value="Private Room">{t('Private Rooms')}</option>
                    <option value="Semi-Private">{t('Semi-Private')}</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Available Bed Assignment *')}
                  </label>
                  <select
                    value={newAdmission.bedId}
                    onChange={(e) => setNewAdmission({ ...newAdmission, bedId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono font-bold"
                  >
                    {availableBeds.length === 0 ? (
                      <option value="">{t('No Available Beds in this Ward')}</option>
                    ) : (
                      availableBeds.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.bedNumber} ({b.roomNumber}) - ${b.dailyRate}/day
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Reason for Admission / Clinical Diagnosis *')}
                </label>
                <textarea
                  rows={2}
                  required
                  value={newAdmission.admissionDiagnosis}
                  onChange={(e) =>
                    setNewAdmission({ ...newAdmission, admissionDiagnosis: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Guardian / Attendant Name')}
                  </label>
                  <input
                    type="text"
                    value={newAdmission.attendantName}
                    onChange={(e) =>
                      setNewAdmission({ ...newAdmission, attendantName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Attendant Phone')}
                  </label>
                  <input
                    type="text"
                    value={newAdmission.attendantPhone}
                    onChange={(e) =>
                      setNewAdmission({ ...newAdmission, attendantPhone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Admission Deposit ($)')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newAdmission.initialDeposit}
                    onChange={(e) =>
                      setNewAdmission({ ...newAdmission, initialDeposit: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono font-bold"
                  />
                </div>

                <div className="flex items-center pt-5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newAdmission.insuranceCovered}
                      onChange={(e) =>
                        setNewAdmission({ ...newAdmission, insuranceCovered: e.target.checked })
                      }
                      className="rounded text-sky-600 w-4 h-4"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {t('TPA / Health Insurance Covered')}
                    </span>
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdmitModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={availableBeds.length === 0}
                  className="px-5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold shadow-xs transition-colors"
                >
                  {t('Confirm Inpatient Admission')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Discharge Process Modal */}
      {dischargingAdmission && (
        <div
          id="discharge-modal-backdrop"
          className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
          onClick={() => setDischargingAdmission(null)}
        >
          <div
            id="discharge-modal-container"
            className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 dark:border-slate-800 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <LogOut className="w-5 h-5 text-amber-600" />
                  <span>{t('Clinical Discharge Processing')}</span>
                </h2>
                <p className="text-xs text-slate-500">
                  {t('Patient')}: <strong className="text-slate-900 dark:text-slate-100">{dischargingAdmission.patientName}</strong> &bull; Bed {dischargingAdmission.bedNumber}
                </p>
              </div>
              <button
                onClick={() => setDischargingAdmission(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setShowConfirmDischarge(true);
              }}
              className="p-6 space-y-4 text-xs"
            >
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Discharge Date *')}
                  </label>
                  <input
                    type="date"
                    required
                    value={dischargeForm.dischargeDate}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, dischargeDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Condition at Discharge *')}
                  </label>
                  <select
                    value={dischargeForm.conditionAtDischarge}
                    onChange={(e) =>
                      setDischargeForm({
                        ...dischargeForm,
                        conditionAtDischarge: e.target.value as DischargeSummary['conditionAtDischarge'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Recovered">{t('Recovered / Normal')}</option>
                    <option value="Stable">{t('Stable')}</option>
                    <option value="Referred">{t('Referred to Higher Center')}</option>
                    <option value="Against Medical Advice (LAMA)">{t('Against Medical Advice (LAMA)')}</option>
                    <option value="Deceased">{t('Deceased')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="discharge-final-diagnosis"
                  className="block font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t('Final Diagnosis *')}
                </label>
                <input
                  id="discharge-final-diagnosis"
                  type="text"
                  required
                  value={dischargeForm.finalDiagnosis}
                  onChange={(e) => setDischargeForm({ ...dischargeForm, finalDiagnosis: e.target.value })}
                  placeholder={t('e.g. Community-acquired pneumonia, resolved')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Clinical Course & Discharge Summary Notes *')}
                </label>
                <textarea
                  rows={3}
                  required
                  value={dischargeForm.summaryNotes}
                  onChange={(e) => setDischargeForm({ ...dischargeForm, summaryNotes: e.target.value })}
                  placeholder={t('Summary of inpatient stay, treatments administered, clinical improvement...')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Take-Home Medications & Dosage')}
                </label>
                <input
                  type="text"
                  value={dischargeForm.medications}
                  onChange={(e) => setDischargeForm({ ...dischargeForm, medications: e.target.value })}
                  placeholder={t('e.g. Paracetamol 650mg TDS, Amoxicillin 500mg BD x 5 days')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('OPD Follow-Up Date')}
                  </label>
                  <input
                    type="date"
                    value={dischargeForm.followUpDate}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, followUpDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Authorizing Doctor')}
                  </label>
                  <input
                    type="text"
                    required
                    value={dischargeForm.attendingDoctor}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, attendingDoctor: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900/60 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                  Confirming discharge will mark this inpatient admission as <strong>{tStatus('Discharged')}</strong> and switch bed <strong>{dischargingAdmission.bedNumber}</strong> to <strong>{tStatus('Cleaning')}</strong> status.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDischargingAdmission(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-process-discharge"
                  className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold shadow-xs transition-colors flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>{t('Process Discharge & Free Bed')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog before Finalizing Discharge */}
      <ConfirmDialog
        isOpen={showConfirmDischarge}
        title={t('Confirm Inpatient Discharge')}
        message={`Are you sure you want to finalize discharge for ${dischargingAdmission?.patientName}? Bed ${dischargingAdmission?.bedNumber} will be released for cleaning.`}
        confirmText={t('Finalize Discharge')}
        cancelText={t('Review Form')}
        variant="warning"
        onConfirm={handleConfirmDischarge}
        onCancel={() => setShowConfirmDischarge(false)}
      />
    </div>
  );
};
