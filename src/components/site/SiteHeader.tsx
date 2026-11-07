import { useEffect, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { FolderOpen, Menu, X } from "lucide-react";
import { ProjectLogo } from "../brand/ProjectLogo";
import { ThemeToggle } from "../ThemeToggle";
import { Button } from "../ui/Button";
import { PRIMARY_NAV } from "../../content/navigation";

/** Home is the brand's job, so it is not repeated as a nav item. */
const NAV_ITEMS = PRIMARY_NAV.filter((item) => item.to !== "/");

const linkClass = (isActive: boolean) =>
  `rounded-[var(--radius-sm)] px-3 py-2 text-sm font-semibold transition-colors duration-[var(--motion-fast)] ease-[var(--ease)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-1)] ${
    isActive
      ? "bg-[var(--brand-subtle)] text-[var(--brand)]"
      : "text-[var(--ink-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)]"
  }`;

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // The Workspaces button is a nav item in disguise: on the workspace
  // routes it carries the same selected treatment as the nav links.
  const workspacesActive =
    location.pathname === "/workspaces" || location.pathname.startsWith("/workspaces/");

  // A route change must always close the panel — otherwise it stays open
  // over the page the reader just asked for.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--surface-1)]">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-3 px-6">
        <Link
          to="/"
          className="shrink-0 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-1)]"
          title="Pasta — home"
        >
          <ProjectLogo variant="full" size={28} />
        </Link>

        <nav aria-label="Primary" className="ml-2 hidden lg:flex lg:items-center lg:gap-0.5">
          {NAV_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => linkClass(isActive)}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Button
            asChild
            variant={workspacesActive ? "selected" : "secondary"}
            size="sm"
            className="hidden sm:inline-flex"
          >
            <NavLink to="/workspaces">
              <FolderOpen className="size-4" aria-hidden="true" />
              Workspaces
            </NavLink>
          </Button>
          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls="site-mobile-nav"
            aria-label={menuOpen ? "Close the menu" : "Open the menu"}
            className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--surface-3)] hover:text-[var(--ink-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--surface-1)] cursor-pointer lg:hidden"
          >
            {menuOpen ? (
              <X className="size-5" aria-hidden="true" />
            ) : (
              <Menu className="size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          id="site-mobile-nav"
          className="animate-message-in border-t border-[var(--line)] bg-[var(--surface-1)] lg:hidden"
        >
          <nav aria-label="Mobile" className="mx-auto w-full max-w-[1200px] px-4 py-3">
            <ul className="space-y-0.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      `block rounded-[var(--radius-sm)] px-3 py-2 transition-colors duration-[var(--motion-fast)] ${
                        isActive
                          ? "bg-[var(--brand-subtle)] text-[var(--brand)]"
                          : "text-[var(--ink)] hover:bg-[var(--surface-3)]"
                      }`
                    }
                  >
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="block text-xs text-[var(--ink-muted)]">{item.description}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
            <Button
              asChild
              variant={workspacesActive ? "selected" : "secondary"}
              size="default"
              className="mt-3 w-full"
            >
              <NavLink to="/workspaces">
                <FolderOpen className="size-4" aria-hidden="true" />
                Open workspaces
              </NavLink>
            </Button>
          </nav>
        </div>
      )}
    </header>
  );
}
