"""Local-only reference viewer using the user's configured MSSB-Editor checkout."""
import argparse
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
THREE = ROOT / "node_modules/three"
FILES = {
    "/": HERE / "index.html",
    "/viewer.js": HERE / "viewer.js",
    "/materials.js": HERE / "materials.js",
    "/three.js": THREE / "build/three.module.js",
}
for module in ("controls/OrbitControls", "loaders/GLTFLoader", "utils/BufferGeometryUtils"):
    FILES[f"/addons/{module}.js"] = THREE / f"examples/jsm/{module}.js"


def toy_instances():
    # The prop pack stores a label and a shared plate separately. Use the
    # existing sta_c6.c placements and resting colors from build_parks.py.
    sheet = ROOT / "rio_visualizer/data/extras/Toy Field.park.json"
    sections = {}
    for item in json.loads(sheet.read_text())["hazards"]:
        x, y, z = item["pos"]
        pose = {"pos": [x, y, -z], "rot": -item["yaw"]}
        if item["kind"] == "wallPanel":
            i = "HOMERUN".index(item["letter"])
            sections[34 + i * 3] = [pose]
            sections.setdefault(59, []).append(pose)
        elif item["kind"] == "panel":
            wedge = "wedge" in item
            sections.setdefault(57 if wedge else 55, []).append(dict(pose, tint=item["colors"]["base"]))
            if wedge:
                label = {"3B": 30, "2B": 28, "?": 22, "HR": 32}[item["label"].split()[0]]
                sections.setdefault(label, []).append(pose)
    return sections


def catalog(store, stadiums):
    parks = []
    assets = {}

    def asset(entry, section):
        url = f"/model/{entry}/{section}.glb"
        assets[url] = (entry, section)
        return url

    for sid, name in enumerate(stadiums.NAMES):
        detail = stadiums.detail(store, sid)
        for variant, file in enumerate(detail["files"]):
            night = sid == 0 and variant == 1
            if variant and not night:
                continue
            parts = [{"url": asset(file["entry"], section), "kind": kind}
                     for section, kind in [(3, "park"), (4, "sky")]]
            for pack in detail["props"]:
                additional = toy_instances() if sid == 6 else {}
                for model in pack["models"]:
                    if model["when"] and model["when"] != ("night" if night else "day"):
                        continue
                    instances = additional.get(model["section"], model["instances"])
                    if model["fixed"] or instances:
                        parts.append({"url": asset(pack["entry"], model["section"]),
                                      "kind": "prop", "instances": instances})
            parks.append({"name": name + (" · Night" if night else ""), "id": file["entry"], "parts": parts})
    return parks, assets


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editor", type=Path, default=ROOT.parent / "MSSB-Editor")
    parser.add_argument("--port", type=int, default=5278)
    args = parser.parse_args()
    sys.path.insert(0, str(args.editor.resolve()))
    # Use the same GLTF loader plugin as the editor when present.
    layers = args.editor / "frontend/src/lib/maskedLayers.js"
    if layers.is_file():
        FILES["/maskedLayers.js"] = layers
    from zzzzdat import stadiums
    from zzzzdat.store import Store

    store = Store()
    parks, assets = catalog(store, stadiums)
    lock = Lock()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            path = urlsplit(self.path).path
            if self.headers.get("Host") not in (f"127.0.0.1:{args.port}", f"localhost:{args.port}"):
                return self.send_error(403)
            if path == "/maskedLayers.js" and path not in FILES:
                body = b"export const restoreMaskedLayers = () => {}"
                mime = "text/javascript"
            elif path in FILES:
                body = FILES[path].read_bytes()
                mime = "text/html" if path == "/" else "text/javascript"
            elif path == "/parks":
                body = json.dumps(parks).encode()
                mime = "application/json"
            elif path in assets:
                entry, section = assets[path]
                with lock:
                    body = store.glb(store.get(entry), section)
                mime = "model/gltf-binary"
            else:
                return self.send_error(404)
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass

    class Server(ThreadingHTTPServer):
        request_queue_size = 64

    with Server(("127.0.0.1", args.port), Handler) as server:
        print(f"Stadium references at http://127.0.0.1:{args.port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
