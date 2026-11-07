import type { ReactNode } from "react";

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  lead?: string;
  actions?: ReactNode;
  className?: string;
}

/**
 * The masthead every non-home page opens with: one eyebrow, one h1, one
 * sentence of context, and the actions that belong to this page.
 */
export function PageHeader({ eyebrow, title, lead, actions, className = "" }: PageHeaderProps) {
  return (
    <header className={`relative overflow-hidden border-b border-[var(--line)] bg-[var(--surface-1)] ${className}`}>
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[min(38vw,28rem)] bg-[linear-gradient(135deg,transparent_0%,var(--brand-subtle)_100%)] opacity-70 lg:block" aria-hidden="true" />
      <div className="relative mx-auto w-full max-w-[1200px] px-6 py-10 sm:py-14">
        {eyebrow && <p className="section-label flex items-center gap-2 before:h-px before:w-6 before:bg-[var(--brand)] before:content-['']">{eyebrow}</p>}
        <h1 className="mt-2 max-w-3xl text-3xl font-bold tracking-tight text-[var(--ink-strong)] sm:text-4xl">
          {title}
        </h1>
        {lead && (
          <p className="mt-4 max-w-[42rem] text-base leading-relaxed text-[var(--ink-muted)]">{lead}</p>
        )}
        {actions && <div className="mt-7 flex flex-wrap items-center gap-3">{actions}</div>}
      </div>
    </header>
  );
}
