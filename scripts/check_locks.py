"""Fail when a committed requirements.lock no longer matches requirements.txt.

CI installs from `requirements.lock` with `--require-hashes`, so the lock
is the thing that actually gets deployed. If someone edits
`requirements.txt` and forgets the lock, the build silently keeps
installing the old versions — the new dependency never ships and the
edit looks like it worked.

This regenerates each lock in a scratch directory (uv keeps the versions
already pinned in the lock, so the comparison is about *drift*, not
about "whatever is newest today") and diffs the result against the
committed file.

    python scripts/check_locks.py            # check, exit 1 on drift
    python scripts/check_locks.py --write    # rewrite the locks in place
"""

from __future__ import annotations

import argparse
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent

# Service directories, each with its own requirements.txt / requirements.lock.
SERVICES = (
    Path("cloud-api"),
    Path("src-tauri") / "sidecar",
)

COMPILE_ARGS = ("requirements.txt", "-o", "requirements.lock", "--generate-hashes", "--universal", "--python-version", "3.12")


def compile_lock(service: Path, workdir: Path) -> Path:
    """Compile requirements.txt into workdir, reusing the committed pins."""
    source = REPO_ROOT / service
    for name in ("requirements.txt", "requirements.lock"):
        shutil.copy2(source / name, workdir / name)

    result = subprocess.run(
        ["uv", "pip", "compile", *COMPILE_ARGS],
        cwd=workdir,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"uv pip compile failed in {service}:\n{result.stdout}\n{result.stderr}"
        )
    return workdir / "requirements.lock"


PIN_PATTERN = re.compile(r"^([A-Za-z0-9][A-Za-z0-9._-]*)==([^\s\\]+)")
HASH_PATTERN = re.compile(r"--hash=sha256:[0-9a-f]{64}")


def parse_lock(path: Path) -> dict[str, tuple[str, tuple[str, ...]]]:
    """Return {package: (version, hashes)} for a uv-generated lockfile.

    This is compared instead of the raw text: uv rewrites its `# via`
    comment blocks between releases, so a byte comparison reports drift
    that does not exist. The pins and the hashes are what decide what
    actually gets installed.
    """
    versions: dict[str, str] = {}
    hashes: dict[str, list[str]] = {}
    current: str | None = None

    for line in path.read_text(encoding="utf-8").splitlines():
        match = PIN_PATTERN.match(line)
        if match:
            current = match.group(1)
            versions.setdefault(current, match.group(2))
            hashes.setdefault(current, [])
            continue
        if current:
            hashes[current].extend(HASH_PATTERN.findall(line))

    return {
        name: (version, tuple(sorted(set(hashes.get(name, [])))))
        for name, version in versions.items()
    }


def describe_difference(
    committed: dict[str, tuple[str, tuple[str, ...]]],
    generated: dict[str, tuple[str, tuple[str, ...]]],
) -> str:
    """Human-readable list of what actually changed between two lockfiles."""
    lines: list[str] = []
    for name in sorted(set(committed) | set(generated)):
        before = committed.get(name)
        after = generated.get(name)
        if before == after:
            continue
        if before is None:
            lines.append(f"  + {name} {after[0]}  (missing from the committed lock)")
        elif after is None:
            lines.append(f"  - {name} {before[0]}  (no longer required)")
        elif before[0] != after[0]:
            lines.append(f"  ~ {name} {before[0]} -> {after[0]}")
        else:
            lines.append(f"  ~ {name} {before[0]}  (hash set changed)")
    return "\n".join(lines)


def check_service(service: Path, write: bool) -> bool:
    """Return True when the lock is in sync (or was rewritten)."""
    source = REPO_ROOT / service
    committed = source / "requirements.lock"

    if not committed.exists():
        print(f"FAIL {service}: requirements.lock is missing")
        return False

    with tempfile.TemporaryDirectory(prefix="pasta-lock-") as tmp:
        generated_path = compile_lock(service, Path(tmp))
        before = parse_lock(committed)
        after = parse_lock(generated_path)

        if before == after:
            print(f"OK   {service}: requirements.lock matches requirements.txt")
            return True

        if write:
            shutil.copy2(generated_path, committed)
            print(f"WROTE {service}: requirements.lock regenerated")
            return True

        print(f"FAIL {service}: requirements.lock is out of date")
        difference = describe_difference(before, after)
        if difference:
            print(difference)
        print(
            "  fix: run `python scripts/check_locks.py --write` "
            "and commit the updated lock"
        )
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--write",
        action="store_true",
        help="rewrite the lockfiles instead of failing on drift",
    )
    args = parser.parse_args()

    if shutil.which("uv") is None:
        print("error: `uv` is not on PATH (install it with `pip install uv`)", file=sys.stderr)
        return 2

    results = [check_service(service, args.write) for service in SERVICES]
    if all(results):
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
