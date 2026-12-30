// Architectural detail from the entry 11 reference views, in field metres.
// The collision strips close the drawbridges and cover several crown openings.
// Keep them for raycasts and dress their visible surfaces separately.
import * as T from 'three';
import { batch } from './batch.js';

export function castleProxy(tri, key) {
  if (key !== 'oob' && key !== 'back') return false;
  const inside = (test) => tri.every(([x, y, z]) => test(Math.abs(x), y, z));
  if (inside((x, y, z) => x > 52.8 && x < 58 && z > 40.8 && z < 58)) return true;
  if (inside((x, y, z) => Math.hypot(x - 19.3, z - 86) < 2.88 && y >= 11.99)) return true;
  if (key !== 'oob') return false;
  // Door tower and the two segments of the parapet running through the door.
  if (inside((x, y, z) => x > 46 && x < 65 && z > 70 && z < 89 && y > 4.99) && tri.some(([, y]) => y > 10.8))
    return true;
  if (
    inside((x, y, z) => x > 35 && x < 63 && z > 66 && z < 90 && y > 4.99 && y < 9.01) &&
    tri.some(([, y]) => y > 8.99)
  )
    return true;
  return (
    inside((x, y, z) => x > 60 && z > 19 && z < 38 && y > 22.86) ||
    inside((x, y, z) => Math.hypot(x - 13.03, z + 34.39) < 6.2 && y > 13.4) ||
    inside((x, y, z) => Math.hypot(x - 28.8, z - 105.46) < 7.3 && y > 16.95) ||
    inside((x, y, z) => Math.hypot(x - 31.93, z - 98.35) < 8.32 && y > 11.74) ||
    inside((x, y, z) => Math.hypot(x - 15.91, z - 112.16) < 4.08 && y > 7.9)
  );
}

// Identify the octagonal shafts by the radii of their collision loops.
// The gate narrows halfway up. Only the upper rim flares on the cannon.
export function castleWall(tri, key) {
  if (key !== 'oob') return 'brick';
  const gate = tri[0][2] < 0;
  const cx = gate ? 13.03 : 28.8,
    cz = gate ? -34.095 : 105.465;
  if (
    tri.every(([x, , z]) => {
      const d = Math.hypot(Math.abs(x) - cx, z - cz);
      return gate ? d > 4.25 && d < 5.3 : d > 5.18 && d < 5.98;
    })
  )
    return 'towerCorners';
  if (tri.every(([x, , z]) => Math.abs(Math.abs(x) - 69.41) < 9 && Math.abs(z - 28.815) < 9)) return 'brick';
  return tri.every(([x, , z]) => Math.hypot(x, z - 35) > 65) ? 'backBrick' : 'brick';
}

const ash = '#888777',
  pale = '#aca58b',
  shadow = '#484639',
  slate = '#65695f';
const tau = Math.PI * 2;
const up = new T.Vector3(0, 1, 0);
function link(a, b, r, ink, put, ends = r, n = 8) {
  const p = new T.Vector3(...a),
    q = new T.Vector3(...b);
  const mid = p.clone().lerp(q, 0.5);
  const g = new T.CylinderGeometry(ends, r, p.distanceTo(q), n);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, q.sub(p).normalize()));
  put(g, ink, ...mid.toArray());
}
function drum(put, x, z, base, top, r1, r2, n, ink, yaw = Math.PI / n, open = false) {
  put(new T.CylinderGeometry(r2, r1, top - base, n, 1, open), ink, x, (base + top) / 2, z, yaw);
}
function merlons(trim, x, z, r, y, n, width, height, thick, ink, phase = 0) {
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n + phase;
    trim.box(x + r * Math.sin(a), y + height / 2, z + r * Math.cos(a), width, height, thick, ink, a);
  }
}

// Five boards on the 25-degree rake of Group03/52–55. The rear of each
// bridge is visible over the island, so the bands and pins go through it.
function drawbridge(s, trim, stone) {
  const { put } = trim;
  const z = 49.28,
    angle = (-s * 25 * Math.PI) / 180,
    length = 17.6;
  function local(depth, h, dz) {
    return [
      s * 57.45 + depth * Math.cos(angle) - h * Math.sin(angle),
      -0.03 + depth * Math.sin(angle) + h * Math.cos(angle),
      z + dz,
    ];
  }
  function board(depth, h, dz, thick, height, width, color) {
    put(new T.BoxGeometry(thick, height, width).rotateZ(angle), color, ...local(s * depth, h, dz));
  }
  // Cover the strip between the field edge and the foot of the bridge.
  trim.box(s * 56.13, -0.38, z, 3.63, 0.72, 12.88, '#747379');
  board(0.41, length / 2, 0, 0.64, length, 13.76, '#40362b');
  for (let i = 0; i < 5; i++) {
    const h = length / 5;
    board(0.4, (i + 0.5) * h, 0, 0.8, h - 0.118, 13.65, ['#615746', '#655b4a', '#625849'][i % 3]);
  }
  for (const sign of [-1, 1]) {
    const dz = sign * 6;
    board(0.4, length / 2, dz, 1.03, length, 1.68, '#80775e');
    for (let i = 0; i < 6; i++)
      for (const face of [-1, 1]) {
        put(
          new T.SphereGeometry(0.305, 7, 4).scale(0.78, 1, 1),
          pale,
          ...local(s * (0.4 + face * 0.53), 1.46 + i * 2.93, dz),
        );
      }
    const start = new T.Vector3(s * 57.01, 15.33, z + dz),
      end = new T.Vector3(...local(-s * 0.14, 16.13, dz));
    const direction = end.clone().sub(start);
    const rotation = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(1, 0, 0),
      direction.clone().normalize(),
    );
    for (let i = 0; i < 9; i++) {
      const ring = new T.TorusGeometry(0.42, 0.077, 4, 8).scale(1.46, 1, 1);
      ring.rotateX(i % 2 ? 1.16 : -0.38).applyQuaternion(rotation);
      put(
        ring,
        '#504b39',
        ...start
          .clone()
          .lerp(end, i / 8)
          .toArray(),
      );
    }
  }
  // Group03/87–95. Keep the paint on the stone itself, including
  // the diagonal face, tapered shoulder and horizontal top.
  const post = stone.layer('bridgePost');
  for (const cz of [43.35, 55.39]) {
    const x = s * 55.39;
    drum(post.put, x, cz, 16.36, 16.51, 2.106, 2.106, 8, '#73765a', Math.PI / 8, true);
    for (const [lo, hi, r1, r2] of [
      [-0.22, 15.59, 2.08, 2.08],
      [15.59, 16.64, 2.08, 2.08],
      [16.64, 17.56, 2.08, 2.73],
      [17.56, 19.13, 2.73, 2.73],
    ])
      drum(post.put, x, cz, lo, hi, r1, r2, 8, '#787867', Math.PI / 8, true);
    const lid = new T.CircleGeometry(2.73, 8, Math.PI / 8).rotateX(-Math.PI / 2);
    post.put(lid, '#6b694d', x, 19.13, cz);
  }
}

// Arched passage in the return beside each open lava channel. The four
// risers meet the upper landing at 4.32 m, above the 2.4 m gallery.
function sidePassage(s, trim) {
  const yaw = -s * Math.atan2(15.34, 11.55),
    sn = Math.sin(yaw),
    cs = Math.cos(yaw);
  const at = (u, y, d) => [s * 51.99 + cs * u + sn * d, y, 6.71 - sn * u + cs * d];

  const path = (r) => [
    [-r, 4.29],
    [-r, 8.43],
    [-0.89 * r, 8.43 + 0.43 * r],
    [-0.59 * r, 8.43 + 0.8 * r],
    [0, 8.43 + 1.1 * r],
    [0.59 * r, 8.43 + 0.8 * r],
    [0.89 * r, 8.43 + 0.43 * r],
    [r, 8.43],
    [r, 4.29],
  ];
  for (const [r, d, c] of [
    [2.25, 0.2, '#87866b'],
    [1.99, 0.23, '#4b4838'],
    [1.78, 0.26, '#48472f'],
  ]) {
    const shape = new T.Shape(path(r).map(([x, y]) => new T.Vector2(x, y)));
    trim.put(new T.ShapeGeometry(shape), c, ...at(0, 0, d), yaw);
  }
  const border = path(2.12);
  for (let i = 1; i < border.length; i++) {
    const [x, y] = border[i],
      [a, b] = border[i - 1];
    link(at(a, b, 0.34), at(x, y, 0.34), 0.19, '#919174', trim.put, 0.19, 6);
    if (i > 7 || i === 4) continue;
    link(at(x, y, 0.27), at(x * 1.32, y + (y - 8.43) * 0.33, 0.28), 0.22, '#919072', trim.put, 0.015, 5);
  }
  // Build four treads inside the 3.2 m run of Group03/48. Only the
  // sloping kerbs occupy the margins between 3.55 and 4.56 m.
  const stair = new T.Shape();
  stair.moveTo(0, 2.38);
  for (let i = 0; i < 4; i++) {
    const y = 4.32 - 0.48 * i;
    stair.lineTo(0.8 * i, y);
    stair.lineTo(0.8 * (i + 1) - 0.07, y);
    stair.lineTo(0.8 * (i + 1), y - 0.07);
  }
  stair.lineTo(3.2, 2.38);
  const steps = extrusion(stair, 7.1).rotateY(-Math.PI / 2);
  trim.put(steps, '#726f5c', ...at(3.55, 0, 0), yaw);
  const kerb = new T.Shape([
    new T.Vector2(0, 2.38),
    new T.Vector2(0, 4.49),
    new T.Vector2(0.43, 4.49),
    new T.Vector2(3.2, 2.83),
    new T.Vector2(3.2, 2.38),
  ]);
  for (const sign of [-1, 1]) {
    const side = extrusion(kerb, 0.9, 0.052).rotateY(-Math.PI / 2);
    trim.put(side, '#817d69', ...at(4.055 * sign + 0.45, 0, 0), yaw);
  }
}

// Group03/30 uses a continuous purple metal cap, with one rivet
// midway between vertical straps. Local +Z faces the open gallery.
function galleryRail(trim, s, [x, z], [u, v], y, width, height, count) {
  const length = Math.hypot(u - x, v - z);
  const yaw = -s * Math.atan2(v - z, u - x);
  function at(t, h, depth) {
    return [s * (x + t * (u - x)) + depth * Math.sin(yaw), h, z + t * (v - z) + depth * Math.cos(yaw)];
  }
  const w = width / 2 - 0.08,
    h = height / 2 - 0.08;
  const profile = new T.Shape([
    new T.Vector2(-w, -h),
    new T.Vector2(w, -h),
    new T.Vector2(w, h),
    new T.Vector2(-w, h),
  ]);
  const bar = extrusion(profile, length - 0.16, 0.08)
    .center()
    .rotateY(Math.PI / 2);
  trim.put(bar, '#615c69', ...at(0.5, y, 0), yaw);
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const stud = new T.CylinderGeometry(0.092, 0.135, 0.088, 8).rotateX(Math.PI / 2);
    trim.put(stud, '#bcafac', ...at(t, y + 0.035, width / 2 + 0.034), yaw);
    if (i > 0 && y - height / 2 > 2.4) {
      const rise = y - height / 2 - 2.4;
      trim.box(...at(i / count, 2.4 + rise / 2, width / 2 - 0.08), 0.52, rise + 0.08, 0.18, '#5b5564', yaw);
    }
  }
}

// Group03/4 has a smooth inset bordered by a narrow cap. Only the
// lower gallery uses the checker tiles, up to the edge of the landing.
function bridgeLanding(s, trim, stone) {
  const caps = stone.layer('capstone');
  // The collision ledge begins at Z 39.09, leaving a gap below the
  // projecting course on the gallery side of the bridge.
  stone.box(62.05 * s, 5.15, 37.96, 11.74, 5.55, 2.28, '#818073');
  trim.box(62.05 * s, 7.97, 39.585, 11.74, 0.12, 5.53, '#726448');
  caps.box(56.71 * s, 7.77, 39.585, 1.08, 0.61, 5.56, '#898264');
  for (const z of [37.37, 41.8])
    for (let i = 0; i < 5; i++) caps.box((58.31 + i * 2.136) * s, 7.77, z, 2.14, 0.61, 1.11, '#898264');
  // Low rail along the gallery, behind the checker tiles.
  galleryRail(trim, s, [60.94, 23.73], [60.94, 36.82], 3.94, 0.97, 0.82, 4);
  trim.box(61.02 * s, 3.01, 30.35, 0.9, 1.26, 13.55, '#827a5c');
}

// The front of the tower is flat with chamfered corners. Local Z runs
// through the doorway away from the field. The walking surface is at y=5.
function alcove(s, trim, stone) {
  const yaw = (s * Math.PI * 46) / 180,
    sn = Math.sin(yaw),
    cs = Math.cos(yaw);
  const at = (u, y, d) => [s * 51.77 + cs * u + sn * d, y, 75.73 - sn * u + cs * d];
  const slab = (set, u, y, d, w, h, t, c) => set.box(...at(u, y, d), w, h, t, c, yaw);
  function face(points, d, color, set = trim) {
    const shape = new T.Shape(points.map((p) => new T.Vector2(...p)));
    set.put(new T.ShapeGeometry(shape), color, ...at(0, 0, d), yaw);
  }
  function opening(w, h, spring) {
    return [
      [-w, 0],
      [-w, spring],
      [-0.92 * w, spring + 0.33 * (h - spring)],
      [-0.66 * w, spring + 0.65 * (h - spring)],
      [-0.3 * w, h - 0.18],
      [0, h],
      [0.3 * w, h - 0.18],
      [0.66 * w, spring + 0.65 * (h - spring)],
      [0.92 * w, spring + 0.33 * (h - spring)],
      [w, spring],
      [w, 0],
    ];
  }
  const shift = (path, x, y) => path.map(([u, v]) => [x + u, y + v]);
  const door = shift(opening(1.59, 4.53, 2.91), 0, 5);
  const frame = shift(opening(1.96, 4.96, 2.94), 0, 5);
  const relief = '#858564';
  // Recess the threshold and carry the stone reveal around the arch.
  face([[-6.58, 5], ...door, [6.58, 5], [6.58, 10.93], [-6.58, 10.93]], 0, '#747c63', stone);
  face(door, 1.28, '#37372c');
  face([...frame, ...door.slice().reverse()], -0.045, relief);
  for (let i = 1; i < door.length; i++) {
    const [a, b] = door[i - 1],
      [c, d] = door[i];
    const angle = Math.atan2(d - b, c - a);
    trim.put(
      new T.BoxGeometry(Math.hypot(d - b, c - a) + 0.015, 0.055, 1.35).rotateZ(angle),
      '#574e3c',
      ...at((a + c) / 2, (b + d) / 2, 0.61),
      yaw,
    );
    if (i === 1 || i === door.length - 1) continue;
    const [p, q] = frame[i - 1],
      [r, t] = frame[i];
    link(at(p, q, -0.1), at(r, t, -0.1), 0.103, pale, trim.put, 0.103, 5);
  }
  for (const sign of [-1, 1]) {
    slab(trim, sign * 1.94, 6.47, -0.092, 0.175, 2.95, 0.18, pale);
    for (const [x, y, dx, dy] of [
      [1.89, 7.65, 0.57, 0.14],
      [1.75, 8.54, 0.57, 0.35],
      [1.24, 9.34, 0.47, 0.49],
    ])
      link(at(sign * x, y, -0.07), at(sign * (x + dx), y + dy, -0.16), 0.24, relief, trim.put, 0.014, 5);
  }
  // Two returns and a closed back, including the side hidden by the game camera.
  function wall(a, b, lo, hi, thick, c, set = stone) {
    const [x1, , z1] = at(a[0], 0, a[1]),
      [x2, , z2] = at(b[0], 0, b[1]);
    set.box(
      (x1 + x2) / 2,
      (hi + lo) / 2,
      (z1 + z2) / 2,
      Math.hypot(x2 - x1, z2 - z1) + 0.035,
      hi - lo,
      thick,
      c,
      -Math.atan2(z2 - z1, x2 - x1),
    );
  }
  for (const side of [-1, 1]) {
    wall([6.54 * side, 0.21], [7.99 * side, 1.68], 2, 10.94, 0.42, '#747c63');
    wall([7.96 * side, 1.57], [7.96 * side, 9.32], 2, 10.94, 0.44, '#747c63');
  }
  slab(stone, 0, 6.46, 9.36, 16.25, 8.92, 0.55, slate);
  slab(stone, 0, 3.48, 0.27, 13.25, 3, 0.55, slate);
  slab(stone, 0, 5, 1.1, 3.22, 0.06, 2.1, '#544938');
  // Group03/62–65. The lower wall splays out over the doorway. Follow
  // its clipped corners all the way to the battlements and recessed roof.
  const foot = [
    [-6.55, 0.04],
    [6.55, 0.04],
    [8.15, 1.65],
    [8.15, 9.65],
    [-8.15, 9.65],
    [-8.15, 1.65],
  ];
  const lip = [
    [-6.55, -0.75],
    [6.55, -0.75],
    [8.96, 1.65],
    [8.96, 9.65],
    [-8.96, 9.65],
    [-8.96, 1.65],
  ];
  const inner = [
    [-6.15, 0.21],
    [6.15, 0.21],
    [8, 2.05],
    [8, 8.69],
    [-8, 8.69],
    [-8, 2.05],
  ];
  const caps = stone.layer('capstone');
  function panel(a, b, c, d, ink, set = stone) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, d].flat(), 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    set.put(g, ink, 0, 0, 0);
  }
  function ledge(p, q, h, top, color) {
    const corner = (loop, i, y) => at(loop[i][0], y, loop[i][1]);
    for (let i = 0; i < p.length; i++) {
      const j = (i + 1) % p.length;
      panel(corner(p, i, h), corner(p, j, h), corner(q, j, top), corner(q, i, top), color);
    }
  }
  ledge(foot, lip, 10.89, 12.5, '#6a6b54');
  ledge(lip, lip, 12.5, 15.68, '#7d8165');
  ledge(lip, inner, 15.68, 15.68, '#838164');
  ledge(inner, inner, 15.68, 14.49, '#69694e');
  const roof = new T.ShapeGeometry(new T.Shape(inner.map(([x, z]) => new T.Vector2(x, z))));
  stone.put(roof.rotateX(Math.PI / 2), '#746d54', ...at(0, 14.49, 0), yaw);
  // The centre merlon is flanked by two continuous L-shaped corner stones.
  for (const d of [-0.27, 9.17]) {
    slab(caps, 0, 16.48, d, 3.04, 1.6, 0.96, '#787b5e');
    for (const sign of [-1, 1]) slab(caps, sign * 5.48, 16.48, d, 1.84, 1.6, 0.96, '#797c60');
  }
  for (const sign of [-1, 1]) {
    wall([sign * 6.35, -0.27], [sign * 8.48, 1.86], 15.68, 17.28, 0.96, '#787b5e', caps);
    for (const d of [2.72, 8.55]) slab(caps, sign * 8.48, 16.48, d, 0.96, 1.6, 2.02, '#787b5e');
  }
  // Blind arches and corbels wrap the front and both returns.
  for (const [index, count] of [
    [0, 5],
    [1, 1],
    [2, 3],
    [4, 3],
    [5, 1],
  ]) {
    const a = lip[index],
      b = lip[(index + 1) % 6];
    const ang = -Math.atan2(b[1] - a[1], b[0] - a[0]);
    const w = Math.hypot(b[0] - a[0], b[1] - a[1]) / count;
    const here = (x, y, d) =>
      at(a[0] + x * Math.cos(ang) + d * Math.sin(ang), y, a[1] - x * Math.sin(ang) + d * Math.cos(ang));
    for (let j = 0; j < count; j++) {
      const x = w * (j + 0.5);
      const arc = (radius) =>
        Array.from({ length: 9 }, (_, k) => {
          const t = (Math.PI * k) / 8;
          return new T.Vector2(-w * radius * Math.cos(t), (1.07 * Math.sin(t) * radius) / 0.45);
        });
      const arch = (pts, d, c) =>
        trim.put(new T.ShapeGeometry(new T.Shape(pts)), c, ...here(x, 12.51, d), yaw + ang);
      arch(arc(0.43), -0.026, '#545541');
      arch(arc(0.36), -0.054, '#68674f');
      arch([...arc(0.49), ...arc(0.37).reverse()], -0.11, '#84886b');
      if (j === 0 && index === 1) continue;
      for (const [h, r, d, c] of [
        [11.13, 0.34, 0.53, '#56553f'],
        [11.5, 0.43, 0.39, '#626249'],
        [11.86, 0.52, 0.36, '#797955'],
        [12.21, 0.56, 0.33, '#77785b'],
        [12.46, 0.64, 0.2, '#939477'],
      ]) {
        const reach = (h - 10.89) * 0.49;
        trim.box(...here(x - w / 2, h, 0.77 - reach), 2 * r, d, 0.55, c, yaw + ang);
        if ((index === 0 || index === 2) && j === count - 1)
          trim.box(...here(x + w / 2, h, 0.77 - reach), 2 * r, d, 0.55, c, yaw + ang);
      }
    }
  }
  // Low rear wall between the door tower and each end of the landing.
  for (const [[x, z], [u, v], n] of [
    [[30.69, 91.86], [42.39, 85.89], 3],
    [[42.39, 85.89], [47.96, 80.69], 1],
    [[56.05, 73.1], [61.45, 65.74], 2],
  ]) {
    const a = -Math.atan2(v - z, s * (u - x)),
      len = Math.hypot(u - x, v - z);
    const rail = (set, p, y, w, h, d, c) => set.box(s * (x + (u - x) * p), y, z + (v - z) * p, w, h, d, c, a);
    rail(stone.layer('backBrick'), 0.5, 5.22, len + 0.36, 6.38, 1.47, '#61696b');
    rail(stone.layer('capstone'), 0.5, 8.65, len + 0.48, 0.88, 1.78, '#857c64');
    for (let i = 0; i < n; i++)
      rail(stone.layer('capstone'), (i + 0.5) / n, 7.89, 0.88, 1.17, 1.84, '#776c51');
  }
}

// Section 3/102. Short octagonal cannon with a recessed bore, an ivory
// shell edge and six studs set into the dark band below it.
function cannon(x, z, trim, stone) {
  const { put } = trim;
  drum(stone.put, x, z, 20.42, 23.61, 2.4, 2.4, 8, ash);
  drum(put, x, z, 23.56, 25.59, 3.21, 3.21, 12, '#393733');
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    const p = (r) => [x + r * Math.cos(a), 24.51, z + r * Math.sin(a)];
    link(p(2.97), p(3.23), 0.88, '#928972', put, 0.82, 5);
    link(p(3.19), p(4.06), 0.78, '#e8dbb6', put, 0.04, 5);
  }
  drum(put, x, z, 25.59, 26.39, 2.92, 2.79, 8, '#d4c9a7', 0);
  for (const [y, h, r, t] of [
    [26.38, 26.72, 2.8, 2.71],
    [26.72, 27.66, 2.71, 2.07],
    [27.66, 28.33, 2.07, 1.09],
    [28.33, 28.51, 1.09, 0.48],
  ])
    drum(put, x, z, y, h, r, t, 8, '#356429', 0);
  drum(put, x, z, 28.37, 29.36, 0.59, 0.01, 6, '#ebe3c2');
  const p = (d) => [x, 26.86 + (d - 2.2) * Math.tan(Math.PI / 6), z - d];
  link(p(1.24), p(2.54), 1.17, '#24251d', put, 0.99);
  link(p(2.46), p(3.9), 0.82, '#49443a', put);
  link(p(3.8), p(4.2), 0.91, '#61594b', put);
  const bore = new T.RingGeometry(0.63, 0.91, 8).rotateX(Math.PI / 6);
  put(bore, '#756c58', ...p(4.22));
  link(p(4.21), p(4.24), 0.65, '#111210', put);
}

// Tag architectural finishes before merging. This keeps all the stonework
// in one draw and leaves the original UVs available for the capitals.
function masonry(surfaces) {
  const pieces = batch(true);
  function layer(name) {
    const id = surfaces.id(name);
    function put(g, color, x, y, z, yaw) {
      if (name === 'capstone' && g.type === 'CylinderGeometry') {
        // One cut block per facet, independent of the drum radius.
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * g.parameters.radialSegments);
      }
      const values = new Float32Array(g.attributes.position.count).fill(id);
      g.setAttribute('finish', new T.BufferAttribute(values, 1));
      pieces.put(g, color, x, y, z, yaw);
    }
    function box(x, y, z, w, h, d, color, yaw) {
      put(new T.BoxGeometry(w, h, d), color, x, y, z, yaw);
    }
    return { put, box, layer };
  }
  return { ...layer('brick'), finish: pieces.finish };
}

function finishStone(stone, group, surfaces, shadows) {
  const mat = new T.MeshStandardMaterial({ roughness: 0.92, side: T.DoubleSide, vertexColors: true });
  const mesh = stone.finish('castle-towers', shadows, mat);
  const g = mesh.geometry.toNonIndexed();
  mesh.geometry.dispose();
  mesh.geometry = g;
  const { position: p, uv } = g.attributes;
  const kind = g.attributes.finish,
    crown = surfaces.id('towerCrown'),
    cap = surfaces.id('capstone'),
    post = surfaces.id('bridgePost');
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    if (kind.getX(i) === cap || kind.getX(i) === post) continue;
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    const normal = b.cross(c).normalize();
    // The crown keeps the cylinder's own UVs for exactly four stones
    // per facet and two courses between the projecting rims.
    if (kind.getX(i) === crown && Math.abs(normal.y) < 0.88) continue;
    for (let j = i; j < i + 3; j++) {
      uv.setXY(j, p.getX(j) * normal.z - p.getZ(j) * normal.x, p.getY(j));
      if (Math.abs(normal.y) > 0.88) kind.setX(j, surfaces.id('stone'));
    }
  }
  surfaces.shade(mat);
  group.add(mesh);
}

// ExtrudeGeometry is non-indexed. Supply the same layout as the
// boxes and cylinders so these details stay in the existing batches.
function extrusion(shape, depth, bevel = 0) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
  });
  geo.setIndex(Array.from({ length: geo.attributes.position.count }, (_, i) => i));
  return geo;
}

// Group03/28–33. Local +Z faces the field. The triangular crests have
// a short ridge running front to back along both edges of the roof.
function dugout(s, trim, stone) {
  const yaw = -s * 0.49,
    caps = stone.layer('capstone');
  function at(u, y, v) {
    return [
      19.9 * s + u * Math.cos(yaw) + v * Math.sin(yaw),
      y,
      -10.92 - u * Math.sin(yaw) + v * Math.cos(yaw),
    ];
  }
  function slab(layer, u, v, y, w, h, d, ink) {
    layer.box(...at(u, y, v), w, h, d, ink, yaw);
  }
  const olive = '#888865',
    earth = '#736958';
  slab(stone, 0, -3.04, -0.23, 15.35, 0.4, 9.9, earth);
  slab(stone, 0, -6.19, 2.14, 15.32, 4.48, 0.73, '#68604d');
  // A single recessed roof panel between the two rows of teeth.
  slab(trim, 0, -3.49, 4.75, 15.25, 0.86, 6.47, '#635d49');
  slab(caps, 0, -6.27, 4.79, 15.3, 0.94, 0.92, olive);
  for (const end of [-1, 1]) slab(caps, end * 7.16, -3.15, 4.79, 0.96, 0.94, 6.21, olive);
  slab(caps, 0, 0.145, 4.79, 15.3, 0.94, 0.8, olive);
  slab(trim, 0, -3.13, 0.49, 11.2, 0.98, 1.88, earth);
  slab(trim, 0, -3.11, 1.02, 11.24, 0.2, 1.98, '#918577');
  slab(trim, 0, -3.87, 1.69, 11.25, 1.62, 0.47, '#827867');
  for (const end of [-1, 1]) {
    slab(stone, end * 6.96, -2.85, 2.34, 1.18, 4.98, 7.14, olive);
    slab(caps, end * 6.96, 0.29, 4.78, 1.2, 0.99, 0.95, olive);
    slab(trim, end * 5.45, -3, 0.83, 0.62, 1.93, 2.1, earth);
    slab(trim, end * 5.45, -3, 1.83, 0.64, 0.18, 2.15, '#928573');
  }
  function wedge(u, v, y, w, h, d) {
    const profile = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)]);
    const geo = extrusion(profile, d);
    trim.put(geo, olive, ...at(u, y, v - d / 2), yaw);
  }
  for (let i = 0; i < 6; i++) {
    const u = (i - 2.5) * 2.69;
    wedge(u, 0.12, 5.255, 1.46, 1.595, 0.79);
    wedge(u, -6.28, 5.255, 1.46, 2.005, 0.84);
  }
  for (let i = -3; i <= 3; i++) wedge(i * 1.79, 0.1, 4.33, 1.76, -1.12, 0.74);
  slab(trim, 0, -2.6, -0.52, 18.92, 0.73, 10.44, '#6d655c');
}

// Group03/103–104. The metal frame springs from the two jambs at
// 5.53 m. Each of the eight outer blocks carries one radial spike.
function homeGate(trim) {
  const spring = 5.53;
  const point = (a, r) => [r * Math.cos(a), spring + r * Math.sin(a)];
  const slab = (points, ink, z, depth, bevel = 0) => {
    const shape = new T.Shape(points.map((p) => new T.Vector2(...p)));
    const geo = extrusion(shape, depth, bevel);
    trim.put(geo, ink, 0, 0, z);
  };
  const arc = (r) => Array.from({ length: 17 }, (_, i) => point((i * Math.PI) / 16, r));
  slab([[4.4, -0.19], ...arc(4.4), [-4.4, -0.19]], '#996f93', -32.32, 0.32);
  trim.box(0, 4.59, -31.98, 0.124, 9.54, 0.09, '#693e60');
  for (const y of [1.5, 4.5, 7.45]) {
    const width = 2 * Math.sqrt(3.58 ** 2 - Math.max(0, y - spring) ** 2);
    trim.box(0, y, -31.96, width, 0.182, 0.12, '#553944');
    trim.box(0, y + 0.083, -31.94, width, 0.046, 0.13, '#ab7e91');
  }
  const bronze = '#939078',
    green = '#528738';
  slab([...arc(4.34), ...arc(3.55).reverse()], bronze, -32.12, 0.22, 0.045);
  for (const s of [-1, 1]) {
    trim.box(s * 3.945, spring / 2, -32.04, 0.88, spring, 0.36, bronze);
    for (let i = 0; i < 3; i++) {
      const y = (spring * i) / 3;
      slab(
        [
          [4.51 * s, y + 0.1],
          [5.48 * s, y + 0.1],
          [5.48 * s, y + 1.73],
          [4.51 * s, y + 1.73],
        ],
        green,
        -32.21,
        0.57,
        0.104,
      );
    }
    for (const y of [1.86, 4.67])
      trim.put(new T.SphereGeometry(0.165, 6, 4), '#dfca97', s * 3.945, y, -31.85);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 8,
      b = a + Math.PI / 8,
      mid = (a + b) / 2;
    slab(
      [point(a + 0.021, 4.52), point(a + 0.021, 5.53), point(b - 0.021, 5.53), point(b - 0.021, 4.52)],
      green,
      -32.19,
      0.56,
      0.092,
    );
    const [x, y] = point(mid, 5.24),
      [u, v] = point(mid, 6.79);
    link([x, y, -32.02], [u, v, -31.96], 0.405, '#e1d5af', trim.put, 0.032);
  }
  for (let i = 0; i < 7; i++)
    trim.put(new T.SphereGeometry(0.17, 6, 4), '#dfca97', ...point(((i + 1) * Math.PI) / 8, 3.945), -31.84);
}

// The front parapet steps down to a tiled recess, then back up to
// the outer lip. Leave the landing open where it meets the towers.
function homeTerrace(s, trim, stone) {
  const caps = stone.layer('capstone');
  function terrace(points, top, ink) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(s * x, -z)));
    const geo = extrusion(shape, top + 0.19).rotateX(-Math.PI / 2);
    stone.put(geo, ink, 0, -0.19, 0);
  }
  terrace(
    [
      [7.424, -15.451],
      [13.159, -12.453],
      [13.52, -15.21],
      [7.424, -17.88],
    ],
    3.21,
    '#77756a',
  );
  terrace(
    [
      [7.424, -17.88],
      [13.52, -15.21],
      [16.46, -20.78],
      [7.424, -24.73],
    ],
    2.4,
    '#746f5f',
  );
  function rail(a, b, y, width, height, count, color) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      caps.box(
        s * (a[0] + t * dx),
        y,
        a[1] + t * dz,
        length / count + 0.012,
        height,
        width,
        color,
        -s * Math.atan2(dz, dx),
      );
    }
  }
  rail([7.45, -16.04], [13.46, -12.9], 2.87, 1.17, 0.71, 4, '#8c8669');
  galleryRail(trim, s, [7.88, -24.02], [7.88, -17.01], 2.83, 0.94, 0.91, 2);
  rail([7.74, -24.11], [16.44, -20.31], 3.1, 0.94, 1.57, 5, '#78745e');
  galleryRail(trim, s, [7.74, -24.11], [16.44, -20.31], 3.99, 0.99, 0.68, 3);
  for (const [x, z, h] of [
    [7.84, -16, 3.25],
    [7.84, -23.98, 4.34],
    [13.54, -13.02, 3.25],
  ]) {
    caps.box(s * x, h - 0.45, z, 1.24, 0.97, 1.24, '#989579');
    stone.box(s * x, h / 2 - 0.43, z, 1.03, h - 0.83, 1.03, '#908b73');
    trim.put(new T.ConeGeometry(0.86, 0.78, 4), '#a6a384', s * x, h + 0.416, z, Math.PI / 4);
  }
}

// Group04/4 maps three repeats of tex69 to each tapering corner.
// Build a single strip with a recessed green hexagon and a flush centre.
function towerCorner(trim, x, z, yaw) {
  const vertices = [],
    colors = [],
    faces = [];
  const levels = [
    [2.41, 9.45],
    [12.66, 8.69],
    [22.91, 9.29],
    [29.65, 10.4],
  ];
  function point(u, y, depth, ink) {
    const i = y < 12.66 ? 0 : y < 22.91 ? 1 : 2;
    const [lo, r] = levels[i],
      [hi, q] = levels[i + 1];
    const d = r + ((q - r) * (y - lo)) / (hi - lo);
    vertices.push((u * d) / 9.45, y, d + depth);
    colors.push(...new T.Color(ink).toArray());
    return vertices.length / 3 - 1;
  }
  // Join clockwise contours. The corner map lets two chamfer vertices
  // meet a single point on the adjacent hexagon.
  function join(outer, inner, map) {
    for (let j = 0; j < outer.length; j++) {
      const k = (j + 1) % outer.length;
      const a = inner[map ? map[j] : j],
        b = inner[map ? map[k] : k];
      faces.push(outer[k], outer[j], a);
      if (a !== b) faces.push(a, b, outer[k]);
    }
  }
  const step = (29.65 - 2.41) / 9;
  for (let i = 0; i < 9; i++) {
    const y = 2.41 + (i + 0.5) * step;
    function course(w, h, cut, depth, ink) {
      // Keep the backing square at the joints. Its extra vertices
      // align with the clipped corners on the inset stone.
      const a = w - cut,
        b = h - (cut || 0.32);
      return [
        [a, h],
        [w, b],
        [w, -b],
        [a, -h],
        [-a, -h],
        [-w, -b],
        [-w, b],
        [-a, h],
      ].map(([u, v]) => point(u, y + v, depth, ink));
    }
    // Tex69 has a pale continuous bed behind separate dark stones.
    // Leave a visible strip of that bed at each joint and on both sides.
    const bed = course(1.89, step / 2, 0, 0.06, '#828571');
    const rim = course(1.59, 1.31, 0.34, 0.06, '#828671');
    const stone = course(1.4, 1.13, 0.28, 0.19, '#646957');
    join(bed, rim);
    join(rim, stone);
    let prev = stone;
    for (const [rx, ry, depth, ink] of [
      [0.88, 0.74, 0.19, '#555c48'],
      [0.69, 0.56, 0.045, '#658c43'],
      [0.54, 0.39, 0.19, '#bc7537'],
    ]) {
      const ring = [];
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3;
        ring.push(point(rx * Math.sin(a), y + ry * Math.cos(a), depth, ink));
      }
      join(prev, ring, prev === stone ? [0, 1, 2, 3, 3, 4, 5, 0] : null);
      prev = ring;
    }
    for (let j = 1; j < 5; j++) faces.push(prev[0], prev[j + 1], prev[j]);
    if (i === 8) continue;
    // The small teeth grow out of the bed midway between the stones.
    for (const sign of [-1, 1]) {
      const h = y + step / 2;
      const a = point(sign * 1.44, h - 0.29, 0.055, '#828571');
      const b = point(sign * 1.44, h + 0.29, 0.055, '#828571');
      const tip = point(sign * 2.27, h, 0.39, '#9d9f83');
      const c = point(sign * 1.93, h, -0.12, '#74745e');
      faces.push(a, b, tip, b, c, tip, c, a, tip);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  trim.put(g, '#ffffff', x, 0, z, yaw);
}

export function castleTowers(group, trim, surfaces, shadows, glow) {
  const stone = masonry(surfaces),
    caps = stone.layer('capstone'),
    lava = batch();
  // A continuous coping over the gate and the recessed outer wall.
  // Follow the inner lip of the collision strips, with a darker bed
  // and spaced supports just below the overhang.
  function parapet(x, z, u, v, y) {
    const length = Math.hypot(u - x, v - z);
    const angle = -Math.atan2(v - z, u - x);
    const run = (p, h, w, t, d, color) =>
      caps.box(x + (u - x) * p, y + h, z + (v - z) * p, w, t, d, color, angle);
    run(0.5, -0.84, length + 0.09, 0.35, 0.75, '#565747');
    run(0.5, -0.33, length + 0.18, 0.81, 1.02, '#797961');
    const count = Math.round(length / 4.4);
    for (let i = 0; i < count; i++) {
      const p = (i + 0.5) / count;
      run(p, -1.05, 0.94, 0.95, 1.29, '#6b6a54');
      run(p, -1.63, 0.73, 0.38, 0.95, '#5e604e');
    }
  }
  homeGate(trim);
  parapet(-9.6, -32.31, 9.6, -32.31, 15);
  parapet(-13.52, 112.16, 13.52, 112.16, 16.97);
  for (const s of [-1, 1]) {
    const wall = [
      [14.4, -34.95],
      [24, -30.76],
      [29.8, -28.22],
      [47.35, -15.11],
      [52.44, -9.2],
      [61.63, 1.49],
      [73.16, 20.05],
    ];
    for (let i = 1; i < wall.length; i++) {
      const [x, z] = wall[i - 1],
        [u, v] = wall[i];
      parapet(s * x, z, s * u, v, 12.86);
    }
    parapet(s * 18.45, 110.7, s * 24, 107.5, 16.97);
    // Fill the hidden collision strip below the coping by the bench.
    const dx = s * (34.69 - 25.68),
      dz = 0.06 + 5.77;
    stone.box(
      25.94 * s + dx / 2,
      1.39,
      -6.16 + dz / 2,
      Math.hypot(dx, dz) + 0.81,
      3.22,
      0.94,
      '#898577',
      -Math.atan2(dz, dx),
    );
    // Close the angled joint with a bonded corner immediately below the cap.
    stone.box(34.97 * s, 1.42, -0.14, 1.55, 2.91, 1.06, '#898577', -s * 0.69);
    homeTerrace(s, trim, stone);
    dugout(s, trim, stone);
    drawbridge(s, trim, stone);
    sidePassage(s, trim);
    bridgeLanding(s, trim, stone);
    alcove(s, trim, stone.layer('archBrick'));
    const { put, box } = trim;
    // Open lava cups. The small field posts have a cut stone lip, the
    // higher pair of pots in the perimeter wall has four raised stones.
    const cup = (x, z, y, r, raised) => {
      const base = raised ? y - 1.75 : y - 1.52;
      const inner = raised ? 3.03 : 1.53;
      const ink = raised ? slate : '#858979';
      if (!raised) {
        drum(caps.put, x, z, 11.27, 12.02, 2.055, 2.055, 8, '#838572');
        drum(put, x, z, 11.97, 12.11, 2.12, 2.12, 8, '#a19f88');
      }
      drum(caps.put, x, z, base - 0.92, base, raised ? 3.19 : 2, r, 8, ink);
      if (raised) drum(stone.put, x, z, base, y, r, r, 8, ash, Math.PI / 8, true);
      else drum(caps.put, x, z, base, y, r, r, 8, ink, Math.PI / 8, true);
      drum(put, x, z, base - 0.12, base + 0.05, r + 0.036, r + 0.036, 8, slate, Math.PI / 8, true);
      drum(put, x, z, y - 0.38, y, inner, inner, 8, shadow, Math.PI / 8, true);
      // Eight individual stones wrap from the vertical face over
      // the top of the column to the opening.
      const lip = new T.RingGeometry(inner, r, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2);
      for (let i = 0; i < 9; i++) {
        lip.attributes.uv.setXY(i, i, 0);
        lip.attributes.uv.setXY(i + 9, i, 1);
      }
      caps.put(lip, raised ? ash : '#969384', x, y, z);
      lava.put(
        new T.CircleGeometry(inner + 0.01, 8, Math.PI / 8).rotateX(-Math.PI / 2),
        '#ff7721',
        x,
        y - 0.2,
        z,
      );
      if (raised) merlons(caps, x, z, 3.22, y, 4, 2.28, 0.61, 0.8, slate);
    };
    cup(19.3 * s, 85.99, 14.5, 2.62, false);
    for (const [cx, cz, base, top] of [
      [15.91, 112.16, 7.92, 18.71],
      [36.5, -22.77, 7.07, 17.85],
    ]) {
      drum(stone.put, s * cx, cz, base, base + 1.8, 1.58, 3.22, 8, slate);
      drum(stone.put, s * cx, cz, base + 1.8, top - 2.65, 3.22, 3.22, 8, ash);
      cup(cx * s, cz, top, 3.91, true);
    }
    // The gate and the cannon towers have flared, two-course capitals.
    for (const [cx, cz, y, r] of [
      [28.8, 105.46, 20.59, 6.75],
      [13.03, -34.39, 16.5, 5.62],
    ]) {
      const x = cx * s,
        h = 0.54 * r;
      drum(trim.put, x, cz, y - h - 0.08, y - h + 0.45, r * 0.82, r * 0.94, 8, shadow);
      const height = h - 0.65;
      stone
        .layer('towerCrown')
        .put(
          new T.CylinderGeometry(r, r * 0.94, height, 8),
          '#898672',
          x,
          y - 0.21 - height / 2,
          cz,
          Math.PI / 8,
        );
      drum(put, x, cz, y - 0.23, y, r + 0.06, r + 0.06, 8, slate);
      drum(stone.put, x, cz, y, y + 0.035, r - 0.48, r - 0.48, 8, '#766e51');
      merlons(caps, x, cz, r * 0.886, y, 16, r * 0.22, 0.24 * r, 0.17 * r, '#666967', Math.PI / 16);
    }
    cannon(s * 28.8, 105.46, trim, stone);
    for (const [cx, cz, y] of [
      [31.93, 98.35, 13.35],
      [62.62, 16.98, 7.71],
      [46.32, -6.92, 10.11],
    ]) {
      const x = s * cx;
      if (cz > 90) {
        drum(stone.put, x, cz, y - 1.64, y, 8.1, 8.1, 15, '#838466', 0.12, true);
        put(
          new T.RingGeometry(6.81, 8.1, 15, 1, Math.PI / 2 - 0.12).rotateX(-Math.PI / 2),
          '#737355',
          x,
          y,
          cz,
        );
        drum(stone.put, x, cz, y - 1.59, y - 1.56, 7.82, 7.82, 15, '#847f63');
        merlons(caps, x, cz, 7.4, y, 8, 3.16, 1.6, 1.26, '#777b5e');
      } else {
        // The two dugout returns have only partial rims. A full ring
        // would leave stones hanging in the air behind the parapet.
        for (const degrees of cz > 0 ? [252, 300, 348] : [239, 287, 335]) {
          const a = (s * degrees * Math.PI) / 180;
          caps.box(x + 7.32 * Math.sin(a), y + 0.8, cz + 7.32 * Math.cos(a), 3.04, 1.6, 1.22, '#777b5e', a);
        }
      }
    }
    // Follow the chamfers of the high parapet behind each dugout.
    const rim = [
      [46.1, -3.88],
      [45.63, -0.52],
      [57.18, 14.82],
      [60.54, 15.29],
      [66.93, 10.48],
      [52.49, -8.69],
    ];
    for (let i = 0; i < rim.length; i++) {
      const [x, z] = rim[i],
        [u, v] = rim[(i + 1) % rim.length];
      const angle = -Math.atan2(v - z, s * (u - x)),
        len = Math.hypot(u - x, v - z);
      const count = Math.max(1, Math.round(len / 3.8));
      box((s * (x + u)) / 2, 18.33, (z + v) / 2, len + 0.32, 0.38, 0.94, '#77775f', angle);
      for (let j = 0; j < count; j++) {
        const p = (j + 0.5) / count;
        caps.box(
          s * (x + (u - x) * p),
          19.23,
          z + (v - z) * p,
          (0.58 * len) / count,
          1.45,
          1.05,
          '#74745a',
          angle,
        );
      }
    }
    // The side turrets are square with chamfered corners.
    const x = s * 69.41,
      z = 28.815;
    const square = (r, d) => [
      [r, d],
      [d, r],
      [-d, r],
      [-r, d],
      [-r, -d],
      [-d, -r],
      [d, -r],
      [r, -d],
    ];
    const low = square(7.86, 5.24),
      high = square(8.53, 5.69);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8,
        g = new T.BufferGeometry();
      g.setAttribute(
        'position',
        new T.Float32BufferAttribute(
          [i, j].flatMap((k) => [low[k][0], 22.87, low[k][1], high[k][0], 28, high[k][1]]),
          3,
        ),
      );
      g.setIndex([0, 1, 2, 1, 3, 2]);
      g.computeVertexNormals();
      stone.put(g, '#858968', x, 0, z);
    }
    stone.put(
      new T.ShapeGeometry(new T.Shape(high.map(([u, v]) => new T.Vector2(u, v)))).rotateX(-Math.PI / 2),
      '#797555',
      x,
      28,
      z,
    );
    for (let k = 0; k < 4; k++) {
      const a = (tau * k) / 4;
      caps.box(x + 7.85 * Math.sin(a), 28.79, z + 7.85 * Math.cos(a), 3.8, 1.6, 1.42, '#777761', a);
      const b = a + Math.PI / 4;
      caps.box(x + 9.2 * Math.sin(b), 28.79, z + 9.2 * Math.cos(b), 4.08, 1.6, 1.83, '#767359', b);
      towerCorner(trim, x, z, b);
    }
  }
  finishStone(stone, group, surfaces, shadows);
  const material = new T.MeshBasicMaterial({ toneMapped: false, side: T.DoubleSide, vertexColors: true });
  surfaces.shade(material, 'lava');
  const pools = lava.finish('castle-lava-cups', false, material);
  glow.push(pools);
  group.add(pools);
}
