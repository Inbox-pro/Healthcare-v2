import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { BloodGroup } from '../../types/hms';
import { UNSTOCKED_BLOOD_ID_PREFIX } from '../../services/bloodBankApi';
import { useEnsureSelection } from '../../hooks/useEnsureSelection';
import {
  Droplet,
  HeartHandshake,
  AlertTriangle,
  Plus,
  Send,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Activity,
  User,
  Clock,
  Search,
  Filter
} from 'lucide-react';

export const BloodBankModule: React.FC = () => {
  const { t } = useTranslation();
  const { bloodStock, updateBloodStock, patients, doctors } = useHMS();
  const { showToast } = useToast();

  const [isRequisitionModalOpen, setIsRequisitionModalOpen] = useState(false);
  const [isDonorModalOpen, setIsDonorModalOpen] = useState(false);

  // Requisition Form
  const [reqForm, setReqForm] = useState({
    patientId: patients[0]?.id || '',
    bloodGroup: 'O+' as BloodGroup,
    units: 1,
    department: 'Emergency & Trauma',
    urgency: 'Immediate (STAT)',
    doctorId: doctors[0]?.id || '',
    notes: 'Urgent cross-match and issue for clinical procedure',
  });
  // Patients and doctors load after the first render; keep the requisition pointing at real ones.
  useEnsureSelection(reqForm.patientId, (patientId) => setReqForm((prev) => ({ ...prev, patientId })), patients, (p) => p.id);
  useEnsureSelection(reqForm.doctorId, (doctorId) => setReqForm((prev) => ({ ...prev, doctorId })), doctors, (d) => d.id);

  // Donor Form
  const [donorForm, setDonorForm] = useState({
    donorName: '',
    phone: '',
    bloodGroup: 'O+' as BloodGroup,
    units: 1,
    hemoglobin: '14.2 g/dL',
    screeningPassed: true,
  });

  const bloodGroups: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

  const totalUnits = bloodStock.reduce((acc, b) => acc + b.unitsAvailable, 0);
  const totalReserved = bloodStock.reduce((acc, b) => acc + b.unitsReserved, 0);

  const handleIssueRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchingStock = bloodStock.filter((b) => b.bloodGroup === reqForm.bloodGroup);
    const totalAvailable = matchingStock.reduce((sum, b) => sum + (Number(b.unitsAvailable) || 0), 0);
    if (matchingStock.length === 0 || totalAvailable < reqForm.units) {
      showToast({
        type: 'error',
        title: 'Insufficient Blood Stock',
        message: `Insufficient units for blood group ${reqForm.bloodGroup}. Available: ${totalAvailable}`,
      });
      return;
    }

    try {
      let remaining = reqForm.units;
      for (const item of matchingStock) {
        if (remaining <= 0) break;
        const avail = Number(item.unitsAvailable) || 0;
        if (avail <= 0) continue;
        const take = Math.min(avail, remaining);
        await updateBloodStock(item.id, -take);
        remaining -= take;
      }
      showToast({
        type: 'success',
        title: 'Blood Units Issued',
        message: `Successfully issued ${reqForm.units} unit(s) of ${reqForm.bloodGroup} for ${reqForm.department}!`,
      });
      setIsRequisitionModalOpen(false);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Requisition Failed',
        message: err?.message || 'Failed to issue blood units on server.',
      });
    }
  };

  const handleRecordDonation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donorForm.donorName || !donorForm.phone) {
      showToast({
        type: 'error',
        title: 'Missing Details',
        message: 'Please provide donor name and contact number',
      });
      return;
    }
    const stockItem = bloodStock.find((b) => b.bloodGroup === donorForm.bloodGroup);
    const targetId = stockItem ? stockItem.id : `${UNSTOCKED_BLOOD_ID_PREFIX}${donorForm.bloodGroup}`;
    try {
      await updateBloodStock(targetId, donorForm.units);
      showToast({
        type: 'success',
        title: 'Donation Recorded',
        message: `Recorded donation of ${donorForm.units} unit(s) of ${donorForm.bloodGroup} from ${donorForm.donorName}!`,
      });
      setIsDonorModalOpen(false);
      setDonorForm({
        donorName: '',
        phone: '',
        bloodGroup: 'O+',
        units: 1,
        hemoglobin: '14.2 g/dL',
        screeningPassed: true,
      });
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Donation Save Failed',
        message: err?.message || 'Failed to record blood donation on server.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Overview */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Droplet className="w-7 h-7 text-rose-600 fill-rose-600" />
            {t('Hospital Blood Bank & Transfusion Service')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Real-time blood component inventory, donor records, and cross-match requisitions.')}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsDonorModalOpen(true)}
            className="px-4 py-2.5 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 text-rose-700 dark:text-rose-300 font-semibold rounded-xl text-sm transition-all border border-rose-200 dark:border-rose-900/60 flex items-center space-x-2"
          >
            <HeartHandshake className="w-4 h-4 text-rose-600" />
            <span>{t('Record Donor')}</span>
          </button>
          <button
            onClick={() => setIsRequisitionModalOpen(true)}
            className="px-4 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md flex items-center space-x-2"
          >
            <Plus className="w-4 h-4" />
            <span>{t('Issue Blood Requisition')}</span>
          </button>
        </div>
      </div>

      {/* Stock Summary Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Total Available Units')}</p>
          <h3 className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">{totalUnits} {t('Units')}</h3>
          <p className="text-xs text-slate-500 mt-1">{t('Across 8 blood groups')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Reserved Units')}</p>
          <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{totalReserved} {t('Units')}</h3>
          <p className="text-xs text-slate-500 mt-1">{t('Pre-allocated for OT / ICU')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Universal Donor (O-)')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {bloodStock.find(b => b.bloodGroup === 'O-')?.unitsAvailable || 0} {t('Units')}
          </h3>
          <p className="text-xs text-rose-500 font-semibold mt-1">{t('Emergency Reserve')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Universal Recipient (AB+)')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {bloodStock.find(b => b.bloodGroup === 'AB+')?.unitsAvailable || 0} {t('Units')}
          </h3>
          <p className="text-xs text-emerald-500 font-semibold mt-1">{t('Adequate Reserve')}</p>
        </div>
      </div>

      {/* 8 Blood Groups Inventory Grid */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-4">{t('Blood Groups Inventory Status')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {bloodStock.map((b) => {
            const isLow = b.unitsAvailable < 5;
            const isCritical = b.unitsAvailable < 2;
            return (
              <div
                key={b.id}
                className={`p-4 rounded-2xl border transition-all ${
                  isCritical
                    ? 'border-red-300 dark:border-red-800 bg-red-50/50 dark:bg-red-950/20'
                    : isLow
                    ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-700/30'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-2xl font-extrabold text-slate-900 dark:text-white font-mono">
                    {b.bloodGroup}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                      isCritical
                        ? 'bg-red-100 text-red-700 dark:bg-red-900/50 dark:text-red-300'
                        : isLow
                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                    }`}
                  >
                    {isCritical ? t('Critical') : isLow ? t('Low Stock') : t('Optimal')}
                  </span>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>{t('Available:')}</span>
                    <strong className="text-slate-900 dark:text-white font-mono text-sm">{b.unitsAvailable} {t('Units')}</strong>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>{t('Reserved:')}</span>
                    <span>{b.unitsReserved} {t('Units')}</span>
                  </div>
                  <div className="flex justify-between text-slate-500">
                    <span>{t('Active Donors:')}</span>
                    <span>{b.donorCount}</span>
                  </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 flex justify-between">
                  <button
                    onClick={() => {
                      setReqForm(prev => ({ ...prev, bloodGroup: b.bloodGroup }));
                      setIsRequisitionModalOpen(true);
                    }}
                    className="text-xs text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                  >
                    {t('Request')}
                  </button>
                  <button
                    onClick={() => {
                      setDonorForm(prev => ({ ...prev, bloodGroup: b.bloodGroup }));
                      setIsDonorModalOpen(true);
                    }}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {t('+ Add Donor')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Compatibility Matrix Guide */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 shadow-sm">
        <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          {t('Clinical Transfusion Compatibility Matrix (RBCs)')}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
          {t('Red Blood Cell compatibility protocol for emergency transfusions.')}
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 font-semibold uppercase">
              <tr>
                <th className="px-4 py-2.5">{t('Recipient Blood Group')}</th>
                <th className="px-4 py-2.5">{t('Compatible RBC Donors')}</th>
                <th className="px-4 py-2.5">{t('Incompatible Donors')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {[
                { r: 'O-', canReceive: 'O-', cannotReceive: t('All other groups') },
                { r: 'O+', canReceive: 'O+, O-', cannotReceive: 'A+, A-, B+, B-, AB+, AB-' },
                { r: 'A-', canReceive: 'A-, O-', cannotReceive: 'A+, B+, B-, AB+, AB-, O+' },
                { r: 'A+', canReceive: 'A+, A-, O+, O-', cannotReceive: 'B+, B-, AB+, AB-' },
                { r: 'B-', canReceive: 'B-, O-', cannotReceive: 'A+, A-, B+, AB+, AB-, O+' },
                { r: 'B+', canReceive: 'B+, B-, O+, O-', cannotReceive: 'A+, A-, AB+, AB-' },
                { r: 'AB-', canReceive: 'AB-, A-, B-, O-', cannotReceive: 'AB+, A+, B+, O+' },
                { r: 'AB+', canReceive: t('Universal Recipient (All Groups)'), cannotReceive: t('None') },
              ].map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                  <td className="px-4 py-2.5 font-bold font-mono text-slate-900 dark:text-white">{row.r}</td>
                  <td className="px-4 py-2.5 text-emerald-600 font-medium">{row.canReceive}</td>
                  <td className="px-4 py-2.5 text-rose-500">{row.cannotReceive}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Issue Blood Requisition */}
      {isRequisitionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t('Issue Blood Unit Requisition')}</h3>
            <p className="text-xs text-slate-500 mb-4">{t('Allocate tested blood units for clinical transfusion.')}</p>

            <form onSubmit={handleIssueRequisition} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Patient')}</label>
                <select
                  value={reqForm.patientId}
                  onChange={(e) => setReqForm({ ...reqForm, patientId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.id}) — {t('Blood Group')}: {p.bloodGroup}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Blood Group')}</label>
                  <select
                    value={reqForm.bloodGroup}
                    onChange={(e) => setReqForm({ ...reqForm, bloodGroup: e.target.value as BloodGroup })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-bold font-mono"
                  >
                    {bloodGroups.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Units (Bags)')}</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={reqForm.units}
                    onChange={(e) => setReqForm({ ...reqForm, units: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Department')}</label>
                  <select
                    value={reqForm.department}
                    onChange={(e) => setReqForm({ ...reqForm, department: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="Emergency & Trauma">{t('Emergency & Trauma')}</option>
                    <option value="Operation Theatre (OT)">{t('Operation Theatre (OT)')}</option>
                    <option value="Intensive Care Unit (ICU)">{t('Intensive Care Unit (ICU)')}</option>
                    <option value="General Inpatient Ward">{t('General Inpatient Ward')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Urgency')}</label>
                  <select
                    value={reqForm.urgency}
                    onChange={(e) => setReqForm({ ...reqForm, urgency: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="Immediate (STAT)">{t('Immediate (STAT)')}</option>
                    <option value="Urgent (< 2 Hours)">{t('Urgent (< 2 Hours)')}</option>
                    <option value="Routine / Elective">{t('Routine / Elective')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Clinical Notes')}</label>
                <textarea
                  rows={2}
                  value={reqForm.notes}
                  onChange={(e) => setReqForm({ ...reqForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm resize-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsRequisitionModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-md"
                >
                  {t('Confirm Blood Issue')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Record Donor */}
      {isDonorModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t('Record Blood Donation')}</h3>
            <p className="text-xs text-slate-500 mb-4">{t('Register new donor and add tested unit to inventory.')}</p>

            <form onSubmit={handleRecordDonation} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Donor Full Name')}</label>
                <input
                  type="text"
                  required
                  placeholder={t('Donor Full Name')}
                  value={donorForm.donorName}
                  onChange={(e) => setDonorForm({ ...donorForm, donorName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Phone Number')}</label>
                  <input
                    type="tel"
                    required
                    placeholder="+1 (555) 234-5678"
                    value={donorForm.phone}
                    onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Blood Group')}</label>
                  <select
                    value={donorForm.bloodGroup}
                    onChange={(e) => setDonorForm({ ...donorForm, bloodGroup: e.target.value as BloodGroup })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-bold font-mono"
                  >
                    {bloodGroups.map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Units Collected')}</label>
                  <input
                    type="number"
                    min={1}
                    max={2}
                    value={donorForm.units}
                    onChange={(e) => setDonorForm({ ...donorForm, units: parseInt(e.target.value) || 1 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Hemoglobin Level')}</label>
                  <input
                    type="text"
                    value={donorForm.hemoglobin}
                    onChange={(e) => setDonorForm({ ...donorForm, hemoglobin: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs flex items-center space-x-2 text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{t('Infectious disease screening passed (HIV, Hep B/C, Syphilis, Malaria).')}</span>
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsDonorModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-xl shadow-md"
                >
                  {t('Add to Blood Stock')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
