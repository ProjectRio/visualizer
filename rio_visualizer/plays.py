"""What the Fielding and Running pages' scenes are made of.

A scene is ``{actors, curves, frames, notes, errors}``. Each actor is one
person on the field: ``path`` is where their feet are each frame, ``ball``
where a ball is (null once it's gone), ``press`` and ``catch`` the frames A is
pressed and the play ends for them, ``zone`` the catch hitbox carried along
with them, ``rings`` the ranges to draw on the ground, ``result`` the words
shown over them at the end, and ``stats`` the numbers for their card.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from pyrio import Ability, Character, Position, Stadium
from pyrio.geometry import Point

MAX_PLAYERS = 4
HOLD_FRAMES = 30
"""Frames the last pose is held before the demo loops."""

Build = Callable[[dict[str, Any], dict[str, Any]], None]
"""Fills in a scene from a request."""


@dataclass(frozen=True)
class Player:
    character: Character
    is_superstar: bool

    @property
    def attributes(self) -> Any:
        own = self.character.attributes
        return own.with_superstar() if self.is_superstar else own

    def has(self, ability: Ability) -> bool:
        return ability in self.attributes.abilities


def number(body: dict[str, Any], key: str, default: float, low: float, high: float) -> float:
    value = float(body.get(key, default))
    if not math.isfinite(value):
        raise ValueError(f"{key} must be a number")
    return min(max(value, low), high)


def whole(body: dict[str, Any], key: str, default: int, low: int, high: int) -> int:
    return int(number(body, key, default, low, high))


def players(body: dict[str, Any]) -> list[Player]:
    chosen = body.get("characters") or [{"id": 0}]
    return [
        Player(Character(int(c["id"])), bool(c.get("starred", False))) for c in chosen[:MAX_PLAYERS]
    ]


def park(body: dict[str, Any]) -> Stadium:
    return Stadium(str(body.get("stadium") or Stadium.MARIO_STADIUM.label))


def spread(count: int, step: float) -> list[float]:
    """Angles that put ``count`` people evenly either side of straight ahead, in degrees."""
    return [(i - (count - 1) / 2) * step for i in range(count)]


def turned(point: Point, degrees: float, about: Point = (0.0, 0.0, 0.0)) -> Point:
    """``point`` turned about a vertical line, positive toward first base."""
    a = math.radians(degrees)
    x, z = point[0] - about[0], point[2] - about[2]
    return (
        about[0] + x * math.cos(a) + z * math.sin(a),
        point[1],
        about[2] - x * math.sin(a) + z * math.cos(a),
    )


def zone(radius: float, low: float, high: float) -> dict[str, float]:
    return {"radius": radius, "low": low, "high": high}


def standing_zone(player: Player) -> dict[str, float]:
    return zone(player.attributes.catch_radius, 0.0, player.attributes.catch_height)


def stat(label: str, value: float | str, unit: str = "") -> dict[str, str]:
    return {"label": label, "value": value if isinstance(value, str) else f"{value:.2f}{unit}"}


def actor(
    player: Player,
    *,
    path: Sequence[Point],
    press: int | None,
    catch: int | None,
    verdict: str,
    is_caught: bool | None,
    zone: dict[str, float] | None,
    ball: Sequence[Point | None] = (),
    rings: Sequence[dict[str, Any]] = (),
    stats: Sequence[dict[str, str]] = (),
    pose: str = "stand",
    ball_mark: Point | None = None,
) -> dict[str, Any]:
    a = player.attributes
    return {
        "id": player.character.id,
        "name": player.character.label,
        "starred": player.is_superstar,
        "body": {"radius": a.centred_catch_radius / 2, "height": a.catch_height},
        "dive_range": a.dive_range,
        "path": [list(p) for p in path],
        "ball": [None if p is None else list(p) for p in ball],
        "ball_mark": None if ball_mark is None else list(ball_mark),
        "press": press,
        "catch": catch,
        "caught": is_caught,
        "verdict": verdict,
        "result": None if is_caught is None else "Caught" if is_caught else verdict,
        "zone": zone,
        "rings": list(rings),
        "stats": list(stats),
        "pose": pose,
    }


def ring(center: Point, radius: float, kind: str, label: str) -> dict[str, Any]:
    return {"center": list(center), "radius": radius, "kind": kind, "label": label}


def curve(title: str, x: str, y: str, series: list[dict[str, Any]]) -> dict[str, Any]:
    return {"title": title, "x": x, "y": y, "series": series}


def series(player: Player, points: Sequence[tuple[float, float]]) -> dict[str, Any]:
    return {"name": player.character.label, "points": [list(p) for p in points]}


def position(body: dict[str, Any], default: Position) -> Position:
    value = body.get("position")
    return default if value in (None, "auto") else Position(int(value))


def build_scene(scenes: Mapping[str, Build], default: str, body: dict[str, Any]) -> dict[str, Any]:
    """One request from a page. A bad request comes back as ``errors``."""
    out: dict[str, Any] = {"actors": [], "curves": None, "notes": [], "errors": []}
    move = body.get("move", default)
    build = scenes.get(str(move))
    if build is None:
        out["errors"].append(f"unknown move {move!r}")
        return out
    try:
        build(body, out)
    except (KeyError, TypeError, ValueError) as e:
        out["errors"].append(str(e))
    longest = max(
        (max(len(a["path"]), len(a["ball"])) for a in out["actors"]),
        default=0,
    )
    out["frames"] = longest + HOLD_FRAMES if longest else 0
    return out
