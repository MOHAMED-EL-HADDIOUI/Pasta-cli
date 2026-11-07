import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, cleanup } from "@testing-library/react";
import { LogoIntro } from "../brand/LogoIntro";

/** The splash is found by its one unique line of copy. */
const splash = () => screen.queryByText(/indexed and answered/);

/** Pretend the OS asked for less motion. */
function mockReducedMotion(on: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: on && query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("LogoIntro", () => {
  it("shows the brand while it plays", () => {
    const { container } = render(<LogoIntro />);
    expect(splash()).toBeInTheDocument();
    // Decorative — a screen reader must not announce the splash.
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("clears itself so it can never sit on top of the app", () => {
    render(<LogoIntro />);
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    act(() => {
      vi.advanceTimersByTime(240);
    });
    expect(splash()).not.toBeInTheDocument();
  });

  it("stops intercepting clicks as soon as it starts to fade", () => {
    const { container } = render(<LogoIntro />);
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    // The splash must never swallow a click meant for the app.
    expect(container.firstElementChild).toHaveClass("pointer-events-none");
  });

  it("gives up even if its timers were somehow missed", () => {
    render(<LogoIntro />);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(splash()).not.toBeInTheDocument();
  });

  it("drops the choreography when the OS asks for less motion", () => {
    mockReducedMotion(true);
    const { container } = render(<LogoIntro />);
    // No keyframes at all — not a shortened animation, none.
    expect(container.querySelectorAll('[class*="logo-"]')).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(splash()).not.toBeInTheDocument();
  });

  it("animates when motion is allowed", () => {
    mockReducedMotion(false);
    const { container } = render(<LogoIntro />);
    expect(container.querySelectorAll('[class*="logo-"]').length).toBeGreaterThan(0);
  });
});
