#!/usr/bin/env python3
"""Render fixed-camera stills of every stadium from the web visualizer's scene.

    npm ci                         # development helpers, once
    python3 web_server.py              # in another terminal
    python3 render_stadiums.py         # every park
    python3 render_stadiums.py "Mario Stadium" "Toy Field"

Writes web/renders/<stem>.webp (the park), <stem>-glow.png (its light-emitting
parts, for pulsing over the still) and manifest.json (image size plus the
projection matrix that maps stadium coordinates onto the picture). Re-run it
whenever web/stadium.js, web/renderer.js or web/themes.js changes. ProjectRio-frontend uses the
same stills for its draft-room lineup field.

Playwright waits for headless Chrome to finish the field and glow passes.

Env: RENDER_BASE (default http://127.0.0.1:5261), CHROME (path to the binary).
"""

import base64
import json
import os
import re
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

from rio_visualizer import api

ROOT = Path(__file__).resolve().parent
OUT_DIR = ROOT / "web" / "renders"
BASE = os.environ.get("RENDER_BASE", "http://127.0.0.1:5261")


def stem(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "-", name).strip("-").lower()


def render_one(name: str) -> dict:
    url = f"{BASE}/render.html?stadium={quote(name)}"
    result = json.loads(subprocess.check_output(
        ["node", ROOT / "tools/capture.mjs", url], timeout=130
    ))

    def decode(data_url: str) -> bytes:
        return base64.b64decode(data_url.split(",", 1)[1])

    base = stem(name)
    (OUT_DIR / f"{base}.webp").write_bytes(decode(result["scene"]))
    (OUT_DIR / f"{base}-glow.png").write_bytes(decode(result["glow"]))
    return {
        "width": result["width"],
        "height": result["height"],
        "matrix": result["matrix"],
        "scene": f"{base}.webp",
        "glow": f"{base}-glow.png",
    }


def main() -> int:
    args = sys.argv[1:]
    names = args or api.list_stadiums()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT_DIR / "manifest.json"
    try:
        manifest = json.loads(manifest_path.read_text())
    except (OSError, ValueError):
        manifest = {"version": 1, "stadiums": {}}

    failed = False
    for name in names:
        started = time.monotonic()
        print(f"{name}… ", end="", flush=True)
        try:
            entry = render_one(name)
            manifest["stadiums"][name] = entry
            manifest["rendered_at"] = datetime.now(timezone.utc).isoformat()
            manifest_path.write_text(json.dumps(manifest, indent=2) + "\n")
            print(f"done in {time.monotonic() - started:.1f}s")
        except Exception as exc:  # noqa: BLE001 — report and keep going
            failed = True
            print(f"FAILED — {exc}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
