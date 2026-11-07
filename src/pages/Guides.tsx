import { useState } from "react";
import { BookOpen, Search, SearchX, X } from "lucide-react";
import { GUIDE_CATEGORIES, GUIDES } from "../content/guides";
import { CtaBanner } from "../components/site/CtaBanner";
import { GuideCard } from "../components/site/GuideCard";
import { PageHeader } from "../components/site/PageHeader";
import { Section } from "../components/site/Section";
import { usePageMeta } from "../components/site/usePageMeta";

const ALL = "All";

export function Guides() {
  usePageMeta(
    "Guides",
    "Short, practical write-ups on how local retrieval works, what to put in a folder, how to keep client material private and how to get better answers.",
  );

  const [category, setCategory] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visible = filterGuides(category).filter((guide) =>
    !normalizedQuery || `${guide.title} ${guide.summary} ${guide.category}`.toLocaleLowerCase().includes(normalizedQuery),
  );

  return (
    <>
      <PageHeader
        eyebrow="Guides"
        title="Read before you index"
        lead="Notes on how retrieval actually behaves, what belongs in a folder, and how to keep confidential material confidential. Written for the person who will be pointing Pasta at a client's disk."
      />

      <Section>
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ink-subtle)]" aria-hidden="true" />
            <input className="field h-11 pl-9 pr-10" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles and topics" aria-label="Search guides" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="Clear guide search" className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-xs)] text-[var(--ink-subtle)] hover:bg-[var(--surface-3)]"><X className="size-3.5" aria-hidden="true" /></button>}
          </div>
          <p className="text-sm text-[var(--ink-muted)]" aria-live="polite">{visible.length} {visible.length === 1 ? "guide" : "guides"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter guides by category">
          {[ALL, ...GUIDE_CATEGORIES].map((option) => {
            const active = option === category;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(option)}
                className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors duration-[var(--motion-fast)] ease-[var(--ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-app)] ${
                  active
                    ? "border-[var(--brand)] bg-[var(--brand-subtle)] text-[var(--brand)]"
                    : "border-[var(--line)] bg-[var(--surface-1)] text-[var(--ink-muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink-strong)]"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>

        {visible.length > 0 ? (
          <ul className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {visible.map((guide) => (
              <li key={guide.slug} className="h-full">
                <GuideCard guide={guide} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="panel mt-8 flex flex-col items-center gap-3 px-6 py-12 text-center">
            <SearchX className="size-6 text-[var(--ink-subtle)]" aria-hidden="true" />
            <p className="text-base font-bold text-[var(--ink-strong)]">
              {normalizedQuery ? "No guides match that search" : "Nothing in this category yet"}
            </p>
            <p className="max-w-md text-sm leading-relaxed text-[var(--ink-muted)]">
              {normalizedQuery ? "Try another phrase or clear the search to see more guides." : <>There are no guides filed under &ldquo;{category}&rdquo;. Try another category, or read everything we have.</>}
            </p>
            <button
              type="button"
              onClick={() => { setCategory(ALL); setQuery(""); }}
              className="mt-2 cursor-pointer rounded-[var(--radius-xs)] text-sm font-semibold text-[var(--brand)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <BookOpen className="mr-1 inline size-3.5" aria-hidden="true" /> Show every guide
            </button>
          </div>
        )}
      </Section>

      <Section tone="raised">
        <CtaBanner
          eyebrow="Guides at a glance"
          title="Then try it on your own material"
          body="The guides describe the mechanics; the workspace is where they become useful. Pick a client folder and ask it something you already know the answer to."
          actionLabel="Open your workspaces"
          actionTo="/workspaces"
        />
      </Section>
    </>
  );
}

/** The category filter is a pure function of the selected category. */
export function filterGuides(category: string) {
  return category === ALL ? GUIDES : GUIDES.filter((guide) => guide.category === category);
}
