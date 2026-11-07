import { Link } from "react-router-dom";
import { ArrowRight, Eye, Target } from "lucide-react";
import {
  ABOUT_BACKGROUND,
  ABOUT_MISSION,
  ABOUT_OBJECTIVES,
  ABOUT_PRINCIPLES,
  ABOUT_VISION,
} from "../content/legal";
import { Button } from "../components/ui/Button";
import { CtaBanner } from "../components/site/CtaBanner";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { usePageMeta } from "../components/site/usePageMeta";

export function About() {
  usePageMeta(
    "About",
    "Why Pasta exists: a local-first workspace for the people whose clients' files they are paid to protect.",
  );

  return (
    <>
      <PageHeader
        eyebrow="About"
        title="Why this exists"
        lead="Pasta is the answer to a problem that is not really about AI. It is about where a consultant's files are allowed to be."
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
        <div className="grid gap-5 md:grid-cols-2">
          <article className="panel p-6">
            <span className="flex size-10 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
              <Target className="size-5" aria-hidden="true" />
            </span>
            <p className="section-label mt-4">Mission</p>
            <h2 className="mt-1.5 text-lg font-bold text-[var(--ink-strong)]">
              What we are for
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{ABOUT_MISSION}</p>
          </article>

          <article className="panel p-6">
            <span className="flex size-10 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
              <Eye className="size-5" aria-hidden="true" />
            </span>
            <p className="section-label mt-4">Vision</p>
            <h2 className="mt-1.5 text-lg font-bold text-[var(--ink-strong)]">
              Where it is going
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{ABOUT_VISION}</p>
          </article>
        </div>
      </Section>

      <Section eyebrow="Background" title="How it started" tone="raised">
        <div className="prose max-w-3xl">
          {ABOUT_BACKGROUND.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </Section>

      <Section eyebrow="Objectives" title="What we are trying to achieve">
        <ol className="grid gap-4 sm:grid-cols-2">
          {ABOUT_OBJECTIVES.map((objective, index) => (
            <li key={objective} className="panel flex h-full gap-4 p-5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-subtle)] text-sm font-bold text-[var(--brand)]">
                {index + 1}
              </span>
              <p className="text-sm leading-relaxed text-[var(--ink)]">{objective}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section eyebrow="Principles" title="Four rules we do not bend" tone="raised">
        <ul className="grid gap-5 md:grid-cols-2">
          {ABOUT_PRINCIPLES.map((principle) => (
            <li key={principle.title} className="panel h-full p-5">
              <h3 className="text-base font-bold text-[var(--ink-strong)]">{principle.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{principle.body}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <CtaBanner
          eyebrow="Enough about us"
          title="See whether it holds up"
          body="The claims on this page are testable. Point it at a folder you already know, and check the answers against the files."
          actionLabel="Open your workspaces"
          actionTo="/workspaces"
          tone="brand"
        />
      </Section>
    </>
  );
}
