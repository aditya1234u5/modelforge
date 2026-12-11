import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { hasError: false, error: null };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Viewport error:', error, errorInfo);
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null });
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex h-full w-full items-center justify-center p-6 bg-background">
          <div className="max-w-md text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10">
              <AlertTriangle className="h-6 w-6 text-destructive" />
            </div>
            <h3 className="mt-4 text-lg font-semibold text-foreground">Viewport Error</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              The 3D viewport encountered an error and could not render the model.
            </p>
            {process.env.NODE_ENV === 'development' && (
              <details className="mt-4 text-left text-xs text-muted-foreground/70">
                <summary className="cursor-pointer font-medium">Error details</summary>
                <pre className="mt-2 overflow-auto rounded bg-black/30 p-2 text-[10px]">
                  {this.state.error?.message}
                  {this.state.error?.stack && `\n\nStack:\n${this.state.error.stack}`}
                </pre>
              </details>
            )}
            <Button
              className="mt-4 w-full"
              variant="default"
              onClick={this.handleRetry}
            >
              Try Again
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export function ViewportErrorFallback({ error: _error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-6 bg-background">
      <div className="max-w-md text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-destructive/25 bg-destructive/10">
          <svg className="h-6 w-6 text-destructive" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 22 2 16.14 2 7.86" />
            <polyline points="12 9 12 15 12 15" />
            <polyline points="10 14 14 14 10 14" />
          </svg>
        </div>
        <h3 className="mt-4 text-lg font-semibold text-foreground">Viewport Error</h3>
        <p className="mt-2 text-sm text-muted-foreground">
          The 3D viewport encountered an error and could not render the model.
        </p>
        <Button className="mt-4 w-full" variant="default" onClick={resetErrorBoundary}>
          Try Again
        </Button>
      </div>
    </div>
  );
}