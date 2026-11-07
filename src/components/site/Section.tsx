import type { ReactNode } from "react";

interface SectionProps {
  id?: string;
  eyebrow?: string;
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** `raised` puts the section on the card surface instead of the app surface. */
  tone?: "app" | "raised";
  align?: "left" | "center";
}

/**
 * A band of content with a consistent rhythm. Every page is a stack of
 * these, which is what keeps the spacing identical from one page to the
 * next.
 */
export function Section({
  id,
  eyebrow,
  title,
  description,
  actions,
  children,
  className = "",
  tone = "app",
  align = "left",
}: SectionProps) {
  const surface = tone === "raised" ? "bg-[var(--surface-1)]" : "bg-transparent";
  const centered = align === "center";
  const hasHeading = Boolean(eyebrow || title || description || actions);

  return (
    <section id={id} className={`${surface} py-10 sm:py-14 ${className}`}>
      <div className="mx-auto w-full max-w-[1200px] px-6">
        {hasHeading && (
          <div className={centered ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
            {eyebrow && <p className="section-label">{eyebrow}</p>}
            {title && (
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ink-strong)]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-3 text-base leading-relaxed text-[var(--ink-muted)]">{description}</p>
            )}
            {actions && (
              <div
                className={`mt-6 flex flex-wrap items-center gap-3 ${centered ? "justify-center" : ""}`}
              >
                {actions}
              </div>
            )}
          </div>
        )}
        <div className={hasHeading ? "mt-10" : ""}>{children}</div>
      </div>
    </section>
  );
}
