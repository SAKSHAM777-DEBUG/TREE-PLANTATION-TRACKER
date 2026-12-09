import { AlertTriangle, LogOut, RotateCw } from 'lucide-react';
import React from 'react';
import { signOutFirebase } from '../firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isPermissionError: boolean;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isPermissionError: false,
      isQuotaError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let parsedMsg = error.message || 'An unexpected error occurred.';
    let isPermissionError = false;
    let isQuotaError = false;

    try {
      const info = JSON.parse(error.message) as {
        error?: string;
        operationType?: string;
        path?: string;
      };
      if (info && info.error) {
        parsedMsg = `${info.error}${info.path ? ` (Path: ${info.path})` : ''}`;
      }
    } catch {
      // plain string error
    }

    const lower = parsedMsg.toLowerCase();
    if (lower.includes('permission') || lower.includes('insufficient')) {
      isPermissionError = true;
    }
    if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
      isQuotaError = true;
    }

    return {
      hasError: true,
      message: parsedMsg,
      isPermissionError,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('Canopy ErrorBoundary caught error:', error);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleSignOutAndRecover = async () => {
    try {
      await signOutFirebase();
    } catch {
      // ignore sign-out failures
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] p-4">
        <div className="max-w-lg w-full rounded-2xl border border-red-300 dark:border-red-800 bg-[var(--bg-surface)] p-6 sm:p-7 shadow-lg space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-[var(--text-primary)]">
                {this.state.isQuotaError
                  ? 'Daily Firestore Quota Reached'
                  : this.state.isPermissionError
                  ? 'Cloud Sync Permission Denied'
                  : 'Something went wrong'}
              </h1>
              <p className="text-sm text-[var(--text-muted)] mt-1 leading-relaxed">
                {this.state.isQuotaError
                  ? 'The free daily Firestore read/write limit has been reached. Quota resets at midnight Pacific time, or you can switch back to Local Preview mode.'
                  : this.state.isPermissionError
                  ? 'Your current signed-in account or role did not have permission for that cloud database action.'
                  : 'Canopy encountered an unexpected runtime error while syncing campus tree data.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] px-3.5 py-2.5 text-xs font-mono text-[var(--text-secondary)] break-words">
            {this.state.message}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={this.handleSignOutAndRecover}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out &amp; Use Local Preview</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--accent-primary-hover)]"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
