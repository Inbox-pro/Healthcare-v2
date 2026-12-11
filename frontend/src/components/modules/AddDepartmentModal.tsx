import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHMS } from '../../context/HMSContext';
import { useToast } from '../../context/ToastContext';
import { Department } from '../../types/hms';
import {
  Building,
  X,
  Plus,
  Loader2,
  AlertTriangle,
  Hash,
  FileText,
  User,
  MapPin,
  Phone,
  BedDouble,
} from 'lucide-react';

const EMPTY_DEPARTMENT_FORM = {
  name: '',
  code: '',
  description: '',
  headOfDepartment: '',
  location: '',
  phone: '',
  totalBeds: 0,
};

interface AddDepartmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDepartmentCreated?: (dept: Department) => void;
}

export const AddDepartmentModal: React.FC<AddDepartmentModalProps> = ({
  isOpen,
  onClose,
  onDepartmentCreated,
}) => {
  const { t } = useTranslation();
  const { addDepartment, refreshDepartments } = useHMS();
  const { showToast } = useToast();

  const [form, setForm] = useState(EMPTY_DEPARTMENT_FORM);
  // True once the user types in the code field; until then the code follows the name.
  const [codeEdited, setCodeEdited] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Start every opening with an empty form, whether it was closed by Cancel or after a save.
  useEffect(() => {
    if (isOpen) {
      setForm(EMPTY_DEPARTMENT_FORM);
      setCodeEdited(false);
      setErrorMessage(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleNameChange = (name: string) => {
    const cleaned = name.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
    setForm((prev) => ({
      ...prev,
      name,
      // Auto-suggest DEP-XXXX from the name until the code has been edited by hand.
      code: codeEdited ? prev.code : cleaned ? `DEP-${cleaned}` : '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setErrorMessage(t('Department name is required'));
      return;
    }

    const payload: any = {
      name: trimmedName,
      code: form.code.trim() || undefined,
      description: form.description.trim() || undefined,
      headOfDepartment: form.headOfDepartment.trim() || undefined,
      location: form.location.trim() || undefined,
      phone: form.phone.trim() || undefined,
      totalBeds: Number(form.totalBeds) || 0,
      isActive: true,
    };

    setIsSubmitting(true);
    try {
      let createdDept: Department;
      if (addDepartment) {
        createdDept = await addDepartment(payload);
      } else {
        const { departmentsApi } = await import('../../services/departmentsApi');
        createdDept = await departmentsApi.createDepartment(payload);
        await refreshDepartments();
      }

      showToast({
        type: 'success',
        title: t('Department Created'),
        message: `${createdDept.name} ${t('has been added to hospital departments.')}`,
      });

      if (onDepartmentCreated) {
        onDepartmentCreated(createdDept);
      }

      onClose();
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        t('Failed to create department. Please check uniqueness of department code and name.');
      setErrorMessage(Array.isArray(msg) ? msg.join(', ') : String(msg));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      data-testid="add-department-modal"
      className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-department-modal-title"
    >
      <div className="bg-white dark:bg-slate-850 rounded-2xl max-w-xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8 max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/70 dark:bg-slate-900/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-xs">
              <Building className="w-5 h-5" />
            </div>
            <div>
              <h2 id="add-department-modal-title" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {t('Add Clinical Department')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('Register a new clinical or operational division in the hospital roster.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Department Name */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Department Name')} <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Building className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="e.g. Cardiology, Orthopedics, Neurology"
                  value={form.name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  autoFocus
                />
              </div>
            </div>

            {/* Department Code */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Department Code')}
              </label>
              <div className="relative">
                <Hash className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. CARD, ORTH, NEUR"
                  value={form.code}
                  onChange={(e) => {
                    const code = e.target.value.toUpperCase();
                    // Clearing the field hands the code back to the name-based suggestion.
                    setCodeEdited(code !== '');
                    setForm((prev) => ({ ...prev, code }));
                  }}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden uppercase"
                />
              </div>
            </div>

            {/* Head of Department */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Head of Department (HOD)')}
              </label>
              <div className="relative">
                <User className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. Dr. Arthur Conan"
                  value={form.headOfDepartment}
                  onChange={(e) => setForm({ ...form, headOfDepartment: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              </div>
            </div>

            {/* Location / Wing */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Hospital Location / Wing')}
              </label>
              <div className="relative">
                <MapPin className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. Wing B, 3rd Floor"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              </div>
            </div>

            {/* Phone */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Department Phone / Ext')}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="e.g. +1 (555) 201-3344"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              </div>
            </div>

            {/* Total Beds */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Allocated Beds')}
              </label>
              <div className="relative">
                <BedDouble className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="number"
                  min="0"
                  max="1000"
                  placeholder="0"
                  value={form.totalBeds || ''}
                  onChange={(e) => setForm({ ...form, totalBeds: Math.max(0, parseInt(e.target.value, 10) || 0) })}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              </div>
            </div>

            {/* Description */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {t('Description / Scope')}
              </label>
              <div className="relative">
                <FileText className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <textarea
                  rows={2}
                  placeholder="e.g. Clinical cardiology, diagnostics, cath lab and interventional care"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-850 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-50"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !form.name.trim()}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{t('Creating...')}</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Create Department')}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

