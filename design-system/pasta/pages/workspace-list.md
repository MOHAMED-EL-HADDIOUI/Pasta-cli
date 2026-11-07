# Workspace List Page Overrides

> **PROJECT:** Pasta
> **Page Type:** Workspace index (desktop app, not a marketing page)

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file
> (`design-system/pasta/MASTER.md`). Only deviations from the Master are
> documented here. For all other rules, refer to the Master.

---

## Page-Specific Rules

- The list opens with a local-library masthead: state where workspace data lives,
  then keep search and the single create action in the same visual band.
- Empty and no-match states explain the next useful step instead of leaving the
  user at a dead end.

### Layout Overrides

- **Max Width:** 1200px, centred, 24px gutters.
- **Chrome:** the list is a routed view (`/workspaces`) inside the site
  shell — the sticky 64px `SiteHeader` above it and the `SiteFooter`
  below it. It brings **no** app bar of its own and **no** footer of its
  own: the shell's header carries the brand, the navigation, the theme
  switch and a **Workspaces** button, and the shell's footer carries the
  brand lockup and the local-first promise. See
  `design-system/pasta/pages/site.md`.
- **Page head:** title (24px bold) + one-line subtitle on the left; search
  field and the **New workspace** button on the right.
- **Stat row:** a hairline-bounded row of number+label pairs — workspace
  count, indexed count, total chunks. It answers "what is in here?" before
  the user scrolls.
- **Grid:** 1 column on phones, 2 at ≥640px, 3 at ≥1024px, 16px gutters.

### Component Overrides

- **Workspace card:** `.panel` with a monogram tile (up to two letters from
  the name), the name as a **native button** (the card is clickable through a
  stretched `::after`, never through `role="button"` on the article), the
  linked path in mono, a status pill and the chunk count, then a full-width
  secondary **Open workspace** button. The delete control sits above the
  click layer and asks for a second click to confirm.
- **Status pill:** green + "Indexed & ready", or neutral + "Not indexed yet".
  The dot never carries the meaning alone.
- **Count label:** `indexedCount` is a count of **chunks**, not documents —
  label it "chunks".
- **Search:** a labelled field with a search icon and a clear button; it
  appears only once there is something to search. A query with no match gets
  its own small empty state with a **Clear search** action.
- **Create panel:** appears under the page head, `.panel`, max 672px wide,
  with a labelled name field and a hint. The name field takes the autofocus;
  **Create workspace** is disabled until something is typed.
- **Empty state (no workspaces):** centred icon tile, heading, one sentence,
  and a **Create your first workspace** button — an empty state must offer
  the next action.
- **Empty state (no search match):** smaller, with the query echoed and a
  **Clear search** button.

### Interaction Overrides

- **Hover:** the card lifts by border colour and shadow only — no transform,
  so nothing on the page shifts.
- **Delete:** first click arms the confirmation (check / cancel); the
  destructive action is a second click on a separate control.
- **Search:** filters by name, case-insensitively; the stat row reports
  "showing N of M" while a query is active.

---

## Page-Specific Components

- `SiteHeader` / `SiteFooter` (the shell — see `pages/site.md`)
- `Stat` (value + label pair)
- `WorkspaceCard` (monogram, name button, path, status pill, chunk count)
- `CreatePanel` (labelled name field + hint + actions)
- `EmptyState` (icon, heading, copy, action)

---

## Recommendations

- Entrance: stagger the card grid by 30–40ms per card on first paint.
- Performance: the list is local state — no fetch, no skeleton needed.
- Responsive: single column below 640px; the create panel stacks its
  actions under the field.
