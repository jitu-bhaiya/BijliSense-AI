import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendlyMessage = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed?.error) {
        friendlyMessage = `Cloud sync permission error (${parsed.operationType || 'operation'}): ${parsed.error}`;
      }
    } catch {
      // plain error message
    }
    return { hasError: true, message: friendlyMessage };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const isHi =
        typeof window !== 'undefined' &&
        window.localStorage.getItem('bijlisense_language') === 'hi';
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 shadow-sm">
            <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {isHi ? 'कुछ त्रुटि हुई' : 'Something went wrong'}
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B1F3A] dark:bg-teal-600 hover:bg-[#14325B] dark:hover:bg-teal-500 rounded-lg transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{isHi ? 'ऐप पुनः लोड करें' : 'Reload App'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
