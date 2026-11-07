# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/pasta/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

**Project:** Pasta — a local-first desktop workspace for freelancers and consultants.
**Category:** Desktop workspace (Tauri + React), information-dense, two-panel.
**Status:** Implemented. The tokens below are the ones in `src/index.css`; the
Tailwind mapping in `tailwind.config.js` resolves every colour name to them.

---

## Global Rules

### Color Palette

Two accents, two jobs — that is the whole rule:

| Role | Light | Dark | Token |
|------|-------|------|-------|
| Brand (identity, user content) | `#2563EB` | `#7AA8FF` | `--brand` / `--brand-strong` / `--brand-subtle` |
| Accent (the one action per screen) | `#EA580C` | `#FB923C` | `--accent` / `--accent-strong` / `--accent-subtle` |
| App background | `#F4F6F8` | `#0A0F1A` | `--surface-app` |
| Panel surface | `#FFFFFF` | `#111827` | `--surface-1` |
| Recessed surface | `#F8FAFC` | `#161F31` | `--surface-2` |
| Raised surface | `#F1F5F9` | `#1E293B` | `--surface-3` |
| Inset surface | `#EEF2F7` | `#0D1420` | `--surface-inset` |
| Strong ink (headings) | `#0F172A` | `#F8FAFC` | `--ink-strong` |
| Body ink | `#1E293B` | `#E2E8F0` | `--ink` |
| Muted ink | `#5B6B80` | `#9AA8BA` | `--ink-muted` |
| Subtle ink (labels) | `#64748B` | `#8593A8` | `--ink-subtle` |
| Ink on a filled surface | `#FFFFFF` on brand, `#1A0D02` on accent | `#06111F` on brand, `#1A0D02` on accent | `--ink-on-brand` / `--ink-on-accent` |
| Hairline | `#E2E8F0` | `#232F42` | `--line` |
| Strong line | `#CBD5E1` | `#334155` | `--line-strong` |
| Success | `#047857` | `#34D399` | `--success` / `--success-subtle` |
| Warning | `#B45309` | `#FBBF24` | `--warning` / `--warning-subtle` |
| Danger | `#B91C1C` | `#F87171` | `--danger` / `--danger-subtle` |
| Focus ring | `#2563EB` | `#7AA8FF` | `--ring` |

**Rules**

- Never write a raw hex in a component — use the token (`text-[var(--ink-muted)]`)
  or the Tailwind alias (`text-ink-muted`, `bg-surface-2`, `border-line`).
- Blue is identity and the user's own content; orange is the single primary
  action of a screen. Two orange buttons on one screen is a bug.
- Dark mode is a second set of tokens, not an inversion. Both sets are
  authored and both meet 4.5:1 on their own surfaces.
- The accent is a mid-tone orange — white on it is 3.6:1 — so a filled
  accent button carries a **near-black label in both themes** (5.4:1 on
  `#EA580C`, 8.4:1 on `#FB923C`). Its hover goes *lighter*, not darker: a
  deeper orange would put that label back under 4.5:1.
- Status colour never carries meaning alone — it always ships with a label
  or an icon.

### Typography

- **Heading & body font:** Atkinson Hyperlegible (400 / 700), with
  `system-ui` as the fallback. Loaded in `index.html`; the CSP already allows
  `fonts.googleapis.com` and `fonts.gstatic.com`.
- **Mono:** `ui-monospace` stack for file paths and counts
  (`font-mono`) — paths are identifiers, not prose.
- Base body size is `0.875rem` (14px) with `line-height: 1.55`; long-form
  content (chat answers, notes) uses `text-sm` + `leading-relaxed`.

| Role | Size | Weight | Tracking |
|------|------|--------|----------|
| Page title | `text-2xl` | 700 | `-0.011em` |
| Section heading | `text-base` | 700 | `-0.011em` |
| Body | `text-sm` | 400 | normal |
| Control label | `text-xs` | 600 | normal |
| Section label (`.section-label`) | `0.6875rem` | 700 | `0.08em`, uppercase |
| Micro / timestamp | `text-xs` | 400–600 | normal |

No text smaller than `0.6875rem`, and never below 4.5:1 contrast.

`--ink-subtle` is 4.39:1 on `--surface-app` in light mode, so it is only
used for decorative marks (icons, chevrons) and for text that sits on
`--surface-1`. Every label that carries meaning — including
`.section-label` — uses `--ink-muted`, which clears 4.5:1 on every
surface in both themes.

### Spacing

A 4px scale: `1` `2` `3` `4` `5` `6` `8` `10` `12` `16` `20` `24` `32` `40`.
Page gutters are 24px, panels are 16–20px inside, and the gap between
unrelated sections is 24–32px.

### Radii & Elevation

| Token | Value | Usage |
|-------|-------|-------|
| `--radius-xs` | 6px | Chips, small icon buttons |
| `--radius-sm` | 8px | Inputs, buttons, small tiles |
| `--radius-md` | 12px | Panels, message bubbles, cards |
| `--radius-lg` | 16px | Large empty-state tiles |
| `--shadow-xs` | `0 1px 2px rgba(15,23,42,.06)` | Hairline lift on panels |
| `--shadow-sm` | 2-layer | Buttons, bubbles |
| `--shadow-md` | `0 4px 14px rgba(15,23,42,.08)` | Hovered cards |
| `--shadow-lg` | `0 16px 40px rgba(15,23,42,.14)` | Toasts, sheets |
| `--shadow-focus` | `0 0 0 3px rgba(37,99,235,.2)` | Focus ring |

### Motion

| Token | Value | Usage |
|-------|-------|-------|
| `--motion-fast` | 120ms | Hover, colour, press |
| `--motion-base` | 180ms | Entrances, sheets, toasts |
| `--motion-slow` | 280ms | Rare |
| `--ease` | `cubic-bezier(0.2, 0, 0, 1)` | Everything |

Motion is transform/opacity only. `@media (prefers-reduced-motion: reduce)`
in `src/index.css` zeroes every duration — never animate past that.

---

## Brand

### The mark — `src/components/brand/ProjectLogo.tsx`

One shape carries the identity: a single continuous strand, drawn as one
stroke inside a brand tile, with the accent dot in the counter of the letter.
It reads as a "P" and as a twirled strand of pasta.

- **Tile:** the brand gradient (`--brand` → `--brand-strong`), corner radius
  8/32. It is the mark's only rounded container.
- **Strand:** `--ink-on-brand`, stroke width 2.7/32, round caps and joins.
- **Dot:** `--accent`, r 1.95/32, centred at (16.9, 13.4) — inside the
  counter of the bowl, never touching the stroke.
- The mark is decorative (`aria-hidden`): the brand name is always spelled
  out beside it, so the shape never has to carry meaning on its own.

**Never redraw the mark.** Use `ProjectLogoMark` / `ProjectLogo`. A second
copy of the path is a second thing to keep in sync.

### Lockups

| Variant | Contents | Use |
|---------|----------|-----|
| `full` | mark + "Pasta" + optional tagline | app bar, page footers, the error boundary — anywhere the name can be spelled out |
| `compact` | mark only | the detail header trail root, mobile nav, a collapsed sidebar |

Sizes: 28px in the app bar, 22–24px in footers and the detail header, 76px
on the launch splash. Under 22px the counter is lost — do not go there.

The logo is a control only when it navigates: with `onClick` it renders a
`<button>` with an `aria-label` and a focus ring; without one, plain markup.

### Launch splash — `src/components/brand/LogoIntro.tsx`

Mounted once at the app root, so it plays once per document load and never
on internal navigation.

| t | What happens |
|---|--------------|
| 0ms | the mark scales in (340ms) and the strand draws itself (700ms, 140ms delay) |
| 600ms | the accent dot lands in the counter (280ms) |
| 620ms + 48ms per letter | "Pasta" rises letter by letter (320ms each) |
| 880ms | the tagline fades up |
| 1250ms | the splash starts to fade (240ms) and stops taking pointer events |
| 1490ms | the splash is removed from the DOM |
| 4000ms | failsafe — it goes even if the timers above were missed |

Under `prefers-reduced-motion: reduce` none of the choreography runs: the
mark is shown finished and the splash steps aside after 700ms.

### Assets

| File | Use |
|------|-----|
| `public/pasta-mark.svg` | the favicon, and the source for the desktop icons |
| `src-tauri/icons/` | the packaged app / window icons — regenerate with `npx tauri icon public/pasta-mark.svg` |

---

## Component Specs

### Buttons — `src/components/ui/Button.tsx`

One component, six variants, six sizes.

| Variant | Use |
|---------|-----|
| `primary` | The one accent action of the screen (New workspace, Index folder, Send) |
| `brand` | Blue action that is not the screen's primary |
| `secondary` | Everything else that is still a real button |
| `ghost` | Icon-only and low-emphasis actions (back, close, dismiss) |
| `subtle` | Filled but quiet |
| `danger` | Destructive confirmation |

Sizes: `xs` `sm` `default` `lg` `icon` (36px) `iconSm` (32px).

Rules: `cursor-pointer`, `active:scale-[0.98]`, a visible
`focus-visible` ring in `--ring` offset by the app background, and
`disabled:opacity-55 disabled:shadow-none`. `loading` shows a spinner, sets
`aria-busy` and disables the button.

### Fields — `src/components/ui/Field.tsx`, `Input`, `Textarea`, `Select`

Every field has a **visible label** (`Field`), a hint or an error under it,
and the shared `.field` look: `--surface-1` fill, `--line` border,
`--radius-sm`, 15px text, `--shadow-xs`. Focus swaps the border to `--brand`
and adds `--shadow-focus`. `aria-invalid` adds `.field-invalid`
(danger border + danger ring).

A placeholder is never the label. A textarea resizes itself; a select draws
its chevron inline so it needs no wrapper.

### Panels — `.panel`

`--surface-1` fill, `--line` border, `--radius-md`, `--shadow-xs`. Cards,
forms and empty states use it; there is no second card surface.

### Toasts — `src/components/ui/Toast.tsx`

A neutral panel with a 1px coloured bar and a variant icon (info /
success / alert). `role="status"` for information, `role="alert"` for
destructive. They sit below the app bar (`top-20`) so they never cover the
header controls, and the container is `aria-live="polite"`.

### Prose — `.prose`

The one long-form treatment, used by the guides and the legal documents:
15px on a 1.75 line height, muted ink, 1.1rem between blocks and 2.75rem
between sections. Headings step down from `text-xl`; lists are marked
with a subtle marker; links are brand-coloured with a hairline underline;
`code` sits on `--surface-3` in mono.

`.prose` styles only the elements the copy actually uses. A callout
inside a section is spaced like a paragraph, not like a section — the
spacing rules are scoped to `section > * + *`, never to the whole page.

---

## Style Guidelines

**Style:** Flat, information-dense desktop workspace. Hairline borders carry
the structure; shadows are used only for lift (hover, overlay, focus).

**Key effects:** immediate press feedback (scale 0.98), one accent action per
screen, status expressed as a dot **and** a word, entrance animation of
150–180ms, thin quiet scrollbars.

### Anti-Patterns (Do NOT Use)

- ❌ Emojis as icons — use Lucide SVG icons
- ❌ Missing `cursor:pointer` on clickable elements
- ❌ Layout-shifting hovers — animate colour, border, shadow or transform
- ❌ Low contrast text — 4.5:1 minimum, in both themes
- ❌ Instant state changes — 120–280ms transitions
- ❌ Invisible focus states
- ❌ Placeholder-only fields
- ❌ A second blue or a second orange on one screen
- ❌ Nested interactive elements (a button inside a button, or a `role="button"`
  card that contains buttons)
- ❌ Raw hex values in components
- ❌ Icon-only buttons without an accessible name
- ❌ A hand-drawn or copy-pasted copy of the logo mark — use `ProjectLogo`

---

## Pre-Delivery Checklist

- [ ] No emojis used as icons (use SVG instead)
- [ ] All icons from one set (Lucide)
- [ ] `cursor-pointer` on all clickable elements
- [ ] Hover states with smooth transitions (120–280ms)
- [ ] Light **and** dark: text contrast 4.5:1 minimum
- [ ] Focus states visible for keyboard navigation
- [ ] `prefers-reduced-motion` respected
- [ ] Every field has a visible label
- [ ] Every screen has loading, empty, error and success states
- [ ] Exactly one primary (accent) action per screen
- [ ] No nested interactive elements
- [ ] Responsive: 375px, 768px, 1024px, 1440px
- [ ] No content hidden behind fixed bars
- [ ] No horizontal scroll on mobile
