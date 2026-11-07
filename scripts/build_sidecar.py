"""Build the self-contained local sidecar bundled by Tauri.

Run on the target OS: PyInstaller does not cross-compile. The build fetches
the exact embedding-model revision used by the indexer and packages it beside
the executable so installed apps do not need Python or model downloads.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SIDECAR = ROOT / "src-tauri" / "sidecar"
DIST = SIDECAR / "runtime"
MODEL_SOURCE = SIDECAR / "build" / "model" / "all-MiniLM-L6-v2"
MODEL_ID = "sentence-transformers/all-MiniLM-L6-v2"
MODEL_REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"


def main() -> int:
    python = Path(sys.executable)
    if not (SIDECAR / "app").is_dir():
        raise SystemExit("sidecar source tree is missing")
    try:
        from huggingface_hub import snapshot_download
        import PyInstaller  # noqa: F401
    except ImportError as exc:
        raise SystemExit(
            "Install src-tauri/sidecar/requirements.lock before building the app"
        ) from exc

    snapshot_download(
        repo_id=MODEL_ID,
        revision=MODEL_REVISION,
        local_dir=str(MODEL_SOURCE),
    )
    # Keep PyInstaller analysis lean: --collect-all forces it to analyse every
    # submodule in a package. For transformers/huggingface_hub that means
    # hundreds of model files the sidecar never imports, which OOMs the
    # Linux CI runner (the runner dies mid-COLLECT with no logs). Only their
    # data files are needed; the modules the sidecar actually uses come in
    # through normal import analysis of app.main.
    args = [
        str(python), "-m", "PyInstaller", "--noconfirm", "--clean", "--onedir",
        "--name", "pasta-sidecar", "--distpath", str(DIST),
        "--workpath", str(SIDECAR / "build" / "pyinstaller"),
        "--specpath", str(SIDECAR / "build"),
        "--paths", str(SIDECAR),
        "--collect-all", "numpy",
        "--collect-all", "sentence_transformers",
        "--collect-data", "transformers",
        "--collect-data", "huggingface_hub",
        "--collect-all", "pdfminer",
        "--collect-all", "docx",
        "--collect-all", "tokenizers",
        "--collect-all", "safetensors",
        "--hidden-import", "torch",
        "--hidden-import", "app.main",
        # Test tooling is only in requirements for the test suite; never
        # bundle it into the shipped sidecar.
        "--exclude-module", "pytest",
        "--exclude-module", "torch.utils.tensorboard",
        str(SIDECAR / "run.py"),
    ]
    if os.name != "nt":
        args.insert(args.index(str(SIDECAR / "run.py")), "--strip")
    completed = subprocess.run(args, cwd=SIDECAR, check=False)
    if completed.returncode:
        return completed.returncode
    bundled_model = DIST / "pasta-sidecar" / "models" / "all-MiniLM-L6-v2"
    bundled_model.parent.mkdir(parents=True, exist_ok=True)
    shutil.copytree(MODEL_SOURCE, bundled_model, dirs_exist_ok=True)
    executable = DIST / "pasta-sidecar" / (
        "pasta-sidecar.exe" if os.name == "nt" else "pasta-sidecar"
    )
    if not executable.is_file():
        raise SystemExit(f"PyInstaller did not create {executable}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
