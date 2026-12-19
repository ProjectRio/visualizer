"""Check the authored Yoshi Park contours against an MSSB-Editor stadium export."""
import argparse
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

from check_mario_field import read_field

SVG = Path(__file__).resolve().parents[1] / "web/parks/yoshi-diamond.svg"


def check(model):
    svg = ET.parse(SVG)
    vertices = read_field(model)
    for name, curves in {
        "clay": [(44, 20), (45, 16), (45, 16), (82, 16)],
        "bullpens": [(80, 18), (80, 17)],
        "mound": [(91, 16)],
    }.items():
        path = svg.find(f".//*[@id='{name}']").attrib["d"]
        parts = re.findall(r"M([-.0-9\s]+)Z", path)
        if len(parts) != len(curves):
            raise ValueError(f"Unexpected contour count for {name}")
        for part, (primitive, count) in zip(parts, curves):
            coords = list(map(float, part.split()))
            points = list(zip(coords[::2], coords[1::2]))
            if len(coords) != count * 2 or len(set(points)) != count:
                raise ValueError(f"Expected {count} distinct vertices for {name}")
            if name == "bullpens":
                # Only the field-facing arc survives clipping. The new endpoints
                # and outside edge are checked against the rails in check-zoom.
                points = points[1:-5]
            error = max(min(math.dist(p, q) for q in vertices[primitive]) for p in points)
            print(f"{name:8} {len(points):2} vertices, max offset {error * 1000:.2f} mm")
            if error > .001:
                raise ValueError(f"{name} exceeds the 1 mm model tolerance")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Entry 15, section 3 GLB")
    check(parser.parse_args().model)
