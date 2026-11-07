import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../../App";
import { ThemeProvider } from "../../hooks/useTheme";
import { GUIDES } from "../../content/guides";
import { filterGuides } from "../Guides";

/**
 * Mount the real route table at a path. The pages are lazy, so the tree
 * suspends on the first paint; the assertion waits for the heading that
 * only the loaded page can bring.
 */
async function renderAt(path: string) {
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <AppRoutes />
      </ThemeProvider>
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { level: 1 });
  return result;
}

describe("the route table", () => {
  const pages = [
    { path: "/", name: /answer questions/i },
    { path: "/features", name: "Everything the workspace can do" },
    { path: "/use-cases", name: "What people actually do with it" },
    { path: "/guides", name: "Read before you index" },
    { path: "/about", name: "Why this exists" },
    { path: "/faq", name: "Straight answers" },
    { path: "/support", name: "Tell us what is happening" },
    { path: "/privacy", name: "Privacy Policy" },
    { path: "/terms", name: "Terms of Service" },
    { path: "/workspaces", name: "Workspaces" },
  ];

  for (const page of pages) {
    it(`renders a page with one heading at ${page.path}`, async () => {
      await renderAt(page.path);
      const headings = screen.getAllByRole("heading", { level: 1 });
      expect(headings).toHaveLength(1);
      expect(headings[0].textContent).toMatch(page.name);
    });
  }

  it("renders a guide article at its slug", async () => {
    const guide = GUIDES[0];
    await renderAt(`/guides/${guide.slug}`);
    expect(screen.getByRole("heading", { level: 1, name: guide.title })).toBeInTheDocument();
    // The article is a page inside the shell, so it keeps the navigation.
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
  });

  it("shows the not-found page for a guide that does not exist", async () => {
    await renderAt("/guides/no-such-guide");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/not here/i);
    expect(screen.getByRole("link", { name: /Back to the guides/ })).toBeInTheDocument();
  });

  it("shows the not-found page for an unknown route", async () => {
    await renderAt("/nothing-here");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/not here/i);
  });

  it("keeps the workspace list inside the site shell", async () => {
    await renderAt("/workspaces");
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Footer — explore" })).toBeInTheDocument();
  });

  it("gives every page a title and a description", async () => {
    await renderAt("/features");
    expect(document.title).toContain("Features");
    expect(
      document.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBeTruthy();
  });
});

describe("filterGuides", () => {
  it("returns every guide for the all category", () => {
    expect(filterGuides("All")).toHaveLength(GUIDES.length);
  });

  it("returns only the guides in the chosen category", () => {
    const privacy = filterGuides("Privacy");
    expect(privacy.length).toBeGreaterThan(0);
    expect(privacy.every((guide) => guide.category === "Privacy")).toBe(true);
  });

  it("returns nothing for a category with no guides", () => {
    expect(filterGuides("Nonsense")).toEqual([]);
  });
});
