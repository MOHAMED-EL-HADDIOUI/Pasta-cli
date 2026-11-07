import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "../ui/Button";

interface CtaBannerProps {
  eyebrow?: string;
  title: string;
  body: string;
  actionLabel: string;
  actionTo: string;
  /**
   * `primary` is the orange accent — exactly one of these per page. A page
   * that already spends its orange higher up the page passes `brand` or
   * `secondary` instead.
   */
  tone?: "primary" | "brand" | "secondary";
}

/**
 * The closing action of a page. It repeats the page's purpose in one
 * sentence and offers the one thing a reader can do about it.
 */
export function CtaBanner({
  eyebrow,
  title,
  body,
  actionLabel,
  actionTo,
  tone = "primary",
}: CtaBannerProps) {
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-lg)] border border-[var(--line)] bg-[var(--surface-1)] px-6 py-8 shadow-[var(--shadow-xs)] sm:px-8">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-[var(--brand)]" />
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-2xl">
          {eyebrow && <p className="section-label">{eyebrow}</p>}
          <h2 className="mt-2 text-xl font-bold tracking-tight text-[var(--ink-strong)] sm:text-2xl">
            {title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--ink-muted)]">{body}</p>
        </div>
        <Button asChild variant={tone} size="default" className="shrink-0">
          <Link to={actionTo}>
            {actionLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
