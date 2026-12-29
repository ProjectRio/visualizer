"""The Running page's scenes: runners racing round the bases, and racing a throw.

Every run is pyrio's ``simulate_run`` and every throw its ``throw_flight``,
``throw_path`` and ``throw_release``. This module puts them on one timeline,
counted from contact. See ``plays.py`` for what a scene holds; a runner's
``slides`` are the first and last frames of each slide.
"""

from __future__ import annotations

import math
from functools import cache
from typing import Any

from pyrio import Ability, Character, Hand, Position
from pyrio.geometry import (
    BASE_LOCATIONS,
    FIELDER_START_LOCATIONS,
    Point,
    throw_flight,
    throw_path,
    throw_release,
    throw_speed_type,
)
from pyrio.sim import RunnerAction, RunResult, simulate_run

from .plays import (
    Build,
    Player,
    actor,
    build_scene,
    curve,
    park,
    players,
    position,
    ring,
    series,
    standing_zone,
    stat,
    whole,
)

BASES = ("home", "1st", "2nd", "3rd", "home")
MASHING: dict[str, int | None] = {"none": None, "human": 3, "tas": 1}
LANE = 0.9
"""How far apart runners are drawn, so they don't cover each other."""
_MIDDLE = (0.0, 19.4)  # of the diamond
_HAND = 0.75  # of the catch height: about where recorded throws leave the hand
_THROWER_COLOR = "#a9a9bd"


def _box(player: Player, hand: Hand, spot: str) -> tuple[float, float] | None:
    """A place in the batter's box, as ``simulate_run`` takes it."""
    if spot not in ("closest", "farthest"):
        return None
    a = player.attributes
    near, far = a.horizontal_range_near, a.horizontal_range_far
    # Before mirroring, so the side nearer first base swaps with the hand.
    toward_first, away = (far, near) if hand is Hand.RIGHT else (near, far)
    if spot == "closest":
        return toward_first, a.vertical_range_back
    return away, a.vertical_range_front


def _run(player: Player, body: dict[str, Any]) -> RunResult:
    start = whole(body, "from", 0, 0, 3)
    hand = Hand.LEFT if body.get("hand") == "left" else Hand.RIGHT
    return simulate_run(
        player.character,
        initial_base=start,
        result_base=max(whole(body, "to", 1, 1, 4), start + 1),
        is_superstar=player.is_superstar,
        hand=hand,
        box_position=_box(player, hand, str(body.get("box", "default"))),
        rounding=body.get("ball") == "outfield",
        mash_every=MASHING[str(body.get("mash", "human"))],
    )


def _in_lane(point: Point, lane: float) -> Point:
    """``point`` moved out from the middle of the diamond."""
    x, z = point[0] - _MIDDLE[0], point[2] - _MIDDLE[1]
    out = math.hypot(x, z) or 1.0
    return point[0] + x / out * lane, point[1], point[2] + z / out * lane


def _runner(player: Player, run: RunResult, lane: float, body: dict[str, Any]) -> dict[str, Any]:
    frames = [*run.trace, *run.overrun]
    slides: list[list[int]] = []
    for s in frames:
        if s.action is RunnerAction.SLIDE:
            if slides and slides[-1][1] == s.frame - 1:
                slides[-1][1] = s.frame
            else:
                slides.append([s.frame, s.frame])
    first = next((s.frame for s in run.trace if not s.is_held), 0)
    end = max(run.base_frames)
    stats = [
        stat("Frames from contact", str(run.frames)),
        stat("Seconds", run.frames / 60),
        *(
            stat(f"Reaches {BASES[base]}", f"frame {frame}")
            for base, frame in run.base_frames.items()
            if base != end
        ),
        stat("Speed stat", str(player.attributes.speed)),
        stat("Starts running", f"frame {first}"),
        stat(
            "At top speed",
            "Never" if run.top_speed_frame is None else f"frame {run.top_speed_frame}",
        ),
        stat("Fastest", f"{max(s.speed for s in run.trace):.3f}"),
    ]
    if slides:
        lengths = " and ".join(str(b - a + 1) for a, b in slides)
        stats.append(stat("Slides for", f"{lengths} frames"))
    drawn = actor(
        player,
        path=[_in_lane(p, lane) for p in (run.start, *(s.location for s in frames))],
        press=None,
        catch=run.frames,
        verdict=f"{BASES[end].capitalize()} on frame {run.frames}",
        is_caught=None,
        zone=None,
        stats=stats,
        pose="run",
    )
    drawn["result"] = drawn["verdict"]
    drawn["slides"] = slides
    return drawn


def _runs(body: dict[str, Any], out: dict[str, Any]) -> list[RunResult]:
    """Put everyone's run in the scene, and return them."""
    chosen = players(body)
    apart = body.get("lanes", "apart") == "apart"
    runs = [_run(player, body) for player in chosen]
    for i, (player, run) in enumerate(zip(chosen, runs, strict=True)):
        lane = i * LANE if apart else 0.0
        out["actors"].append(_runner(player, run, lane, body))
    out["curves"] = curve(
        "Bases run",
        "Frames after contact",
        "Bases",
        [
            series(p, [(s.frame, s.bases_run) for s in run.trace[::2]])
            for p, run in zip(chosen, runs, strict=True)
        ],
    )
    return runs


def _notes(body: dict[str, Any]) -> list[str]:
    notes = []
    start = whole(body, "from", 0, 0, 3)
    if start == 0:
        notes.append("The batter can't move for 30 frames after contact.")
    else:
        notes.append(
            "A runner on base has a lead of a tenth of the way, and sets off on frame 5. "
            "Stealing isn't included."
        )
    notes.append(
        "Mashing only counts at top speed. A full meter adds 0.02 a frame, and a press lasts "
        "6 frames before it drains."
    )
    if body.get("ball") == "outfield":
        notes.append("With the ball in the outfield, runners round each base and keep their speed.")
    else:
        notes.append(
            "With the ball in the infield, runners stop at 1st and slide into 2nd, 3rd and home. "
            "In the game the batter runs on past 1st; that isn't drawn."
        )
    if body.get("lanes", "apart") == "apart" and len(body.get("characters") or []) > 1:
        notes.append(
            "Runners are drawn side by side to tell them apart. They all run the same line."
        )
    return notes


def _race_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    runs = _runs(body, out)
    best = min(run.frames for run in runs)
    if len(runs) > 1:
        for a, run in zip(out["actors"], runs, strict=True):
            behind = run.frames - best
            a["stats"].insert(2, stat("Behind the fastest", f"{behind} frames"))
    out["notes"] = _notes(body)


def _throw_scene(body: dict[str, Any], out: dict[str, Any]) -> None:
    runs = _runs(body, out)
    base = max(runs[0].base_frames)
    target = BASE_LOCATIONS[base % 4]
    thrower = Player(Character(int(body.get("thrower", 0))), False)
    receiver = Character(int(body.get("receiver", 0)))
    where = position(body, Position.SHORTSTOP)
    fielded = whole(body, "fielded", 130, 1, 600)
    x, _, z = FIELDER_START_LOCATIONS[where]
    hand: Point = (x, thrower.attributes.catch_height * _HAND, z)
    kind = throw_speed_type(hand, target)
    flight = throw_flight(
        thrower.character,
        receiver,
        hand,
        target,
        is_flicked=body.get("flick") == "yes",
        is_chemistry=body.get("chemistry") == "good",
        is_laser=thrower.has(Ability.LASER_BEAM) and base == 4,
        speed_type=kind,
    )
    release = throw_release(thrower.character, hand, target, speed_type=kind)
    ball = throw_path(park(body), flight, hand, target)
    takes = release.frames + ball.frames
    arrives = fielded + takes
    for a, run in zip(out["actors"], runs, strict=True):
        ahead = arrives - run.frames
        if not ball.is_there:
            a["caught"], words = True, "Safe: the throw stops short"
        elif ahead == 0:
            words = "Same frame as the ball"
        else:
            a["caught"] = ahead > 0
            words = f"{'Beats the ball' if ahead > 0 else 'Ball gets there first'} by {abs(ahead)}"
        a["verdict"] = a["result"] = words
        a["stats"].insert(
            1, stat("To beat them, field it by", f"frame {max(run.frames - takes - 1, 0)}")
        )
    held = [None] * fielded + [hand] * release.frames
    drawn = actor(
        thrower,
        path=[(x, 0.0, z)] * (arrives + 1),
        ball=[*held, *ball.path],
        press=None,
        catch=arrives,
        verdict=f"Ball at {BASES[base]} on frame {arrives}"
        if ball.is_there
        else "The throw stops short",
        is_caught=None,
        zone=standing_zone(thrower),
        rings=[ring(target, receiver.attributes.catch_radius, "plain", "Receiver")],
        stats=[
            stat("Has the ball on", f"frame {fielded}"),
            stat("Lets go after", f"{release.frames} frames"),
            stat("On its way for", f"{ball.frames} frames"),
            stat("Speed", f"{flight.speed:.3f}"),
            stat("Bounces", str(len(ball.bounces))),
        ],
    )
    drawn["position"] = where.name.replace("_", " ").capitalize()
    drawn["facing"] = [target[0] - x, target[2] - z]
    drawn["color"] = _THROWER_COLOR
    out["actors"].append(drawn)
    out["notes"] = [
        "This compares when the runner counts as on the base with when the ball reaches it. "
        "Tags, and the receiver getting to the base, aren't included.",
        "The fielder throws from where they start the play, once they have the ball.",
        *_notes(body),
    ]


# ------------------------------------------------------------------ entry points

_SCENES: dict[str, Build] = {"race": _race_scene, "throw": _throw_scene}


def scene(body: dict[str, Any]) -> dict[str, Any]:
    """One request from the Running page."""
    return build_scene(_SCENES, "race", body)


@cache
def roster() -> list[dict[str, Any]]:
    """Every character's times round the bases, for the comparison table."""
    by_speed: dict[int, dict[str, int]] = {}
    rows = []
    for character in sorted(Character):
        speed = character.attributes.speed
        if speed not in by_speed:
            # From a base, only the speed stat matters.
            by_speed[speed] = {
                "first_to_third": simulate_run(
                    character, initial_base=1, result_base=3, rounding=True
                ).frames,
                "second_to_home": simulate_run(
                    character, initial_base=2, result_base=4, rounding=True
                ).frames,
            }
        home_run = simulate_run(character, result_base=4, rounding=True)
        rows.append(
            {
                "id": character.id,
                "name": character.label,
                "speed": speed,
                "to_first": simulate_run(character).frames,
                "to_first_left": simulate_run(character, hand=Hand.LEFT).frames,
                "to_second": home_run.base_frames[2],
                "to_third": home_run.base_frames[3],
                "to_home": home_run.frames,
                **by_speed[speed],
            }
        )
    return rows
