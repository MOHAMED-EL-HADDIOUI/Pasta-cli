# Security Policy

Pasta is a local-first AI workspace. Because it runs an LLM over your own files
and a local HTTP service on your machine, we take security reports seriously and
ask that you report vulnerabilities privately rather than in a public issue.

## Supported versions

Pasta is pre-1.0. Security fixes are applied to the latest published release and
to the default branch. Older releases are not patched; please upgrade to the
current release before reporting an issue that affects only an older version.

## What to report

Please report anything that could let a third party:

- read, index, or exfiltrate files the user selected for a workspace
- reach the local sidecar API (port 8000) without the session token
- run commands, load code, or write outside the expected workspace sandbox
- bypass or weaken the workspace/subscription boundaries in the cloud API
- tamper with the desktop application, its update path, or its build output
- leak credentials, API keys, or tokens that the application stores locally

Please also report crashes with a security impact, and any documentation that
misdescribes the trust boundary between the desktop app, the local sidecar, and
the cloud API.

Do **not** report:

- findings that require an attacker to already have code execution on the
  machine as the user
- missing hardening that has no concrete exploit path in the shipped product
- reports generated solely by an automated scanner with no reproduction steps
- feature requests and general product feedback

## How to report

Open a **private GitHub security advisory** on this repository using the
"Security" tab, then "Report a vulnerability". This opens a private channel
between you and the maintainers.

Please include:

- a description of the issue and its impact
- the version or commit you tested
- step-by-step reproduction steps, including any proof-of-concept code
- the platform and OS version

Do not include third-party credentials, real user data, or personal information
in a report. Use synthetic data and redact anything sensitive.

## Response window

We aim to acknowledge a report within 7 days and to provide an initial
assessment (including whether we accept it) within 30 days. We aim to ship a
fix or a mitigation within **90 days** of the initial report. If a fix will
take longer, we will say so and describe the interim mitigation.

If a report is declined, we will explain why. If a report is accepted, we will
credit you in the release notes unless you ask us not to.

## Known limitations

These are current, accepted limitations of the design rather than open bugs.
They are documented so that users can make informed decisions, and so that
reports describing them are not treated as novel findings.

- **The local sidecar processes the files you select.** Pasta indexes and
  queries the files you choose in a workspace, and those contents are sent to
  the local LLM runtime you have configured. Those files can contain sensitive
  information. The sidecar listens on a loopback port and requires a
  per-session token, and it rejects non-loopback `Host` headers, but the
  indexed corpus and the LLM process both run with your user account's
  privileges. Treat the machine as trusted.
- **The cloud API is pre-1.0.** Its authentication, token lifetimes, and
  subscription model may change between minor versions without a migration
  path. Data model and API behaviour should not be treated as stable.
- **Local development escape hatches exist.** An environment switch disables
  the sidecar's token check for local development. Never enable it in a
  configuration that is reachable from a shared or untrusted machine.
- **A "local" LLM is still third-party software.** The Ollama-compatible
  runtime, the embedding model, and any model you download are separate
  upstream projects with their own licences, security posture, and
  vulnerabilities. Keep them updated independently of Pasta.
- **Cloud MFA key operations are deployment-owned.** The cloud API requires
  `MFA_ENCRYPTION_KEY` at startup and uses it to encrypt TOTP seeds at rest.
  Generate a Fernet key for each environment and keep it in that environment's
  secrets manager, separate from `JWT_SECRET`. Do not replace the key without
  first decrypting and re-encrypting stored MFA seeds; losing it requires users
  to reset MFA. MFA is available through the cloud API endpoints, while the
  current desktop client does not use the cloud API.
- **Local vector-store upgrade requires reindexing.** SQLite replaces the
  vulnerable ChromaDB dependency; existing Chroma indexes are not imported.
  Reindex each workspace from its source files after upgrading. The old Chroma
  files are left untouched so the upgrade cannot delete user data; remove them
  separately after verifying the new index.
- **Two Rust dependency advisories are upstream constraints.** `cargo audit`
  reports RUSTSEC-2024-0429 (`glib` 0.18, fixed upstream in 0.20+) and
  RUSTSEC-2024-0370 (`proc-macro-error`, unmaintained) through Tauri's Linux
  GTK3 dependency tree. The lockfile keeps the warnings visible; do not add
  audit suppressions. Reassess when Tauri's Linux GTK dependencies move to a
  patched glib release or remove the unmaintained macro dependency.
