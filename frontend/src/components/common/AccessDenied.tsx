import React, { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { useHMS } from '../../context/HMSContext';
import { ShieldAlert, ArrowLeft, KeyRound, Lock, AlertTriangle, UserCheck } from 'lucide-react';
import { tRole, tModule } from '../../i18n';

interface AccessDeniedProps {
  requestedModule?: string;
  onNavigateHome?: () => void;
  onOpenRoleSwitcher?: () => void;
  title?: string;
  message?: string;
}

export const AccessDenied: React.FC<AccessDeniedProps> = ({
  requestedModule = 'module',
  onNavigateHome,
  onOpenRoleSwitcher,
  title = 'Access Denied',
  message,
}) => {
  const { t } = useTranslation();
  const { currentUser, role } = useAuth();
  const { logAction } = useHMS();
  const loggedRef = React.useRef<string | null>(null);
  const logActionRef = React.useRef(logAction);
  logActionRef.current = logAction;

  useEffect(() => {
    const key = `${currentUser.id || currentUser.name}-${role}-${requestedModule}`;
    if (loggedRef.current === key) return;
    loggedRef.current = key;

    // Log unauthorized access attempt in master audit log (Section 23)
    logActionRef.current(
      'Access Denied Attempt',
      'Security',
      `User ${currentUser.name} (${role}) attempted unauthorized access to module '${requestedModule}'. 403 Forbidden returned.`
    );
  }, [currentUser.id, currentUser.name, role, requestedModule]);

  const roleNameFormatted = role.replace(/_/g, ' ').toUpperCase();
  const moduleNameFormatted = requestedModule.replace(/-/g, ' ').toUpperCase();

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-4">
      <div className="max-w-xl w-full bg-white dark:bg-slate-850 rounded-2xl border border-rose-200 dark:border-rose-900 shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Band */}
        <div className="bg-gradient-to-r from-rose-600 to-red-700 p-6 text-white">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-white/20 backdrop-blur-md rounded-xl">
              <ShieldAlert className="w-8 h-8 text-white" />
            </div>
            <div>
              <span className="text-[11px] font-mono uppercase tracking-widest text-rose-200 font-bold block">
                HTTP 403 &bull; Access Forbidden
              </span>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
                {t(title, title)}
              </h1>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 text-xs text-slate-600 dark:text-slate-300">
          <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-start gap-3 text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold text-sm">
                {message ? t(message, message) : (role === 'doctor'
                  ? t('errors.doctorNoPermission', 'Doctor does not have permission to access this module.')
                  : `${t('common.role', 'Role')} ‘${tRole(role)}’ ${t('errors.notAuthorized', 'is not authorized to access')} ‘${tModule(requestedModule)}’.`)}
              </p>
              <p className="text-xs leading-relaxed text-rose-700 dark:text-rose-300">
                {role === 'doctor'
                  ? t('errors.doctorScope', 'The Doctor role is restricted to Consultation, Emergency / Trauma, IPD, Pharmacy, Prescriptions, Laboratory, Radiology, OT, and View-Only Dashboard & Reports.')
                  : t('errors.rbacPolicy', 'Hospital RBAC policy strictly enforces separation of concerns. Clinical, operational, and financial data boundaries are monitored and logged to the central compliance ledger.')}
              </p>
            </div>
          </div>

          {/* Session Diagnostics */}
          <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 font-mono text-[11px]">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-sans">{t('common.name', 'Active User')}</span>
              <span className="font-bold text-slate-800 dark:text-slate-100">{currentUser.name}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-sans">{t('common.role', 'Assigned Role')}</span>
              <span className="font-bold text-sky-600 dark:text-sky-400">{tRole(role)}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-sans">{t('common.module', 'Requested Module')}</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">{tModule(requestedModule)}</span>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-sans">{t('common.status', 'Audit Status')}</span>
              <span className="font-bold text-emerald-600">{t('audit.loggedToAudit', 'Logged to Audit Trail')}</span>
            </div>
          </div>

          <div className="space-y-1 text-slate-500 text-[11px]">
            <p>
              {t('errors.contactAdmin', 'If you believe you need access to this module, contact the Super Administrator to update your institutional permissions.')}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800">
            <button
              onClick={() => {
                if (onNavigateHome) {
                  onNavigateHome();
                } else {
                  window.location.hash = '#dashboard';
                }
              }}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs transition-colors shadow-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('common.returnHome', 'Return to My Authorized Home')}</span>
            </button>

            {onOpenRoleSwitcher && (
              <button
                onClick={onOpenRoleSwitcher}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
              >
                <UserCheck className="w-4 h-4 text-sky-600" />
                <span>{t('common.viewRbacPolicy', 'View Institutional RBAC Policy')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
