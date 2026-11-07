# Workspace Detail Page Overrides

> **PROJECT:** Pasta
> **Page Type:** Client workspace / chat dashboard

> ⚠️ **IMPORTANT:** Rules in this file **override** the Master file
> (`design-system/pasta/MASTER.md`). Only deviations from the Master are
> documented here. For all other rules, refer to the Master.

---

## Page-Specific Rules

- Folder selection is a two-step review flow: label the first action “Review
  files”, show the manifest, then label the second action with its reviewed file
  count. A zero-file manifest explains why indexing cannot proceed.

### Layout Overrides

- **Layout:** two-column split on desktop (≥768px): left sidebar (indexing +
  drafting), right chat panel. Below 768px the sidebar becomes a bottom sheet
  and the chat fills the screen.
- **Sidebar Width:** 320px fixed; `--surface-2` fill, hairline border on the
  right. A brand footer — the full `ProjectLogo` lockup with the "Runs
  entirely on this machine" tagline — is pinned to the bottom of the
  sidebar, below the indexing and drafting sections.
- **Header Height:** 64px, sticky, `--surface-1` fill. Left: back button, the
  compact `ProjectLogo` mark, workspace name, path in mono. Right: chunk
  count, engine status pill, theme switch.
- **Trail:** the mark is the root of the trail, so the mark goes **home**
  (`/`) and the back arrow goes **back to the list** (`/workspaces`). The
  two are never the same target, and neither is a dead end.
- **Shell:** the detail view is a full-height route *outside* the site
  shell — the chat needs the whole window, and the shell's header would
  stack on top of this one. The header above is the only chrome; the
  site footer is not rendered here.
- **Chat Area:** flex column; the log scrolls, the composer is pinned to the
  bottom with a hairline above it. Messages are capped at 85% width.
- **Composer:** centred, max 768px, so the reading column does not stretch
  across a wide window.

### Spacing Overrides

- Sidebar padding 20px; section gap 28px.
- Chat padding 20px horizontal, 24px vertical; message gap 20px.
- Composer padding 16px/20px; 8px between field and button.

### Typography Overrides

- **Workspace Name:** `text-base` / 700, truncated.
- **Path:** `text-xs` mono, `--ink-subtle`.
- **Role label:** `0.6875rem` / 700, uppercase, tracked — "YOU" / "PASTA"
  above every message, so the transcript is readable without avatars.
- **Status Pill:** `text-xs` / 600 on a tinted chip, with a dot.
- **Message Body:** `text-sm` / leading-relaxed, `whitespace-pre-wrap`.
- **Timestamp:** `text-xs`; on the user bubble it uses the on-brand ink, not
  a translucent white.
- **Citation Source:** `text-xs` / 600 mono, basename only, full path in the
  `title`. **Citation Snippet:** `text-xs` italic, muted.

### Color Overrides

- **Sidebar:** `--surface-2`.
- **Chat panel:** `--surface-app`, with messages on `--surface-1`.
- **User bubble:** `--brand` with `--ink-on-brand` (dark ink in dark mode).
- **Assistant bubble:** `--surface-1`, `--line` border, `--ink` text.
- **Primary action:** `--accent` for **Index folder** and **Send**; **Draft
  document** is secondary. One accent per screen region, never two in the
  same block.
- **Status indicators:** ready = `--success`, starting = `--warning` with a
  slow pulse, error = `--danger`. Each is paired with a word.

### Component Overrides

- **Header:** back button (icon, 36px, `aria-label="Back to workspaces"`),
  name + path, chunk count, status pill, theme switch.
- **Index section:** labelled **Folder path** field, **Choose folder**
  (secondary) and **Index folder** (accent) side by side, the chunk count
  under them, then the reviewed manifest — "N files will be indexed", the
  file list, and how many were skipped and why.
- **Indexing feedback:** while indexing, a card with a pulsing accent dot,
  the folder name, the "this can take a few minutes" note and an
  indeterminate bar — the button alone is not enough feedback for a task
  that runs for minutes.
- **Draft section:** labelled **Document type** select and **Client notes**
  textarea with a hint that the draft is written from the notes plus the
  indexed files.
- **Send button:** accent, disabled while the input is empty or the engine
  is down. **Stop** replaces it while a stream is running (wired to the
  abort function `chatStream` returns).
- **Composer:** auto-growing textarea, 44px minimum, 160px ceiling;
  "Enter to send · Shift+Enter for a new line" under it. The IME composition
  is respected — Enter never sends mid-composition.
- **Thinking indicator:** three pulsing dots while the answer is still
  empty, so a slow model does not look like a broken one.
- **Copy / export buttons:** icon-only Lucide, 32–36px, `aria-label`
  required.
- **Citations:** collapsible. The header is a button — "Sources" or
  "Retrieved passages" (uncited answers say so) with a count badge — that
  expands the list. Expanded by default for one or two passages, collapsed
  beyond that so the answer stays the thing you read.
- **Empty state:** centred icon + heading + copy, and the copy changes with
  the chunk count: "Index this client's files to begin" before indexing,
  "Ask about this client's files" after.

### Interaction Overrides

- **Engine startup:** the status pill reads "Starting sidecar…" with an
  amber pulse, then "Local RAG ready" in green. While it is not ready the
  composer is disabled and says why.
- **Message send:** the user message appears immediately, the assistant
  message streams in with a thinking indicator until the first token.
- **Persistence:** the conversation is written to `localStorage` when the
  stream ends (not on every token) and once more on unmount, so navigating
  away mid-answer still keeps what was said.
- **Press feedback:** scale 0.98 on buttons, 120ms.
- **Reduced motion:** respected globally — entrances, pulses and the caret
  all stop.

---

## Page-Specific Components

- `WorkspaceHeader` (back, name, path, chunk count, status pill, theme)
- `StatusPill` (dot + word, three states)
- `IndexSection` (path field, choose/index, chunk count, manifest, progress)
- `DraftSection` (type select, notes, draft button)
- `MessageBubble` (role label, body, timestamp, flags, citations)
- `Citations` (collapsible header + list)
- `CitationItem` (file name, snippet, copy)
- `ThinkingDots`
- `Composer` (auto-growing field, send/stop, hint)
- `EmptyChatState` (icon + heading + copy, varies by chunk count)

---

## Recommendations

- Effects: message entrance slide-up (180ms), toast slide-in, sheet
  slide-up, caret blink while streaming.
- Performance: start the sidecar lazily when the workspace opens; do not
  write to `localStorage` per token.
- Responsive: below 768px the sidebar becomes a bottom sheet driven by a
  three-item tab bar with safe-area padding.
- CTA placement: **Index folder** and **Send** are the two accent actions
  and they are always visible — never behind an overflow menu.
