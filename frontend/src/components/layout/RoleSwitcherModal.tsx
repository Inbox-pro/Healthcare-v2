import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types/hms';
import { Shield, Check, X, ArrowRight, KeyRound } from 'lucide-react';
import { tRole, tRoleDesc } from '../../i18n';

interface RoleSwitcherModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const RoleSwitcherModal: React.FC<RoleSwitcherModalProps> = ({ isOpen, onClose }) => {
  const { currentUser } = useAuth();

  React.useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const roleDescriptions: Partial<Record<UserRole, { badge: string; desc: string; access: string }>> = {
    super_admin: {
      badge: 'Full Root Access',
      desc: 'Complete control across all clinical, operational, administrative, and configuration modules.',
      access: 'All Modules + Audit Logs + System Settings + Master Configuration',
    },
    hospital_admin: {
      badge: 'Operations & Staff Admin',
      desc: 'Hospital operations management: staff delegations, clinical departments, appointments, billing, inventory, and facility oversight.',
      access: 'Operational Modules + Staff + Patients + Doctors + Billing + Availability',
    },
    doctor: {
      badge: 'Clinical Care Provider',
      desc: 'Consultation notes, diagnosis, e-prescriptions, lab/radiology orders, and surgical scheduling.',
      access: 'Assigned Patients, Consultations, Prescriptions, Orders, OT',
    },
    nurse: {
      badge: 'Inpatient & Ward Care',
      desc: 'Vital signs charting, ward bed management, triage, and medication administration records.',
      access: 'IPD, Nursing Vitals, Beds, ER Triage, Blood Stock',
    },
    receptionist: {
      badge: 'Front Desk & Admissions',
      desc: 'Patient intake registration, appointment scheduling, queue tokens, and initial billing.',
      access: 'Registration, Appointments, OPD Tokens, Invoices, Ambulance',
    },
    pharmacist: {
      badge: 'Dispensing & Medication',
      desc: 'Prescription dispensing with automated inventory deduction, batch & expiry monitoring.',
      access: 'Pharmacy Catalog, Dispensing, Stock Levels, Expiry Alerts',
    },
    accountant: {
      badge: 'Financial & Billing',
      desc: 'Hospital invoices, payment collections, cash/card/UPI receipts, and insurance reconciliations.',
      access: 'Billing, Invoices, Payments, Refunds, Financial Reports',
    },
    insurance_staff: {
      badge: 'TPA & Claims',
      desc: 'Insurance policy coverage verification, claim submission, approvals, and settlement tracking.',
      access: 'Insurance Claims, Pre-auth, Approvals, TPA Audit',
    },
    patient: {
      badge: 'Patient Portal',
      desc: 'Patient self-service portal: view personal health records, appointments, e-prescriptions, lab reports, and billing invoices.',
      access: 'Personal Appointments, Medical Records, Prescriptions, Lab Reports, Invoices',
    },
  };

  const institutionalRoles: { id: string; role: UserRole; title: string; category: string }[] = [
    { id: 'ROLE-001', role: 'super_admin', title: 'Super Administrator', category: 'Executive Administration' },
    { id: 'ROLE-002', role: 'hospital_admin', title: 'Hospital Administrator', category: 'Facility Operations' },
    { id: 'ROLE-003', role: 'doctor', title: 'Medical Doctor / Physician', category: 'Clinical Medicine' },
    { id: 'ROLE-004', role: 'nurse', title: 'Clinical Staff Nurse', category: 'Inpatient & Wards' },
    { id: 'ROLE-005', role: 'receptionist', title: 'Front Desk Receptionist', category: 'Admissions & OPD' },
    { id: 'ROLE-006', role: 'pharmacist', title: 'Licensed Pharmacist', category: 'Pharmacy & Formulary' },
    { id: 'ROLE-007', role: 'accountant', title: 'Hospital Accountant', category: 'Billing & Finance' },
    { id: 'ROLE-008', role: 'insurance_staff', title: 'Insurance / TPA Officer', category: 'Claims & Coverage' },
    { id: 'ROLE-009', role: 'patient', title: 'Patient Portal Member', category: 'Self-Service Portal' },
  ];

  return (
    <div
      id="role-switcher-backdrop"
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in"
      onClick={onClose}
    >
      <div
        id="role-switcher-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rbac-modal-title"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="rbac-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Role-Based Access Control (RBAC) Architecture
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                  JWT ENFORCED
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Institutional roles and module permission boundaries enforced by the NestJS backend and database.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Security Notice */}
        <div className="px-6 py-2.5 bg-sky-50 dark:bg-sky-950/40 border-b border-sky-200 dark:border-sky-800/60 text-[11px] text-sky-800 dark:text-sky-300 flex items-center gap-2">
          <span className="font-semibold">Security Enforcement:</span>
          <span>Role switching shortcuts that bypass authentication are disabled. To access another role, log out and authenticate with that account's institutional credentials.</span>
        </div>

        {/* Roles Grid */}
        <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {institutionalRoles.map((r) => {
            const isCurrent = currentUser.role === r.role;
            const meta = roleDescriptions[r.role] || {
              badge: 'Role',
              desc: 'Standard healthcare member',
              access: 'Configured modules',
            };

            return (
              <div
                key={r.id}
                className={`p-4 rounded-xl border transition-all text-left flex flex-col justify-between ${
                  isCurrent
                    ? 'border-sky-500 bg-sky-50/60 dark:bg-sky-950/30 shadow-xs ring-1 ring-sky-500'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-850 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                        {meta.badge}
                      </span>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-1.5">
                        {tRole(r.role)}
                      </h3>
                      <p className="text-xs font-medium text-sky-700 dark:text-sky-300">{r.title}</p>
                    </div>

                    {isCurrent ? (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 bg-sky-100 dark:bg-sky-900/60 px-2 py-1 rounded-md">
                        <Check className="w-3.5 h-3.5" /> Active Session
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
                        Standard Role
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                    {tRoleDesc(r.role) || meta.desc}
                  </p>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex items-center gap-1 font-sans text-[10px] text-slate-500">
                    <Shield className="w-3 h-3 text-slate-400" />
                    <span>{r.category}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-medium">Auth: Server-Side RBAC</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
