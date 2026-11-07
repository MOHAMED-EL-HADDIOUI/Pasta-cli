import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { FEATURES } from "../content/features";
import { Button } from "../components/ui/Button";
import { CtaBanner } from "../components/site/CtaBanner";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { usePageMeta } from "../components/site/usePageMeta";
import { useHashScroll } from "../components/site/useHashScroll";

export function Features() {
  useHashScroll();
  usePageMeta(
    "Features",
    "What Pasta does: local indexing, grounded answers with citations, an approved manifest, redaction, streaming, drafting, workspace isolation and offline operation.",
  );

  return (
    <>
      <PageHeader
        eyebrow="Features"
        title="Everything the workspace can do"
        lead="Eight capabilities, each one a property of the build rather than a promise. What you read here is how the software actually behaves — including the parts that are deliberately unhelpful."
        actions={
          <Button asChild variant="primary" size="default">
            <Link to="/workspaces">
              Open your workspaces
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        }
      />

      <Section>
        <nav aria-label="Feature sections" className="mb-12 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-1)] p-4 sm:p-5">
          <p className="section-label">Jump to a capability</p>
          <ol className="mt-3 flex flex-wrap gap-2">
            {FEATURES.map((feature, index) => (
              <li key={feature.id}>
                <Link to={{ hash: `#${feature.id}` }} className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] px-3 py-1.5 text-sm font-medium text-[var(--ink-muted)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]">
                  <span className="font-mono text-xs text-[var(--brand)]">{String(index + 1).padStart(2, "0")}</span>{feature.title}
                </Link>
              </li>
            ))}
          </ol>
        </nav>
        <ul className="space-y-14">
          {FEATURES.map((feature, index) => {
            const Icon = feature.icon;
            const flipped = index % 2 === 1;
            return (
              <li
                key={feature.id}
                id={feature.id}
                className="grid scroll-mt-24 gap-8 lg:grid-cols-2 lg:items-start lg:gap-16"
              >
                <div className={flipped ? "lg:order-2" : undefined}>
                  <span className="flex size-11 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <p className="section-label mt-4 flex items-center gap-2"><span className="font-mono text-[var(--brand)]">{String(index + 1).padStart(2, "0")}</span>{feature.kicker}</p>
                  <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--ink-strong)]">
                    {feature.title}
                  </h2>
                  <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">
                    {feature.summary}
                  </p>
                  <p className="mt-5 w-fit rounded-full bg-[var(--surface-3)] px-3 py-1 text-xs font-semibold text-[var(--ink-muted)]">
                    {feature.proof}
                  </p>
                </div>

                <div className={flipped ? "lg:order-1" : undefined}>
                  <div className="panel p-6">
                    <p className="text-sm leading-relaxed text-[var(--ink-muted)]">{feature.detail}</p>
                    <ul className="mt-5 space-y-2.5 border-t border-[var(--line)] pt-5">
                      {feature.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex gap-2.5 text-sm leading-relaxed text-[var(--ink)]"
                        >
                          <Check className="mt-0.5 size-4 shrink-0 text-[var(--success)]" aria-hidden="true" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section tone="raised">
        <CtaBanner
          eyebrow="Try it"
          title="See it against your own material"
          body="Create a workspace, choose a folder, and approve the manifest. It takes a minute, and the folder never leaves the machine."
          actionLabel="Open your workspaces"
          actionTo="/workspaces"
          tone="brand"
        />
      </Section>
    </>
  );
}
