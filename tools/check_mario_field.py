"""Compare authored SVG landmarks with local MSSB-Editor day and night exports.

Use a reference directory laid out as for bake_paint.py, with entries 8 and 9.
Only compares X/Z vertices of the five named fills. No textures or game exports
are required at runtime. Run with stock Python 3.9+.
"""
import argparse
import json
import math
from pathlib import Path
import re
import struct
import xml.etree.ElementTree as ET

SVG = Path(__file__).resolve().parents[1] / "web/parks/mario-diamond.svg"
# SVG path ID, number of landmarks, Group01 primitive by entry (day, night).
LANDMARKS = [
    ("track", 23, 11, 9),
    ("clay", 35, 11, 9),
    ("cutout", 9, 10, 8),
    ("home", 20, 14, 12),
    ("mound", 16, 16, 14),
]


def read_field(file, group_name="Group01"):
    # Only the editor's float32 POSITION accessors are needed. Skip the
    # embedded images and the scientific packages used for raster baking.
    with file.open("rb") as stream:
        magic, version, _, size, kind = struct.unpack("<4sIII4s", stream.read(20))
        if (magic, version, kind) != (b"glTF", 2, b"JSON"):
            raise ValueError(f"Expected a GLB 2.0 model at {file}")
        model = json.loads(stream.read(size))
        _, kind = struct.unpack("<I4s", stream.read(8))
        if kind != b"BIN\0":
            raise ValueError(f"Missing binary buffer in {file}")
        start = stream.tell()
        group = next(mesh for mesh in model["meshes"] if mesh["name"] == group_name)
        result = {}
        for i, prim in enumerate(group["primitives"]):
            acc = model["accessors"][prim["attributes"]["POSITION"]]
            if (acc["type"], acc["componentType"]) != ("VEC3", 5126):
                raise ValueError("Expected float32 position triples")
            view = model["bufferViews"][acc["bufferView"]]
            base = start + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
            result[i] = []
            for j in range(acc["count"]):
                stream.seek(base + j * view.get("byteStride", 12))
                x, _, z = struct.unpack("<fff", stream.read(12))
                result[i].append((x, -z))
    return result


def check(reference):
    svg = ET.parse(SVG)
    passed = True
    for entry, tolerance in [(8, 0.001), (9, 0.006)]:
        vertices = read_field(reference / f"e{entry}/s3_Group01.glb")
        for name, count, day, night in LANDMARKS:
            # These fills deliberately use only absolute straight segments.
            path = svg.find(f".//*[@id='{name}']").attrib["d"]
            if not re.fullmatch(r"M[-.0-9\sL]+Z", path):
                raise ValueError(f"{name} must use absolute M, L, Z commands")
            coords = [float(n) for n in path[1:-1].replace("L", " ").split()]
            if len(coords) != count * 2:
                raise ValueError(f"{name} should contain {count} vertices")
            points = list(zip(coords[::2], coords[1::2]))
            if len(set(points)) != count:
                raise ValueError(f"Repeated landmark in {name}")
            model = vertices[day if entry == 8 else night]
            error = max(min(math.dist(p, q) for q in model) for p in points)
            print(f"e{entry} {name:7} {count:2} vertices, max offset {error * 1000:.2f} mm")
            passed &= error <= tolerance
    return passed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    if not check(parser.parse_args().reference):
        raise SystemExit("Field landmark exceeds the model tolerance")
