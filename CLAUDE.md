# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Pasta — a local-first AI workspace for freelancers and consultants. Tauri 2 desktop shell (React + Vite + TS + Tailwind) wrapping a Python RAG sidecar, plus a standalone cloud API for accounts/subscriptions.

`AGENTS.md` at the repo root carries the same operational rules; keep the two in sync when commands or layout change.

## Layout

- `src/` — React frontend. Path alias `@/*` → `src/*` (defined in both `vite.config.ts` and `tsconfig.json`).
- `src/pages/` — the routed site: one file per page (`Home`, `Features`, `UseCases`, `Guides`, `GuideArticle`, `About`, `Faq`, `Support`, `Privacy`, `Terms`, `NotFound`, `WorkspaceListPage`, `WorkspaceDetailPage`).
- `src/components/site/` — the site's chrome and its reusable pieces (`SiteLayout`, `SiteHeader`, `SiteFooter`, `PageHeader`, `Section`, `Breadcrumbs`, `Accordion`, `Callout`, `CtaBanner`, `FeatureCard`, `GuideCard`, `StepList`, `ContactForm`, `LegalDocumentView`, `PageSkeleton`, `usePageMeta`, `useHashScroll`).
- `src/content/` — the site's copy, as typed modules rather than JSX: `navigation.ts`, `features.ts`, `use-cases.ts`, `guides.ts`, `faq.ts`, `contact.ts`, `legal.ts`, `workspaces.ts`. Add or change a page's words here, not in the component.
- `src/components/ui/` — primitives (`Button`, `Field`, `Input`, `Select`, `Textarea`, `Toast`); `src/components/brand/` — `ProjectLogo`, `LogoIntro`.
- `src-tauri/src/main.rs` — the entire Rust host. Six Tauri commands: `start_sidecar`, `preview_manifest`, `index_workspace`, `chat`, `delete_workspace`, `stop_sidecar`.
- `src-tauri/sidecar/` — local RAG service (FastAPI + SQLite vector store + sentence-transformers + Ollama). Own `.venv`; the Rust host spawns `sidecar/run.py` from it.
- `cloud-api/` — FastAPI cloud service (FastAPI + Postgres + Alembic, port 8001). Runs separately; the desktop app does not call it today.
- `shared/` — modules both Python services need. Canonical copies only; `scripts/sync_shared.py` generates the per-service copies into `app/core/`.
- `scripts/` — repo-level gates: `sync_shared.py`, `check_locks.py`, `scan_secrets.py`, `check_capabilities.py`; plus `build_sidecar.py` (PyInstaller bundle, runs via Tauri `beforeBuildCommand`, not a CI gate).
- `design-system/pasta/MASTER.md` — design tokens/rules. A page file at `design-system/pasta/pages/<page>.md` **overrides** MASTER for that page — check for it before building UI.

## Commands

Verification = the CI jobs in `.github/workflows/ci.yml` (`frontend-tests`, `python-tests`, `lockfile-check`, `repo-checks`, `dependency-audit`, `tauri-check`). There is no linter/formatter config anywhere in the repo — don't invent one.

Frontend:
- `npm ci`
- `npm run test` — vitest, jsdom, setup in `src/test/setup.ts`
- `npm run build` — `tsc -b && vite build`; this doubles as the typecheck
- Single file: `npm run test -- src/hooks/__tests__/useWorkspaces.test.ts`
- Single test name: `npm run test -- -t "creates a workspace"`

Python (each service has its own `requirements.txt`/`requirements.lock`; tests need no running services or DB):
- `cd cloud-api && pip install -r requirements.txt && pytest tests -v`
- `cd src-tauri/sidecar && pip install -r requirements.txt && pytest tests -v`
- `cloud-api/tests/conftest.py` forces a temp-file SQLite DB and a test JWT secret *before* importing the app. Docker Postgres (`cloud-api/docker-compose.yml`) is only needed to run the API, never to test it.
- `src-tauri/sidecar/tests/conftest.py` swaps in a fake embedding model and temp vector store, so the suite never downloads models or contacts Ollama.

Rust:
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path src-tauri/Cargo.toml`

Repo gates (all four run in CI; run them by hand before claiming a change is done):
- `python scripts/sync_shared.py --check` — the per-service copies of `shared/*.py` match the canonical ones. Run `python scripts/sync_shared.py` to write them.
- `python scripts/check_locks.py` — `requirements.lock` still matches `requirements.txt` (needs `uv`).
- `python scripts/scan_secrets.py` — no credential-shaped string in the tree.
- `python scripts/check_capabilities.py` — the Tauri capability set and both CSPs are still minimal.

Migrations (cloud-api, Postgres only — the SQLite test DB is built from the models, not from migrations):
- `cd cloud-api && alembic upgrade head`

Run the app: `npm run tauri dev` (runs `npm run dev` first, then the Tauri host).

## Architecture

### Process topology

Three processes, all local-first:

1. **Webview (React)** — talks to the Rust host over Tauri `invoke()`, and talks to the sidecar over plain `fetch` to `http://localhost:8000`.
2. **Rust host** (`src-tauri/src/main.rs`) — spawns the sidecar as a child process, owns its lifecycle, and proxies `index_workspace` / `chat` to it via `reqwest`.
3. **Sidecar** (FastAPI, port 8000) — does the real work: indexing, vector search, Ollama chat.

### Shared modules (`shared/`)

The two Python services are deployed independently, so a module both of them need is duplicated rather than imported. `shared/<module>.py` is the canonical copy; `scripts/sync_shared.py` writes it into each service's `app/core/` and `--check` fails the build when a copy drifts. **Edit the copy in `shared/`, then run `python scripts/sync_shared.py`** — editing a service's copy directly will be overwritten and will fail the CI check.

Current shared modules:
- `security_headers.py` — the header set both services send (`BASE_HEADERS`, `TRANSPORT_SECURITY`, `no-store` on the auth paths).
- `audit.py` — the request-id middleware, the audit log format, and the sanitiser.
- `payload_limits.py` — one answer for a body that is too large (413) or malformed (422 without echoing the input).

### Request ids and audit records

Every response carries an `X-Request-ID` header. A client-supplied id is honoured only if it matches `^[A-Za-z0-9._-]{1,64}$` — it is echoed in a header and written to a log, so it must be inert. The id is bound to the log records of the request through a `ContextVar` and `logging.setLogRecordFactory` (a logger *filter* would never see a child logger's records).

Audit records are one JSON object per line on the `pasta.audit` logger: `event`, `decision`, `actor`, `request_id`, `service`, `ts`. Never log a credential — `audit.sanitize()` drops the known secret field names, and the tests assert the password never reaches the log.

### Sidecar auth model

The sidecar has two capabilities and therefore two tokens, both generated by the Rust host on spawn (`getrandom`, 256-bit). The host starts the sidecar **once** — `SidecarRegistry` holds a start lock for the whole sequence, because React runs effects twice in development and two concurrent starts used to spawn two sidecars (the loser of the port bind died, but the webview kept its token, so every request it made was then refused):

- `PASTA_SIDECAR_TOKEN` — the *chat* token. It reads the corpus (`/chat`, `/chat/stream`) and reaches the webview, so it must not be able to touch the file system. The frontend caches it in `src/lib/api.ts` (`sidecarToken`) and attaches it to every fetch.
- `PASTA_SIDECAR_INDEX_TOKEN` — the *index* token. It is held only by the Rust host and is the only thing that can call `/index`.

The sidecar's `guard_local_api` middleware requires the matching token in `X-Pasta-Token` (constant-time compare), rejects non-loopback `Host` headers (blocks browser DNS rebinding), and fails closed with 503 when no token is configured. If `PASTA_SIDECAR_INDEX_TOKEN` is unset the chat token is accepted for `/index` too, which keeps single-token dev runs working; the Rust host always sets both.

Consequences worth knowing:
- `src/lib/api.ts` duplicates the port constant `SIDECAR_PORT = 8000` that Rust hardcodes; keep them in sync. `PASTA_SIDECAR_PORT` overrides the port.
- `SIDECAR_ALLOW_UNAUTHED=1` is a dev-only escape hatch that disables the token check entirely. The sidecar refuses to start with it set when `PASTA_ENV=production`.
- The token path is a security boundary, not plumbing: the sidecar can read the whole indexed corpus.
- Every POST route must be listed in the sidecar's `_TOKEN_PATHS`; a test asserts that, so a new route cannot skip the guard. `/health/ready` is on that list too: it is the readiness probe the Rust host uses, and it must carry the token so a sidecar left over from an earlier run cannot answer for a fresh one. Plain `/health` stays open — it says nothing.

### Request paths

- **Manifest**: the user picks a folder → `invoke("preview_manifest")` → Rust walks it and returns the resolved file list (skipping symlinks, hidden and secret files). The user approves that list.
- **Indexing**: `WorkspaceDetail` → `invoke("index_workspace")` → Rust → `POST /index` (with the *index* token) → `indexer.index_paths()`. The sidecar only ever accepts a manifest of individual files — a directory is a 422 — so it never walks a tree of its own accord.
- **Chat**: `invoke("chat")` → Rust → `POST /chat` → `search_index()` (top-5) → `ollama_client.generate_answer()` → grounded citations.
- **Streaming**: `chatStream()` in `src/lib/api.ts` bypasses Rust and `fetch`es `POST /chat/stream` directly from the webview, parsing SSE `data:` frames. A frame starting with `{"__citations__":` carries citations + `fallback`/`cited` flags; `[DONE]` ends the stream.

### RAG internals (`src-tauri/sidecar/app/core/`)

- `indexer.py` — a local SQLite vector database under `~/.pasta/data/vectors.sqlite3`, keyed by the exact workspace id. Existing Chroma indexes are not imported; users must reindex their original workspace files once after upgrading. Embeddings are computed locally by `all-MiniLM-L6-v2` **pinned to a specific commit** — changing the revision silently breaks index/query vector-space matching. Chunks are 800 chars with 100 overlap, split on natural boundaries (paragraph → sentence → word). Chunk ids are `<path>:<index>` and re-indexing deletes stale chunks for the touched files before upserting. The indexer skips any path with a hidden component, credential directories (`.ssh`, `.aws`, …), known secret files, and key-material suffixes, and redacts credential-shaped strings (API tokens, PEM keys, secret JSON fields) out of the text it stores. `.docx` archives whose XML declares a DTD/entities are rejected.
- `ollama_client.py` — calls Ollama at `OLLAMA_HOST` (default `http://localhost:11434`, model `llama3.2:3b`). If Ollama is unreachable it returns a `_local_fallback()` answer with `fallback=True` rather than erroring — the UI surfaces that flag.
- `history.py` — per-workspace chat history persisted as JSON under `~/.pasta/data/history` (`<slug>_<sha256(id)[:12]>.json`, so ids differing only in case don't share a file). Best-effort: persistence failures never break chat.
- `redaction.py` — the single egress filter. The same `redact()` runs on the text that becomes a prompt, on the retrieved chunks that become citations, on the model's answer, and on each streamed token, so a new caller cannot bypass it by forgetting to call the right helper.

### Cloud API (`cloud-api/`)

Auth (JWT), Stripe subscriptions/license keys, and workspace sync. Mounted under `/api/v1`. `app/main.py` **fails fast at import** if `JWT_SECRET` is missing/weak (<32 chars, or a known placeholder) or if `JWT_ALGORITHM` isn't HS256 — this is deliberately in `main.py` rather than `config.py` so Alembic and scripts can import settings without a secret. Access tokens are short-lived (60 min) and carry `issuer`/`audience`/`kid` claims; bumping `user.token_version` revokes outstanding tokens.

Security-relevant behaviour worth knowing before you touch it:
- `POST /auth/register` always answers `202 {"status": "accepted"}` — byte-identical for a new and an already-registered address, so the endpoint cannot be used to enumerate accounts. Callers authenticate with `POST /auth/login` afterwards.
- The in-memory limiter in `app/api/auth.py` counts **failed logins only** (5 per 15 min per host, then 429); a successful login clears the host's failures, so a legitimate user can never lock themselves out. Account creation per host is capped separately. Lockouts live outside the evictable attempt map, so pruning can never release a blocked host.
- There is a second, **account-scoped** budget: 5 failures for one address in 60 s, checked *before* the password is verified, so the same guesses spread over many source addresses still run out. A successful login clears it. The key is the normalised address, so casing cannot buy a second budget. Both budgets are process-local: they reset on restart and do not span workers — moving them to a shared store is the open item here.
- Workspace rows are owner-scoped: `workspaces` has a composite primary key `(id, owner_id)` (migration `0004_owner_scoped_workspaces`), so two tenants may use the same workspace id without seeing or blocking each other's row.
- Stripe `success_url`/`cancel_url` must be absolute http(s) URLs whose host is in `settings.allowed_redirect_hosts`; anything else is a 422 (open-redirect guard).
- A body that exceeds a declared size limit is **413**, not 422, and a validation error never echoes the offending input back to the caller (`shared/payload_limits.py`).
- `run.py` binds `127.0.0.1` by default (`PASTA_HOST` overrides it).

The desktop app does not call the cloud API yet; `useWorkspaces.syncWithCloud` / `loadFromCloud` are the seam where it will.

### Frontend state

- `useWorkspaces` persists workspaces to `localStorage` under `pasta-workspaces`; it is the source of truth for the workspace list (no server, no DB).
- `src/hooks/useTheme.tsx` and `useToast.ts` are context providers, not network state.
- `App.tsx` is the providers plus the router; the workspace views are `src/pages/WorkspaceListPage.tsx` and `src/pages/WorkspaceDetailPage.tsx`, and `WorkspaceDetail.tsx` is the largest component in the app.

### The site (routing, pages, chrome)

`react-router-dom` v7 with a **`HashRouter`**. A packaged Tauri app serves the UI from a custom protocol with no server-side fallback, so a path-based URL 404s the moment the window reloads; a hash survives the reload and is still a real, linkable URL. Do not switch to `BrowserRouter`.

`App.tsx` exports two things: `App` (the providers + `HashRouter`) and `AppRoutes` (the route table alone). The split exists so tests can mount the **real** routes inside a `MemoryRouter` — `src/pages/__tests__/routes.test.tsx` does exactly that and asserts one `h1`, a title and a description per page.

The route table:

| Route | Page |
|-------|------|
| `/` | `Home` |
| `/features`, `/use-cases`, `/guides`, `/guides/:slug`, `/about`, `/faq`, `/support`, `/privacy`, `/terms` | the content pages, all lazy |
| `/workspaces` | `WorkspaceListPage` — **inside** the site shell |
| `/workspaces/:id` | `WorkspaceDetailPage` — **outside** the shell; it is a full-height working surface that brings its own header, so it must not stack a second header on top of it |
| `*` | `NotFound` |

Every content page sits in `SiteLayout` (skip link → `SiteHeader` → `main` → `SiteFooter`). The page body is the only thing inside the `Suspense` boundary, so the header and footer never disappear while a lazy chunk loads.

The shared page anatomy, per `design-system/pasta/pages/site.md`: `PageHeader` (eyebrow, `h1`, lead, actions) → one or more `Section` bands (`tone="raised"` alternates the surface) → a closing `CtaBanner`. The copy for each page lives in `src/content/`, not in the JSX.

## Gotchas

- Frontend build output goes to `src-tauri/gen/dist` (`build.outDir` in `vite.config.ts`, matching `frontendDist` in `tauri.conf.json`). Don't expect `dist/`.
- Vite dev server is pinned to port 5173 (`strictPort`); `npm run tauri dev` runs `npm run dev` first.
- Ports: sidecar **8000**, cloud-api **8001**, Ollama **11434**.
- The frontend reaches `http://localhost:8000` directly from the webview. There is no `plugin-http` in this project — what allows it is the webview CSP `connect-src` in `src-tauri/tauri.conf.json` (`http://localhost:8000 http://localhost:8001` in the prod CSP; `http://localhost:*` in `devCsp`). Add new backend URLs there or requests are blocked in the packaged app.
- The Rust host's `reqwest` client has a 5s connect timeout and a 120s request timeout; `/index` overrides that with 600s because indexing a large workspace legitimately takes minutes. Non-2xx sidecar responses are surfaced in the Tauri error string instead of failing as a JSON parse error.
- A Tauri command that takes **one struct argument** is invoked with the struct nested under that argument's name: `invoke("index_workspace", { payload: req })`. Sent flat, the host rejects the call with "missing required key payload" and the user only sees a toast. A command that takes plain arguments is invoked with them flat — `preview_manifest` is `invoke("preview_manifest", { paths })`. `src/lib/__tests__/api.test.ts` pins both shapes; keep it green when you add a command.
- Sidecar failures are invisible in the terminal: stdout/stderr go to `~/.pasta/logs/sidecar.log` (uses `HOME` or `USERPROFILE`). Read that file first when `start_sidecar` errors.
- `vite.config.js` / `vite.config.d.ts` at the repo root are emitted by `tsc -b` (composite `tsconfig.node.json`). Edit `vite.config.ts` only; never patch the generated pair.
- `tsconfig.json` is `strict` with `noUnusedLocals`/`noUnusedParameters` — `npm run build` fails on unused imports/vars, so clean them up in the same edit.
- CI pins Python deps with `--require-hashes` against `requirements.lock` and runs `pip-audit` without ignored advisories. Keep `requirements.lock` in sync when adding a dependency.
- `shared/*.py` is the source of truth for the duplicated modules — edit it there and run `python scripts/sync_shared.py`. The copies under each service's `app/core/` are generated; editing one directly is overwritten by the next sync and fails the CI check.
- `requirements.lock` is what CI actually installs (`--require-hashes`), so a `requirements.txt` edit without a regenerated lock ships the old versions. Regenerate with `python scripts/check_locks.py --write` (needs `uv` on PATH).
- `scripts/scan_secrets.py` fails the build on a credential-shaped string in the tree. A test fixture that has to keep the real shape needs `# pasta:allow-secret` on its own line above it — that covers the rest of the indented block; a marker at the end of a code line covers only that line.
- The Tauri capability set is gated by `scripts/check_capabilities.py`: `src-tauri/capabilities/*.json` may only ask for `core:default` and `dialog:default`, and both CSPs must keep `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'` with a prod `connect-src` of exactly `'self' http://localhost:8000 http://localhost:8001 http://ipc.localhost`. Widening it means changing that script on purpose — a webview that can read the filesystem is a far bigger hole than a missing feature.
- Frontend colour comes from the tokens in `src/index.css`; `tailwind.config.js` maps every colour name to a `var(--token)`. Never write a raw hex or a `slate-`/`dark:` utility in a component, and never invent a second card surface. Two accents only: `--brand` (identity, the user's own content) and `--accent` (the single primary action of a screen). The rules live in `design-system/pasta/MASTER.md`; a file under `design-system/pasta/pages/` overrides MASTER for that page.
- The brand lives in `src/components/brand/`: `ProjectLogo` (the mark, plus the `full`/`compact` lockups) and `LogoIntro` (the launch splash, mounted once at the app root so it plays on a document load and never on internal navigation). Never redraw the mark inline — one component, every page. The favicon and the packaged app icons are generated from `public/pasta-mark.svg`; regenerate the icons with `npx tauri icon public/pasta-mark.svg`.
- **`Button asChild` hands the child to a Radix `Slot`, and the slot takes exactly one element.** `React.Children.count` counts a `false` placeholder as a child, so `{loading && <span/>}{children}` made the slot throw *"Slot failed to slot onto its children"* and took down every page in the app. `Button` now renders the spinner only on a real `<button>` and gives the slot the child alone. Two related traps: `Slot` merges class names by string concatenation, so a **function** `className` on a slotted child (a `NavLink` with `className={({isActive}) => …}`) ends up in the class attribute as text — the header styles its Workspaces link from `useLocation()` instead; and a slotted child must be a single element, never a fragment or an array.
- **One orange per page.** The `PageHeader` action is `primary` (orange); everything else on the page is `secondary`, `ghost` or `brand`. A page that already spent its orange higher up (Home, and the workspace-detail view) closes with a `brand` banner. The `selected` variant on `Button` is the nav item's active treatment — `bg-[var(--brand-subtle)] text-[var(--brand)]`.
- The site's own rules live in `design-system/pasta/pages/site.md` — the type scale, the one-orange rule, the page anatomy, the states table and the in-page-anchor mechanics. Read it before changing a site page.
