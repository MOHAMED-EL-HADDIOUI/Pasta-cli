import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { ProjectLogo, ProjectLogoMark } from "../brand/ProjectLogo";

afterEach(cleanup);

describe("ProjectLogo", () => {
  it("spells the brand out in the full variant", () => {
    render(<ProjectLogo />);
    expect(screen.getByText("Pasta")).toBeInTheDocument();
  });

  it("drops the wordmark in the compact variant", () => {
    const { container } = render(<ProjectLogo variant="compact" />);
    expect(screen.queryByText("Pasta")).not.toBeInTheDocument();
    // The mark itself stays — it is the whole point of the compact form.
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("is plain markup when there is nothing to click", () => {
    const { container } = render(<ProjectLogo />);
    // A logo that is not a control must not be a button — no phantom tab stop.
    expect(container.querySelector("button")).toBeNull();
  });

  it("becomes a labelled control that navigates home", () => {
    const onClick = vi.fn();
    render(<ProjectLogo onClick={onClick} />);
    fireEvent.click(screen.getByRole("button", { name: "Pasta — all workspaces" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("takes a custom accessible name", () => {
    render(<ProjectLogo variant="compact" onClick={vi.fn()} label="Pasta — home" />);
    expect(screen.getByRole("button", { name: "Pasta — home" })).toBeInTheDocument();
  });

  it("shows an optional tagline", () => {
    render(<ProjectLogo tagline="Client workspace" />);
    expect(screen.getByText("Client workspace")).toBeInTheDocument();
  });

  it("hides the mark from assistive technology", () => {
    const { container } = render(<ProjectLogoMark size={40} />);
    const svg = container.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "40");
    expect(svg).toHaveAttribute("height", "40");
  });

  it("gives every mark on the page its own gradient", () => {
    // Two marks can be on screen at once (app bar + footer). If they shared a
    // gradient id the second one would paint with the first one's defs.
    const { container } = render(
      <>
        <ProjectLogoMark />
        <ProjectLogoMark />
      </>,
    );
    const ids = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});
