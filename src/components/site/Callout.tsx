import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from "lucide-react";

type CalloutTone = "note" | "warning" | "good";

const TONE: Record<CalloutTone, { icon: LucideIcon; accent: string; border: string; fallback: string }> = {
  note: {
    icon: Info,
    accent: "text-[var(--brand)]",
    border: "border-l-[var(--brand)]",
    fallback: "Note",
  },
  warning: {
    icon: AlertTriangle,
    accent: "text-[var(--warning)]",
    border: "border-l-[var(--warning)]",
    fallback: "Watch out",
  },
  good: {
    icon: CheckCircle2,
    accent: "text-[var(--success)]",
    border: "border-l-[var(--success)]",
    fallback: "Good to know",
  },
};

/**
 * A boxed aside. The accent bar carries the tone and the icon carries it
 * too — colour is never the only signal.
 */
export function Callout({
  tone = "note",
  title,
  children,
}: {
  tone?: CalloutTone;
  title?: string;
  children: ReactNode;
}) {
  const { icon: Icon, accent, border, fallback } = TONE[tone];
  return (
    <aside
      aria-label={title ?? fallback}
      className={`flex gap-3 rounded-[var(--radius-md)] border border-[var(--line)] ${border} bg-[var(--surface-1)] p-4`}
    >
      <Icon className={`mt-0.5 size-4 shrink-0 ${accent}`} aria-hidden="true" />
      <div className="min-w-0 text-sm leading-relaxed text-[var(--ink-muted)]">
        {title && <p className="mb-1 font-semibold text-[var(--ink-strong)]">{title}</p>}
        {children}
      </div>
    </aside>
  );
}
