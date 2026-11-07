import type { Step } from "../../content/features";

/**
 * The three moves that get a folder from "a pile of documents" to "an
 * answer with sources".
 */
export function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-8 md:grid-cols-3">
      {steps.map((step, index) => {
        const Icon = step.icon;
        return (
          <li key={step.title} className="relative">
            <div className="flex items-center gap-3">
              <span className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand)] text-[var(--ink-on-brand)]">
                <Icon className="size-4" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                Step {index + 1}
              </span>
            </div>
            <h3 className="mt-4 text-base font-bold text-[var(--ink-strong)]">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{step.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
