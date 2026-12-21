"""The Fielding page's scenes: jumps, wall jumps, dives, throws, and catching a simulated hit.

Every rule and every path is pyrio's (``pyrio.geometry``: ``fielder_jump``,
``dive``, ``wall_jump``, ``clamber``, ``throw_path``, ``attempt_catch``). This module sets up
the plays the page shows, which means making up a ball to dive or leap for,
and puts what pyrio returns on one timeline for the page to draw.

A scene is ``{actors, curves, frames, camera, notes, errors}``. Each actor is
one fielder on the field: ``path`` is where their feet are each frame,
``ball`` where the ball is (null once it's gone), ``press`` and ``catch`` the
frames A is pressed and the ball caught, ``zone`` the catch hitbox carried
along with them, ``rings`` the ranges to draw round where they pressed, and
``stats`` the numbers for their card.
"""

from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

from pyrio import Ability, Character, Position, Stadium
from pyrio.geometry import (
    BASE_LOCATIONS,
    FIELDER_LOCKOUT_FRAMES,
    FIELDER_START_LOCATIONS,
    WALL_JUMP_FRAMES,
    WALL_JUMP_RANGE,
    CatchAttempt,
    CatchKind,
    Dive,
    DiveKind,
    Point,
    attempt_catch,
    bobble_chance,
    carry_path,
    clamber,
    dive,
    dive_reach,
    fielder_jump,
    fielder_reach,
    throw_flight,
    throw_path,
    throw_release,
    throw_speed_type,
    wall_at,
    wall_jump,
    wide_throw_target,
)
from pyrio.sim import LiveBallOutcome, play_out, simulate_hit

from .api import build_hit_inputs

MAX_FIELDERS = 4
LEAD_FRAMES = 20
"""Frames shown before the A press when a play starts from it."""
HOLD_FRAMES = 30
"""Frames the last pose is held before the demo loops."""
SPRINT = 1.4
_JUMP_DEPTH = 70.0
_FLY_DEPTH = 70.0
_LINER_DEPTH = 36.0
_LINER_WIDEST = math.tan(math.radians(22.0))  # the game's 22.5 degrees, less its rounding

_KIND_WORDS = {
    CatchKind.STANDARD: "Standing catch",
    CatchKind.RUNNING: "Running catch",
    CatchKind.JUMP: "Jumping catch",
    CatchKind.DIVE: "Diving catch",
    CatchKind.WALL_JUMP: "Wall jump catch",
    CatchKind.CLAMBER: "Clamber catch",
}


@dataclass(frozen=True)
class _Fielder:
    character: Character
    is_superstar: bool

    @property
    def attributes(self) -> Any:
        own = self.character.attributes
        return own.with_superstar() if self.is_superstar else own

    def has(self, ability: Ability) -> bool:
        return ability in self.attributes.abilities


# ------------------------------------------------------------------ helpers


def _number(body: dict[str, Any], key: str, default: float, low: float, high: float) -> float:
    value = float(body.get(key, default))
    if not math.isfinite(value):
        raise ValueError(f"{key} must be a number")
    return min(max(value, low), high)


def _frames(body: dict[str, Any], key: str, default: int, low: int, high: int) -> int:
    return int(_number(body, key, default, low, high))


def _fielders(body: dict[str, Any]) -> list[_Fielder]:
    chosen = body.get("characters") or [{"id": 0}]
    return [
        _Fielder(Character(int(c["id"])), bool(c.get("starred", False)))
        for c in chosen[:MAX_FIELDERS]
    ]


def _park(body: dict[str, Any]) -> Stadium:
    return Stadium(str(body.get("stadium") or Stadium.MARIO_STADIUM.label))


def _spread(count: int, step: float) -> list[float]:
    """Angles that put ``count`` fielders evenly either side of straight ahead, in degrees."""
    return [(i - (count - 1) / 2) * step for i in range(count)]


def _turned(point: Point, degrees: float, about: Point = (0.0, 0.0, 0.0)) -> Point:
    """``point`` turned about a vertical line, positive toward first base."""
    a = math.radians(degrees)
    x, z = point[0] - about[0], point[2] - about[2]
    return (
        about[0] + x * math.cos(a) + z * math.sin(a),
        point[1],
        about[2] - x * math.sin(a) + z * math.cos(a),
    )


def _pace(body: dict[str, Any], fielder: _Fielder) -> tuple[float, float]:
    """(speed, sprint multiplier) at the press."""
    jogging = fielder.attributes.jogging_speed
    pace = body.get("pace", "jogging")
    if pace == "standing":
        return 0.0, 1.0
    if pace == "sprinting":
        return jogging * SPRINT, SPRINT
    return jogging, 1.0


def _run_in(location: Point, direction: tuple[float, float], speed: float) -> list[Point]:
    """The ``LEAD_FRAMES`` before the press, moving at a steady speed."""
    length = math.hypot(*direction) or 1.0
    dx, dz = direction[0] / length * speed, direction[1] / length * speed
    return [
        (location[0] - dx * n, 0.0, location[2] - dz * n) for n in range(LEAD_FRAMES, 0, -1)
    ]


def _zone(radius: float, low: float, high: float) -> dict[str, float]:
    return {"radius": radius, "low": low, "high": high}


def _standing_zone(fielder: _Fielder) -> dict[str, float]:
    return _zone(fielder.attributes.catch_radius, 0.0, fielder.attributes.catch_height)


def _stat(label: str, value: float | str, unit: str = "") -> dict[str, str]:
    return {"label": label, "value": value if isinstance(value, str) else f"{value:.2f}{unit}"}


def _actor(
    fielder: _Fielder,
    *,
    path: Sequence[Point],
    press: int | None,
    catch: int | None,
    verdict: str,
    is_caught: bool | None,
    zone: dict[str, float],
    ball: Sequence[Point | None] = (),
    rings: Sequence[dict[str, Any]] = (),
    stats: Sequence[dict[str, str]] = (),
    pose: str = "stand",
    ball_mark: Point | None = None,
) -> dict[str, Any]:
    a = fielder.attributes
    return {
        "id": fielder.character.id,
        "name": fielder.character.label,
        "starred": fielder.is_superstar,
        "body": {"radius": a.centred_catch_radius / 2, "height": a.catch_height},
        "dive_range": a.dive_range,
        "path": [list(p) for p in path],
        "ball": [None if p is None else list(p) for p in ball],
        "ball_mark": None if ball_mark is None else list(ball_mark),
        "press": press,
        "catch": catch,
        "caught": is_caught,
        "verdict": verdict,
        "zone": zone,
        "rings": list(rings),
        "stats": list(stats),
        "pose": pose,
    }


def _ring(center: Point, radius: float, kind: str, label: str) -> dict[str, Any]:
    return {"center": list(center), "radius": radius, "kind": kind, "label": label}


def _curve(title: str, x: str, y: str, series: list[dict[str, Any]]) -> dict[str, Any]:
    return {"title": title, "x": x, "y": y, "series": series}


def _series(fielder: _Fielder, points: Sequence[tuple[float, float]]) -> dict[str, Any]:
    return {"name": fielder.character.label, "points": [list(p) for p in points]}


def _largest(fits: Callable[[float], bool], low: float, high: float, steps: int) -> float:
    """The largest value that fits, taking it that everything below it does."""
    for _ in range(steps):
        middle = (low + high) / 2
        low, high = (middle, high) if fits(middle) else (low, middle)
    return low


def _position(body: dict[str, Any], default: Position) -> Position:
    value = body.get("position")
    return default if value in (None, "auto") else Position(int(value))


def _brings_the_ball(fielder: _Fielder) -> bool:
    return fielder.has(Ability.SUCTION) or fielder.has(Ability.MAGICAL_CATCH)


def _special_stats(fielder: _Fielder, tried: Dive | None) -> list[dict[str, str]]:
    if tried is None or tried.held_from is None:
        return []
    ability = "Suction" if fielder.has(Ability.SUCTION) else "Magical Catch"
    return [_stat(ability, f"{len(tried.held_path) - 1} frames to bring it in")]


def _special_notes(fielders: Sequence[_Fielder]) -> list[str]:
    notes = []
    if any(f.has(Ability.TONGUE_CATCH) for f in fielders):
        notes.append(
            "Tongue Catch is a normal dive with a different animation. What helps is Yoshi's "
            "dive range, the longest in the game."
        )
    if any(f.has(Ability.SUCTION) for f in fielders):
        notes.append(
            "Suction: Birdo doesn't move. The ball stops 10 frames before it would be caught "
            "and floats in over those 10. The reach still counts the run-up that isn't made."
        )
    if any(f.has(Ability.MAGICAL_CATCH) for f in fielders):
        notes.append(
            "Magical Catch: the same, but the ball takes 45 frames to come in, so the catch is "
            "35 frames later than anyone else's."
        )
    return notes


# ------------------------------------------------------------------ jump


def _jump_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    fielders = _fielders(body)
    from_contact = body.get("measure") == "contact"
    position = _position(body, Position.CENTER_FIELD)
    frames = _frames(body, "frames", 90, 1, 300)
    series = []
    for fielder, angle in zip(fielders, _spread(len(fielders), 5.0 if not from_contact else 24.0)):
        a = fielder.attributes
        lead = LEAD_FRAMES
        if from_contact:
            # Run as long as possible, then be at the top of the jump on the frame asked for.
            start = FIELDER_START_LOCATIONS[position]
            still = fielder_jump(fielder.character)
            rise = next(n for n, p in enumerate(still.path) if p[1] == still.apex)
            press = max(frames - rise, FIELDER_LOCKOUT_FRAMES[position])
            run = [
                fielder_reach(
                    fielder.character, position, n, is_superstar=fielder.is_superstar
                ).running
                for n in range(press + 1)
            ]
            way = math.radians(angle)
            direction = (math.sin(way), math.cos(way))
            before = [
                (start[0] + direction[0] * d, 0.0, start[2] + direction[1] * d) for d in run
            ]
            location, lead = before[-1], press
            jump = fielder_jump(fielder.character, location, direction)
            path = before[:-1] + list(jump.path)
            origin: Point = (start[0], 0.0, start[2])
        else:
            speed, _ = _pace(body, fielder)
            location = _turned((0.0, 0.0, _JUMP_DEPTH), angle)
            direction = (location[0], location[2])
            jump = fielder_jump(fielder.character, location, direction if speed else None)
            path = _run_in(location, direction, speed) + list(jump.path)
            origin = location
        top = next(n for n, p in enumerate(jump.path) if p[1] == jump.apex)
        held = sum(1 for p in jump.path if p[1] == jump.apex)
        at_top = jump.path[top + held - 1]
        along = math.hypot(at_top[0] - origin[0], at_top[2] - origin[2])
        rings = [_ring(at_top, jump.catch_radius, "catch", f"{jump.catch_radius:.1f}")]
        if from_contact:
            rings = [_ring(origin, along + jump.catch_radius, "catch", "Jump reach")]
        out["actors"].append(
            _actor(
                fielder,
                path=path,
                press=lead,
                catch=None,
                verdict=f"Catches up to {jump.top:.2f} high",
                is_caught=None,
                zone=_zone(jump.catch_radius, 0.0, jump.catch_height),
                rings=rings,
                ball_mark=(at_top[0], jump.top, at_top[2]),
                stats=[
                    _stat("Highest catch", jump.top),
                    _stat("Feet rise", jump.apex),
                    _stat("Catch zone height", jump.catch_height),
                    _stat("Catch zone radius", jump.catch_radius),
                    _stat("Time in the air", f"{len(jump.path) - 1} frames"),
                    _stat("Drift while airborne", math.dist(
                        (jump.path[0][0], jump.path[0][2]), (jump.path[-1][0], jump.path[-1][2])
                    )),
                    *(
                        [_stat(f"Reach by frame {press + top}", along + jump.catch_radius)]
                        if from_contact
                        else []
                    ),
                    _stat("Super Jump", "Yes" if fielder.has(Ability.SUPER_JUMP) else "No"),
                ],
                pose="jump",
            )
        )
        series.append(
            _series(fielder, [(n, p[1] + a.catch_height) for n, p in enumerate(jump.path)])
        )
    out["curves"] = _curve(
        "Highest ball the jump can catch", "Frames after pressing A", "Height", series
    )
    out["notes"] = [
        "The stick only matters at the press: direction is locked once the fielder is in the air.",
        "Any running speed becomes the same 0.075 a frame in the air, so sprinting into a jump "
        "adds nothing. Standing still, they go straight up.",
        "The ball must be above the feet and below the top of the catch zone, so a low ball "
        "goes under a jumping fielder.",
    ]


# ------------------------------------------------------------------ dive


def _fly_ball(land: Point, frames: int, apex: float = 24.0) -> list[Point]:
    """A made-up fly ball from home plate that lands at ``land``."""
    steps = [n / frames for n in range(frames + 1)]
    return [(land[0] * t, 4 * apex * t * (1 - t), land[2] * t) for t in steps]


def _line_drive(offset: float, height: float, passes: int, after: int) -> list[Point]:
    """A made-up flat liner, level with the fielder ``offset`` to their side at ``passes``."""
    return [
        (offset * n / passes, height, _LINER_DEPTH * n / passes) for n in range(passes + after)
    ]


_DIVE_WORDS = {
    DiveKind.CATCH: "Diving catch",
    DiveKind.RUNNING: "Running catch, no dive needed",
    DiveKind.MISS: "Dives and misses",
}


def _dive_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    if body.get("measure") == "contact":
        _dive_from_contact(body, out)
        return
    fielders = _fielders(body)
    is_liner = body.get("ball_type") == "liner"
    frames = _frames(body, "dive_frames", 35, 6, 61)
    height = _number(body, "liner_height", 1.0, 0.1, 4.0)
    fixed = body.get("aim") == "fixed"
    distance = _number(body, "distance", 6.0, 0.5, 25.0)
    depth = _LINER_DEPTH if is_liner else _FLY_DEPTH
    here: Point = (0.0, 0.0, depth)
    series = []
    for fielder, angle in zip(fielders, _spread(len(fielders), 26.0 if is_liner else 21.0)):
        a = fielder.attributes
        speed, sprint = _pace(body, fielder)

        def press(d: float, fielder: _Fielder = fielder) -> tuple[Dive | None, list[Point], int]:
            """Pressing A with the ball ``frames`` away from being ``d`` to the side."""
            if is_liner:
                passes = frames + 8
                flight = _line_drive(d, height, passes, 45)
                pressed = passes - frames
            else:
                flight = _fly_ball((d, 0.0, depth), 130)
                pressed = 130 - frames
            tried = dive(
                flight,
                pressed,
                fielder.character,
                here,
                speed=speed,
                direction=(1.0, 0.0) if speed else None,
                sprint=sprint,
                is_superstar=fielder.is_superstar,
            )
            return tried, flight, pressed

        def catches(d: float) -> bool:
            tried = press(d)[0]
            return tried is not None and tried.kind is not DiveKind.MISS

        def reach_of(n: int, sliding: bool | None = None, fielder: _Fielder = fielder) -> Any:
            speed, sprint = _pace(body, fielder)
            return dive_reach(
                fielder.character,
                n,
                speed=speed,
                sprint=sprint,
                is_superstar=fielder.is_superstar,
                sliding_catch=sliding,
            )

        until = frames if is_liner else max(frames - 1, 1)
        reach = reach_of(until)
        widest = depth * _LINER_WIDEST if is_liner else 40.0
        # The furthest this press catches, straight out to the side, asked of the dive itself.
        tries = [widest * n / 160 for n in range(1, 161)]
        reached = [d for d in tries if catches(d)]
        limit = 0.0
        if reached:
            best = reached[-1]
            limit = _largest(catches, best, min(best + widest / 160, widest), 8)
        d = distance if fixed else (limit or max(reach.diving, 1.0))
        tried, flight, pressed = press(d)

        start = max(pressed - LEAD_FRAMES, 0)
        lead = pressed - start
        run_in = _run_in(here, (1.0, 0.0), speed)[LEAD_FRAMES - lead :] if lead else []
        if tried is None:
            jump = fielder_jump(fielder.character, here, (1.0, 0.0) if speed else None)
            path = run_in + list(jump.path)
            catch = None
            pose, verdict, is_caught = "jump", "No dive: the press becomes a jump", False
            seen = flight[start:]
        else:
            path = run_in + list(tried.path)
            is_caught = tried.kind is not DiveKind.MISS
            catch = lead + tried.frames if is_caught else None
            pose = "stand" if tried.kind is DiveKind.RUNNING else "dive"
            verdict = _DIVE_WORDS[tried.kind]
            seen = flight[start : pressed + tried.frames + 1] if is_caught else flight[start:]
            if tried.held_from is not None:
                seen = flight[start : pressed + tried.held_from] + list(tried.held_path)
            if _brings_the_ball(fielder):
                pose = "stand"
        sliding = fielder.has(Ability.SLIDING_CATCH)
        rings = []
        if reach.running > 0:
            rings.append(_ring(here, reach.running, "run", "Runs to it"))
        if reach.is_possible:
            rings.append(_ring(here, max(reach.diving, 0.0), "dive", "Diving catch"))
            rings.append(_ring(here, max(reach.missing, 0.0), "miss", "Dives and misses"))
        plain = reach_of(until, sliding=False)
        if sliding and reach.is_possible:
            rings.append(
                _ring(here, max(plain.diving, 0.0), "plain", "Without Sliding Catch")
            )
        turn = angle
        out["actors"].append(
            _actor(
                fielder,
                path=[_turned(p, turn) for p in path],
                ball=[_turned(p, turn) for p in seen],
                press=lead,
                catch=catch,
                verdict=verdict,
                is_caught=is_caught,
                zone=_zone(
                    a.catch_radius,
                    0.0,
                    a.line_drive_catch_height if is_liner else a.catch_height,
                ),
                rings=[{**r, "center": list(_turned(here, turn))} for r in rings],
                stats=[
                    _stat("Furthest catch", limit if limit else "None from here"),
                    _stat("Body's own dive range", a.dive_range),
                    _stat("Run-up", max(reach.running, 0.0)),
                    _stat("Ball this time", d),
                    _stat(
                        "Sliding Catch",
                        "No"
                        if not sliding
                        else f"+{reach.diving - plain.diving:.2f}"
                        if plain.is_possible
                        else "Only way to dive this early",
                    ),
                    _stat("Can start", f"{reach.window[0]} to {reach.window[1]} frames ahead"),
                    *_special_stats(fielder, tried),
                ],
                pose=pose,
            )
        )
        line = []
        for n in range(1, 66):
            at = reach_of(n)
            if at.is_possible:
                line.append((n if is_liner else n + 1, max(at.diving, 0.0)))
        series.append(_series(fielder, line))
    out["curves"] = _curve(
        "Furthest ball a dive can catch",
        "Frames before the ball gets there" if is_liner else "Frames before the ball lands",
        "Distance",
        series,
    )
    if is_liner:
        out["notes"] = [
            "A ball whose flight peaks under 5 is dived for as it goes past, at the first frame "
            "it's low enough: under 2.5 (2.78 for DK) while it's moving fast.",
            "The ball must be within 22.5 degrees of the fielder as seen from home plate, and "
            "no more than 15 past them.",
            "The reach is the same as for a fly ball with the same warning. A liner just gives "
            "you less of it.",
        ]
    else:
        out["notes"] = [
            "A ball whose flight peaks at 5 or more is dived for where it lands, so its height "
            "at the press doesn't matter.",
            "Sliding Catch lets the press come up to 60 frames early instead of 45, and counts "
            "the run-up 1.2 times.",
            "Too early or too far, the press is a jump instead. A sprinting fielder dives and "
            "misses.",
        ]
    out["notes"] += _special_notes(fielders)


def _dive_from_contact(body: dict[str, Any], out: dict[str, Any]) -> None:
    fielders = _fielders(body)
    park = _park(body)
    position = _position(body, Position.CENTER_FIELD)
    hang = _frames(body, "frames", 110, 20, 300)
    fixed = body.get("aim") == "fixed"
    distance = _number(body, "distance", 6.0, 0.5, 60.0)
    start = FIELDER_START_LOCATIONS[position]
    origin: Point = (start[0], 0.0, start[2])
    # Dive along the arc round home, away from the walls and the plate.
    outward = math.degrees(math.atan2(origin[0], origin[2]))
    series = []
    for index, fielder in enumerate(fielders):
        side = 90.0 if index % 2 == 0 else -90.0
        angle = outward + side + (25.0 if index >= 2 else 0.0) * (1 if side > 0 else -1)
        way = math.radians(angle)

        def attempt(d: float, angle: float = way, fielder: _Fielder = fielder) -> Any:
            land = (origin[0] + math.sin(angle) * d, 0.0, origin[2] + math.cos(angle) * d)
            flight = _fly_ball(land, hang)
            return flight, attempt_catch(
                park, flight, fielder.character, position, is_superstar=fielder.is_superstar
            )

        reach = fielder_reach(
            fielder.character, position, hang, is_superstar=fielder.is_superstar
        )
        standing = reach.running + fielder.attributes.catch_radius
        limit = _largest(
            lambda d: attempt(d)[1].is_caught, 0.1, max(reach.diving, standing) + 1.0, 7
        )
        d = distance if fixed else limit
        flight, tried = attempt(d)
        out["actors"].append(
            _attempt_actor(
                fielder,
                tried,
                flight,
                rings=[
                    _ring(origin, standing, "run", "Runs to it"),
                    _ring(origin, reach.diving, "dive", "Diving catch"),
                ],
                extra=[
                    _stat("Furthest catch, played out", limit),
                    _stat("Reach running", standing),
                    _stat("Reach diving", reach.diving),
                    _stat("Ball this time", d),
                ],
            )
        )
        series.append(
            _series(
                fielder,
                [
                    (
                        n,
                        fielder_reach(
                            fielder.character, position, n, is_superstar=fielder.is_superstar
                        ).diving,
                    )
                    for n in range(0, 201, 4)
                ],
            )
        )
    out["curves"] = _curve(
        "Diving reach from the starting spot", "Hang time (frames)", "Distance", series
    )
    out["notes"] = [
        f"The fielder is frozen for {FIELDER_LOCKOUT_FRAMES[position]} frames after contact at "
        "this position, then runs straight there, mashing sprint.",
        "This is the best a player could do: a perfect read, with no wrong first step.",
    ]


# ------------------------------------------------------------------ wall


def _ball_at_wall(way: float, wall: float, height: float, arrives: int) -> list[Point]:
    """A made-up fly ball, ``height`` up a unit short of the wall on frame ``arrives``.

    It would land 12 past the wall, so it's coming down as it gets there.
    """
    far = wall + 12.0
    t = (wall - 1.0) / far
    apex = height / (4 * t * (1 - t))
    total = arrives / t
    steps = [n / total for n in range(int(total) + 1)]
    return [
        (math.sin(way) * far * s, 4 * apex * s * (1 - s), math.cos(way) * far * s) for s in steps
    ]


def _wall_depth(park: Stadium, way: float) -> tuple[float, float]:
    """How far from home the wall is in a direction, and how high."""
    for step in range(400, 1400):
        depth = step / 10
        x, z = math.sin(way) * depth, math.cos(way) * depth
        wall = wall_at(park, x)
        if wall is not None and z >= wall.z_at(x):
            return depth, wall.height
    raise ValueError("no outfield wall that way")


def _wall_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    fielders = _fielders(body)
    park = _park(body)
    from_contact = body.get("measure") == "contact"
    position = _position(body, Position.CENTER_FIELD)
    centre = _number(body, "wall_angle", 0.0, -38.0, 38.0)
    away = _number(body, "wall_distance", 4.0, 0.5, 10.0)
    approach = _number(body, "approach", 0.0, -80.0, 80.0)
    before = _frames(body, "wall_frames", 35, 10, 60)
    arrives_after = _frames(body, "frames", 190, 60, 360)
    fixed = body.get("aim") == "fixed"
    ball_height = _number(body, "ball_height", 6.0, 0.5, 16.0)
    series = []
    walls: list[float] = []
    for fielder, offset in zip(fielders, _spread(len(fielders), 5.5)):
        way = math.radians(max(min(centre + offset, 44.0), -44.0))
        depth, wall_height = _wall_depth(park, way)
        walls.append(wall_height)
        a = fielder.attributes
        jumps, climbs = fielder.has(Ability.WALL_JUMP), fielder.has(Ability.CLAMBER)
        meets = (math.sin(way) * (depth - 1.0), 0.0, math.cos(way) * (depth - 1.0))
        if from_contact:

            def attempt(h: float, way: float = way, depth: float = depth) -> Any:
                flight = _ball_at_wall(way, depth, h, arrives_after)
                return flight, attempt_catch(
                    park, flight, fielder.character, position, is_superstar=fielder.is_superstar
                )

            # From just over anything they could reach, down to the first ball they do.
            ceiling = max(fielder_jump(fielder.character).top, wall_height + 1.0)
            if jumps:
                ceiling = 6.5 + a.catch_height
            heights = [ceiling + 0.5 - 0.25 * n for n in range(int(ceiling / 0.25))]
            top = next((h for h in heights if attempt(h)[1].is_caught), None)
            h = ball_height if fixed or top is None else top
            flight, tried = attempt(h)
            out["actors"].append(
                _attempt_actor(
                    fielder,
                    tried,
                    flight,
                    extra=[
                        _stat("Highest ball at the wall", "None in time" if top is None else top),
                        _stat("Ball this time", h),
                        _stat("Wall height here", wall_height),
                    ],
                )
            )
            continue

        heading = _turned((math.sin(way), 0.0, math.cos(way)), approach)
        direction = (heading[0], heading[2])
        location = (meets[0] - heading[0] * away, 0.0, meets[2] - heading[2] * away)
        arrives = LEAD_FRAMES + before + 60
        pressed = arrives - before
        speed, _ = _pace(body, fielder)
        speed = speed or a.jogging_speed  # a fielder standing still has no wall action
        run_in = _run_in(location, direction, speed)
        stats = []
        zone = _standing_zone(fielder)
        catch: int | None = None
        reach_line: list[tuple[float, float]]
        if climbs and (
            climb := clamber(park, fielder.character, location, direction)
        ) is not None:
            low, high = climb.catch_zone
            zone = _zone(climb.catch_radius, low, high)
            # Hold on at the top for the ball: a clamber can start as early as you like.
            wait = max(before - climb.top_frame, 0)
            held = [climb.path[climb.top_frame]] * wait
            up, off = climb.path[: climb.top_frame + 1], climb.path[climb.top_frame + 1 :]
            path = run_in + list(up) + held + list(off)
            top = climb.highest_catch
            h = ball_height if fixed else top - 0.1
            feet = path[min(LEAD_FRAMES + before, len(path) - 1)][1]
            on_wall = before >= climb.grab_frame
            is_caught = on_wall and feet + low < h < feet + high
            verdict = (
                "Caught on the wall"
                if is_caught
                else "Still getting to the wall"
                if not on_wall
                else "Out of reach from here"
            )
            pose = "climb"
            catch = LEAD_FRAMES + before if is_caught else None
            stats = [
                _stat("Highest catch", top),
                _stat("Feet climb to", climb.top),
                _stat("On the wall after", f"{climb.grab_frame} frames"),
                _stat("At the top after", f"{climb.top_frame} frames"),
            ]
            reach_line = [(n, p[1] + high) for n, p in enumerate(climb.path)]
        else:
            leap = None
            highest = 0.0
            if jumps:

                def wall_try(h: float, way: float = way, depth: float = depth) -> Any:
                    return wall_jump(
                        park,
                        _ball_at_wall(way, depth, h, arrives),
                        pressed,
                        fielder.character,
                        location,
                        direction,
                    )

                heights = [0.5 + 0.1 * n for n in range(156)]
                good = [h for h in heights if (t := wall_try(h)) is not None and t.is_caught]
                highest = good[-1] if good else 0.0
                h = ball_height if fixed else (highest or a.catch_height + 5.0)
                leap = wall_try(h)
            else:
                h = ball_height
            if leap is not None:
                path = run_in + list(leap.path)
                is_caught = leap.is_caught
                catch = LEAD_FRAMES + leap.frames if is_caught else None
                verdict = "Wall jump catch" if is_caught else "Wall jumps and misses"
                pose = "wall"
                stats = [
                    _stat("Highest ball at the wall", highest or "None from here"),
                    _stat("Top of the catch", 6.5 + a.catch_height),
                    _stat("Feet rise", leap.apex[1]),
                    _stat("Plants after", "15 frames"),
                    _stat("Top after", f"{leap.frames} frames"),
                ]
                reach_line = [(n, p[1] + a.catch_height) for n, p in enumerate(leap.path)]
            else:
                jump = fielder_jump(fielder.character, location, direction)
                # The best they can do is be at the top as the ball gets there.
                rise = next(n for n, p in enumerate(jump.path) if p[1] == jump.apex)
                h = ball_height if fixed or jumps else jump.top - 0.1
                wait = max(before - rise, 0)
                path = run_in + [location] * wait + list(jump.path)
                zone = _zone(jump.catch_radius, 0.0, jump.catch_height)
                flight = _ball_at_wall(way, depth, h, arrives)
                pose = "jump"
                hit = next(
                    (
                        n
                        for n in range(len(jump.path))
                        if pressed + wait + n <= arrives
                        and jump.reaches(flight[pressed + wait + n], n)
                    ),
                    None,
                )
                is_caught = hit is not None
                catch = LEAD_FRAMES + wait + hit if hit is not None else None
                lead_word = "No wall jump from here" if jumps else "No clamber from here"
                verdict = "Jump catch" if is_caught else "Jump doesn't reach"
                if jumps or climbs:
                    verdict = f"{lead_word}: {verdict.lower()}"
                stats = [
                    _stat("Highest jump catch", jump.top),
                    _stat("Feet rise", jump.apex),
                ]
                reach_line = [(n, p[1] + a.catch_height) for n, p in enumerate(jump.path)]
        flight = _ball_at_wall(way, depth, h, arrives)
        ends = pressed - LEAD_FRAMES + catch if catch is not None else arrives + 1
        ability = "Wall Jump" if jumps else "Clamber" if climbs else "None, a plain jump"
        rings = (
            [_ring(meets, WALL_JUMP_RANGE, "wall", f"Press within {WALL_JUMP_RANGE:.0f}")]
            if jumps
            else []
        )
        out["actors"].append(
            _actor(
                fielder,
                path=path,
                ball=flight[pressed - LEAD_FRAMES : ends + 1],
                press=LEAD_FRAMES,
                catch=catch,
                verdict=verdict,
                is_caught=is_caught,
                zone=zone,
                rings=rings,
                stats=[
                    _stat("Wall ability", ability),
                    *stats,
                    _stat("Ball this time", h),
                    _stat("Wall height here", wall_height),
                ],
                pose=pose,
            )
        )
        series.append(_series(fielder, reach_line))
    if series:
        out["curves"] = _curve(
            "Highest ball in reach", "Frames after pressing A", "Height", series
        )
    out["wall_height"] = max(walls)
    first, last = WALL_JUMP_FRAMES
    out["notes"] = [
        f"Wall Jump: press A while moving, within {WALL_JUMP_RANGE:.0f} of where the ball meets "
        f"the wall and heading within 67.5 degrees of it, {first} to {last - 1} frames before "
        "the ball gets there. Too late and it isn't a wall jump at all.",
        "The feet hit the wall 2.5 up after 15 frames wherever the jump started, then rise "
        "straight to the ball, to 6.5 at most. The ball must be at least 2.5 over the "
        "fielder's standing reach.",
        "Clamber: within 5 of the wall. It takes 34 frames to get on, then hold up to climb "
        "until the head is level with the top. The catch reaches 1.0 over the wall.",
    ]


# ------------------------------------------------------------------ a simulated hit


def _attempt_actor(
    fielder: _Fielder,
    attempt: CatchAttempt,
    flight: Sequence[Point],
    *,
    rings: Sequence[dict[str, Any]] = (),
    extra: Sequence[dict[str, str]] = (),
) -> dict[str, Any]:
    kind = attempt.kind
    if kind is not None:
        verdict = _KIND_WORDS[kind]
    elif attempt.is_overhead:
        verdict = f"Too high by {max(attempt.shortfall, 0.01):.2f}"
    elif attempt.shortfall > 0:
        verdict = f"Too far by {max(attempt.shortfall, 0.01):.2f}"
    else:
        verdict = "Just too late"
    pose = {
        CatchKind.JUMP: "jump",
        CatchKind.DIVE: "dive",
        CatchKind.WALL_JUMP: "wall",
        CatchKind.CLAMBER: "climb",
    }.get(kind, "stand") if kind is not None else "stand"
    if kind is CatchKind.DIVE and _brings_the_ball(fielder):
        pose = "stand"
    a = fielder.attributes
    zone = _standing_zone(fielder)
    if kind is CatchKind.JUMP:
        zone["radius"] = fielder_jump(fielder.character).catch_radius
    elif kind is CatchKind.CLAMBER:
        zone = _zone(a.catch_radius, a.centred_catch_radius * 2 / 3, a.catch_height + 1.0)
    timing = [_stat("Caught on frame" if kind else "Closest on frame", str(attempt.frame))]
    if attempt.press_frame is not None:
        timing.append(_stat("Press A on frame", str(attempt.press_frame)))
    return _actor(
        fielder,
        path=attempt.path,
        ball=attempt.ball_path if attempt.is_caught else flight,
        press=attempt.press_frame,
        catch=attempt.frame if attempt.is_caught else None,
        verdict=verdict,
        is_caught=attempt.is_caught,
        zone=zone,
        rings=rings,
        stats=[*extra, *timing],
        pose=pose,
    )


def _best(attempts: Sequence[CatchAttempt]) -> CatchAttempt:
    """The easiest catch, else the nearest miss, by the fielder nearest the ball."""
    order = list(_KIND_WORDS)
    caught = [t for t in attempts if t.kind is not None]
    if caught:
        return min(caught, key=lambda t: (order.index(t.kind), t.frame))  # type: ignore[arg-type]
    return min(
        attempts, key=lambda t: (round(t.shortfall, 1), math.dist(t.path[-1][::2], t.ball[::2]))
    )


def _hit_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    park = _park(body)
    hit = simulate_hit(build_hit_inputs(**{**(body.get("hit") or {}), "stadium": park.label}))
    flight = hit.trajectory
    played = play_out(hit)
    after = [tuple(p) for p in played.trajectory]
    chosen = body.get("position", "auto")
    # Only fielders the ball comes anywhere near are worth playing out.
    nearest = sorted(
        Position,
        key=lambda p: min(
            math.hypot(q[0] - FIELDER_START_LOCATIONS[p][0], q[2] - FIELDER_START_LOCATIONS[p][2])
            - 0.12 * max(n - FIELDER_LOCKOUT_FRAMES[p], 0)
            for n, q in enumerate(flight)
        ),
    )[:4]
    positions = nearest if chosen in (None, "auto") else [Position(int(chosen))]
    any_caught = False
    for fielder in _fielders(body):
        attempts = [
            attempt_catch(
                park, flight, fielder.character, p, is_superstar=fielder.is_superstar
            )
            for p in positions
        ]
        best = _best(attempts)
        any_caught = any_caught or best.is_caught
        others = [
            f"{t.position.label} {_KIND_WORDS[t.kind].lower()}"
            for t in attempts
            if t is not best and t.kind is not None
        ]
        extra = [_stat("Playing", best.position.label)]
        if best.kind is not None:
            odds = bobble_chance(
                fielder.character, best.kind, is_centred=best.kind is not CatchKind.RUNNING
            )
            extra.append(
                _stat(
                    "Chance of a bobble",
                    "None, Super Catch" if fielder.has(Ability.SUPER_CATCH) else f"{odds:.0%}",
                )
            )
        if chosen in (None, "auto"):
            extra.append(_stat("Could also catch it", ", ".join(others) if others else "Nobody"))
        # A miss goes on to do whatever it does in the park; a catch ends it.
        actor = _attempt_actor(
            fielder, best, flight if best.is_caught else after or flight, extra=extra
        )
        actor["position"] = best.position.label
        out["actors"].append(actor)
    outcome = played.outcome
    out["hit"] = {
        "outcome": "Home run"
        if outcome is LiveBallOutcome.HOME_RUN
        else outcome.value.replace("_", " ").capitalize(),
        "distance": hit.distance,
        "hang": hit.hang_frames,
        "apex": max(p[1] for p in flight),
        "catchable": any_caught,
        "foul": outcome is LiveBallOutcome.FOUL,
    }
    out["notes"] = [
        "Catchable means the best a player could do: a perfect read, running straight there "
        "and mashing sprint from the first frame they can move.",
        "The order tried is standing, dive, jump, wall jump, clamber. Hazards that could block "
        "a fielder, and bobbles aren't included. The odds of a "
        "bobble are for a ball that wasn't hit hard.",
    ]


# ------------------------------------------------------------------ throws

_BASE_NAMES = ("home", "first", "second", "third")
_THROW_WORDS = {3: "Full speed", 5: "Easier", 7: "Lob", 8: "Toss"}
_HAND = 0.75  # of the catch height: about where recorded throws leave the hand
_SIDE_BY_SIDE = 2.5


def _throw_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    park = _park(body)
    fielders = _fielders(body)
    position = _position(body, Position.SHORTSTOP)
    base = _frames(body, "base", 1, 0, 3)
    target = BASE_LOCATIONS[base]
    receiver = Character(int(body.get("receiver", 0)))
    flick = body.get("flick", "none")
    chemistry = body.get("chemistry", "none")
    runner = body.get("runner", "yes") == "yes"
    carrying = body.get("by") == "carry"
    start = FIELDER_START_LOCATIONS[position]
    from_base = math.dist(start[::2], target[::2])
    glove = receiver.attributes.catch_height * 1.2

    def send(fielder: _Fielder, feet: Point, *, wide: bool = False) -> Any:
        """(release, flight, path, laser, speed type) of a throw from ``feet``."""
        hand = (feet[0], fielder.attributes.catch_height * _HAND, feet[2])
        kind = throw_speed_type(hand, target, is_runner_going=runner)
        laser = fielder.has(Ability.LASER_BEAM) and base == 0 and runner
        flight = throw_flight(
            fielder.character,
            receiver,
            hand,
            target,
            is_superstar=fielder.is_superstar,
            is_flicked=flick != "none",
            is_in_hand=flick == "hand",
            is_chemistry=chemistry == "good",
            is_laser=laser,
            speed_type=kind,
        )
        aim = target
        if wide:
            aim = wide_throw_target(hand, target, 0.5)
            # It isn't stopped at the base, so follow it a little further.
            aim = tuple(h + (t - h) * 1.35 for h, t in zip(hand, aim, strict=True))
        ball = throw_path(park, flight, hand, aim)
        release = throw_release(fielder.character, hand, target, speed_type=kind)
        return release, flight, ball, laser, kind

    series = []
    # Side by side, each as far from the base as the position is.
    step = math.degrees(_SIDE_BY_SIDE / from_base)
    for i, (fielder, angle) in enumerate(zip(fielders, _spread(len(fielders), step), strict=True)):
        a = fielder.attributes
        feet = _turned((start[0], 0.0, start[2]), angle, target)
        held = a.catch_height * _HAND
        line: list[tuple[float, float]] = []
        away = [(feet[n] - target[n]) / from_base for n in (0, 2)]
        for d in range(6, 100, 3):
            there: Point = (target[0] + away[0] * d, 0.0, target[2] + away[1] * d)
            if carrying:
                run = carry_path(
                    fielder.character, there, target, is_superstar=fielder.is_superstar
                )
                line.append((d, len(run) - 1))
            else:
                release, _, ball, _, _ = send(fielder, there)
                if ball.is_there:
                    line.append((d, release.frames + ball.frames))
        series.append(_series(fielder, line))
        if carrying:
            path = list(
                carry_path(fielder.character, feet, target, is_superstar=fielder.is_superstar)
            )
            moving = [(p[0], held, p[2]) for p in path]
            total = len(path) - 1
            top = a.jogging_speed * (2.25 if fielder.has(Ability.BALL_DASH) else 1.0)
            stats = [
                _stat("Frames to get there", str(total)),
                _stat("Seconds", total / 60),
                _stat("Top speed with the ball", f"{top:.3f}"),
                _stat("Ball Dash", "Yes, 2.25 times" if fielder.has(Ability.BALL_DASH) else "No"),
            ]
            verdict, is_there = f"There in {total} frames", True
        else:
            release, flight, ball, laser, kind = send(fielder, feet, wide=chemistry == "bad")
            hand = ball.path[0]
            moving = [hand] * release.frames + list(ball.path)
            total = len(moving) - 1
            path = [feet] * len(moving)
            is_there = ball.is_there and chemistry != "bad"
            if chemistry == "bad":
                verdict = "Goes wide"
            elif not ball.is_there:
                verdict = "Stops short"
            elif ball.height > glove and _THROW_WORDS[kind] != "Toss":
                verdict = "Over the receiver's head"
                is_there = False
            else:
                verdict = f"There in {total} frames"
            stats = [
                _stat("Lets go after", f"{release.frames} frames"),
                _stat("In the air for" if not ball.bounces else "On its way for",
                      f"{ball.frames} frames"),
                _stat("Seconds in all", total / 60),
                _stat("Speed", f"{flight.speed:.3f}"),
                _stat("Aimed up", f"{math.degrees(flight.angle):.1f}°"),
                _stat("Arrives", f"{ball.height:.2f} high"),
                _stat("Bounces", str(len(ball.bounces))),
                _stat("Throw", _THROW_WORDS[kind] + (", long" if release.is_long else "")),
            ]
            if chemistry == "bad":
                # It's followed past the base, so these wouldn't be about reaching it.
                stats = [s for s in stats if s["label"] in ("Lets go after", "Speed", "Throw")]
            if fielder.has(Ability.LASER_BEAM):
                stats.append(_stat("Laser Beam", "Yes, 1.3 times" if laser else "Only to get a runner at home"))
            if fielder.has(Ability.QUICK_THROW):
                stats.append(_stat("Quick Throw", "No wind-up"))
        actor = _actor(
            fielder,
            path=path,
            ball=moving,
            press=None,
            catch=total if is_there else None,
            verdict=verdict,
            is_caught=is_there,
            zone=_standing_zone(fielder),
            rings=[_ring(target, receiver.attributes.catch_radius, "plain", "Receiver")]
            if i == 0
            else [],
            stats=stats,
        )
        actor["facing"] = [target[0] - feet[0], target[2] - feet[2]]
        out["actors"].append(actor)
    out["curves"] = _curve(
        f"Frames to get the ball to {_BASE_NAMES[base]}", "Distance from the base", "Frames", series
    )
    if carrying:
        out["notes"] = [
            "Anyone holding the ball stands still for 6 frames, then speeds up over 15. Nobody "
            "can sprint with it.",
            "Ball Dash (Monty and Goomba) is written as 1.5 times, but the game applies it "
            "twice, so it's 2.25 times. That's from reading the code, not timed in the game.",
        ]
        return
    out["notes"] = [
        "Time counts from the frame the game takes the throw: a wind-up of 6 frames (12 from "
        "the middle of the outfield out, none with Quick Throw), the throwing animation, then "
        "the flight. Getting up after a dive isn't included.",
        "Over 45 away, or 35 from the outfield, everyone uses a long throwing animation that "
        "takes about half a second.",
        "Good chemistry (90 or more, with the receiver already on the base) and a flick each "
        "make the throw one step faster.",
        "The receiver's height sets how high the ball is aimed. Where the ball leaves the hand "
        "is estimated.",
    ]
    if from_base < 6:
        out["notes"].append(
            "From under 6 away it's a slow, high toss. No recorded throw was a toss, so its "
            "height here is the least certain."
        )
    if flick == "hand":
        out["notes"].append(
            "Flicked with the ball already in hand, the game aims as if gravity were weaker, so "
            "the throw comes in low and can bounce."
        )
    if chemistry == "bad":
        out["notes"].append(
            "Under 20 chemistry, one throw in five goes wide, 5.6 to 8.4 degrees to either "
            "side. This shows one in the middle of that."
        )


# ------------------------------------------------------------------ entry points

_SCENES: dict[str, Callable[[dict[str, Any], dict[str, Any]], None]] = {
    "jump": _jump_scene,
    "dive": _dive_scene,
    "wall": _wall_scene,
    "hit": _hit_scene,
    "throw": _throw_scene,
}


def scene(body: dict[str, Any]) -> dict[str, Any]:
    """One request from the Fielding page. A bad request comes back as ``errors``."""
    out: dict[str, Any] = {"actors": [], "curves": None, "notes": [], "errors": []}
    move = body.get("move", "jump")
    build = _SCENES.get(str(move))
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


def roster() -> list[dict[str, Any]]:
    """Every character's fielding numbers, for the comparison table."""
    rows = []
    for character in sorted(Character):
        a = character.attributes
        jump = fielder_jump(character)
        most = dive_reach(character, 1).window[1]
        jogging = a.jogging_speed
        at_35 = dive_reach(character, 35, speed=jogging)
        wall = (
            "Wall Jump"
            if Ability.WALL_JUMP in a.abilities
            else "Clamber"
            if Ability.CLAMBER in a.abilities
            else ""
        )
        first = BASE_LOCATIONS[1]
        short = FIELDER_START_LOCATIONS[Position.SHORTSTOP]
        hand = (short[0], a.catch_height * _HAND, short[2])
        thrown = throw_path(
            Stadium.MARIO_STADIUM,
            throw_flight(character, Character.MARIO, hand, first),
            hand,
            first,
        )
        rows.append(
            {
                "throw_speed": a.throw_speed,
                "to_first": throw_release(character, hand, first).frames + thrown.frames,
                "id": character.id,
                "name": character.label,
                "speed": jogging,
                "stand": a.catch_height,
                "jump": jump.top,
                "jump_radius": jump.catch_radius,
                "wall": wall,
                "wall_top": 6.5 + a.catch_height if wall == "Wall Jump" else None,
                "dive_range": a.dive_range,
                "dive_35": at_35.diving,
                "dive_best": dive_reach(character, most, speed=jogging).diving,
                "abilities": sorted(x.label for x in a.abilities),
            }
        )
    return rows
