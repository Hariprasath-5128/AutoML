import React from 'react';
import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import { canRecoverStaleRoute, isModuleLoadError } from '../../core/staleRoute';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Optional render-prop fallback. If omitted, the built-in card is used. */
  fallback?: (error: Error, reset: () => void) => React.ReactNode;
  /** Optional loading UI shown while attempting automatic stale-route recovery. */
  loadingFallback?: React.ReactNode;
  /** Called once on each caught error. Useful for logging to Sentry/etc. */
  onError?: (error: Error, info: React.ErrorInfo) => void;
  /** Async recovery handler returning true if the page is reloading automatically. */
  onRecover?: (error: Error) => Promise<boolean>;
}

interface ErrorBoundaryState {
  error: Error | null;
  recovering: boolean;
}

/**
 * Single global error boundary used at the app root and around every
 * `<Suspense>` route. Without this, a single render throw — e.g. a
 * `definition.validate(data)` crash — render-blanks the whole canvas
 * with no recovery. Stale lazy-chunk errors show a loading state while
 * checking for a newer build instead of flashing an error card.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null, recovering: false };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error, recovering: canRecoverStaleRoute(error) };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // Always surface to the console — production builds strip our debug
    // logs but an uncaught render error is worth keeping.
    console.error('[ErrorBoundary]', error, info);
    this.props.onError?.(error, info);

    if (this.props.onRecover && isModuleLoadError(error)) {
      if (!this.state.recovering) {
        this.setState({ recovering: true });
      }
      void this.props.onRecover(error).then((reloading) => {
        if (!reloading) {
          this.setState({ recovering: false });
        }
      });
    } else if (this.state.recovering) {
      this.setState({ recovering: false });
    }
  }

  reset = (): void => {
    if (this.state.error && isModuleLoadError(this.state.error)) {
      window.location.reload();
      return;
    }
    this.setState({ error: null, recovering: false });
  };

  render(): React.ReactNode {
    const { error, recovering } = this.state;
    if (!error) return this.props.children;

    if (recovering) {
      return (
        this.props.loadingFallback ?? (
          <div
            role="status"
            aria-live="polite"
            className="flex h-full w-full items-center justify-center p-8 text-sm text-muted-foreground"
          >
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Loading page…</span>
          </div>
        )
      );
    }

    if (this.props.fallback) return this.props.fallback(error, this.reset);
    const missingModule = isModuleLoadError(error);

    return (
      <div
        role="alert"
        className="flex h-full w-full items-center justify-center p-8"
      >
        <div className="max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 dark:border-red-900/50 dark:bg-red-950/40">
          <div className="mb-3 flex items-center gap-3">
            <AlertTriangle className="h-6 w-6 text-red-600 dark:text-red-400" />
            <h2 className="text-lg font-semibold text-red-900 dark:text-red-100">
              {missingModule ? 'This page could not load' : 'Something went wrong'}
            </h2>
          </div>
          <p className="mb-4 text-sm text-red-800 dark:text-red-200">
            {missingModule
              ? 'Check your connection and reload the page to get the latest version.'
              : error.message || 'An unexpected error occurred while rendering this view.'}
          </p>
          <button
            type="button"
            onClick={this.reset}
            className="inline-flex items-center gap-2 rounded-md bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 focus-ring"
          >
            <RotateCcw className="h-4 w-4" />
            {missingModule ? 'Reload page' : 'Try again'}
          </button>
        </div>
      </div>
    );
  }
}
