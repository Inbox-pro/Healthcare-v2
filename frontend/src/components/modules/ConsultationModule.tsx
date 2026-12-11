import React, { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import {
  ClipboardEdit,
  User,
  Heart,
  AlertCircle,
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
  FlaskConical,
  ScanLine,
  Stethoscope,
  Pill,
  Save
} from 'lucide-react';
import { consultationsApi } from '../../services/consultationsApi';
import { EmptyState } from '../common/EmptyState';

interface ConsultationModuleProps {
  initialAppointment?: any;
  onPrintDocument: (type: any, data: any, title: string) => void;
  onNavigateToAppointments?: () => void;
}

export const ConsultationModule: React.FC<ConsultationModuleProps> = ({
  initialAppointment,
  onPrintDocument,
  onNavigateToAppointments,
}) => {
  const { t } = useTranslation();
  const {
    patients,
    doctors,
    appointments,
    updateAppointmentStatus,
    medicines,
  } = useHMS();
  const { showToast } = useToast();

  const pickDefaultAppointmentId = () =>
    initialAppointment?.id || appointments.find((a) => a.status === 'In Consultation' || a.status === 'Checked-in')?.id || appointments[0]?.id || '';
  const [selectedApptId, setSelectedApptId] = useState(pickDefaultAppointmentId);

  // Appointments may load after the first render: choose one once they arrive, or when the
  // selected one disappears (e.g. after a refresh).
  useEffect(() => {
    if (selectedApptId && appointments.some((a) => a.id === selectedApptId)) return;
    const next = pickDefaultAppointmentId();
    if (next !== selectedApptId) setSelectedApptId(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointments, initialAppointment?.id, selectedApptId]);

  const currentAppt = appointments.find((a) => a.id === selectedApptId);
  const currentPatient =
    patients.find(
      (p) =>
        p.id === currentAppt?.patientId ||
        p.customId === currentAppt?.patientCustomId ||
        p.customId === currentAppt?.patientId ||
        (p as any)._id === currentAppt?.patientId,
    ) || (currentAppt ? undefined : patients[0]);
  // With an appointment selected, only that appointment's patient may be used: falling back to
  // another patient would file the consultation and prescription under the wrong person.
  const currentDoctor =
    doctors.find(
      (d) =>
        d.id === currentAppt?.doctorId ||
        d.customId === currentAppt?.doctorCustomId ||
        d.customId === currentAppt?.doctorId ||
        (d as any)._id === currentAppt?.doctorId,
    ) || doctors[0];

  const consultationHospitalId = currentAppt?.hospitalId || currentDoctor?.hospitalId;
  const availableMedicines = useMemo(() => {
    if (!consultationHospitalId) return medicines;
    return medicines.filter((m) => !m.hospitalId || m.hospitalId === consultationHospitalId);
  }, [medicines, consultationHospitalId]);

  // Clinical notes state
  const [chiefComplaint, setChiefComplaint] = useState(currentAppt?.reason || '');
  // Follow the selected appointment: a complaint typed for one patient must not carry over to the next.
  useEffect(() => {
    setChiefComplaint(currentAppt?.reason || '');
  }, [currentAppt?.id, currentAppt?.reason]);
  const [clinicalNotes, setClinicalNotes] = useState('Patient reports symptoms worsening in the afternoon. No fever. Normal appetite.');
  const [diagnosis, setDiagnosis] = useState('Essential (primary) hypertension (ICD-10 I10)');
  const [followUpDate, setFollowUpDate] = useState(() =>
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Prescribed medicines state
  const [prescribedMeds, setPrescribedMeds] = useState<Array<{
    medicineId: string;
    medicineName: string;
    dosage: string;
    frequency: string;
    duration: string;
    route: string;
    instructions: string;
  }>>([
    {
      medicineId: availableMedicines[0]?.id || medicines[0]?.id || 'MED-1',
      medicineName: availableMedicines[0]?.name || medicines[0]?.name || 'Amoxicillin 500mg',
      dosage: '500mg',
      frequency: 'TDS (3 times/day)',
      duration: '5 days',
      route: 'Oral',
      instructions: 'Take after meals with water',
    },
  ]);

  // Orders to dispatch
  const [orderBloodTest, setOrderBloodTest] = useState(false);
  const [bloodTestName, setBloodTestName] = useState('Complete Blood Count (CBC)');
  const [orderRadiology, setOrderRadiology] = useState(false);
  const [radiologyTestName, setRadiologyTestName] = useState('Chest X-Ray PA View');

  const handleAddMedicineRow = () => {
    const med = availableMedicines[0] || medicines[0];
    setPrescribedMeds([
      ...prescribedMeds,
      {
        medicineId: med?.id || 'MED-1',
        medicineName: med?.name || 'Paracetamol 650mg',
        dosage: '650mg',
        frequency: 'BD (Twice daily)',
        duration: '3 days',
        route: 'Oral',
        instructions: 'After meals',
      },
    ]);
  };

  const updateMedRow = (index: number, changes: Partial<(typeof prescribedMeds)[number]>) => {
    setPrescribedMeds((prev) => prev.map((row, i) => (i === index ? { ...row, ...changes } : row)));
  };

  const handleRemoveMedicineRow = (index: number) => {
    setPrescribedMeds(prescribedMeds.filter((_, idx) => idx !== index));
  };

  const handleCompleteConsultation = async () => {
    if (!currentPatient || !currentDoctor) return;

    setIsSubmitting(true);
    let createdCustomId = `RX-${Date.now().toString().slice(-6)}`;
    try {
      const patientId = currentPatient.id || currentPatient.customId;
      if (!patientId) {
        throw new Error('The selected patient has no identifier; cannot save the consultation.');
      }

      // Persist Consultation, Prescription, and Orders Atomically via Prisma Transaction
      const finalizePayload = {
        patientId,
        doctorId: currentDoctor.id || currentDoctor.customId,
        appointmentId: currentAppt?.id,
        hospitalId: currentAppt?.hospitalId || currentPatient.hospitalId || currentDoctor.hospitalId,
        department: currentDoctor.department || 'General Medicine',
        date: new Date().toISOString().slice(0, 10),
        chiefComplaint: chiefComplaint || 'Clinical consultation encounter',
        historyOfPresentIllness: clinicalNotes,
        clinicalNotes,
        assessment: clinicalNotes,
        diagnosis: diagnosis || 'Clinical observation',
        treatmentPlan:
          prescribedMeds.length > 0
            ? `Prescribed medications: ${prescribedMeds.map((m) => m.medicineName).join(', ')}`
            : 'Clinical observation and routine monitoring',
        followUpDate,
        status: 'Completed',
        medicines: prescribedMeds.map((m) => ({
          // Real medicine custom ids also start with MED-; the backend matches by id, then
          // customId, then name, so any id is safe to send (an unknown one falls back to the name).
          medicineId: m.medicineId || undefined,
          medicineName: m.medicineName,
          dosage: m.dosage,
          frequency: m.frequency,
          duration: m.duration,
          route: m.route || 'Oral',
          instructions: m.instructions || 'Take as directed',
          quantity: 1,
        })),
        labInvestigations: orderBloodTest
          ? [
              {
                testName: bloodTestName,
                priority: 'Normal',
                category: 'Hematology',
                clinicalNotes: `Clinical consultation order: ${bloodTestName}`,
              },
            ]
          : [],
        radiologyInvestigations: orderRadiology
          ? [
              {
                testName: radiologyTestName,
                modality: 'X-Ray',
                bodyPart: 'Chest',
                priority: 'Routine',
                clinicalIndication: diagnosis || 'Clinical consultation referral',
              },
            ]
          : [],
      };

      const result = await consultationsApi.finalizeConsultation(finalizePayload);

      const savedRx = result?.data?.prescription;
      if (savedRx?.customId) {
        createdCustomId = savedRx.customId;
      } else if (result?.data?.consultation?.customId) {
        createdCustomId = result.data.consultation.customId;
      }

      const rxId = createdCustomId || savedRx?.id || '';
      const rxPayload = {
        id: rxId,
        patientId: currentPatient.id,
        patientName: `${currentPatient.firstName} ${currentPatient.lastName}`,
        doctorId: currentDoctor.id,
        doctorName: currentDoctor.name,
        diagnosis,
        medicines: prescribedMeds.map((m, idx) => ({
          id: savedRx?.items?.[idx]?.id || `RX-ITEM-${idx}`,
          ...m,
        })),
        notes: clinicalNotes,
        status: 'Active' as const,
        dispensed: false,
        date: new Date().toISOString().slice(0, 10),
      };

      // Mark the appointment completed. The consultation is already saved, so a failure here is
      // reported on its own instead of as a failed consultation.
      if (currentAppt) {
        try {
          await updateAppointmentStatus(currentAppt.id, 'Completed');
        } catch (statusErr: any) {
          showToast({
            type: 'warning',
            title: t('Appointment Not Updated'),
            message: statusErr?.message || t('The consultation was saved, but the appointment could not be marked Completed.'),
          });
        }
      }

      showToast({
        type: 'success',
        title: t('Consultation Finalized'),
        message: `${t('Prescription')} ${rxId ? `#${rxId} ` : ''}saved for ${currentPatient.firstName} ${currentPatient.lastName}.`,
      });

      onPrintDocument(
        'prescription',
        rxPayload,
        rxId ? `Prescription #${rxId}` : 'Prescription',
      );
    } catch (err: any) {
      showToast({
        type: 'error',
        title: t('Consultation Save Failed'),
        message: err?.message || t('Failed to save consultation on server. Please retry.'),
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
            <ClipboardEdit className="w-6 h-6 text-sky-600" />
            <span>{t('Doctor Consultation Workstation')}</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {t('Electronic clinical documentation, ICD-10 diagnostic charting, and e-prescriptions.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-slate-500">{t('Active Encounter:')}</label>
          <select
            value={selectedApptId}
            onChange={(e) => setSelectedApptId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold outline-hidden"
          >
            {(appointments.filter((a) => a.status === 'In Consultation' || a.status === 'Checked-in' || a.status === 'Scheduled').length > 0
              ? appointments.filter((a) => a.status === 'In Consultation' || a.status === 'Checked-in' || a.status === 'Scheduled' || a.id === selectedApptId)
              : appointments
            ).map((a) => (
              <option key={a.id} value={a.id}>
                {a.tokenNumber ? `${t('Token #')}${a.tokenNumber} - ` : ''}{a.patientName} ({t(a.status)})
              </option>
            ))}
          </select>
        </div>
      </div>

      {currentPatient && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Patient Summary Card & Allergies */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg">
                  {(currentPatient.firstName || '?').charAt(0)}
                  {(currentPatient.lastName || '').charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    {currentPatient.firstName} {currentPatient.lastName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {currentPatient.age}y &bull; {t(currentPatient.gender)} &bull; {currentPatient.id}
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t('Blood Group:')}</span>
                  <span className="font-bold text-rose-600">{currentPatient.bloodGroup}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t('Contact:')}</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{currentPatient.phone}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t('Prior Hospital Visits:')}</span>
                  <span className="font-semibold">{currentPatient.totalVisits}</span>
                </div>
              </div>

              {/* Documented Allergies */}
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <p className="text-[10px] font-bold text-rose-600 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {t('Allergies Alert')}
                </p>
                <div className="flex flex-wrap gap-1">
                  {(currentPatient.allergies || []).map((a, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200 text-[10px] font-semibold border border-rose-200 dark:border-rose-900"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>

              {/* Chronic Conditions */}
              {(currentPatient.chronicConditions || []).length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                    <Heart className="w-3 h-3" /> {t('Chronic History')}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {(currentPatient.chronicConditions || []).map((c, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-200 text-[10px] font-semibold border border-amber-200 dark:border-amber-900"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Diagnostic Investigations Quick Dispatch */}
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs uppercase tracking-wider">
                {t('Order Diagnostic Investigations')}
              </h4>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={orderBloodTest}
                    onChange={(e) => setOrderBloodTest(e.target.checked)}
                    className="rounded text-sky-600"
                  />
                  <FlaskConical className="w-4 h-4 text-sky-600" />
                  <span>{t('Order Pathology / Lab Test')}</span>
                </label>
                {orderBloodTest && (
                  <select
                    value={bloodTestName}
                    onChange={(e) => setBloodTestName(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="Complete Blood Count (CBC)">Complete Blood Count (CBC)</option>
                    <option value="Comprehensive Metabolic Panel (CMP)">CMP Liver &amp; Kidney</option>
                    <option value="Lipid Panel Profile">Lipid Panel Profile</option>
                    <option value="Glycated Hemoglobin (HbA1c)">HbA1c Blood Sugar</option>
                    <option value="Serum Electrolytes">Serum Electrolytes</option>
                  </select>
                )}
              </div>

              <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 space-y-2">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-xs text-slate-800 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={orderRadiology}
                    onChange={(e) => setOrderRadiology(e.target.checked)}
                    className="rounded text-indigo-600"
                  />
                  <ScanLine className="w-4 h-4 text-indigo-600" />
                  <span>{t('Order Radiology / Medical Imaging')}</span>
                </label>
                {orderRadiology && (
                  <select
                    value={radiologyTestName}
                    onChange={(e) => setRadiologyTestName(e.target.value)}
                    className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 text-xs bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                  >
                    <option value="Chest X-Ray PA View">Chest X-Ray PA View</option>
                    <option value="CT Scan Brain (Non-Contrast)">CT Scan Brain (Non-Contrast)</option>
                    <option value="MRI Lumbar Spine">MRI Lumbar Spine</option>
                    <option value="Ultrasound Abdomen &amp; Pelvis">Ultrasound Abdomen &amp; Pelvis</option>
                    <option value="Echocardiogram 2D">Echocardiogram 2D</option>
                  </select>
                )}
              </div>
            </div>
          </div>

          {/* Center & Right Column: Notes & E-Prescription (2 Columns) */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-850 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <Stethoscope className="w-4 h-4 text-sky-600" />
                <span>{t('Clinical Evaluation & Diagnosis')}</span>
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Chief Complaint & Symptoms')}
                  </label>
                  <textarea
                    rows={2}
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('Primary Clinical Diagnosis (ICD-10)')}
                  </label>
                  <input
                    type="text"
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium text-sky-700 dark:text-sky-300"
                  />
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Physician Examination & Assessment Notes')}
                </label>
                <textarea
                  rows={2}
                  value={clinicalNotes}
                  onChange={(e) => setClinicalNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>

              {/* Prescribed Medications Table */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Pill className="w-4 h-4 text-rose-600" />
                    <span className="font-bold text-slate-800 dark:text-slate-200 text-xs">
                      {t('Prescribed Medications (Rx)')}
                    </span>
                  </div>
                  <button
                    onClick={handleAddMedicineRow}
                    className="flex items-center gap-1 px-2.5 py-1 rounded bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 hover:bg-sky-100 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('Add Medicine')}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {prescribedMeds.map((med, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 grid grid-cols-1 md:grid-cols-6 gap-2 text-xs items-center"
                    >
                      <div className="md:col-span-2">
                        <label className="block text-[10px] text-slate-400">{t('Medicine Name')}</label>
                        <select
                          value={med.medicineId}
                          onChange={(e) => {
                            const pool = availableMedicines.length > 0 ? availableMedicines : medicines;
                            const found = pool.find((m) => m.id === e.target.value);
                            updateMedRow(idx, { medicineId: e.target.value, medicineName: found?.name || '' });
                          }}
                          className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200 font-medium"
                        >
                          {(availableMedicines.length > 0 ? availableMedicines : medicines).map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name} ({m.stockQuantity} {t('in stock')})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400">{t('Frequency')}</label>
                        <select
                          value={med.frequency}
                          onChange={(e) => {
                            updateMedRow(idx, { frequency: e.target.value });
                          }}
                          className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200"
                        >
                          <option value="OD (Once daily)">{t('OD (Once daily)')}</option>
                          <option value="BD (Twice daily)">{t('BD (Twice daily)')}</option>
                          <option value="TDS (3 times/day)">{t('TDS (3 times/day)')}</option>
                          <option value="QID (4 times/day)">{t('QID (4 times/day)')}</option>
                          <option value="SOS / PRN (As needed)">{t('SOS / PRN (As needed)')}</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400">{t('Duration')}</label>
                        <input
                          type="text"
                          value={med.duration}
                          onChange={(e) => {
                            updateMedRow(idx, { duration: e.target.value });
                          }}
                          className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] text-slate-400">{t('Instructions')}</label>
                        <input
                          type="text"
                          value={med.instructions}
                          onChange={(e) => {
                            updateMedRow(idx, { instructions: e.target.value });
                          }}
                          className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-200"
                        />
                      </div>

                      <div className="flex justify-end pt-3">
                        <button
                          onClick={() => handleRemoveMedicineRow(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Follow-up date & Finalize Button */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {t('Recommended Follow-up:')}
                  </span>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs"
                  />
                </div>

                <button
                  onClick={handleCompleteConsultation}
                  disabled={isSubmitting}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs shadow-md transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? t('Saving Prescription...') : t('Finalize Consultation & Issue Rx')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {!currentPatient && (
        <EmptyState
          icon={Stethoscope}
          title={t('No Active Consultation Encounter')}
          description={t('Select an active scheduled encounter from the dropdown above or check in a patient to begin clinical documentation.')}
          actionLabel={onNavigateToAppointments ? t('View Scheduled Appointments') : undefined}
          onAction={onNavigateToAppointments}
        />
      )}
    </div>
  );
};
