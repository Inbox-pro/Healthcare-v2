import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tStatus } from '../../i18n';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { InsuranceClaim, ClaimStatus } from '../../types/hms';
import { useEnsureSelection } from '../../hooks/useEnsureSelection';
import {
  ShieldCheck,
  Plus,
  Search,
  Filter,
  DollarSign,
  FileCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  Building2,
  Calendar,
  FileText
} from 'lucide-react';

export const InsuranceClaimsModule: React.FC = () => {
  const { t } = useTranslation();
  const { insuranceClaims, addInsuranceClaim, updateClaimStatus, patients, bills } = useHMS();
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [selectedClaimForReview, setSelectedClaimForReview] = useState<InsuranceClaim | null>(null);

  // Submit Claim Form
  const [claimForm, setClaimForm] = useState({
    patientId: patients[0]?.id || '',
    insuranceCompany: 'BlueCross BlueShield TPA',
    policyNumber: 'BCBS-889210-A',
    treatmentType: 'IPD Surgeries' as InsuranceClaim['treatmentType'],
    claimAmount: 2450,
    approvedAmount: 0,
    status: 'Submitted' as ClaimStatus,
    tpaRemarks: 'Inpatient surgical pre-authorization documents verified',
  });

  // Review Form
  const [reviewForm, setReviewForm] = useState({
    status: 'Approved' as ClaimStatus,
    approvedAmount: 0,
    remarks: 'Claim adjudicated and pre-approved per tariff policy',
  });
  const [isReviewing, setIsReviewing] = useState(false);

  // Patients load after the first render; keep the claim form pointing at a real patient.
  useEnsureSelection(claimForm.patientId, (patientId) => setClaimForm((prev) => ({ ...prev, patientId })), patients, (p) => p.id);

  const query = search.toLowerCase();
  const filteredClaims = insuranceClaims.filter((c) => {
    const matchesSearch =
      search === '' ||
      [c.claimNumber, c.patientName, c.insuranceCompany, c.policyNumber].some((field) =>
        String(field ?? '').toLowerCase().includes(query)
      );

    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const totalClaimValue = insuranceClaims.reduce((acc, c) => acc + (c.claimAmount || 0), 0);
  const totalApprovedValue = insuranceClaims.reduce((acc, c) => acc + (c.approvedAmount || 0), 0);
  const pendingCount = insuranceClaims.filter(c => c.status === 'Submitted' || c.status === 'Under Review').length;
  const approvedCount = insuranceClaims.filter(c => c.status === 'Approved' || c.status === 'Settled').length;

  const handleSubmitClaim = (e: React.FormEvent) => {
    e.preventDefault();
    // No fallback to another patient: a claim filed under the wrong person is worse than none.
    const p = patients.find(pat => pat.id === claimForm.patientId);
    if (!p) {
      showToast({ type: 'error', title: 'Patient Required', message: 'Select the patient this claim is for.' });
      return;
    }

    addInsuranceClaim({
      patientId: p.id,
      patientName: `${p.firstName} ${p.lastName}`,
      insuranceCompany: claimForm.insuranceCompany,
      policyNumber: claimForm.policyNumber,
      treatmentType: claimForm.treatmentType,
      claimAmount: claimForm.claimAmount,
      approvedAmount: 0,
      status: 'Submitted',
      tpaRemarks: claimForm.tpaRemarks,
    });

    showToast({
      type: 'success',
      title: 'Claim Submitted',
      message: `Insurance claim submitted for ${p.firstName} ${p.lastName}!`,
    });
    setIsSubmitModalOpen(false);
  };

  const handleReviewClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClaimForReview || isReviewing) return;

    setIsReviewing(true);
    try {
      await updateClaimStatus(selectedClaimForReview.id, reviewForm.status, reviewForm.approvedAmount, reviewForm.remarks);
      showToast({
        type: 'success',
        title: 'Claim Adjudicated',
        message: `Claim ${selectedClaimForReview.claimNumber} updated to ${reviewForm.status}!`,
      });
      setSelectedClaimForReview(null);
    } catch (err: any) {
      showToast({
        type: 'error',
        title: 'Adjudication Failed',
        message: err?.message || `Claim ${selectedClaimForReview.claimNumber} could not be updated.`,
      });
    } finally {
      setIsReviewing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-600" />
            {t('TPA Insurance Claims & Pre-Authorizations')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            {t('Cashless hospitalization approvals, claim adjudications, and TPA settlements.')}
          </p>
        </div>

        <button
          onClick={() => setIsSubmitModalOpen(true)}
          className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-sm transition-all shadow-md flex items-center space-x-2"
        >
          <Plus className="w-4 h-4" />
          <span>{t('Submit New Claim')}</span>
        </button>
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Total Claims Filed')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{insuranceClaims.length} {t('Claims')}</h3>
          <p className="text-xs text-slate-500 mt-1 font-mono">${totalClaimValue.toLocaleString()}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Approved Amount')}</p>
          <h3 className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 font-mono">
            ${totalApprovedValue.toLocaleString()}
          </h3>
          <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 font-medium">{approvedCount} {t('Claims Approved')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Pending TPA Review')}</p>
          <h3 className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-1">{pendingCount} {t('Claims')}</h3>
          <p className="text-xs text-amber-500 mt-1">{t('Awaiting adjudication')}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">{t('Settlement Rate')}</p>
          <h3 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {insuranceClaims.length ? Math.round((approvedCount / insuranceClaims.length) * 100) : 0}%
          </h3>
          <p className="text-xs text-slate-500 mt-1">{t('Hospital acceptance ratio')}</p>
        </div>
      </div>

      {/* Filter Tabs and Search */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="flex overflow-x-auto space-x-1.5 w-full sm:w-auto pb-1">
          {['all', 'Submitted', 'Under Review', 'Approved', 'Settled', 'Rejected'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                statusFilter === status
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {status === 'all' ? t('All Claims') : tStatus(status)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('Search claim #, patient, insurer...')}
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm"
          />
        </div>
      </div>

      {/* Claims Table */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase">
              <tr>
                <th className="px-6 py-3.5">{t('Claim #')}</th>
                <th className="px-6 py-3.5">{t('Patient & Policy')}</th>
                <th className="px-6 py-3.5">{t('TPA / Insurer')}</th>
                <th className="px-6 py-3.5">{t('Treatment')}</th>
                <th className="px-6 py-3.5">{t('Claimed / Approved')}</th>
                <th className="px-6 py-3.5">{t('Status')}</th>
                <th className="px-6 py-3.5 text-right">{t('Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {filteredClaims.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-slate-500">
                    {t('No insurance claims match the criteria.')}
                  </td>
                </tr>
              ) : (
                filteredClaims.map((claim) => (
                  <tr key={claim.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/40">
                    <td className="px-6 py-4 font-mono font-medium text-slate-900 dark:text-white">
                      {claim.claimNumber}
                      <span className="block text-xs text-slate-400 font-sans">{claim.submissionDate}</span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="font-bold text-slate-900 dark:text-white block">{claim.patientName}</span>
                      <span className="text-xs text-slate-500 font-mono">{t('Pol:')} {claim.policyNumber}</span>
                    </td>

                    <td className="px-6 py-4 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {claim.insuranceCompany}
                    </td>

                    <td className="px-6 py-4 text-xs text-slate-600 dark:text-slate-400">
                      {t(claim.treatmentType)}
                    </td>

                    <td className="px-6 py-4 font-mono text-xs">
                      <span className="font-bold text-slate-900 dark:text-white block">
                        ${claim.claimAmount?.toLocaleString()}
                      </span>
                      <span className="text-emerald-600 font-medium">
                        {t('Approved:')} ${claim.approvedAmount?.toLocaleString() || '0'}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span className={`px-2.5 py-1 text-xs font-semibold rounded-full ${
                        claim.status === 'Approved' || claim.status === 'Settled'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : claim.status === 'Rejected'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                      }`}>
                        {tStatus(claim.status)}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedClaimForReview(claim);
                          setReviewForm({
                            status: claim.status,
                            approvedAmount: claim.approvedAmount || claim.claimAmount,
                            remarks: claim.tpaRemarks || '',
                          });
                        }}
                        className="text-xs px-3 py-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 font-medium text-slate-800 dark:text-slate-200 rounded-lg transition-colors"
                      >
                        {t('Review / Adjudicate')}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Submit New Claim */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t('Submit Insurance Pre-Authorization')}</h3>
            <p className="text-xs text-slate-500 mb-4">{t('File a reimbursement or cashless authorization claim with TPA.')}</p>

            <form onSubmit={handleSubmitClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Patient')}</label>
                <select
                  value={claimForm.patientId}
                  onChange={(e) => {
                    const p = patients.find(pat => pat.id === e.target.value);
                    setClaimForm({
                      ...claimForm,
                      patientId: e.target.value,
                      policyNumber: p?.insurancePolicyNumber || p?.insurance?.policyNumber || 'POL-99210-X',
                      insuranceCompany: p?.insuranceProvider || p?.insurance?.provider || 'UnitedHealth TPA',
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({p.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Insurance Company / TPA')}</label>
                  <input
                    type="text"
                    required
                    value={claimForm.insuranceCompany}
                    onChange={(e) => setClaimForm({ ...claimForm, insuranceCompany: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Policy / Card Number')}</label>
                  <input
                    type="text"
                    required
                    value={claimForm.policyNumber}
                    onChange={(e) => setClaimForm({ ...claimForm, policyNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Treatment Category')}</label>
                  <select
                    value={claimForm.treatmentType}
                    onChange={(e) => setClaimForm({ ...claimForm, treatmentType: e.target.value as any })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm"
                  >
                    <option value="IPD Surgeries">{t('IPD Surgeries')}</option>
                    <option value="OPD">{t('OPD Consultation & Diagnostics')}</option>
                    <option value="Emergency">{t('Emergency Resuscitation')}</option>
                    <option value="Maternity">{t('Maternity & Neonatal')}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Estimated Claim ($)')}</label>
                  <input
                    type="number"
                    min={1}
                    value={claimForm.claimAmount}
                    onChange={(e) => setClaimForm({ ...claimForm, claimAmount: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Diagnosis & Medical Necessity Notes')}</label>
                <textarea
                  rows={2}
                  value={claimForm.tpaRemarks}
                  onChange={(e) => setClaimForm({ ...claimForm, tpaRemarks: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm resize-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow-md"
                >
                  {t('Submit Pre-Authorization')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Review / Adjudicate Claim */}
      {selectedClaimForReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-1">{t('Adjudicate Insurance Claim')}</h3>
            <p className="text-xs text-slate-500 mb-4">
              {t('Claim #')}{selectedClaimForReview.claimNumber} • {selectedClaimForReview.patientName}
            </p>

            <form onSubmit={handleReviewClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('Update Status')}</label>
                <select
                  value={reviewForm.status}
                  onChange={(e) => setReviewForm({ ...reviewForm, status: e.target.value as ClaimStatus })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-semibold"
                >
                  <option value="Under Review">{tStatus('Under Review')}</option>
                  <option value="Approved">{tStatus('Approved')}</option>
                  <option value="Settled">{t('Settled (Funds Disbursed)')}</option>
                  <option value="Rejected">{tStatus('Rejected')}</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('Approved Amount ($)')} <span className="text-slate-400 font-normal">({t('Claimed')}: ${selectedClaimForReview.claimAmount})</span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={reviewForm.approvedAmount}
                  onChange={(e) => setReviewForm({ ...reviewForm, approvedAmount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm font-mono font-bold text-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('TPA Reviewer Remarks')}</label>
                <textarea
                  rows={2}
                  value={reviewForm.remarks}
                  onChange={(e) => setReviewForm({ ...reviewForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-900 dark:text-white text-sm resize-none"
                />
              </div>

              <div className="flex justify-end space-x-3 pt-3 border-t border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setSelectedClaimForReview(null)}
                  className="px-4 py-2 text-sm text-slate-600 dark:text-slate-400 hover:bg-slate-100 rounded-xl"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isReviewing}
                  className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed text-white rounded-xl shadow-md"
                >
                  {isReviewing ? t('Saving...') : t('Save Adjudication')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
