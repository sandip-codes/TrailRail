import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Something went wrong while loading TrailRail.';
    if (error.message.includes('Quota exceeded')) {
      friendly =
        'Daily database quota has been reached. Quota resets daily at midnight Pacific time.';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      friendly = 'You do not have permission to perform that action. Try signing in again.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Uncaught application error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-surface text-on-surface flex items-center justify-center p-gutter-lg font-body">
          <div className="max-w-md w-full rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
            <span className="material-symbols-outlined text-4xl text-error" aria-hidden="true">
              error_outline
            </span>
            <h1 className="font-headline text-headline-sm text-on-surface">Unexpected Error</h1>
            <p className="font-body text-body-md text-on-surface-variant">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-gutter-lg py-2.5 rounded-md bg-primary text-on-primary hover:bg-primary-container font-body text-label-lg cursor-pointer"
            >
              Reload TrailRail
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
