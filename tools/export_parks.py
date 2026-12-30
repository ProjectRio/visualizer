"""Sync the shared renderer and per-park extras into a frontend checkout."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
sys.path.insert(0, str(ROOT))
from rio_visualizer import api  # noqa: E402
from pyrio import Stadium  # noqa: E402
from pyrio.geometry import triangles  # noqa: E402


def export(frontend: Path) -> None:
    public = frontend / "public" / "stadiums"
    modules = frontend / "components" / "visualizer" / "park"
    extras = {}
    for stadium in Stadium:
        data = api.load_stadium(stadium.label)
        original = json.loads((public / f"{stadium.id}.json").read_text())
        # Colour indices depend on the exact ordering of the unrolled mesh.
        if data.pop("Triangle Collections") != original["Triangle Collections"]:
            raise ValueError(f"Stale frontend collision data for {stadium.label}")
        if len(data["Colours"]["index"]) != len(triangles(stadium)):
            raise ValueError(f"Stale colours for {stadium.label}")
        data["Name"] = stadium.label
        data["Plan"]["source"] = (WEB / "parks" / data["Plan"]["svg"]).read_text()
        # Debug-only collision geometry stays out of the public payload.
        data["Park"] = {"hazards": data["Park"]["hazards"]}
        extras[stadium.id] = json.dumps(data, separators=(",", ":")) + "\n"

    modules.mkdir(exist_ok=True)
    for name in ("park", "castle", "castleTowers", "castleMotion", "castleLighting", "island", "meadow", "batch", "gallery", "garden", "jungle", "palace", "chompMotion", "palaceScene", "palaceBust", "markings", "diamond", "fieldplan", "hazards", "stadium", "surfaces", "themes"):
        file = f"{name}.js"
        (modules / file).write_text("// Generated from RioVisualizer/web by tools/export_parks.py.\n" +
                                    (WEB / file).read_text())
    for index, content in extras.items():
        (public / f"{index}.park.json").write_text(content)


if __name__ == "__main__":
    export(Path(sys.argv[1]).resolve())
