import React from 'react';
import { Button } from './Button';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-page text-text flex items-center justify-center p-6"
        >
          <div className="bg-surface border border-border rounded-md p-6 max-w-md w-full text-center flex flex-col items-center gap-4">
            <h1 className="text-headline-md text-text">حدث خطأ. حدّث الصفحة.</h1>
            <Button onClick={() => window.location.reload()}>تحديث الصفحة</Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
