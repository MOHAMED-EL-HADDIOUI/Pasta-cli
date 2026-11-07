# Site Page Overrides

> **PROJECT:** Pasta
> **Page Type:** Marketing / documentation pages (the routed site inside the app)

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file
> (`design-system/pasta/MASTER.md`). Only deviations from the Master are
> documented here. For all other rules, refer to the Master.

---

## What these pages are

The desktop app has two surfaces: the **workspace** (the working view) and
the **site** (the pages that explain what the product is). The site is
routed with `react-router-dom`'s `HashRouter` and lives in
`src/pages/` + `src/components/site/`.

Hash routing, not path routing: a packaged app serves the interface from a
custom protocol with no server-side fallback, so a path-based URL would
404 the moment the window reloads. A hash survives the reload and is still
a real, linkable URL.

---

## Page-Specific Rules

### The shell — `src/components/site/SiteLayout.tsx`

- **Header:** sticky, 64px, `--surface-1`, hairline bottom. Brand link
  (the full `ProjectLogo` lockup) on the left, pointing at `/`. Desktop
  nav from `lg` up, theme switch and a **Workspaces** secondary button on
  the right, and a menu button below `lg`.
- **Footer:** hairline top, `--surface-1`. Brand lockup and the
  local-first promise on the left, the same routes split into **Explore**
  and **Legal** on the right, and a bottom bar with the year and the
  "No uploads · No telemetry · No account required" line.
- **Main:** `flex-1`, `tabIndex={-1}`, focused on every route change so a
  keyboard reader lands in the new page. A **Skip to content** link sits
  before the header.
- **Scroll:** every route change scrolls to the top. The reader's place is
  the page, not wherever the last page happened to be.

### Navigation

- The routes live in `src/content/navigation.ts` — `PRIMARY_NAV` for the
  header and the footer's Explore column, `LEGAL_NAV` for the footer's
  Legal column. Add a page to the nav there, never in a component.
- Home is the brand's job, so it is not repeated as a nav item; the logo
  is the way home.
- **Active item:** `bg-[var(--brand-subtle)] text-[var(--brand)]` on both
  the desktop nav and the mobile panel.
- The mobile panel lists every item **with its description**, so the menu
  explains itself, and closes on every route change.

### Page anatomy

Every page is the same three beats:

1. `PageHeader` — eyebrow, `h1`, one lead sentence, and the page's
   actions.
2. One or more `Section` bands — `tone="raised"` alternates the surface
   so a long page reads as bands rather than one wall.
3. A closing `CtaBanner` — the one thing the reader can do about the page.

### Type scale

The site is a reading surface, so it runs larger than the workspace:

| Role | Size |
|------|------|
| Page title (`h1`) | `text-3xl` → `text-4xl` |
| Section heading (`h2`) | `text-2xl` |
| Lead paragraph | `text-base` |
| Body | `text-sm` |
| Card title | `text-base` |
| Eyebrow / section label | `.section-label` |
| Long-form body | `.prose` — `0.9375rem` on a 1.75 line height |

### Colour

- **One orange per page.** The `PageHeader` action is `primary` (orange);
  every other action on the page is `secondary`, `ghost` or `brand`. A
  page that has already spent its orange higher up (Home spends it on the
  hero) closes with a `brand` banner.
- Blue is identity: icons, links, the active nav item, the source chips.
- Section bands alternate `--surface-app` and `--surface-1`; there is no
  third surface.

### Component Overrides

- **`PageHeader`** — eyebrow, `h1`, lead, actions. The `h1` of the page.
- **`Section`** — a band with an optional eyebrow / title / description /
  actions and `tone="app" | "raised"`.
- **`Breadcrumbs`** — on every nested page (a guide, a legal document).
  The last crumb is `aria-current="page"`.
- **`Accordion`** — single-open. The trigger owns `aria-expanded` and the
  panel is labelled by it.
- **`Callout`** — a boxed aside. The accent bar and the icon both carry
  the tone, so colour is never the only signal.
- **`CtaBanner`** — the closing action of a page.
- **`PageSkeleton`** — the Suspense fallback. It keeps the page's shape so
  the content does not jump when the real chunk arrives.
- **`NotFound`** — the 404, and reused by pages that have their own idea
  of what is missing.
- **`LegalDocumentView`** — one renderer for both legal documents.

### States

| State | Where |
|-------|-------|
| Loading | `PageSkeleton` — only the page body waits, the header and footer stay |
| Empty | per page: no workspaces, no guide in a category, no search match |
| Error | `ErrorBoundary` — a panel with the message and a **Try again** button |
| Not found | `NotFound` — for an unknown route, an unknown guide slug, an unknown workspace |

### Interaction Overrides

- In-page anchors go through the router (`<Link to={{ hash: "#id" }}>`) and
  are scrolled by `useHashScroll`, which honours reduced motion. A plain
  `#anchor` would be read as a route change.
- Hover states change colour, border or shadow — never a size.
- Every interactive element has a visible focus ring.
- Guides and FAQ provide text search alongside category or section navigation;
  result counts announce changes, and empty states offer a clear recovery action.
- Feature jump links use router hash navigation and `useHashScroll` so anchors
  work inside the packaged HashRouter.
- Guide articles expose their table of contents in a disclosure on narrow
  screens; desktop keeps the contents list beside the reading column.
- Page headers use a restrained brand-tinted edge field and a short eyebrow rule;
  closing banners use a narrow brand rail to reinforce the page's next action.

---

## Page-Specific Components

- `SiteHeader` / `SiteFooter` / `SiteLayout`
- `PageHeader` / `Section` / `Breadcrumbs`
- `FeatureCard` / `GuideCard` / `StepList` / `Accordion` / `Callout`
- `CtaBanner` / `PageSkeleton` / `NotFound` / `LegalDocumentView`
- `ContactForm` — validates, then hands over a finished draft

---

## Recommendations

- Performance: every page except the home page and the two workspace
  views is a lazy chunk; the shell is never unloaded.
- Responsive: single column below `sm`; the two-column splits (features,
  legal) collapse to one column below `lg`.
- Accessibility: one `h1` per page, landmarks for every region, and a
  skip link before everything else.
