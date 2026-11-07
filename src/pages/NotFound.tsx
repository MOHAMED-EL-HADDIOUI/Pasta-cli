import { Link } from "react-router-dom";
import { ArrowRight, Compass, FolderOpen, HelpCircle } from "lucide-react";
import { Button } from "../components/ui/Button";
import { usePageMeta } from "../components/site/usePageMeta";

interface NotFoundProps {
  title?: string;
  body?: string;
  backTo?: string;
  backLabel?: string;
}

/**
 * The page a broken or unknown route lands on. It is also reused by pages
 * that have their own idea of what is missing — a guide slug that does not
 * exist, for instance.
 */
export function NotFound({
  title = "That page is not here",
  body = "The link may be out of date, or the page may have been renamed. Everything else is still where you left it.",
  backTo = "/",
  backLabel = "Go to the home page",
}: NotFoundProps = {}) {
  usePageMeta("Page not found", "The page you were looking for is not here.");

  return (
    <div className="mx-auto w-full max-w-[1200px] px-6 py-20">
      <div className="mx-auto max-w-lg text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-[var(--radius-md)] bg-[var(--brand-subtle)] text-[var(--brand)]">
          <Compass className="size-6" aria-hidden="true" />
        </span>
        <p className="section-label mt-5">Error 404</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-[var(--ink-strong)]">{title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--ink-muted)]">{body}</p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button asChild variant="primary" size="default">
            <Link to={backTo}>
              {backLabel}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="secondary" size="default">
            <Link to="/guides">Read the guides</Link>
          </Button>
        </div>
        <div className="mt-10 border-t border-[var(--line)] pt-5">
          <p className="section-label">Useful places to go</p>
          <nav aria-label="Suggested pages" className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-3">
            <Link to="/workspaces" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:text-[var(--brand-strong)]"><FolderOpen className="size-4" aria-hidden="true" />Workspaces</Link>
            <Link to="/faq" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--brand)] hover:text-[var(--brand-strong)]"><HelpCircle className="size-4" aria-hidden="true" />FAQ</Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
