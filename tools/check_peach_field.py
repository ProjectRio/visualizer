"""Compare the authored Peach Garden paths with the corrected editor's entry 17."""
import argparse
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

from check_mario_field import read_field

SVG = Path(__file__).resolve().parents[1] / "web/parks/garden-diamond.svg"


def check(model):
    svg = ET.parse(SVG)
    vertices = read_field(model, "Group02")
    for name, primitives in {
        "descending": [190] * 10 + [195, 198],
        "ascending": [193] * 10 + [197, 199],
        "horizontal": [191] * 4 + [194] * 2,
        "vertical": [192] * 8 + [196] * 2,
        "avenue": [167, 167, 169],
        "crossings": [167] * 4,
        "baselines": [174, 174, 175],
        "home": [177],
        "terraces": [168, 176, 176],
        "coping": [200] * 4 + [201] * 7,
        "mound": [202],
        "basin": [167],
    }.items():
        path = svg.find(f".//*[@id='{name}']").attrib["d"]
        parts = re.findall(r"M([-.0-9\s]+)Z", path)
        if len(parts) != len(primitives):
            raise ValueError(f"Unexpected contour count for {name}")
        errors = []
        for part, primitive in zip(parts, primitives):
            coords = list(map(float, part.split()))
            points = list(zip(coords[::2], coords[1::2]))
            if len(points) < 3 or len(set(points)) * 2 != len(coords):
                raise ValueError(f"Invalid contour in {name}")
            errors.extend(min(math.dist(p, q) for q in vertices[primitive]) for p in points)
        print(f"{name:12} {len(errors):3} vertices, max offset {max(errors) * 1000:.2f} mm")
        if max(errors) > .001:
            raise ValueError(f"{name} exceeds the 1 mm model tolerance")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Entry 17, section 3 GLB")
    check(parser.parse_args().model)
