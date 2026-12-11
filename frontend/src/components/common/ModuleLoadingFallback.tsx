import React from 'react';
import { useTranslation } from 'react-i18next';

interface ModuleLoadingFallbackProps {
  moduleName?: string;
}

export const ModuleLoadingFallback: React.FC<ModuleLoadingFallbackProps> = ({ moduleName }) => {
  const { t } = useTranslation();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="w-full space-y-6 animate-pulse p-2 sm:p-4"
    >
      <span className="sr-only">
        {t('common.loadingModule', 'Loading clinical workstation module, please wait...')}
      </span>

      {/* Header bar skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-2">
          <div className="h-8 w-48 sm:w-64 bg-slate-200 dark:bg-slate-700/60 rounded-lg" />
          <div className="h-4 w-32 sm:w-40 bg-slate-200 dark:bg-slate-700/40 rounded" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-9 w-24 bg-slate-200 dark:bg-slate-700/60 rounded-lg" />
          <div className="h-9 w-32 bg-sky-600/30 rounded-lg" />
        </div>
      </div>

      {/* Metric Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/50 rounded" />
              <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-700/60" />
            </div>
            <div className="h-7 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
            <div className="h-3 w-16 bg-slate-200 dark:bg-slate-700/40 rounded" />
          </div>
        ))}
      </div>

      {/* Table / Content Block Skeleton */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/50 p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="h-5 w-36 bg-slate-200 dark:bg-slate-700/60 rounded" />
          <div className="h-8 w-48 bg-slate-200 dark:bg-slate-700/40 rounded-lg" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between py-2 border-b border-slate-50 dark:border-slate-800/40"
            >
              <div className="flex items-center gap-3 w-1/3">
                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700/60" />
                <div className="h-4 w-28 bg-slate-200 dark:bg-slate-700/50 rounded" />
              </div>
              <div className="h-4 w-24 bg-slate-200 dark:bg-slate-700/40 rounded hidden sm:block" />
              <div className="h-4 w-20 bg-slate-200 dark:bg-slate-700/40 rounded" />
              <div className="h-6 w-16 bg-slate-200 dark:bg-slate-700/50 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

