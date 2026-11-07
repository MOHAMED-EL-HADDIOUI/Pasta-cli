import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { FAQ_GROUPS } from "../content/faq";
import { Accordion } from "../components/site/Accordion";
import { CtaBanner } from "../components/site/CtaBanner";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { useHashScroll } from "../components/site/useHashScroll";
import { usePageMeta } from "../components/site/usePageMeta";

export function Faq() {
  usePageMeta(
    "FAQ",
    "Straight answers about running Pasta locally: what it needs, how long indexing takes, what leaves your machine, and what to do when something breaks.",
  );

  useHashScroll();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return FAQ_GROUPS;
    return FAQ_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => `${item.question} ${item.answer}`.toLocaleLowerCase().includes(needle)),
    })).filter((group) => group.items.length > 0);
  }, [query]);
  const resultCount = groups.reduce((count, group) => count + group.items.length, 0);

  return (
    <>
      <PageHeader
        eyebrow="FAQ"
        title="Straight answers"
        lead="The questions that come up most often, answered against how the software actually behaves rather than how it might behave one day."
      />

      <Section>
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-lg">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ink-subtle)]" aria-hidden="true" />
            <input className="field h-11 pl-9 pr-10" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search questions and answers" aria-label="Search frequently asked questions" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear FAQ search" className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] hover:bg-[var(--surface-3)]"><X className="size-3.5" aria-hidden="true" /></button>}
          </div>
          <p className="text-sm text-[var(--ink-muted)]" aria-live="polite">{resultCount} {resultCount === 1 ? "answer" : "answers"}</p>
        </div>

        {!query && <nav aria-label="FAQ sections" className="flex flex-wrap gap-2">
          {FAQ_GROUPS.map((group) => (
            <Link
              key={group.id}
              to={{ hash: `#${group.id}` }}
              className="rounded-full border border-[var(--line)] bg-[var(--surface-1)] px-3.5 py-1.5 text-sm font-semibold text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-app)]"
            >
              {group.title}
            </Link>
          ))}
        </nav>}

        <div className={`${query ? "mt-2" : "mt-10"} space-y-12`}>
          {groups.map((group) => (
            <section key={group.id} id={group.id} className="scroll-mt-24">
              <h2 className="text-xl font-bold tracking-tight text-[var(--ink-strong)]">
                {group.title}
              </h2>
              <Accordion
                className="mt-4"
                items={group.items.map((item, index) => ({
                  id: `${group.id}-${index}`,
                  question: item.question,
                  answer: item.answer,
                }))}
              />
            </section>
          ))}
        </div>
        {groups.length === 0 && <div className="panel mt-4 px-6 py-12 text-center" role="status"><h2 className="text-base font-bold text-[var(--ink-strong)]">No answers found</h2><p className="mt-2 text-sm text-[var(--ink-muted)]">Try a shorter search, or clear it to browse every topic.</p><button type="button" onClick={() => setQuery("")} className="mt-4 cursor-pointer text-sm font-semibold text-[var(--brand)] hover:text-[var(--brand-strong)]">Clear search</button></div>}
      </Section>

      <Section tone="raised">
        <CtaBanner
          eyebrow="Still stuck?"
          title="Ask us instead"
          body="If the answer is not here, write to us. The form on the support page builds the message and hands it to your own mail client — nothing is sent until you send it."
          actionLabel="Go to support"
          actionTo="/support"
        />
      </Section>
    </>
  );
}
