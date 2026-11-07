import { useId } from "react";

/**
 * The Pasta mark: one continuous strand, drawn as a single stroke inside a
 * brand tile, with the accent dot in the counter of the letter. It reads as
 * a "P" and as a twirled strand of pasta — the app's whole idea in one shape.
 *
 * The mark is decorative: the brand name is always spelled out beside it, so
 * it never has to carry meaning on its own.
 */
const STRAND =
  "M12 23.4C12 19.4 11.2 16.6 11.8 13.6C12.2 11.6 11.8 10 12.6 9C13.6 7.7 15.4 7.4 17 7.6C20.6 8 22.8 10.4 22.8 13.5C22.8 16.6 20.4 18.8 16.8 18.8C15.2 18.8 13.8 18.2 12.8 17";

/** The accent dot, sitting in the counter of the letter. */
const DOT = { cx: 16.9, cy: 13.4, r: 1.95 };

interface MarkProps {
  size?: number;
  className?: string;
  /** Draw the strand instead of showing it finished (the launch intro). */
  animated?: boolean;
}

export function ProjectLogoMark({
  size = 28,
  className = "",
  animated = false,
}: MarkProps) {
  // Gradient ids must be unique per instance — several marks can be on
  // screen at once (app bar, sidebar footer, splash).
  const gradientId = `pasta-mark-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--brand)" />
          <stop offset="1" stopColor="var(--brand-strong)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradientId})`} />
      <path
        d={STRAND}
        fill="none"
        stroke="var(--ink-on-brand)"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={100}
        className={animated ? "logo-strand" : undefined}
      />
      <circle
        cx={DOT.cx}
        cy={DOT.cy}
        r={DOT.r}
        fill="var(--accent)"
        className={animated ? "logo-dot" : undefined}
      />
    </svg>
  );
}

interface ProjectLogoProps {
  /** `full` = mark + wordmark, `compact` = mark only. */
  variant?: "full" | "compact";
  /** Mark size in px. */
  size?: number;
  className?: string;
  /** Makes the logo a control that navigates home. */
  onClick?: () => void;
  /** Accessible name for the clickable form. */
  label?: string;
  /** Small line under the wordmark — only used by the full variant. */
  tagline?: string;
}

export function ProjectLogo({
  variant = "full",
  size = 28,
  className = "",
  onClick,
  label = "Pasta — all workspaces",
  tagline,
}: ProjectLogoProps) {
  const mark = <ProjectLogoMark size={size} />;

  const lockup = (
    <>
      {mark}
      {variant === "full" && (
        <span className="flex flex-col leading-none">
          <span className="text-[0.9375rem] font-bold tracking-tight text-[var(--ink-strong)]">
            Pasta
          </span>
          {tagline && (
            <span className="mt-0.5 text-[0.6875rem] font-medium text-[var(--ink-muted)]">
              {tagline}
            </span>
          )}
        </span>
      )}
    </>
  );

  if (!onClick) {
    return (
      <span className={`flex items-center gap-2.5 ${className}`}>{lockup}</span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex items-center gap-2.5 rounded-[var(--radius-sm)] text-left transition-opacity duration-[var(--motion-fast)] ease-[var(--ease)] hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)] cursor-pointer ${className}`}
    >
      {lockup}
    </button>
  );
}
