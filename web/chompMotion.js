// Wario Palace, sta_c2.c. Positions are in game metres, Y up. Step on
// simulation frames, independently of the display rate and replay speed.
import { Vector3, MathUtils } from 'three';

const steps = 8,
  dt = 1 / (60 * steps),
  mass = 0.1,
  radius = 0.504375;
const up = new Vector3(0, 1, 0);

// fn_3_D4780 / fn_3_D2220. Seven rigid-looking rings are drawn between
// eight simulated points. The stake and the rotating rear socket are pinned.
function chainSolver(spec, head, yaw) {
  const stake = new Vector3(...spec.stake);
  stake.y = radius;
  const socket = new Vector3(-spec.bite.radius, 0, 0).applyAxisAngle(up, yaw).add(head);
  socket.y = radius;
  const sag = 0.5 * (spec.lunge.maxChain - socket.distanceTo(stake));
  const nodes = Array.from({ length: 8 }, (_, i) => {
    const p = stake.clone().lerp(socket, i / 7);
    p.y = Math.max(radius, p.y - sag * Math.sin((i * Math.PI) / 7));
    return { p, prev: p.clone(), v: new Vector3(), force: new Vector3() };
  });
  const delta = new Vector3(),
    velocity = new Vector3(),
    next = new Vector3();
  function resolve(p) {
    delta.subVectors(p, head);
    const distance = delta.length();
    if (distance > 0) p.addScaledVector(delta, 0.5 * ((spec.bite.radius + radius) / distance - 1));
  }
  function step() {
    for (let i = 1; i < 7; i++) nodes[i].force.set(0, -9.80665 * mass, 0);
    // chainChomp_colveSpringForces. Accumulate all forces before integrating.
    for (let i = 7; i > 0; i--) {
      const a = nodes[i - 1],
        b = nodes[i];
      delta.subVectors(b.p, a.p);
      const length = delta.length();
      if (length) delta.divideScalar(length);
      else delta.set(0, -1, 0);
      const tension = 300 * (length - 1.755) + 20 * velocity.subVectors(b.v, a.v).dot(delta);
      if (i > 1) a.force.addScaledVector(delta, tension);
      if (i < 7) b.force.addScaledVector(delta, -tension);
    }
    for (let i = 1; i < 7; i++) {
      const { p, prev, v, force } = nodes[i];
      velocity.copy(v).addScaledVector(force, dt / mass);
      const friction = p.y <= radius && force.y < 0 ? -1.5 * force.y : 0;
      const drag = -0.001 * velocity.length();
      delta.copy(velocity).multiplyScalar(drag);
      if (friction) {
        velocity.y = 0;
        if (velocity.lengthSq()) delta.addScaledVector(velocity.normalize(), -friction);
        else if (Math.hypot(force.x, force.z) > friction) {
          velocity.set(force.x, 0, force.z).normalize();
          delta.addScaledVector(velocity, -friction);
        } else delta.sub(force);
      }
      force.add(delta);
      // Verlet, followed by half-penetration corrections on both samples.
      next
        .copy(p)
        .multiplyScalar(2)
        .sub(prev)
        .addScaledVector(force, (dt * dt) / mass);
      v.subVectors(next, prev).multiplyScalar(0.5 / dt);
      prev.copy(p);
      p.copy(next);
      if (p.y < radius) {
        p.y = (p.y + radius) * 0.5;
        prev.y = (prev.y + radius) * 0.5;
      }
      if (p.distanceToSquared(head) < (spec.bite.radius + radius) ** 2) {
        resolve(p);
        resolve(prev);
      }
    }
  }
  function advance(angle) {
    const end = nodes[7].p;
    end.set(-spec.bite.radius, 0, 0).applyAxisAngle(up, angle).add(head);
    for (let j = 0; j < steps; j++) step();
    return end.distanceTo(stake) > spec.lunge.maxChain;
  }
  // Give the folded links time to settle once, even in a still preview.
  for (let i = 0; i < 60; i++) advance(yaw);
  return (angle) => {
    const taut = advance(angle);
    const links = new Float32Array(24);
    for (let j = 0; j < 8; j++) nodes[j].p.toArray(links, 3 * j);
    return { links, taut };
  };
}

export function chompMotion(spec) {
  const { pos, bite, lunge, stake } = spec;
  const rest = MathUtils.degToRad(spec.yaw);
  const head = new Vector3(pos[0], bite.centerY, pos[2]);
  const solve = chainSolver(spec, head, rest);
  const home = { position: head.clone(), yaw: rest, links: solve(rest).links };
  function track(events, points) {
    // PyRio records state changes using the pre-collision ball. The sampled
    // path supplies the intervening gaze, even on plays without an attack.
    const asleep = events.some((e) => e.result === 'sleep');
    const wake = events.find((e) => e.result === 'wake');
    // A sleeping Chomp keeps its rest yaw and chain. The slow jaw and
    // three sleep marks are evaluated separately, even at frame zero.
    const sleeper = asleep ? { ...home, asleep: true, cycle: 0 } : null;
    if (sleeper && !wake) return { start: 0, frames: [sleeper] };
    const changes = new Map();
    for (const e of events) {
      if (['wake', 'stalk', 'disengage', 'lunge'].includes(e.result)) changes.set(e.frame, e);
    }
    const attack = events.find((e) => e.result === 'lunge');
    // A body ricochet alone doesn't trigger chomp_attack's return. Old
    // event streams may have only a surface contact and no bite sample.
    const hit = attack && (events.find((e) => e.frame >= attack.frame && e.result === 'bite') ??
      (!events.some((e) => e.result === 'stalk') &&
        events.find((e) => e.frame >= attack.frame && e.surface === 'chain chomp')));
    const last = Math.max((points?.length ?? 0) - 1, ...changes.keys());
    if (!changes.size && last < 1) return null;
    const start = asleep ? 0 : Math.min(points?.length ? 1 : Infinity, ...changes.keys());
    const body = home.position.clone();
    const chain = chainSolver(spec, body, rest);
    chain(rest);
    const frames = sleeper ? Array(wake.frame).fill(sleeper) : [];
    let yaw = rest,
      vx = 0,
      vz = 0,
      y = 0,
      vy = 0,
      state = 'awake',
      cycle = 0,
      landed = null;
    const f32 = Math.fround;
    let settled = 0, turned;
    // Finish any hop still in progress at the final sample. Bound the tail
    // even for malformed replays. All poses are indexed by simulation tick.
    for (let f = start + frames.length; f <= last || (settled < 75 && f <= last + 360); f++) {
      const change = changes.get(f);
      const ball = change?.pos ?? points?.[f];
      const aim = ball ? Math.atan2(ball[2] - body.z, ball[0] - body.x) : -yaw;
      // chompState1_awake turns before testing range. The cone follows
      // the current yaw, so a rolling ball can lead the gaze past 60°.
      if (state === 'awake' && change?.result !== 'wake' && ball && ball[1] <= 10 && f32(Math.cos(aim + yaw)) >= 0.5) {
        yaw = -aim;
      }
      if (state !== 'awake') {
        body.x += vx;
        body.z += vz;
        y = f32(y + f32(vy));
        vy = f32(f32(vy) - f32(lunge.gravity));
        if (y < 0) {
          y = 0;
          landed = { frame: f, x: body.x, z: body.z };
          if (state === 'wake') {
            state = 'awake';
            cycle = f;
          } else if (state === 'stalk') {
            // chompState3 re-aims only at touchdown. At the end of a
            // truncated path, land instead of starting another hop.
            yaw = -aim;
            vy = 0.4;
            if ((!ball && f >= last) || change?.result === 'disengage') {
              state = 'awake';
              cycle = f;
            }
          } else if (state === 'attack') vy = lunge.hopVy;
          else if (
            Math.hypot(body.x - stake[0], body.z - stake[2]) <= 5 ||
            (body.x - pos[0]) * vx + (body.z - pos[2]) * vz >= 0
          ) {
            state = 'awake';
            yaw = rest;
          } else vy = 0.2;
        }
      }
      if (change?.result === 'wake') {
        state = 'wake';
        vy = 0.5;
        cycle = f;
      } else if (change?.result === 'stalk') {
        state = 'stalk';
        yaw = -aim;
        vy = 0.4;
        cycle = f;
      } else if (change?.result === 'lunge') {
        // A direct launch starts with upward velocity. A stalking Chomp
        // lands first, keeps the fast jaw cycle and moves on the next tick.
        if (state !== 'stalk') cycle = f;
        vy = state === 'stalk' ? 0 : lunge.hopVy;
        state = 'attack';
        yaw = -aim;
        vx = lunge.speed * Math.cos(aim);
        vz = lunge.speed * Math.sin(aim);
      }
      body.y = bite.centerY + y;
      const { links, taut } = chain(yaw);
      // chomp_attack normalizes the full velocity, including the vertical
      // component, before reversing it. The turn takes effect next tick.
      const turn = state === 'attack' && (taut || (hit && f >= hit.frame));
      frames.push({
        position: body.clone(),
        yaw,
        links,
        landed,
        cycle,
        waking: state === 'wake',
        attacking: state === 'stalk' || state === 'attack',
      });
      if (turn) {
        turned = cycle = f;
        const speed = Math.hypot(vx, vy, vz);
        vx = -vx / speed;
        vz = -vz / speed;
        yaw = Math.acos(MathUtils.clamp(vx, -1, 1)) * (vz < 0 ? 1 : -1);
        vx *= 0.15;
        vz *= 0.15;
        vy = 0.2;
        state = 'return';
      }
      settled = state === 'awake' ? settled + 1 : 0;
    }
    return { start, turned, frames };
  }
  return { home, track };
}
