# AGENTS.md

Pasta: Tauri 2 desktop app (React + Vite + TS + Tailwind) plus two independent Python services. Verification = the six CI jobs in `.github/workflows/ci.yml` (`frontend-tests`, `python-tests`, `lockfile-check`, `repo-checks`, `dependency-audit`, `tauri-check`) — no linter/formatter config exists anywhere; don't invent one. Toolchain in CI: Node 20, Python 3.12, Rust stable. `CLAUDE.md` mirrors this file; keep the two in sync when commands or layout change.

## Layout

- `src/` — React frontend; path alias `@/*` → `src/*` (both `vite.config.ts` and `tsconfig.json`).
- `src/pages/` — the routed site, one file per page (`Home`, `Features`, `UseCases`, `Guides`, `GuideArticle`, `About`, `Faq`, `Support`, `Privacy`, `Terms`, `NotFound`, `WorkspaceListPage`, `WorkspaceDetailPage`).
- `src/components/site/` — the site's chrome and reusable pieces (`SiteLayout`, `SiteHeader`, `SiteFooter`, `PageHeader`, `Section`, `Breadcrumbs`, `Accordion`, `Callout`, `CtaBanner`, `FeatureCard`, `GuideCard`, `StepList`, `ContactForm`, `LegalDocumentView`, `PageSkeleton`, `usePageMeta`, `useHashScroll`).
- `src/content/` — the site's copy as typed modules, not JSX: `navigation.ts`, `features.ts`, `use-cases.ts`, `guides.ts`, `faq.ts`, `contact.ts`, `legal.ts`, `workspaces.ts`. Put a page's words there, not in the component.
- `src/components/ui/` — primitives (`Button`, `Field`, `Input`, `Select`, `Textarea`, `Toast`); `src/components/brand/` — `ProjectLogo`, `LogoIntro`.
- `src-tauri/src/main.rs` — entire Rust host. Exposes `start_sidecar`, `preview_manifest`, `index_workspace`, `chat`, `delete_workspace`, `stop_sidecar`.
- `src-tauri/sidecar/` — local RAG sidecar (FastAPI, Ollama). Has its own `.venv`; the Rust host spawns `sidecar/run.py` from that venv.
- `cloud-api/` — FastAPI cloud service (Postgres + Alembic, port 8001). Runs separately; the desktop app does not call it directly today.
- `shared/` — modules both Python services need. Canonical copies only; `scripts/sync_shared.py` writes the per-service copies into each service's `app/core/`.
- `scripts/` — repo gates: `sync_shared.py`, `check_locks.py`, `scan_secrets.py`, `check_capabilities.py`; plus `build_sidecar.py` (PyInstaller bundle, runs via Tauri `beforeBuildCommand`, not a CI gate).
- `design-system/pasta/MASTER.md` — design tokens/rules. A page file at `design-system/pasta/pages/<page>.md` **overrides** MASTER for that page — check for it before building UI.

## Commands (order matches CI)

Frontend:
- `npm ci`
- `npm run test` — vitest, jsdom, setup in `src/test/setup.ts`
- `npm run build` — `tsc -b && vite build`; this is also the typecheck
- One file: `npm run test -- src/hooks/__tests__/useWorkspaces.test.ts`
- One test name: `npm run test -- -t "creates a workspace"`

Python (each has its own `requirements.txt`/`requirements.lock`; tests need no running services):
- `cd cloud-api && pip install -r requirements.txt && pytest tests -v`
- `cd src-tauri/sidecar && pip install -r requirements.txt && pytest tests -v`
- `pytest tests/test_auth.py -v` for one file, `pytest tests -k "name" -v` for one test. CI installs from `requirements.lock` with `--require-hashes` instead, so the suite above is the local form of CI's `python-tests` job.
- `cloud-api/tests/conftest.py` forces a temp-file SQLite DB and a test JWT secret *before* importing the app — Docker Postgres (`cloud-api/docker-compose.yml`) is only needed to run the API, never to test it.
- `src-tauri/sidecar/tests/conftest.py` swaps in a fake embedding model and temp vector store, so the suite never downloads models or contacts Ollama.

Rust:
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path src-tauri/Cargo.toml`

Repo gates (all four run in CI; run them by hand before claiming a change is done):
- `python scripts/sync_shared.py --check` — the per-service copies of `shared/*.py` match the canonical ones. `python scripts/sync_shared.py` writes them.
- `python scripts/check_locks.py` — `requirements.lock` still matches `requirements.txt` (needs `uv`).
- `python scripts/scan_secrets.py` — no credential-shaped string in the tree.
- `python scripts/check_capabilities.py` — the Tauri capability set and both CSPs are still minimal.

Migrations (cloud-api, Postgres only — the test DB is built from the models):
- `cd cloud-api && alembic upgrade head`

Run the app: `npm run tauri dev`.

## Architecture

- **Webview (React)** → the Rust host over Tauri `invoke()`, and the sidecar over plain `fetch` to `http://localhost:8000`.
- **Rust host** — spawns the sidecar (once: `SidecarRegistry` serialises the start), owns its lifecycle, probes the token-guarded `/health/ready` before declaring it up, and proxies `index_workspace` / `chat` / `delete_workspace` to it.
- **Sidecar** (FastAPI, 8000) — indexing, vector search, Ollama chat.
- **Request flow** — the user picks a folder → `preview_manifest` returns the resolved file list, which the user approves → `index_workspace` posts that manifest to `/index` → `chat` searches (top-5) and answers with citations. `chatStream()` in `src/lib/api.ts` bypasses Rust and reads the SSE frames from `/chat/stream` directly.
- **Shared modules** — `shared/security_headers.py` (the header set both services send), `shared/audit.py` (request-id middleware + audit log format), `shared/payload_limits.py` (413 vs 422 without echoing the input), `shared/request_body_limit.py` (body-size middleware both services install).

## The site

- `react-router-dom` v7 with a **`HashRouter`** — a packaged Tauri app serves the UI from a custom protocol with no server-side fallback, so a path-based URL 404s on reload. Never switch to `BrowserRouter`.
- `App.tsx` exports `App` (providers + router) and `AppRoutes` (the route table alone) so tests can mount the real routes in a `MemoryRouter` — `src/pages/__tests__/routes.test.tsx` does, asserting one `h1`, a title and a description per page.
- Routes: `/`, `/features`, `/use-cases`, `/guides`, `/guides/:slug`, `/about`, `/faq`, `/support`, `/privacy`, `/terms` (all lazy), `/workspaces` (inside the shell), `/workspaces/:id` (**outside** the shell — it is a full-height working surface with its own header), `*` → `NotFound`.
- Page anatomy: `PageHeader` → `Section` bands (`tone="raised"` alternates the surface) → a closing `CtaBanner`. Copy lives in `src/content/`.
- Only the page body sits inside the `Suspense` boundary, so the header and footer stay put while a chunk loads.

## Security notes

- The sidecar has two capabilities and two tokens, both generated by the Rust host on spawn: `PASTA_SIDECAR_TOKEN` (chat/read, reaches the webview) and `PASTA_SIDECAR_INDEX_TOKEN` (index, held only by the host). `guard_local_api` requires the matching token in `X-Pasta-Token` (constant-time compare), rejects non-loopback `Host` headers, and fails closed with 503 when no token is set. Every POST route must be listed in `_TOKEN_PATHS` — a test enforces it, so a new route cannot skip the guard. `SIDECAR_ALLOW_UNAUTHED=1` is dev-only and the sidecar refuses to start with it when `PASTA_ENV=production`.
- The sidecar only accepts a manifest of individual files (a directory is a 422), so it never walks a tree of its own accord. The indexer skips hidden paths, credential directories and known secret files, redacts credential-shaped strings, and rejects `.docx` archives whose XML declares entities.
- One egress filter (`app/core/redaction.py`): the same `redact()` runs on the prompt, the retrieved chunks, the answer and each streamed token.
- Cloud API `POST /auth/register` always answers `202 {"status": "accepted"}` (no account enumeration). Only *failed* logins count: 5 per 15 min per host, plus an account-scoped budget of 5 failures per address in 60 s that is checked *before* the password is verified, so spreading guesses over many source addresses still runs out. Workspace rows are owner-scoped (primary key `(id, owner_id)`).
- Every response carries an `X-Request-ID`; a client-supplied id is honoured only if it matches `^[A-Za-z0-9._-]{1,64}$`. Audit records are one JSON object per line on the `pasta.audit` logger, and a credential never reaches one.
- A body over a declared limit is **413**, and a validation error never echoes the offending input.
- `scripts/check_capabilities.py` gates the Tauri capability set and both CSPs — widening them means changing that script on purpose.
- `SECURITY.md` documents the trust boundary and how to report a vulnerability.

## Gotchas

- Frontend build output goes to `src-tauri/gen/dist` (see `build.outDir` in `vite.config.ts`, matches `frontendDist` in `tauri.conf.json`). Don't expect `dist/`.
- Vite dev server is pinned to port 5173 (`strictPort`); `npm run tauri dev` runs `npm run dev` first.
- Ports: sidecar **8000**, cloud-api **8001**, Ollama **11434**. The frontend fetches `http://localhost:8000` directly; that only works because of the webview CSP `connect-src` in `src-tauri/tauri.conf.json` (`http://localhost:8000 http://localhost:8001` in prod, `http://localhost:*` in dev) — there is no `plugin-http` in this project. `PASTA_SIDECAR_PORT` overrides 8000.
- Sidecar failures are invisible in the terminal: stdout/stderr go to `~/.pasta/logs/sidecar.log` (uses `HOME` or `USERPROFILE`). Read that file first when `start_sidecar` errors.
- The Rust host's `reqwest` client has a 5s connect timeout and a 120s request timeout; `/index` overrides that with 600s because indexing a large workspace legitimately takes minutes. Non-2xx sidecar responses are surfaced in the Tauri error string instead of failing as a JSON parse error.
- A Tauri command that takes **one struct argument** is invoked with the struct nested under that argument's name: `invoke("index_workspace", { payload: req })`. Sent flat, the host rejects the call with "missing required key payload" and the user only sees a toast. A command with plain arguments is invoked flat — `preview_manifest` is `invoke("preview_manifest", { paths })`. `src/lib/__tests__/api.test.ts` pins both shapes; keep it green when you add a command.
- The host starts the sidecar **once** (`SidecarRegistry` holds a start lock for the whole sequence): React runs effects twice in development, and two concurrent starts used to spawn two sidecars — the loser of the port bind died while the webview kept its token, so every request it made was refused. The readiness probe is the token-guarded `/health/ready`, so a sidecar left over from an earlier run cannot answer for a fresh one.
- `vite.config.js` / `vite.config.d.ts` at the repo root are emitted by `tsc -b` (composite `tsconfig.node.json`). Edit `vite.config.ts` only; never patch the generated pair.
- `tsconfig.json` is `strict` with `noUnusedLocals`/`noUnusedParameters` — `npm run build` fails on unused imports/vars, so clean them up in the same edit.
- `src/lib/api.ts` duplicates the sidecar port constant (`SIDECAR_PORT = 8000`) that Rust hardcodes as `SIDECAR_PORT` in `main.rs` — keep them in sync if the port changes. A `PASTA_SIDECAR_PORT` override moves the Rust/Python sidecar but the webview's direct fetches (`healthCheck`, `chatStream`) still target 8000, so don't set the override without updating `api.ts`.
- `delete_workspace` takes a plain argument, invoked flat — `invoke("delete_workspace", { workspaceId })` — unlike the struct commands above, and it auto-starts the sidecar if needed before posting to `/workspace/delete` with the index token.
- `shared/*.py` is the source of truth for the duplicated modules — edit it there and run `python scripts/sync_shared.py`. The copies under each service's `app/core/` are generated; editing one directly fails the CI check.
- `requirements.lock` is what CI installs (`--require-hashes`), so a `requirements.txt` edit without a regenerated lock ships the old versions. Regenerate with `python scripts/check_locks.py --write` (needs `uv` on PATH).
- `scripts/scan_secrets.py` fails the build on a credential-shaped string in the tree. A test fixture that must keep the real shape needs `# pasta:allow-secret` on its own line above it (that covers the rest of the indented block).
- Frontend colour comes from the tokens in `src/index.css`; `tailwind.config.js` maps every colour name to a `var(--token)`. Never write a raw hex or a `slate-`/`dark:` utility in a component, and never invent a second card surface. Two accents only: `--brand` (identity, the user's own content) and `--accent` (the single primary action of a screen). The rules live in `design-system/pasta/MASTER.md`; a file under `design-system/pasta/pages/` overrides MASTER for that page.
- The brand lives in `src/components/brand/`: `ProjectLogo` (the mark, plus the `full`/`compact` lockups) and `LogoIntro` (the launch splash, mounted once at the app root so it plays on a document load and never on internal navigation). Never redraw the mark inline — one component, every page. The favicon and the packaged app icons are generated from `public/pasta-mark.svg`; regenerate the icons with `npx tauri icon public/pasta-mark.svg`.
- **`Button asChild` hands the child to a Radix `Slot`, and the slot takes exactly one element.** `React.Children.count` counts a `false` placeholder as a child, so `{loading && <span/>}{children}` made the slot throw *"Slot failed to slot onto its children"* and took down every page. `Button` now renders the spinner only on a real `<button>`. `Slot` also concatenates class names as strings, so a **function** `className` on a slotted child (`NavLink` with `className={({isActive}) => …}`) lands in the class attribute as text — the header styles its Workspaces link from `useLocation()` instead.
- **One orange per page.** The `PageHeader` action is `primary`; everything else is `secondary`, `ghost` or `brand`. A page that already spent its orange higher up closes with a `brand` banner. `Button`'s `selected` variant is the nav item's active treatment.
- The site's own rules live in `design-system/pasta/pages/site.md` — type scale, the one-orange rule, page anatomy, states, in-page anchors. Read it before changing a site page.
