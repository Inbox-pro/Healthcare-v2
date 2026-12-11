import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Lock, Eye, EyeOff, AlertCircle, CheckCircle2, KeyRound, Check, X } from 'lucide-react';
import { authApi } from '../../services/authApi';
import { useToast } from '../../context/ToastContext';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [touched, setTouched] = useState({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [apiError, setApiError] = useState('');
  const [apiSuccess, setApiSuccess] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);

  const currentPasswordInputRef = useRef<HTMLInputElement>(null);
  const triggerElementRef = useRef<HTMLElement | null>(null);

  // 1. Focus management and form reset on open/close
  useEffect(() => {
    if (isOpen) {
      triggerElementRef.current = document.activeElement as HTMLElement | null;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTouched({
        currentPassword: false,
        newPassword: false,
        confirmPassword: false,
      });
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setApiError('');
      setApiSuccess('');
      setIsSuccess(false);
      setIsSubmitting(false);

      const timer = setTimeout(() => {
        currentPasswordInputRef.current?.focus();
      }, 50);

      return () => clearTimeout(timer);
    } else {
      if (triggerElementRef.current && typeof triggerElementRef.current.focus === 'function') {
        triggerElementRef.current.focus();
      }
    }
  }, [isOpen]);

  // 2. Prevent background scrolling while modal is open & restore on close
  useEffect(() => {
    if (!isOpen) return;

    const originalOverflow = document.body.style.overflow;
    const originalPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.paddingRight = originalPaddingRight;
    };
  }, [isOpen]);

  // 3. Close on Escape key when not submitting
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        handleClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting]);

  if (!isOpen) return null;

  // Validation rules (reactive as user types)
  const hasMinLength = newPassword.length >= 8;
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  // Field-specific validation error messages
  const currentPasswordError =
    touched.currentPassword && !currentPassword
      ? t('auth.enterCurrentPassword', 'Current password is required.')
      : '';

  const newPasswordError =
    touched.newPassword && !newPassword
      ? t('auth.enterNewPassword', 'New password is required.')
      : touched.newPassword && !hasMinLength
      ? t('auth.passwordMinLength', 'New password must contain at least 8 characters.')
      : '';

  const confirmPasswordError =
    touched.confirmPassword && !confirmPassword
      ? t('auth.confirmPasswordRequired', 'Confirm password is required.')
      : touched.confirmPassword && newPassword !== confirmPassword
      ? t('auth.passwordsMustMatch', 'New password and confirm password must match.')
      : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent duplicate submissions

    setTouched({
      currentPassword: true,
      newPassword: true,
      confirmPassword: true,
    });
    setApiError('');

    if (!currentPassword) {
      setApiError('Current password is required.');
      return;
    }

    if (!newPassword) {
      setApiError('New password is required.');
      return;
    }

    if (!hasMinLength) {
      setApiError('New password must contain at least 8 characters.');
      return;
    }

    if (!confirmPassword) {
      setApiError('Confirm password is required.');
      return;
    }

    if (!passwordsMatch) {
      setApiError('New password and confirm password must match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await authApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      const successMessage = res.message || 'Password changed successfully.';
      setApiSuccess(successMessage);
      setIsSuccess(true);
      showToast({
        title: 'Password Updated',
        message: successMessage,
        type: 'success',
      });

      if (onSuccess) {
        onSuccess();
      }

      setTimeout(() => {
        handleClose();
      }, 1500);
    } catch (err: any) {
      const message =
        err?.message || (typeof err === 'string' ? err : 'Failed to change password. Please check your current password.');
      setApiError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setTouched({
      currentPassword: false,
      newPassword: false,
      confirmPassword: false,
    });
    setApiError('');
    setApiSuccess('');
    setIsSuccess(false);
    setIsSubmitting(false);
    onClose();
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget && !isSubmitting) {
      handleClose();
    }
  };

  const modalContent = (
    <div
      role="presentation"
      className="change-password-overlay fixed inset-0 z-[1000] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto animate-in fade-in"
      onClick={handleBackdropClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-modal-title"
        aria-describedby="change-password-modal-desc"
        className="change-password-modal relative w-full max-w-md sm:max-w-[480px] my-auto bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col text-left transition-all max-h-[calc(100vh-32px)] max-h-[calc(100dvh-32px)]"
        style={{
          maxHeight: 'min(calc(100vh - 32px), calc(100dvh - 32px))',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-sky-800 to-sky-900 p-5 sm:p-6 text-white relative flex-shrink-0">
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label={t('common.close', 'Close')}
            id="btn-change-password-close"
            className="absolute top-4 right-4 sm:top-5 sm:right-5 p-1.5 rounded-xl text-sky-200 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-hidden focus:ring-2 focus:ring-white/40"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center mb-3">
            <KeyRound className="w-5 h-5 text-sky-200" />
          </div>
          <h3 id="change-password-modal-title" className="text-lg font-bold pr-8">
            {t('auth.changePasswordTitle', 'Change Account Password')}
          </h3>
          <p id="change-password-modal-desc" className="text-xs text-sky-200 mt-1">
            {t('auth.signInSubtitle', 'Update your authentication credentials for clinical security.')}
          </p>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1">
          {isSuccess ? (
            <div className="py-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                {apiSuccess || t('auth.passwordChangedSuccess', 'Password Successfully Changed!')}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Active sessions have been secured. Closing dialog...
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {apiError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{apiError}</span>
                </div>
              )}

              {/* Current Password */}
              <div>
                <label
                  htmlFor="input-change-current-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t('auth.currentPassword', 'Current Password')}
                </label>
                <div className="relative">
                  <input
                    ref={currentPasswordInputRef}
                    type={showCurrent ? 'text' : 'password'}
                    id="input-change-current-password"
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      if (apiError) setApiError('');
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, currentPassword: true }))}
                    placeholder={t('auth.currentPasswordPlaceholder', 'Enter current password')}
                    className="w-full px-3 py-2 pl-9 pr-10 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden transition-colors"
                    autoComplete="current-password"
                    disabled={isSubmitting}
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowCurrent(!showCurrent)}
                    disabled={isSubmitting}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2 top-2 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors focus:outline-hidden"
                  >
                    {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {currentPasswordError && (
                  <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{currentPasswordError}</span>
                  </p>
                )}
              </div>

              {/* New Password */}
              <div>
                <label
                  htmlFor="input-change-new-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t('auth.newPassword', 'New Password')}
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    id="input-change-new-password"
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (apiError) setApiError('');
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, newPassword: true }))}
                    placeholder={t('auth.newPasswordPlaceholder', 'At least 8 characters')}
                    className="w-full px-3 py-2 pl-9 pr-10 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden transition-colors"
                    autoComplete="new-password"
                    disabled={isSubmitting}
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowNew(!showNew)}
                    disabled={isSubmitting}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    className="absolute right-2 top-2 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors focus:outline-hidden"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {newPasswordError && (
                  <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{newPasswordError}</span>
                  </p>
                )}
              </div>

              {/* Confirm New Password */}
              <div>
                <label
                  htmlFor="input-change-confirm-password"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  {t('auth.confirmPassword', 'Confirm New Password')}
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    id="input-change-confirm-password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (apiError) setApiError('');
                    }}
                    onBlur={() => setTouched((prev) => ({ ...prev, confirmPassword: true }))}
                    placeholder={t('auth.confirmPasswordPlaceholder', 'Re-enter new password')}
                    className="w-full px-3 py-2 pl-9 pr-10 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-sky-500 focus:outline-hidden transition-colors"
                    autoComplete="new-password"
                    disabled={isSubmitting}
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3 pointer-events-none" />
                  <button
                    type="button"
                    onClick={() => setShowConfirm(!showConfirm)}
                    disabled={isSubmitting}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-2 top-2 p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/50 transition-colors focus:outline-hidden"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPasswordError && (
                  <p className="text-[11px] text-rose-500 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 flex-shrink-0" />
                    <span>{confirmPasswordError}</span>
                  </p>
                )}
              </div>

              {/* Rules Checklist */}
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  {hasMinLength ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  )}
                  <span className={hasMinLength ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                    {t('auth.passwordMinLength', 'At least 8 characters')}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {passwordsMatch ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
                  ) : (
                    <X className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  )}
                  <span className={passwordsMatch ? 'text-emerald-600 dark:text-emerald-400 font-medium' : 'text-slate-500'}>
                    {t('auth.passwordsMatch', 'Passwords match')}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  id="btn-change-password-cancel"
                  onClick={handleClose}
                  disabled={isSubmitting}
                  className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {t('common.cancel', 'Cancel')}
                </button>
                <button
                  type="submit"
                  id="btn-change-password-submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs sm:text-sm shadow-md transition-all flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>{t('auth.updatingPassword', 'Updating Password...')}</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t('auth.updatePasswordBtn', 'Update Password')}</span>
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

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
};
