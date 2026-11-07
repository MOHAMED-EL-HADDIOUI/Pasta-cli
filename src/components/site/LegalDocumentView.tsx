import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { LegalDocument } from "../../content/legal";
import { formatDate } from "../../lib/format";
import { Breadcrumbs } from "./Breadcrumbs";
import { CtaBanner } from "./CtaBanner";
import { PageHeader } from "./PageHeader";
import { Section } from "./Section";
import { useHashScroll } from "./useHashScroll";
import { usePageMeta } from "./usePageMeta";

function slugify(heading: string): string {
  return heading
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * One renderer for both legal documents. A policy that is written twice
 * becomes two documents that disagree, so there is a single implementation
 * and two pieces of content.
 */
export function LegalDocumentView({ document }: { document: LegalDocument }) {
  usePageMeta(document.title, document.summary);
  useHashScroll();

  // Heading ids are derived from the heading, with a counter so two
  // headings that slugify the same way still get unique anchors.
  const sectionIds = useMemo(() => {
    const seen = new Map<string, number>();
    return document.sections.map((section) => {
      const base = slugify(section.heading);
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      return count === 0 ? base : `${base}-${count + 1}`;
    });
  }, [document]);

  return (
    <>
      <PageHeader eyebrow={document.eyebrow} title={document.title} lead={document.summary} />

      <Section>
        <Breadcrumbs
          items={[
            { label: "Home", to: "/" },
            { label: "Legal", to: "/privacy" },
            { label: document.title },
          ]}
        />

        <div className="mt-8 grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <nav aria-label="On this page">
              <p className="section-label">On this page</p>
              <ol className="mt-3 space-y-1.5 border-l border-[var(--line)] pl-4">
                {document.sections.map((section, index) => (
                  <li key={section.heading}>
                    <Link
                      to={{ hash: `#${sectionIds[index]}` }}
                      className="block rounded-[var(--radius-xs)] text-sm leading-snug text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--brand)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                    >
                      {section.heading}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
            <p className="mt-6 border-t border-[var(--line)] pt-4 text-xs leading-relaxed text-[var(--ink-muted)]">
              Last updated {formatDate(document.updated)}.
            </p>
          </div>

          <div className="prose max-w-2xl">
            {document.sections.map((section, index) => (
              <section key={section.heading} id={sectionIds[index]} className="scroll-mt-24">
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
                {section.bullets && (
                  <ul>
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      </Section>

      {/* A legal document still has one thing a reader can do about it. */}
      <Section>
        <CtaBanner
          eyebrow={document.cta.eyebrow}
          title={document.cta.title}
          body={document.cta.body}
          actionLabel={document.cta.actionLabel}
          actionTo={document.cta.actionTo}
        />
      </Section>
    </>
  );
}
