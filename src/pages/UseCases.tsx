import { Link } from "react-router-dom";
import { ArrowRight, FolderOpen, MessageSquareQuote } from "lucide-react";
import { USE_CASES } from "../content/use-cases";
import { USE_CASE_FLOW } from "../content/workspaces";
import { Button } from "../components/ui/Button";
import { CtaBanner } from "../components/site/CtaBanner";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { usePageMeta } from "../components/site/usePageMeta";

export function UseCases() {
  usePageMeta(
    "Use cases",
    "How consultants, agencies, accountants, lawyers, writers and recruiters put a local-first workspace to work on their own client material.",
  );

  return (
    <>
      <PageHeader
        eyebrow="Use cases"
        title="What people actually do with it"
        lead="Every example below is a folder on someone's disk, a question they needed answered, and an answer they could check. The folder names and questions are illustrative, but the shape of the work is real."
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
        <div className="mb-8 grid overflow-hidden rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-1)] sm:grid-cols-3">
          {USE_CASE_FLOW.map((item) => (
            <div key={item.step} className="flex items-center gap-3 border-b border-[var(--line)] p-4 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0">
              <span className="font-mono text-sm font-bold text-[var(--brand)]">{item.step}</span>
              <span className="text-sm font-semibold text-[var(--ink-strong)]">{item.label}</span>
            </div>
          ))}
        </div>
        <ul className="grid gap-5 lg:grid-cols-2">
          {USE_CASES.map((useCase) => {
            const Icon = useCase.icon;
            return (
              <li key={useCase.id} className="h-full">
                <article className="panel flex h-full flex-col p-6">
                  <div className="flex items-start gap-4">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--brand-subtle)] text-[var(--brand)]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="section-label">{useCase.audience}</p>
                      <h2 className="mt-1 text-lg font-bold tracking-tight text-[var(--ink-strong)]">
                        {useCase.title}
                      </h2>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-[var(--ink-muted)]">{useCase.summary}</p>

                  <p className="mt-5 flex items-center gap-2 font-mono text-xs text-[var(--ink-muted)]">
                    <FolderOpen className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{useCase.folder}</span>
                  </p>

                  <div className="mt-5 border-t border-[var(--line)] pt-5">
                    <p className="section-label flex items-center gap-1.5">
                      <MessageSquareQuote className="size-3.5" aria-hidden="true" />
                      Questions like these
                    </p>
                    <ul className="mt-3 space-y-2">
                      {useCase.questions.map((question) => (
                        <li key={question} className="text-sm leading-relaxed text-[var(--ink)]">
                          &ldquo;{question}&rdquo;
                        </li>
                      ))}
                    </ul>
                  </div>

                  <p className="mt-5 text-sm leading-relaxed text-[var(--ink-muted)]">
                    <span className="font-semibold text-[var(--ink-strong)]">What you get: </span>
                    {useCase.outcome}
                  </p>

                  <ul className="mt-5 flex flex-wrap gap-2">
                    {useCase.tags.map((tag) => (
                      <li
                        key={tag}
                        className="rounded-full border border-[var(--line)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)]"
                      >
                        {tag}
                      </li>
                    ))}
                  </ul>
                </article>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section tone="raised">
        <CtaBanner
          eyebrow="Your turn"
          title="Start with the client you are working on now"
          body="One folder, one workspace, one index. Nothing is uploaded and nothing is shared — the only thing that changes is how quickly you can answer from your own material."
          actionLabel="Open your workspaces"
          actionTo="/workspaces"
          tone="brand"
        />
      </Section>
    </>
  );
}
