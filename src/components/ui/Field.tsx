import { ReactNode } from "react";

interface FieldProps {
  /** Visible label — every field in the app has one. */
  label: string;
  /** Helper text under the control. */
  hint?: string;
  /** Error text under the control; replaces the hint when present. */
  error?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Label + control + hint, in one place, so a field never shows up as a
 * bare placeholder and never puts its error somewhere else on the screen.
 */
export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  className = "",
}: FieldProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="block text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-[var(--danger)]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[var(--ink-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}
