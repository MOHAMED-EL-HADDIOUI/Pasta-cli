import { NavLink } from "react-router-dom";
import { ProjectLogo } from "../brand/ProjectLogo";
import { LEGAL_NAV, PRIMARY_NAV } from "../../content/navigation";
import { SUPPORT_EMAIL } from "../../content/contact";

/** A footer link that shows where the reader already is. */
const footerLink = ({ isActive }: { isActive: boolean }) =>
  `rounded-[var(--radius-xs)] text-sm transition-colors duration-[var(--motion-fast)] hover:text-[var(--ink-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
    isActive ? "font-semibold text-[var(--brand)]" : "text-[var(--ink-muted)]"
  }`;

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-[var(--line)] bg-[var(--surface-1)]">
      <div className="mx-auto w-full max-w-[1200px] px-6 py-12">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <ProjectLogo variant="full" size={26} tagline="Client workspace" />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[var(--ink-muted)]">
              A local-first AI workspace for freelancers and consultants. Your clients&rsquo; files
              are read, indexed and answered on this machine — never uploaded.
            </p>
          </div>

          <nav aria-label="Footer — explore">
            <h2 className="section-label">Explore</h2>
            <ul className="mt-3 space-y-2">
              <li>
                <NavLink to="/workspaces" className={footerLink}>
                  Workspaces
                </NavLink>
              </li>
              {PRIMARY_NAV.filter((item) => item.to !== "/").map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className={footerLink}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Footer — legal">
            <h2 className="section-label">Legal</h2>
            <ul className="mt-3 space-y-2">
              {LEGAL_NAV.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className={footerLink}>
                    {item.label}
                  </NavLink>
                </li>
              ))}
              <li>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="rounded-[var(--radius-xs)] text-sm text-[var(--ink-muted)] transition-colors duration-[var(--motion-fast)] hover:text-[var(--ink-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  Contact
                </a>
              </li>
            </ul>
          </nav>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
          <p className="text-xs text-[var(--ink-muted)]">
            &copy; {year} Pasta. Runs entirely on this machine.
          </p>
          <p className="text-xs text-[var(--ink-muted)]">
            No uploads &middot; No telemetry &middot; No account required
          </p>
        </div>
      </div>
    </footer>
  );
}
