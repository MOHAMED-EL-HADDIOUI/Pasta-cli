import { Link } from "react-router-dom";
import { Clock } from "lucide-react";
import type { Guide } from "../../content/guides";
import { formatDate } from "../../lib/format";

export function GuideCard({ guide }: { guide: Guide }) {
  return (
    <Link
      to={`/guides/${guide.slug}`}
      className="panel group flex h-full flex-col p-5 transition-[border-color,box-shadow] duration-[var(--motion-base)] ease-[var(--ease)] hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-app)]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--brand-subtle)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand)]">
          {guide.category}
        </span>
        <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-muted)]">
          <Clock className="size-3.5" aria-hidden="true" />
          {guide.minutes} min read
        </span>
      </div>
      <h3 className="mt-3 text-base font-bold leading-snug text-[var(--ink-strong)] transition-colors duration-[var(--motion-fast)] group-hover:text-[var(--brand)]">
        {guide.title}
      </h3>
      <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--ink-muted)]">{guide.summary}</p>
      <p className="mt-4 text-xs text-[var(--ink-muted)]">Updated {formatDate(guide.updated)}</p>
    </Link>
  );
}
