"""Fail the build when a credential-shaped string is committed to the tree.

A secret that reaches the repository is a secret that leaked: it ends up
in clones, in CI logs, in build caches, and in the OneDrive sync folder
this repo lives in. The sidecar redacts credentials on the way *out* of
the machine, but nothing stops one from being committed in the first
place — this is the check for that.

What it does:

  * walks the tree, honouring `.gitignore` (including nested ones),
  * matches high-confidence credential shapes — provider tokens, key
    material, credentials embedded in URLs, secret-bearing assignments,
  * skips files that carry the `# pasta:allow-secret` marker, which
    covers the line it sits on and the rest of its block, so a test
    fixture that *must* contain a credential-shaped string can say so,
  * prints file, line, rule and a fingerprint — never the secret itself.

    python scripts/scan_secrets.py
"""

from __future__ import annotations

import argparse
import hashlib
import re
import sys
from dataclasses import dataclass
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

# The marker that exempts a line (and the rest of its block).
MARKER = "pasta:allow-secret"

# Files larger than this are not scanned — a real secret is not in a
# 2 MB file, and the big ones here are model weights and lockfiles.
MAX_FILE_BYTES = 2 * 1024 * 1024

# Skipped whatever `.gitignore` says.
ALWAYS_SKIP_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".venv",
    "venv",
    "target",
    "dist",
}

# Values that are obviously placeholders rather than real credentials.
PLACEHOLDER_MARKERS = (
    "example",
    "changeme",
    "change-me",
    "change_me",
    "placeholder",
    "your-",
    "your_",
    "xxxx",
    "dummy",
    "sample",
    "todo",
    "fake",
    "notreal",
    "not-real",
    "redacted",
    "test-token",
    "testtoken",
    "insert-",
    "replace-",
    "localhost",
)


@dataclass(frozen=True)
class Rule:
    """One credential shape to look for."""

    name: str
    pattern: re.Pattern[str]
    # Only the assignment rule can produce a match that is obviously a
    # placeholder; a provider token that happens to contain the word
    # "example" is still a finding.
    placeholder_filtered: bool = False
    # "hard" rules match opaque machine credentials — a provider token, a
    # key, a JWT. They are findings wherever they appear, including in
    # test fixtures.
    # "soft" rules match human-chosen secrets — a password in a config
    # file, a secret field in a JSON document. Inside a test directory
    # those are fixtures, and the point of the test is to have them.
    tier: str = "hard"


RULES: tuple[Rule, ...] = (
    Rule("github-token", re.compile(r"gh[pousr]_[A-Za-z0-9]{16,}")),
    Rule("github-pat", re.compile(r"github_pat_[A-Za-z0-9_]{20,}")),
    Rule("gitlab-token", re.compile(r"glpat-[A-Za-z0-9_-]{20,}")),
    Rule("npm-token", re.compile(r"npm_[A-Za-z0-9]{36}")),
    Rule("slack-token", re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}")),
    Rule("aws-access-key", re.compile(r"(?:AKIA|ASIA)[0-9A-Z]{16}")),
    Rule("google-api-key", re.compile(r"AIza[0-9A-Za-z_-]{35}")),
    Rule("google-oauth-token", re.compile(r"ya29\.[A-Za-z0-9_-]{20,}")),
    Rule("openai-style-key", re.compile(r"sk-[A-Za-z0-9_-]{20,}")),
    Rule("stripe-live-key", re.compile(r"[sr]k_live_[A-Za-z0-9]{16,}")),
    Rule("sendgrid-key", re.compile(r"SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}")),
    Rule("private-key", re.compile(r"-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----")),
    Rule(
        "json-web-token",
        re.compile(r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}"),
    ),
    Rule("credentials-in-url", re.compile(r"https?://[^/\s:@]+:[^/\s:@]{6,}@[^\s/]+")),
    Rule(
        "secret-assignment",
        re.compile(
            r"(?i)\b(?:api[_-]?key|apikey|secret[_-]?key|client[_-]?secret"
            r"|access[_-]?token|auth[_-]?token|private[_-]?key|password|passwd"
            r"|secret)\b\s*[:=]\s*[\"'][^\"'\n]{8,}[\"']"
        ),
        placeholder_filtered=True,
        tier="soft",
    ),
    Rule(
        "secret-json-field",
        re.compile(
            r'"(?:private_key|client_secret|refresh_token|access_token|api_key'
            r'|apikey|secret_key|password|passwd)"\s*:\s*"[^"]{8,}"'
        ),
        tier="soft",
    ),
)


@dataclass(frozen=True)
class Finding:
    path: str
    line: int
    rule: str
    fingerprint: str
    length: int

    def render(self) -> str:
        return (
            f"{self.path}:{self.line}: {self.rule} "
            f"(sha256:{self.fingerprint}, {self.length} chars)"
        )


def is_placeholder(value: str) -> bool:
    """True when the matched text is obviously not a live credential."""
    lowered = value.lower()
    if any(marker in lowered for marker in PLACEHOLDER_MARKERS):
        return True
    # Templated values (`${SECRET}`, `{{ token }}`) are not secrets.
    return "$" in value or "{{" in value or "<" in value


def glob_to_regex(pattern: str) -> str:
    """Translate a gitignore glob into a regular expression fragment."""
    out: list[str] = []
    index = 0
    length = len(pattern)
    while index < length:
        char = pattern[index]
        if char == "*":
            if pattern.startswith("**/", index):
                out.append("(?:.*/)?")
                index += 3
                continue
            if pattern.startswith("**", index):
                out.append(".*")
                index += 2
                continue
            out.append("[^/]*")
            index += 1
        elif char == "?":
            out.append("[^/]")
            index += 1
        elif char == "[":
            end = index + 1
            if end < length and pattern[end] in "!^":
                end += 1
            if end < length and pattern[end] == "]":
                end += 1
            while end < length and pattern[end] != "]":
                end += 1
            if end >= length:
                out.append(re.escape(char))
                index += 1
            else:
                inner = pattern[index + 1 : end]
                if inner.startswith("!"):
                    inner = "^" + inner[1:]
                out.append("[" + inner + "]")
                index = end + 1
        else:
            out.append(re.escape(char))
            index += 1
    return "".join(out)


@dataclass(frozen=True)
class IgnoreRule:
    regex: re.Pattern[str]
    negated: bool
    directory_only: bool


class Gitignore:
    """A `.gitignore` matcher.

    Supports what git supports for the shapes this repo uses: bare names
    (matched at any depth), anchored patterns, `!` negation, trailing
    `/` for directories only, and `*` / `?` / `**` globs. Rules from
    nested `.gitignore` files apply to their own directory and below,
    and the last matching rule wins.
    """

    def __init__(self, root: Path) -> None:
        self.root = root
        self._loaded: dict[Path, list[IgnoreRule]] = {}

    def rules_for(self, directory: Path) -> list[IgnoreRule]:
        path = directory / ".gitignore"
        if not path.is_file():
            return []
        if path in self._loaded:
            return self._loaded[path]
        rules: list[IgnoreRule] = []
        for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
            line = raw.strip()
            if not line or line.startswith("#"):
                continue
            negated = line.startswith("!")
            if negated:
                line = line[1:].strip()
            directory_only = line.endswith("/")
            if directory_only:
                line = line[:-1]
            if not line:
                continue
            anchored = "/" in line
            body = glob_to_regex(line.lstrip("/"))
            if anchored:
                regex = re.compile("^" + body + "(?:/.*)?$")
            else:
                regex = re.compile("(?:^|/)" + body + "(?:/.*)?$")
            rules.append(IgnoreRule(regex, negated, directory_only))
        self._loaded[path] = rules
        return rules

    def is_ignored(
        self, relative: str, is_directory: bool, applicable: list[list[IgnoreRule]]
    ) -> bool:
        """True when the last matching rule says "ignore"."""
        ignored = False
        for rules in applicable:
            for rule in rules:
                if rule.directory_only and not is_directory:
                    # A directory-only rule still hides the directory's
                    # contents, but the walk never descends into an
                    # ignored directory, so it is checked on the
                    # directory itself.
                    continue
                if rule.regex.search(relative):
                    ignored = not rule.negated
        return ignored


def exempt_scopes(lines: list[str]) -> list[tuple[int, int]]:
    """Line ranges (1-based, inclusive) covered by an allow marker.

    A marker on a line of its own covers that line and the rest of its
    block — every following line indented at least as far. A marker at
    the end of a code line covers only that line.
    """
    scopes: list[tuple[int, int]] = []
    for number, line in enumerate(lines, start=1):
        if MARKER not in line:
            continue
        before = line.split(MARKER)[0].strip().lstrip("#").strip()
        if before:
            # A trailing marker on a line of code: that line only.
            scopes.append((number, number))
            continue
        indent = len(line) - len(line.lstrip())
        end = number
        for following in lines[number:]:
            if not following.strip():
                continue
            following_indent = len(following) - len(following.lstrip())
            if following_indent < indent:
                break
            end += 1
        scopes.append((number, end))
    return scopes


def line_of(text: str, offset: int) -> int:
    return text.count("\n", 0, offset) + 1


def is_test_path(path: str) -> bool:
    """True when the file lives in a test directory or is a test module."""
    parts = Path(path).parts
    if any(part in ("test", "tests") for part in parts):
        return True
    return Path(path).name.startswith("test_") or Path(path).name.endswith("_test.py")


def scan_text(path: str, text: str) -> list[Finding]:
    """Return every credential-shaped match in one file."""
    lines = text.splitlines()
    scopes = exempt_scopes(lines)
    in_tests = is_test_path(path)
    findings: list[Finding] = []

    for rule in RULES:
        if rule.tier == "soft" and in_tests:
            # A password in a test file is a fixture, not a leak.
            continue
        for match in rule.pattern.finditer(text):
            start = line_of(text, match.start())
            end = line_of(text, max(match.start(), match.end() - 1))
            if any(low <= start and end <= high for low, high in scopes):
                continue
            value = match.group(0)
            if rule.placeholder_filtered and is_placeholder(value):
                continue
            findings.append(
                Finding(
                    path=path,
                    line=start,
                    rule=rule.name,
                    fingerprint=hashlib.sha256(value.encode("utf-8")).hexdigest()[:12],
                    length=len(value),
                )
            )
    # The same secret can appear twice on one line; report it once.
    unique: dict[tuple[str, int, str, str], Finding] = {}
    for finding in findings:
        key = (finding.path, finding.line, finding.rule, finding.fingerprint)
        unique.setdefault(key, finding)
    return list(unique.values())


def read_text(path: Path) -> str | None:
    """Return the file's text, or None when it is binary or too large."""
    try:
        data = path.read_bytes()
    except OSError:
        return None
    if len(data) > MAX_FILE_BYTES or b"\x00" in data:
        return None
    return data.decode("utf-8", errors="replace")


def scan(root: Path) -> list[Finding]:
    """Walk the tree and return every finding."""
    ignore = Gitignore(root)
    findings: list[Finding] = []
    applicable: list[list[IgnoreRule]] = []

    # (directory, rules inherited from its ancestors)
    pending: list[tuple[Path, list[list[IgnoreRule]]]] = [(root, [])]
    while pending:
        directory, inherited = pending.pop()
        own = ignore.rules_for(directory)
        chain = inherited + ([own] if own else [])

        try:
            entries = sorted(directory.iterdir())
        except OSError:
            continue

        for entry in entries:
            relative = entry.relative_to(root).as_posix()
            if entry.is_dir():
                if entry.name in ALWAYS_SKIP_DIRS:
                    continue
                if ignore.is_ignored(relative, True, chain):
                    continue
                pending.append((entry, chain))
            elif entry.is_file():
                if ignore.is_ignored(relative, False, chain):
                    continue
                text = read_text(entry)
                if text is None:
                    continue
                findings.extend(scan_text(relative, text))
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--path",
        default=str(REPO_ROOT),
        help="directory to scan (default: the repository root)",
    )
    args = parser.parse_args()

    root = Path(args.path).resolve()
    findings = scan(root)

    if not findings:
        print("no credential-shaped strings found")
        return 0

    for finding in sorted(findings, key=lambda item: (item.path, item.line)):
        print(finding.render())
    print()
    print(f"{len(findings)} finding(s).")
    print(
        "A finding is either a real secret - revoke it, then remove it from\n"
        "the tree and from the history - or a false positive. If it is a test\n"
        f"fixture that must keep the shape, add `# {MARKER}` on its own line\n"
        "above it (that covers the rest of the block)."
    )
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
