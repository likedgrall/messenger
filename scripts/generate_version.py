from __future__ import annotations

import json
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
VERSION_FILE = ROOT / "version.json"


def git_commit() -> str:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "--short", "HEAD"],
            cwd=ROOT,
            stderr=subprocess.DEVNULL,
            text=True,
        ).strip() or "local"
    except (OSError, subprocess.CalledProcessError):
        return "local"


def current_version() -> str:
    try:
        return str(json.loads(VERSION_FILE.read_text(encoding="utf-8")).get("version") or "1.0.0")
    except (OSError, json.JSONDecodeError):
        return "1.0.0"


payload = {
    "version": os.environ.get("APP_VERSION", current_version()),
    "build": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
    "commit": os.environ.get("GIT_COMMIT", git_commit()),
}
VERSION_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Updated {VERSION_FILE.relative_to(ROOT)}: {payload['version']} ({payload['commit']})")
