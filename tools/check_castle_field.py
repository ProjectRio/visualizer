"""Check the Bowser Castle footprint against collision and editor entry 11."""
import argparse
import json
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

from check_mario_field import read_field

ROOT = Path(__file__).resolve().parents[1]
SVG = ROOT / "web/parks/castle-diamond.svg"
COLLISION = ROOT / "rio_visualizer/data/stadiums/Bowser Castle.json"


def check(model):
    svg = ET.parse(SVG)
    vertices = read_field(model, "Group02")
    collision = json.loads(COLLISION.read_text())
    boundary = {(p["Point"]["X"], p["Point"]["Z"])
                for group in collision["Triangle Collections"]
                for strip in group["Triangles"] for p in strip["Points"]}
    # The first contour follows the playable boundary. The three remaining
    # contours have corresponding lower loops in the same vertex order.
    for name, count, size, primitives in [
        ("deck", 4, 144, [1]), ("lava", 3, 45, [2]),
        ("left-rim", 2, 30, [157]), ("center-rim", 2, 30, [159]),
        ("right-rim", 2, 30, [161]), ("joints", 2, 201, [5]),
        ("edging", 104, 978, [63]), ("pavers", 22, 313, range(64, 151)),
        ("bags", 3, 50, range(64, 151)), ("mound", 1, 32, [6]),
        ("coping", 16, 160, [63]), ("home", 1, 32, range(8, 62)),
        ("inlay", 8, 54, range(35, 62)), ("boxes", 4, 48, [154]),
        ("crest", 6, 158, [155]),
    ]:
        path = svg.find(f".//*[@id='{name}']").attrib["d"]
        parts = re.findall(r"M([-.0-9\s]+)Z", path)
        reference = {point for key in primitives for point in vertices[key]}
        errors = []
        for index, part in enumerate(parts):
            coords = list(map(float, part.split()))
            points = list(zip(coords[::2], coords[1::2]))
            if len(points) < 3 or len(set(points)) * 2 != len(coords):
                raise ValueError(f"Invalid contour in {name}")
            outer = name == "deck" and index == 0
            if name in ("deck", "lava") and not outer and len(points) != 15:
                raise ValueError(f"Expected 15 vertices around each pit in {name}")
            source = boundary if outer else reference
            errors.extend(min(math.dist(p, q) for q in source) for p in points)
        if len(parts) != count or len(errors) != size:
            raise ValueError(f"Unexpected number of contours or vertices in {name}")
        print(f"{name:12} {size:3} vertices, max offset {max(errors) * 1000:.2f} mm")
        if max(errors) > .001:
            raise ValueError(f"{name} exceeds the 1 mm model tolerance")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Entry 11, section 3 GLB")
    check(parser.parse_args().model)
