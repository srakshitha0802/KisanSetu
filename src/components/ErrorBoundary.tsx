import React from 'react';
import { AlertTriangle } from 'lucide-react';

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
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F3EC] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#FCFBF8] border border-red-200 rounded-2xl p-6 space-y-4">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-100 text-red-700">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h1 className="font-display text-lg font-bold text-stone-900">Something went wrong</h1>
            <p className="text-sm text-stone-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-[#144732] hover:bg-[#0C2B1E] rounded-xl"
            >
              Reload KisanSetu
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
