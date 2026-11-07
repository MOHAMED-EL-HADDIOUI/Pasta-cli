import { useEffect } from "react";

const SITE_NAME = "Pasta";

function upsertMeta(attribute: "name" | "property", key: string, content: string) {
  const selector = `meta[${attribute}="${key}"]`;
  let tag = document.head.querySelector<HTMLMetaElement>(selector);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

/**
 * Title and description for the current route.
 *
 * A desktop window has no address bar, so the document title is what the
 * task switcher and the window manager show — it has to say which page
 * you are on. The description is what anything that reads the document
 * (a screen reader's page summary, a link preview) gets to see.
 */
export function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const full = title ? `${title} · ${SITE_NAME}` : `${SITE_NAME} — client workspace`;
    document.title = full;
    upsertMeta("name", "description", description);
    upsertMeta("property", "og:title", full);
    upsertMeta("property", "og:description", description);
  }, [title, description]);
}
