# 🍝 Pasta

**Your client work, at your fingertips — locally, privately, intelligently.**

Pasta is a **local-first AI workspace for freelancers and consultants**. Pick a folder, approve exactly what gets indexed, and chat with your files — grounded answers with citations, powered by a local RAG sidecar and Ollama. No cloud upload required. No black box. Your documents stay on your machine.

> **Local-first.** Your corpus lives on your disk. The desktop app talks to a local sidecar over loopback with a per-session token. Cloud sync is a separate, opt-in FastAPI service.

<p align="center">
  <img src="public/pasta-mark.svg" width="96" alt="Pasta logo" />
  <br />
  <strong>Tauri 2</strong> · <strong>React + Vite + TypeScript</strong> · <strong>FastAPI sidecar</strong> · <strong>Ollama</strong>
</p>

---

## ✨ Features

### 🏠 A polished site & workspace shell
- Marketing site (`/`, `/features`, `/guides`, `/about`, `/faq`, …) + a full-height workspace surface (`/workspaces/:id`)
- `HashRouter` — survives reloads inside the packaged Tauri app
- Design tokens in `design-system/pasta/` — two accents, one primary action per screen, branded `ProjectLogo` everywhere
- Copy lives in `src/content/` as typed modules — tweak words without hunting through JSX

### 📁 Workspaces you approve before anything is read
- Pick a folder → `preview_manifest` resolves the exact file list (skips symlinks, hidden paths, credential dirs, known secret files, key material)
- You review the manifest, *then* `index_workspace` posts it to the sidecar
- The sidecar only accepts individual files — a directory is a `422`. It never walks your tree on its own
- Supported: `txt`, `md`, `py`, `ts/tsx`, `js/jsx`, `json`, `html`, `css`, `yaml`, `toml`, `csv`, `pdf`, `docx` (with DTD/entity rejection)

### 🔍 Local RAG, grounded answers
- SQLite vector store (`~/.pasta/data/vectors.sqlite3`) + `all-MiniLM-L6-v2` embeddings pinned to a fixed revision — changing it would break index/query matching, so it's locked
- Chunking: 800 chars with 100 overlap, split on natural boundaries
- Top-5 retrieval → Ollama (`llama3.2:3b` by default) → answer with **citations**
- **Streaming** via `chatStream()` in `src/lib/api.ts` — SSE frames, with a `{"__citations__": …}` meta-frame and `[DONE]` terminator
- **Graceful fallback:** if Ollama is unreachable, you still get a `fallback: true` answer instead of an error
- Per-workspace chat history persisted under `~/.pasta/data/history/`

### 🔒 Security by design
- **Two tokens, two capabilities:** `PASTA_SIDECAR_TOKEN` (chat/read, reaches the webview) and `PASTA_SIDECAR_INDEX_TOKEN` (index, held only by the Rust host). Constant-time compare, non-loopback `Host` rejection, fail-closed `503` when unconfigured
- **Single egress filter:** the same `redact()` runs on the prompt, retrieved chunks, the answer, and every streamed token
- Every response carries `X-Request-ID`; client ids honoured only if `^[A-Za-z0-9._-]{1,64}$`
- Oversized bodies → **413**; validation errors never echo input (**422**)
- Cloud API: `POST /auth/register` always answers `202 {"status": "accepted"}` (no account enumeration), failed-login budgets per-host *and* per-account, owner-scoped workspaces `(id, owner_id)`
- Repo gates enforce it: `scan_secrets.py`, `check_capabilities.py` (minimal Tauri capabilities + CSP), hash-pinned lockfiles, `pip-audit` / `cargo audit`

### ☁️ Cloud API (separate service)
- FastAPI + Postgres + Alembic on port **8001**: JWT auth, Stripe subscriptions/license keys, workspace sync
- The desktop app does not call it yet — `useWorkspaces.syncWithCloud` / `loadFromCloud` are the seam

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────┐
│  Webview (React + Vite + TS + Tailwind)         │
│  src/  ·  HashRouter  ·  src/lib/api.ts         │
└──────────────┬──────────────────┬───────────────┘
               │ Tauri invoke()   │ fetch() loopback
               ▼                  ▼
┌──────────────────────┐   ┌──────────────────────┐
│  Rust host           │   │  Sidecar (FastAPI)   │
│  src-tauri/main.rs   │──▶│  port 8000           │
│  spawns + token-     │   │  indexing · search · │
│  guards the sidecar  │   │  Ollama chat         │
└──────────────────────┘   └──────────┬───────────┘
                                      │ Ollama :11434
                                      ▼
                              ┌───────────────┐
                              │  llama3.2:3b  │
                              └───────────────┘

  cloud-api/ (FastAPI :8001) — accounts, billing, sync (standalone)
```

**Request flow:** pick folder → `preview_manifest` → you approve → `index_workspace` → `POST /index` (index token, 600s timeout) → `chat` → top-5 search → grounded answer with citations.

Shared Python modules (`shared/` → synced into each service's `app/core/`): `security_headers`, `audit`, `payload_limits`, `request_body_limit`.

---

## 🚀 Quick start

**Prerequisites:** Node 20, Python 3.12, Rust stable, Ollama (for chat — optional, Pasta falls back gracefully).

```bash
# Frontend
npm ci
npm run tauri dev          # Vite on :5173, then the Tauri host

# Sidecar tests (no models downloaded, no Ollama needed)
cd src-tauri/sidecar && pip install -r requirements.txt && pytest tests -v

# Cloud API tests (temp SQLite DB, no Docker needed)
cd cloud-api && pip install -r requirements.txt && pytest tests -v

# Rust
cargo check --manifest-path src-tauri/Cargo.toml
cargo test  --manifest-path src-tauri/Cargo.toml
```

**Ports:** Vite **5173** · sidecar **8000** · cloud-api **8001** · Ollama **11434**

> Sidecar logs go to `~/.pasta/logs/sidecar.log` (`HOME` or `USERPROFILE`) — read that file first when `start_sidecar` errors.

---

## ✅ Verification

CI (`.github/workflows/ci.yml`) runs six jobs — run them by hand before claiming a change is done:

```bash
npm ci && npm run test && npm run build                      # frontend-tests
cd cloud-api && pytest tests -v                              # python-tests (cloud)
cd src-tauri/sidecar && pytest tests -v                      # python-tests (sidecar)
python scripts/sync_shared.py --check                        # repo-checks
python scripts/check_locks.py                                # lockfile-check (needs uv)
python scripts/scan_secrets.py                               # repo-checks
python scripts/check_capabilities.py                         # repo-checks
cargo check --manifest-path src-tauri/Cargo.toml             # tauri-check
cargo test  --manifest-path src-tauri/Cargo.toml
```

No linter/formatter config exists in the repo — don't invent one. `npm run build` (`tsc -b && vite build`) is the typecheck and fails on unused locals/parameters.

**Editing rules that bite:**
- `shared/*.py` is canonical — edit there, then `python scripts/sync_shared.py`. Never edit a copy under `app/core/`.
- `requirements.lock` is what CI installs (`--require-hashes`). Regenerate with `python scripts/check_locks.py --write` after any `requirements.txt` change.
- `vite.config.js` / `vite.config.d.ts` are generated by `tsc -b` — edit `vite.config.ts` only.
- A struct-arg Tauri command is invoked nested: `invoke("index_workspace", { payload: req })`. Flat commands like `preview_manifest` stay flat.
- Build output goes to `src-tauri/gen/dist`, not `dist/`.

---

## 📂 Layout

| Path | What |
| ---- | ---- |
| `src/` | React frontend (`pages/`, `components/site/`, `components/ui/`, `content/`, `lib/api.ts`) |
| `src-tauri/src/main.rs` | The entire Rust host — spawns, token-guards, and proxies to the sidecar |
| `src-tauri/sidecar/` | Local RAG service (FastAPI + Ollama), own `.venv` |
| `cloud-api/` | Cloud service (FastAPI + Postgres + Alembic) |
| `shared/` | Canonical shared Python modules |
| `scripts/` | Repo gates + `build_sidecar.py` (PyInstaller bundle) |
| `design-system/pasta/` | Tokens & page rules — per-page files override `MASTER.md` |

Rule of thumb: page words live in `src/content/`, UI rules in `design-system/pasta/`, trust boundary in `SECURITY.md`.

---

## 🔐 Security

Pasta runs an LLM over files you select and a local HTTP service on your machine — we take that seriously. See [`SECURITY.md`](SECURITY.md) for the trust boundary, reporting (private GitHub security advisories), and known limitations. Treat the machine as trusted: the indexed corpus, the sidecar, and the LLM all run with your user account's privileges.

---

<p align="center">
  <em>Built local-first, with citations.</em><br />
  <sub>Pasta — a workspace for freelancers and consultants who own their documents.</sub>
</p>
