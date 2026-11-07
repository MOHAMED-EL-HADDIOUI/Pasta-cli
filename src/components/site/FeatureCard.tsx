import { Check } from "lucide-react";
import type { Feature } from "../../content/features";

/**
 * The feature overview card. One icon, one claim, the three things that
 * matter about it, and a single concrete number to anchor it.
 */
export function FeatureCard({ feature }: { feature: Feature }) {
  const Icon = feature.icon;

  return (
    <article className="panel flex h-full flex-col p-5 transition-[border-color,box-shadow] duration-[var(--motion-base)] ease-[var(--ease)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)]">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <p className="section-label mt-4">{feature.kicker}</p>
      <h3 className="mt-1.5 text-base font-bold text-[var(--ink-strong)]">{feature.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{feature.summary}</p>
      <ul className="mt-4 space-y-1.5">
        {feature.bullets.map((bullet) => (
          <li key={bullet} className="flex gap-2 text-sm leading-relaxed text-[var(--ink-muted)]">
            <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--success)]" aria-hidden="true" />
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 w-fit rounded-full bg-[var(--surface-3)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-muted)]">
        {feature.proof}
      </p>
    </article>
  );
}
