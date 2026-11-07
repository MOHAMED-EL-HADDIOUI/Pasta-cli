import { describe, it, expect } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "../../ui/Button";
import { ThemeProvider } from "../../../hooks/useTheme";
import { Accordion } from "../Accordion";
import { Breadcrumbs } from "../Breadcrumbs";
import { ContactForm } from "../ContactForm";
import { SiteFooter } from "../SiteFooter";
import { SiteHeader } from "../SiteHeader";
import { LegalDocumentView } from "../LegalDocumentView";
import { usePageMeta } from "../usePageMeta";
import { PRIVACY } from "../../../content/legal";

/** Render a tree inside a router, optionally at a given path. */
function renderAt(ui: React.ReactElement, path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>{ui}</ThemeProvider>
    </MemoryRouter>,
  );
}

describe("Button asChild", () => {
  it("renders a slotted link with an icon and a label", () => {
    // Regression: the slot takes exactly one element child. Rendering the
    // loading spinner as a second child made every page in the app throw
    // "Slot failed to slot onto its children".
    renderAt(
      <Button asChild>
        <Link to="/guides">
          Read the guides
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </Button>,
    );
    const link = screen.getByRole("link", { name: /Read the guides/ });
    expect(link).toBeInTheDocument();
    // The child keeps its own children — the icon and the label.
    expect(link.textContent).toContain("Read the guides");
    expect(link.querySelector("svg")).not.toBeNull();
  });

  it("keeps the slotted element as the only child of the slot", () => {
    renderAt(
      <Button asChild variant="secondary">
        <Link to="/faq">FAQ</Link>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "FAQ" })).toBeInTheDocument();
  });
});

describe("SiteHeader", () => {
  it("marks the current route as the active nav item", () => {
    renderAt(<SiteHeader />, "/features");
    const active = screen.getByRole("link", { name: "Features" });
    expect(active).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "About" })).not.toHaveAttribute("aria-current");
  });

  it("does not repeat Home in the navigation", () => {
    renderAt(<SiteHeader />, "/");
    const nav = screen.getByRole("navigation", { name: "Primary" });
    expect(within(nav).queryByRole("link", { name: "Home" })).toBeNull();
  });

  it("opens the mobile panel and closes it on a route change", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <ThemeProvider>
          <SiteHeader />
          <Routes>
            <Route path="/" element={<div>home</div>} />
            <Route path="/faq" element={<div>faq</div>} />
          </Routes>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByRole("navigation", { name: "Mobile" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open the menu" }));
    const mobile = screen.getByRole("navigation", { name: "Mobile" });
    expect(mobile).toBeInTheDocument();

    // Leaving the page must close the panel, or it covers the new page.
    fireEvent.click(within(mobile).getByRole("link", { name: /FAQ/ }));
    expect(screen.queryByRole("navigation", { name: "Mobile" })).toBeNull();
  });
});

describe("SiteFooter", () => {
  it("links to every site page", () => {
    renderAt(<SiteFooter />);
    const explore = screen.getByRole("navigation", { name: "Footer — explore" });
    for (const label of ["Workspaces", "Features", "Use cases", "Guides", "About", "FAQ"]) {
      expect(within(explore).getByRole("link", { name: label })).toBeInTheDocument();
    }
    const legal = screen.getByRole("navigation", { name: "Footer — legal" });
    expect(within(legal).getByRole("link", { name: "Privacy" })).toBeInTheDocument();
    expect(within(legal).getByRole("link", { name: "Terms" })).toBeInTheDocument();
  });

  it("marks the current page in the footer", () => {
    renderAt(<SiteFooter />, "/privacy");
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("aria-current", "page");
  });
});

describe("Breadcrumbs", () => {
  it("links the trail and marks the last crumb as the current page", () => {
    renderAt(
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Guides", to: "/guides" },
          { label: "How local retrieval works" },
        ]}
      />,
    );
    const nav = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(nav).getByRole("link", { name: "Home" })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: "Guides" })).toBeInTheDocument();
    expect(within(nav).getByText("How local retrieval works")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});

describe("Accordion", () => {
  const items = [
    { id: "a", question: "First question?", answer: "First answer." },
    { id: "b", question: "Second question?", answer: "Second answer." },
  ];

  it("opens an item and closes it again", () => {
    render(<Accordion items={items} />);
    const trigger = screen.getByRole("button", { name: "First question?" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("First answer.")).toBeInTheDocument();

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("is single-open — opening one closes the other", () => {
    render(<Accordion items={items} />);
    const first = screen.getByRole("button", { name: "First question?" });
    const second = screen.getByRole("button", { name: "Second question?" });

    fireEvent.click(first);
    fireEvent.click(second);

    expect(first).toHaveAttribute("aria-expanded", "false");
    expect(second).toHaveAttribute("aria-expanded", "true");
  });
});

describe("ContactForm", () => {
  it("reports the missing fields instead of claiming to have sent anything", () => {
    render(<ContactForm />);
    fireEvent.click(screen.getByRole("button", { name: /Prepare my message/ }));

    expect(screen.getByText("Tell us who you are — a first name is enough.")).toBeInTheDocument();
    expect(screen.getByText("We need an address to reply to.")).toBeInTheDocument();
    expect(screen.getByText("Tell us what you need.")).toBeInTheDocument();
    // The invalid fields are marked for assistive technology too.
    expect(screen.getByLabelText(/Your name/)).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByText("Your message is ready")).toBeNull();
  });

  it("rejects an address that is not an email address", () => {
    render(<ContactForm />);
    fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: "Sam" } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "sam@example" } });
    fireEvent.change(screen.getByLabelText(/Your message/), {
      target: { value: "The sidecar will not start on my machine." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Prepare my message/ }));

    expect(screen.getByText("That does not look like an email address.")).toBeInTheDocument();
  });

  it("hands over a finished draft once the form is valid", () => {
    render(<ContactForm />);
    fireEvent.change(screen.getByLabelText(/Your name/), { target: { value: "Sam" } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: "sam@example.com" } });
    fireEvent.change(screen.getByLabelText(/Your message/), {
      target: { value: "The sidecar will not start on my machine." },
    });
    fireEvent.click(screen.getByRole("button", { name: /Prepare my message/ }));

    expect(screen.getByText("Your message is ready")).toBeInTheDocument();
    const draft = screen.getByLabelText("Your message, ready to send") as HTMLTextAreaElement;
    expect(draft.value).toContain("sam@example.com");
    expect(draft.value).toContain("The sidecar will not start on my machine.");
    // Nothing is claimed to have been delivered.
    expect(screen.getByText(/Nothing has been sent yet/)).toBeInTheDocument();
  });
});

describe("usePageMeta", () => {
  it("sets the document title and the description", () => {
    function Probe() {
      usePageMeta("Features", "What the workspace can do.");
      return null;
    }
    render(<Probe />);
    expect(document.title).toBe("Features · Pasta");
    expect(
      document.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBe("What the workspace can do.");
  });
});

describe("LegalDocumentView", () => {
  it("renders the sections, a table of contents and the closing action", () => {
    renderAt(<LegalDocumentView document={PRIVACY} />);

    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
    for (const section of PRIVACY.sections) {
      expect(screen.getByRole("heading", { level: 2, name: section.heading })).toBeInTheDocument();
    }
    // The table of contents links to every section by anchor.
    const toc = screen.getByRole("navigation", { name: "On this page" });
    for (const section of PRIVACY.sections) {
      expect(within(toc).getByRole("link", { name: section.heading })).toBeInTheDocument();
    }
    // And the document offers the one thing a reader can do about it.
    expect(screen.getByRole("link", { name: /Go to support/ })).toBeInTheDocument();
  });
});

describe("the app shell", () => {
  it("keeps the site header, the page and the site footer together", () => {
    renderAt(
      <>
        <SiteHeader />
        <main>
          <h1>The page</h1>
        </main>
        <SiteFooter />
      </>,
      "/about",
    );
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "The page" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Footer — explore" })).toBeInTheDocument();
  });
});
