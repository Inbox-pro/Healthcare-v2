import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../context/AuthContext';
import { MedicalLogo } from '../common/MedicalLogo';
import { tRole } from '../../i18n';
import { Lock, Eye, EyeOff, AlertCircle, LogOut, ArrowRight, ShieldCheck, Clock } from 'lucide-react';

export const SessionLockModal: React.FC = () => {
  const { t } = useTranslation();
  const { currentUser, unlockSession, logout } = useAuth();
  const [credential, setCredential] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credential.trim()) {
      setError('Please enter your account password to resume.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const success = await unlockSession(credential.trim());
      if (!success) {
        setError('Authentication failed. Please enter your valid institutional account password.');
      }
    } catch (err: any) {
      setError(err?.message || 'Verification failed. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Workstation Session Locked"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header with Lock Indicator */}
        <div className="px-6 py-5 bg-gradient-to-r from-amber-600 to-amber-700 dark:from-amber-950 dark:to-slate-900 text-white border-b border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-white/10 dark:bg-white/5 backdrop-blur-xs">
              <Lock className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <h2 className="text-base font-bold">{t('auth.sessionLocked', 'Workstation Locked')}</h2>
              <p className="text-xs text-amber-100 dark:text-amber-200/80">
                {t('auth.sessionLockedDesc', '15-Minute Clinical Inactivity Timeout')}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-100 border border-amber-300/30 font-medium">
            <Clock className="w-3 h-3" />
            Locked
          </span>
        </div>

        <div className="p-6 space-y-5">
          {/* Logo & Clinical Warning */}
          <div className="text-center space-y-1">
            <div className="flex justify-center mb-2">
              <MedicalLogo size="md" variant="compact" />
            </div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Inbox Health Hospital Workstation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Terminal secured following 15 minutes of inactivity under clinical security policy.
            </p>
          </div>

          {/* Locked User Persona Card */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-sky-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                {currentUser?.name
                  ? currentUser.name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()
                  : 'DR'}
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {currentUser?.name || 'Medical Staff'}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {currentUser?.department || 'Clinical Department'} •{' '}
                  <span className="capitalize">{tRole(currentUser?.role)}</span>
                </p>
              </div>
            </div>
            <span className="text-[10px] px-2 py-0.5 rounded-md font-mono bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 font-semibold">
              {currentUser?.email}
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Unlock Form */}
          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <label
                htmlFor="lock-password-input"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
              >
                {t('auth.enterCurrentPassword', 'Enter Account Password to Resume')}
              </label>
              <div className="relative">
                <input
                  id="lock-password-input"
                  type={showPassword ? 'text' : 'password'}
                  value={credential}
                  onChange={(e) => setCredential(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder', 'Enter your account password')}
                  autoFocus
                  className="w-full px-3 py-2.5 pl-3 pr-10 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={logout}
                className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('nav.signOut', 'Sign Out')}</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2 px-3 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <span>{t('auth.unlock', 'Unlock Workstation')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Institutional Compliance Footer */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-center space-y-1">
            <div className="flex items-center justify-center gap-1 text-[11px] text-slate-600 dark:text-slate-400 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>HIPAA Compliant Workstation Security</span>
            </div>
            <p className="text-[10px] text-slate-400">
              Session locked under institutional policy. Re-authentication verifies credentials against hospital directory.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
