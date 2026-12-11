import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'info';
  onConfirm: () => void;
  onCancel: () => void;
  dismissible?: boolean;
  /** While true (e.g. the confirmed action is running) both buttons are disabled and the dialog cannot be dismissed. */
  isLoading?: boolean;
  loadingText?: string;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'danger',
  onConfirm,
  onCancel,
  dismissible: dismissibleProp = true,
  isLoading = false,
  loadingText = 'Please wait...',
}) => {
  const dismissible = dismissibleProp && !isLoading;
  const { t } = useTranslation();
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dismissible, onCancel]);

  if (!isOpen) return null;

  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    // Only close if backdrop itself is clicked and dialog is dismissible
    if (e.target === e.currentTarget && dismissible) {
      onCancel();
    }
  };

  const getVariantStyles = () => {
    switch (variant) {
      case 'warning':
        return {
          icon: <AlertTriangle className="w-6 h-6 text-amber-500" />,
          bg: 'bg-amber-50 dark:bg-amber-950/40',
          btnBg: 'bg-amber-600 hover:bg-amber-700 text-white',
        };
      case 'info':
        return {
          icon: <Info className="w-6 h-6 text-sky-500" />,
          bg: 'bg-sky-50 dark:bg-sky-950/40',
          btnBg: 'bg-sky-600 hover:bg-sky-700 text-white',
        };
      case 'danger':
      default:
        return {
          icon: <AlertCircle className="w-6 h-6 text-rose-500" />,
          bg: 'bg-rose-50 dark:bg-rose-950/40',
          btnBg: 'bg-rose-600 hover:bg-rose-700 text-white',
        };
    }
  };

  const styles = getVariantStyles();

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        ref={contentRef}
        onClick={(e) => e.stopPropagation()}
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 p-6 space-y-4 animate-in zoom-in-95 text-xs"
      >
        <div className="flex items-start gap-3">
          <div className={`p-2.5 rounded-xl ${styles.bg} shrink-0`}>
            {styles.icon}
          </div>
          <div className="flex-1">
            <h3
              id="confirm-dialog-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100 leading-tight"
            >
              {t(title, title)}
            </h3>
            <p className="text-slate-600 dark:text-slate-400 text-xs mt-1.5 leading-relaxed">
              {t(message, message)}
            </p>
          </div>
          {dismissible && (
            <button
              onClick={onCancel}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-4 py-2 rounded-xl border disabled:opacity-60 disabled:cursor-not-allowed border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold transition-colors"
          >
            {t(cancelText, cancelText)}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isLoading) onConfirm();
            }}
            disabled={isLoading}
            aria-busy={isLoading}
            className={`px-4 py-2 rounded-xl font-bold shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${styles.btnBg}`}
          >
            {isLoading ? t(loadingText, loadingText) : t(confirmText, confirmText)}
          </button>
        </div>
      </div>
    </div>
  );
};
