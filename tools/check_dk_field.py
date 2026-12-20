"""Compare the authored DK Jungle paths with the corrected editor's entry 19."""
import argparse
import math
from pathlib import Path
import re
import xml.etree.ElementTree as ET

from check_mario_field import read_field

SVG = Path(__file__).resolve().parents[1] / "web/parks/dk-jungle.svg"


def check(model):
    svg = ET.parse(SVG)
    vertices = read_field(model)
    for name, contours in {
        "earth": [(2, n) for n in (67, 20, 22, 11, 11, 16)],
        "banks": [(2, 28)] * 2,
        "bark": [(8, 16)] * 3 + [(10, 40), (13, 16)],
        "pads": [(7, 16)] * 3,
        "plate": [(9, 40)],
        "mound": [(12, 16)],
    }.items():
        path = svg.find(f".//*[@id='{name}']").attrib["d"]
        parts = re.findall(r"M([-.0-9\s]+)Z", path)
        if len(parts) != len(contours):
            raise ValueError(f"Unexpected contour count for {name}")
        errors = []
        for part, (primitive, count) in zip(parts, contours):
            coords = list(map(float, part.split()))
            points = list(zip(coords[::2], coords[1::2]))
            if len(coords) != 2 * count or len(set(points)) != count:
                raise ValueError(f"Invalid contour in {name}")
            errors.extend(min(math.dist(p, q) for q in vertices[primitive]) for p in points)
        print(f"{name:12} {len(errors):3} vertices, max offset {max(errors) * 1000:.2f} mm")
        if max(errors) > .001:
            raise ValueError(f"{name} exceeds the 1 mm model tolerance")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path, help="Entry 19, section 3 GLB")
    check(parser.parse_args().model)
