import { useEffect, useState } from "react";
import { ProjectLogoMark } from "./ProjectLogo";
import { useReducedMotion } from "../../hooks/useReducedMotion";

/** The splash holds this long before it starts to fade. */
const HOLD_MS = 1250;
const FADE_MS = 240;

/**
 * The launch splash: the mark draws its strand, the accent dot lands, the
 * name rises letter by letter, then the splash gets out of the way.
 *
 * It plays once per document load — never on internal navigation — and it
 * always removes itself, so it can never sit on top of the app for good.
 */
export function LogoIntro() {
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"show" | "fade" | "done">("show");

  useEffect(() => {
    if (reduced) {
      // No choreography to wait for — show the mark, then step aside.
      const t = setTimeout(() => setPhase("done"), 700);
      return () => clearTimeout(t);
    }

    const fade = setTimeout(() => setPhase("fade"), HOLD_MS);
    const done = setTimeout(() => setPhase("done"), HOLD_MS + FADE_MS);
    // Failsafe: the splash must never get stuck over the app.
    const failsafe = setTimeout(() => setPhase("done"), 4000);

    return () => {
      clearTimeout(fade);
      clearTimeout(done);
      clearTimeout(failsafe);
    };
  }, [reduced]);

  if (phase === "done") return null;

  const animate = !reduced;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[var(--surface-app)] ${
        phase === "fade"
          ? "pointer-events-none animate-[logo-fade-out_240ms_var(--ease)_forwards]"
          : ""
      }`}
    >
      <div className="flex flex-col items-center gap-5">
        <div
          className={
            animate ? "animate-[logo-mark-in_340ms_var(--ease)_both]" : undefined
          }
        >
          <ProjectLogoMark size={76} animated={animate} />
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <p className="flex text-[1.75rem] font-bold leading-none tracking-tight text-[var(--ink-strong)]">
            {"Pasta".split("").map((letter, i) => (
              <span
                key={i}
                className={
                  animate
                    ? "inline-block animate-[logo-letter-in_320ms_var(--ease)_both]"
                    : undefined
                }
                style={animate ? { animationDelay: `${620 + i * 48}ms` } : undefined}
              >
                {letter}
              </span>
            ))}
          </p>
          <p
            className={`text-xs font-medium leading-snug text-[var(--ink-muted)] ${
              animate ? "animate-[logo-letter-in_320ms_var(--ease)_both]" : undefined
            }`}
            style={animate ? { animationDelay: "880ms" } : undefined}
          >
            Your clients&apos; files, indexed and answered — on your machine.
          </p>
        </div>
      </div>
    </div>
  );
}
