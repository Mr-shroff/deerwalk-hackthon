import React from 'react';

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('UI boundary caught error:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F2] flex items-center justify-center px-6">
          <div className="max-w-md w-full haq-card rounded-2xl p-8 text-center">
            <h1 className="text-2xl font-bold text-[#123B32] mb-3">
              Something went wrong
            </h1>
            <p className="text-[#68766F] mb-6">
              We encountered an unexpected display issue. Your saved data is safe. Please reload the page to continue.
            </p>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="w-full min-h-[48px] px-5 py-3 haq-gradient-primary text-white font-semibold rounded-xl hover:opacity-95 transition-opacity"
            >
              Return Home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
