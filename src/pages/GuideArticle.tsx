import { Fragment, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CalendarDays, Clock } from "lucide-react";
import { GUIDES, findGuide } from "../content/guides";
import { Breadcrumbs } from "../components/site/Breadcrumbs";
import { Callout } from "../components/site/Callout";
import { CtaBanner } from "../components/site/CtaBanner";
import { useHashScroll } from "../components/site/useHashScroll";
import { usePageMeta } from "../components/site/usePageMeta";
import { formatDate } from "../lib/format";
import { NotFound } from "./NotFound";

function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function GuideArticle() {
  const { slug = "" } = useParams();
  const guide = findGuide(slug);

  useHashScroll();
  usePageMeta(
    guide ? guide.title : "Guide not found",
    guide ? guide.summary : "That guide does not exist.",
  );

  // Section anchors have to be unique even if two headings slugify the
  // same way, so repeated headings are numbered.
  const sectionIds = useMemo(() => {
    const seen = new Map<string, number>();
    return (guide?.sections ?? []).map((section) => {
      const base = slugify(section.heading);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}-${count + 1}`;
    });
  }, [guide]);

  if (!guide) {
    return (
      <NotFound
        title="That guide is not here"
        body="The link may be out of date. Every guide we have is one click away."
        backTo="/guides"
        backLabel="Back to the guides"
      />
    );
  }

  const position = GUIDES.findIndex((entry) => entry.slug === guide.slug);
  const previous = position > 0 ? GUIDES[position - 1] : undefined;
  const next = position < GUIDES.length - 1 ? GUIDES[position + 1] : undefined;

  return (
    <>
      <div className="border-b border-[var(--line)] bg-[var(--surface-1)]">
        <div className="mx-auto w-full max-w-[1200px] px-6 py-10">
          <Breadcrumbs
            items={[
              { label: "Home", to: "/" },
              { label: "Guides", to: "/guides" },
              { label: guide.title },
            ]}
          />
          <div className="mt-6 max-w-3xl">
            <span className="rounded-full bg-[var(--brand-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand)]">
              {guide.category}
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-[var(--ink-strong)] sm:text-4xl">
              {guide.title}
            </h1>
            <p className="mt-4 text-base leading-relaxed text-[var(--ink-muted)]">{guide.summary}</p>
            <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" aria-hidden="true" />
                {guide.minutes} min read
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarDays className="size-3.5" aria-hidden="true" />
                Updated {formatDate(guide.updated)}
              </span>
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
        <details className="mb-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-1)] lg:hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[var(--ink-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ring)]">On this page</summary>
          <ul className="grid gap-1 border-t border-[var(--line)] p-3 sm:grid-cols-2">
            {guide.sections.map((section, index) => <li key={section.heading}><Link to={{ hash: `#${sectionIds[index]}` }} className="block rounded-[var(--radius-xs)] px-2 py-1.5 text-sm text-[var(--ink-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--brand)]">{section.heading}</Link></li>)}
          </ul>
        </details>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_15rem]">
          <article className="prose max-w-2xl">
            {guide.sections.map((section, index) => (
              <section key={section.heading} id={sectionIds[index]} className="scroll-mt-24">
                <h2>{section.heading}</h2>
                {section.blocks.map((block, blockIndex) => (
                  <Fragment key={blockIndex}>
                    <p>{block.body}</p>
                    {block.points && (
                      <ul>
                        {block.points.map((point) => (
                          <li key={point}>{point}</li>
                        ))}
                      </ul>
                    )}
                    {block.note && <Callout>{block.note}</Callout>}
                  </Fragment>
                ))}
              </section>
            ))}
          </article>

          <nav className="hidden lg:block" aria-label="On this page">
            <div className="sticky top-24">
              <p className="section-label">On this page</p>
              <ul className="mt-3 space-y-2 border-l border-[var(--line)] pl-4">
                {guide.sections.map((section, index) => (
                  <li key={section.heading}>
                    <Link
                      to={{ hash: `#${sectionIds[index]}` }}
                      className="block rounded-[var(--radius-xs)] text-sm leading-snug text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      {section.heading}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        </div>

        <nav
          aria-label="More guides"
          className="mt-14 flex flex-col gap-4 border-t border-[var(--line)] pt-8 sm:flex-row sm:items-start sm:justify-between"
        >
          {previous ? (
            <Link
              to={`/guides/${previous.slug}`}
              className="group flex max-w-xs items-start gap-3 rounded-[var(--radius-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              <ArrowLeft
                className="mt-0.5 size-4 shrink-0 text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] group-hover:text-[var(--brand)]"
                aria-hidden="true"
              />
              <span>
                <span className="section-label">Previous</span>
                <span className="mt-1 block text-sm font-semibold text-[var(--ink-strong)]">
                  {previous.title}
                </span>
              </span>
            </Link>
          ) : (
            <span />
          )}

          {next ? (
            <Link
              to={`/guides/${next.slug}`}
              className="group flex max-w-xs items-start gap-3 rounded-[var(--radius-md)] text-right focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:flex-row-reverse"
            >
              <ArrowRight
                className="mt-0.5 size-4 shrink-0 text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] group-hover:text-[var(--brand)]"
                aria-hidden="true"
              />
              <span>
                <span className="section-label">Next</span>
                <span className="mt-1 block text-sm font-semibold text-[var(--ink-strong)]">
                  {next.title}
                </span>
              </span>
            </Link>
          ) : (
            <span />
          )}
        </nav>

        {/* The article spends no orange above, so the closing banner takes
            the page's one accent. */}
        <div className="mt-12">
          <CtaBanner
            eyebrow="Put it into practice"
            title="Try this against a folder you already know"
            body="Everything above describes the software that is on this machine right now. Point it at material you already trust, and check the answers against the files themselves."
            actionLabel="Open your workspaces"
            actionTo="/workspaces"
          />
        </div>
      </div>
    </>
  );
}
