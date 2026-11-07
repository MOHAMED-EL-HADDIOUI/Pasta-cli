#!/usr/bin/env python3
"""Keep the per-service copies of the modules in shared/ in sync.

The cloud API and the sidecar are deployed independently, so a module
both of them need is duplicated rather than imported. `shared/` holds the
canonical copy of each one; this script is the only thing that writes
the per-service copies, and `--check` fails the build when a copy
drifts.

    python scripts/sync_shared.py          # write the copies
    python scripts/sync_shared.py --check  # fail if they drifted
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SHARED = ROOT / "shared"

# Every module in shared/ is copied into each service's app/core/.
SERVICES = (
    ROOT / "src-tauri" / "sidecar" / "app" / "core",
    ROOT / "cloud-api" / "app" / "core",
)


def targets() -> list[tuple[Path, Path]]:
    """(canonical, copy) pairs for every shared module."""
    pairs: list[tuple[Path, Path]] = []
    for canonical in sorted(SHARED.glob("*.py")):
        if canonical.name.startswith("_"):
            continue
        for service in SERVICES:
            pairs.append((canonical, service / canonical.name))
    return pairs


def main() -> int:
    check_only = "--check" in sys.argv
    drifted: list[Path] = []

    for canonical, target in targets():
        content = canonical.read_text(encoding="utf-8")
        current = target.read_text(encoding="utf-8") if target.exists() else None
        if current == content:
            continue
        if check_only:
            drifted.append(target)
            continue
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        print(f"updated {target.relative_to(ROOT)}")

    if drifted:
        for target in drifted:
            print(f"out of sync: {target.relative_to(ROOT)}", file=sys.stderr)
        print("run: python scripts/sync_shared.py", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
