import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Mail, AlertCircle, CheckCircle2, ArrowLeft, Send, Lock } from 'lucide-react';
import { authApi } from '../../services/authApi';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultEmail?: string;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({
  isOpen,
  onClose,
  defaultEmail = '',
}) => {
  const { t } = useTranslation();
  const [email, setEmail] = useState(defaultEmail);
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      setEmail(defaultEmail);
      setFieldError('');
      setApiError('');
      setIsSuccess(false);
      setSuccessMessage('');
    }
  }, [isOpen, defaultEmail]);

  if (!isOpen) return null;

  const validateEmail = (): boolean => {
    const trimmed = email.trim();
    if (!trimmed) {
      setFieldError('Please enter your institutional email address.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setFieldError('Please enter a valid email format (e.g., user@inboxhealth.org).');
      return false;
    }
    setFieldError('');
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError('');

    if (!validateEmail()) return;

    setIsSubmitting(true);
    try {
      const res = await authApi.forgotPassword({ email: email.trim() });
      setIsSuccess(true);
      setSuccessMessage(
        res.message ||
          'If an account exists for this email, you will receive instructions to reset your password.',
      );
    } catch (err: any) {
      setApiError(
        err.message || 'Unable to process password reset request. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReset = () => {
    setIsSuccess(false);
    setEmail('');
    setFieldError('');
    setApiError('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden transition-all">
        {/* Header */}
        <div className="bg-gradient-to-r from-sky-800 to-sky-900 p-6 text-white text-left">
          <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center mb-3">
            <Lock className="w-5 h-5 text-sky-200" />
          </div>
          <h3 id="forgot-password-title" className="text-lg font-bold">
            {t('auth.forgotPassword', 'Account Password Recovery')}
          </h3>
          <p className="text-xs text-sky-200 mt-1">
            Healthcare Workstation Security &bull; Inbox Health HMS
          </p>
        </div>

        {/* Body */}
        <div className="p-6">
          {isSuccess ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-sm">Reset Instructions Dispatched</p>
                  <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                    {successMessage}
                  </p>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
                <p>&bull; Recovery links are single-use and expire in 15 minutes.</p>
                <p>&bull; Check your institutional inbox and spam folders.</p>
              </div>

              <button
                type="button"
                onClick={handleReset}
                id="btn-forgot-password-done"
                className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('auth.backToLogin', 'Return to Sign In')}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-left">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Enter your registered institutional email address. We will verify your credentials and send a secure single-use recovery link.
              </p>

              {apiError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{apiError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('auth.emailLabel', 'Institutional Email Address')}
                </label>
                <div className="relative">
                  <input
                    type="email"
                    id="input-forgot-email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldError) setFieldError('');
                      if (apiError) setApiError('');
                    }}
                    placeholder={t('auth.emailPlaceholder', 'e.g. doctor@inboxhealth.org')}
                    className={`w-full px-3 py-2 pl-9 rounded-lg bg-slate-50 dark:bg-slate-850 border text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:outline-hidden ${
                      fieldError
                        ? 'border-rose-500 focus:ring-rose-500'
                        : 'border-slate-200 dark:border-slate-700 focus:ring-sky-500'
                    }`}
                    autoComplete="email"
                  />
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                </div>
                {fieldError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1 font-medium">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{fieldError}</span>
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {t('common.cancel', 'Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-forgot-password-submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center gap-2 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>{t('auth.sendResetLink', 'Send Recovery Link')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

