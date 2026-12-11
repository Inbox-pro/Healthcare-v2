import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import i18n from '../../i18n';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  isInline?: boolean;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error inside ErrorBoundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  private handleRetry = () => {
    if (this.props.onReset) {
      this.props.onReset();
    }
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  private handleResetData = () => {
    try {
      localStorage.removeItem('inbox_hms_state_v2');
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const isInline = this.props.isInline;
      const title = this.props.fallbackTitle || i18n.t('Application Error Encountered');

      const card = (
        <div
          role="alert"
          aria-live="assertive"
          className="max-w-xl w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-6 sm:p-8 shadow-xl"
        >
          <div className="flex items-center space-x-3 mb-4">
            <div className="p-3 bg-red-500/20 text-red-500 dark:text-red-400 rounded-xl">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{title}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {i18n.t('An unexpected issue occurred while rendering this module.')}
              </p>
            </div>
          </div>

          <div className="p-4 bg-slate-100 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-700/60 mb-6 font-mono text-xs text-red-600 dark:text-red-300 overflow-x-auto max-h-48">
            <p className="font-semibold text-red-700 dark:text-red-200 mb-1">
              {this.state.error?.name || 'Error'}: {this.state.error?.message}
            </p>
            {this.state.errorInfo?.componentStack && (
              <pre className="text-slate-500 mt-2 whitespace-pre-wrap">{this.state.errorInfo.componentStack.slice(0, 500)}</pre>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full sm:w-auto flex-1 flex items-center justify-center space-x-2 px-4 py-2.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg font-medium text-sm transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{i18n.t('Retry Module')}</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full sm:w-auto flex-1 flex items-center justify-center space-x-2 px-4 py-2.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-lg font-medium text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{i18n.t('Reload Page')}</span>
            </button>
            <button
              type="button"
              onClick={this.handleResetData}
              className="w-full sm:w-auto flex-1 flex items-center justify-center space-x-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 rounded-lg font-medium text-sm transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{i18n.t('Reset State')}</span>
            </button>
          </div>
        </div>
      );

      if (isInline) {
        return <div className="w-full py-8 flex items-center justify-center">{card}</div>;
      }

      return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-6">
          {card}
        </div>
      );
    }

    return this.props.children;
  }
}
