import { Component, ErrorInfo, ReactNode } from "react";
import { toast } from "../hooks/useToast";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "./ui/Button";
import { ProjectLogo } from "./brand/ProjectLogo";

interface Props {
  children: ReactNode;
  fallback?: (props: { error: Error; reset: () => void }) => ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Pasta error boundary caught:", error, errorInfo);
    toast({
      variant: "destructive",
      title: "Something went wrong",
      description: error.message || "An unexpected error occurred. Please refresh the app.",
    });
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      const Fallback = this.props.fallback;
      if (Fallback) {
        return <Fallback error={this.state.error!} reset={this.reset} />;
      }
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[var(--surface-app)] p-6">
          <div className="flex flex-col items-center gap-7">
            <ProjectLogo variant="full" size={30} tagline="Client workspace" />
            <div className="panel flex max-w-md flex-col items-center gap-4 px-6 py-10 text-center">
              <span className="flex size-14 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--danger-subtle)] text-[var(--danger)]">
                <AlertTriangle className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[var(--ink-strong)]">
                  Something went wrong
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--ink-muted)]">
                  {this.state.error?.message ||
                    "An unexpected error occurred. Your workspaces are still saved on this machine."}
                </p>
              </div>
              <Button variant="primary" size="sm" onClick={this.reset}>
                <RotateCcw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
