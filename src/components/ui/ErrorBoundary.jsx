import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error.' };
  }

  componentDidCatch(error) {
    console.error('TRENDZO ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-bg px-4 text-center text-textPrimary">
          <div className="max-w-md rounded-2xl border border-border bg-surface1 p-8 shadow-lg">
            <h1 className="font-display text-xl font-bold">Something went wrong</h1>
            <p className="mt-2 text-sm text-textSecondary">
              We hit an unexpected issue loading this view. Reloading usually resolves it.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Reload Page
              </button>
              <a
                href="/"
                className="rounded-lg border border-border bg-surface2 px-4 py-2 text-xs font-semibold text-textPrimary hover:border-accent"
              >
                Back to Home
              </a>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
