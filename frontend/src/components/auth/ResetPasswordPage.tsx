import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldAlert,
  RotateCcw,
  Check,
  X,
} from 'lucide-react';
import { authApi } from '../../services/authApi';
import { MedicalLogo } from '../common/MedicalLogo';
import { LanguageSelector } from '../common/LanguageSelector';

interface ResetPasswordPageProps {
  token: string;
  onSuccess: () => void;
  onRequestNewLink: () => void;
}

export const ResetPasswordPage: React.FC<ResetPasswordPageProps> = ({
  token,
  onSuccess,
  onRequestNewLink,
}) => {
  const { t } = useTranslation();
  const [isValidatingToken, setIsValidatingToken] = useState(true);
  const [isTokenValid, setIsTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [countdown, setCountdown] = useState(5);

  // Validate token on mount
  useEffect(() => {
    let isMounted = true;

    async function checkToken() {
      if (!token || token.trim().length < 8) {
        if (isMounted) {
          setIsValidatingToken(false);
          setIsTokenValid(false);
          setTokenError('The password reset link is invalid or incomplete.');
        }
        return;
      }

      try {
        const res = await authApi.verifyResetToken(token.trim());
        if (isMounted) {
          setIsTokenValid(true);
          setMaskedEmail(res.data?.email || '');
          setIsValidatingToken(false);
        }
      } catch (err: any) {
        if (isMounted) {
          setIsTokenValid(false);
          setTokenError(
            err.message ||
              'This password reset link is invalid, expired, or has already been used.',
          );
          setIsValidatingToken(false);
        }
      }
    }

    checkToken();
    return () => {
      isMounted = false;
    };
  }, [token]);

  // Handle countdown on success
  useEffect(() => {
    if (!isSuccess) return;

    if (countdown <= 0) {
      onSuccess();
      return;
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);

    return () => clearTimeout(timer);
  }, [isSuccess, countdown, onSuccess]);

  const hasMinLength = newPassword.length >= 8;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!hasMinLength) {
      setSubmitError('New password must be at least 8 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setSubmitError('Password confirmation does not match new password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await authApi.resetPassword({
        token: token.trim(),
        newPassword,
        confirmPassword,
      });
      setIsSuccess(true);
    } catch (err: any) {
      setSubmitError(
        err.message || 'Failed to reset password. Please try again or request a new link.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 text-slate-800 dark:text-slate-100 relative">
      <div className="absolute top-4 right-4">
        <LanguageSelector variant="topbar" />
      </div>
      <div className="w-full max-w-md">
        {/* Logo and Hospital Title */}
        <div className="flex flex-col items-center gap-2 mb-6 text-center">
          <MedicalLogo className="w-10 h-10 text-sky-600 dark:text-sky-400" />
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Inbox Health System
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Secure Healthcare Workstation Portal
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden transition-all">
          {/* Header */}
          <div className="bg-gradient-to-r from-sky-800 to-sky-900 p-6 text-white text-left">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center mb-3">
              <Lock className="w-5 h-5 text-sky-200" />
            </div>
            <h2 className="text-lg font-bold">{t('auth.resetPasswordTitle', 'Set New Password')}</h2>
            <p className="text-xs text-sky-200 mt-1">
              {t('auth.resetPasswordSubtitle', 'Choose a strong, secure password for your healthcare workstation account.')}
            </p>
          </div>

          <div className="p-6">
            {isValidatingToken ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3">
                <div className="w-8 h-8 border-3 border-sky-600 border-t-transparent rounded-full animate-spin" />
                <p className="text-xs text-slate-500 font-medium">
                  Validating security token...
                </p>
              </div>
            ) : !isTokenValid ? (
              /* Invalid or Expired Token State */
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-3">
                  <ShieldAlert className="w-5 h-5 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sm">Invalid or Expired Link</p>
                    <p className="mt-1 leading-relaxed">{tokenError}</p>
                  </div>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Password reset links are time-limited (15 minutes) and single-use for patient and clinical data security.
                </p>

                <button
                  type="button"
                  onClick={onRequestNewLink}
                  id="btn-request-new-reset-link"
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Request a New Reset Link</span>
                </button>
              </div>
            ) : isSuccess ? (
              /* Success State */
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-sm">Password Reset Successful</p>
                    <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                      Your password has been updated. You will be redirected to the sign-in screen in{' '}
                      <strong>{countdown} seconds</strong>.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onSuccess}
                  id="btn-login-now"
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-2"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>Proceed to Sign In Now</span>
                </button>
              </div>
            ) : (
              /* Reset Password Form */
              <form onSubmit={handleSubmit} className="space-y-4 text-left">
                {maskedEmail && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700/60 flex items-center justify-between">
                    <span>Account:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{maskedEmail}</strong>
                  </div>
                )}

                {submitError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{submitError}</span>
                  </div>
                )}

                {/* New Password */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      id="input-new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="w-full px-3 py-2 pl-9 pr-9 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      autoComplete="new-password"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Confirm New Password */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="input-confirm-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full px-3 py-2 pl-9 pr-9 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden"
                      autoComplete="new-password"
                    />
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Password Criteria Checklist */}
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    {hasMinLength ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    )}
                    <span className={hasMinLength ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                      At least 8 characters
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {passwordsMatch ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                    ) : (
                      <X className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    )}
                    <span className={passwordsMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}>
                      Passwords match
                    </span>
                  </div>
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  id="btn-submit-reset-password"
                  disabled={isSubmitting || !hasMinLength || !passwordsMatch}
                  className="w-full py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Update Password</span>
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

