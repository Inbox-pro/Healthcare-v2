import React from 'react';
import { LucideIcon, Inbox } from 'lucide-react';

export interface EmptyStateProps {
  /**
   * Primary icon to illustrate the empty state
   */
  icon?: LucideIcon;
  /**
   * Concise headline describing the state (e.g. "No medicines in catalog")
   */
  title: string;
  /**
   * Helpful description with guidance or context
   */
  description?: string;
  /**
   * Label for the primary action button
   */
  actionLabel?: string;
  /**
   * Click handler for the primary action button
   */
  onAction?: () => void;
  /**
   * Optional icon for the primary action button
   */
  actionIcon?: LucideIcon;
  /**
   * Optional secondary action label (e.g. "Clear filters")
   */
  secondaryActionLabel?: string;
  /**
   * Optional click handler for secondary action
   */
  onSecondaryAction?: () => void;
  /**
   * Optional additional CSS classes
   */
  className?: string;
  /**
   * Compact variant for inline table or widget use
   */
  compact?: boolean;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
  actionIcon: ActionIcon,
  secondaryActionLabel,
  onSecondaryAction,
  className = '',
  compact = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 ${
        compact ? 'p-6 sm:p-8' : 'p-8 sm:p-12'
      } ${className}`}
    >
      <div
        className={`rounded-2xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-900/50 flex items-center justify-center text-sky-600 dark:text-sky-400 mb-4 shadow-xs ${
          compact ? 'w-12 h-12' : 'w-16 h-16'
        }`}
      >
        <Icon className={compact ? 'w-6 h-6' : 'w-8 h-8'} aria-hidden="true" />
      </div>

      <h3
        className={`font-bold text-slate-800 dark:text-slate-100 ${
          compact ? 'text-sm' : 'text-base sm:text-lg'
        }`}
      >
        {title}
      </h3>

      {description && (
        <p
          className={`text-slate-500 dark:text-slate-400 max-w-md mt-1.5 leading-relaxed ${
            compact ? 'text-xs' : 'text-xs sm:text-sm'
          }`}
        >
          {description}
        </p>
      )}

      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white shadow-xs hover:shadow transition-all focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
            >
              {ActionIcon && <ActionIcon className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{actionLabel}</span>
            </button>
          )}

          {secondaryActionLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-750 border border-slate-200 dark:border-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 dark:focus:ring-slate-600"
            >
              <span>{secondaryActionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

