import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { Toast } from "../../hooks/useToast";

interface ToastProps {
  toast: Toast;
  onDismiss: (id: string) => void;
}

const variants = {
  default: {
    shell: "border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)]",
    accent: "bg-[var(--brand)]",
    Icon: Info,
    iconClass: "text-[var(--brand)]",
  },
  success: {
    shell: "border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)]",
    accent: "bg-[var(--success)]",
    Icon: CheckCircle2,
    iconClass: "text-[var(--success)]",
  },
  destructive: {
    shell: "border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink)]",
    accent: "bg-[var(--danger)]",
    Icon: AlertTriangle,
    iconClass: "text-[var(--danger)]",
  },
} as const;

export function ToastItem({ toast, onDismiss }: ToastProps) {
  const variant = variants[toast.variant ?? "default"];
  const { Icon } = variant;

  return (
    <div
      className={`flex items-start gap-3 overflow-hidden rounded-[var(--radius-md)] border shadow-[var(--shadow-lg)] animate-[toast-in_var(--motion-base)_var(--ease)_both] ${variant.shell}`}
      role={toast.variant === "destructive" ? "alert" : "status"}
    >
      {/* A colour bar, not a colour wash: the status stays readable in both
          themes and the message text never sits on a tinted background. */}
      <span aria-hidden="true" className={`w-1 self-stretch ${variant.accent}`} />
      <Icon className={`mt-3 size-4 shrink-0 ${variant.iconClass}`} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5 py-3 pr-1">
        {toast.title && (
          <p className="text-sm font-semibold leading-tight text-[var(--ink-strong)]">
            {toast.title}
          </p>
        )}
        {toast.description && (
          <p className="text-xs leading-relaxed text-[var(--ink-muted)] break-words">
            {toast.description}
          </p>
        )}
      </div>
      <button
        onClick={() => onDismiss(toast.id)}
        className="mr-2 mt-2 flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)] cursor-pointer"
        aria-label="Dismiss notification"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: Toast[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      className="pointer-events-none fixed right-5 top-20 z-50 flex w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-2.5"
      aria-label="Notifications"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto">
          <ToastItem toast={t} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}
