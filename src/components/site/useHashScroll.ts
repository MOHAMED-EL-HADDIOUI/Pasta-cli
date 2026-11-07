import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { useReducedMotion } from "../../hooks/useReducedMotion";

/**
 * Puts the reader where an in-page link asked them to go.
 *
 * The app routes on the URL hash, so a plain `#anchor` would be read as a
 * route change rather than a jump. In-page links therefore carry their
 * fragment in the router's own location, and this hook does the scrolling.
 */
export function useHashScroll() {
  const location = useLocation();
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.replace(/^#/, "");
    if (!id) return;
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }, [location.hash, reduced]);
}
