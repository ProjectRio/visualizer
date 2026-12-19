// Peach Garden, in field metres. The front door stays at the end of the
// central path as the actual palace becomes the landmark on the map.
import * as T from 'three';
import { gardenGallery } from './gallery.js';
import { batch } from './batch.js';

const gate = 87.6;
const stone = '#f2ede1',
  trim = '#fff6df',
  gold = '#ffc13e',
  red = '#cc3652';

export function positionPalace(palace, distance) {
  const k = T.MathUtils.smoothstep(distance, 185, 785);
  palace.scale.set(1 + 0.65 * k, 1 + 1.55 * k, 1 + 0.86 * k);
}

// Split off only the building. The tops of the adjoining garden walls
// share vertices with the castle, but stay at field scale.
export function onCastle(tri) {
  return tri.every(([x, , z]) => z >= gate - 0.1 && Math.abs(x) < 40);
}

export function gardenFinish(tri, castle, key, color, normal) {
  const [x, y, z] = [0, 1, 2].map((i) => (tri[0][i] + tri[1][i] + tri[2][i]) / 3);
  const slope = Math.abs(normal.y);
  if (castle) {
    if (color.r > 1.9 * color.g && y >= 18) return ['#e44750', 'shingles'];
    if (Math.abs(x) < 7.1 && z < 88 && y > 16) return [stone, 'plain'];
    return [y < 1 ? '#b2a799' : '#e1e3ea', 'brick'];
  }
  if ((key === 'wall' || key === 'back') && slope < 0.5) return ['#c38567', 'gardenWall'];
  if (z < -26 && Math.abs(x) < 8 && slope > 0.2 && y < 10) return [red, 'plain'];
  if (y > 7 && z > 25 && slope < 0.5) return ['#c6c4ad', 'brick'];
  if (color.r > 1.9 * color.g && !(slope > 0.9 && z > 50 && y >= 6.99)) return [red, 'plain'];
  return [slope > 0.9 ? '#eedcbe' : stone, slope > 0.9 ? 'stone' : 'brick'];
}

function palaceDetails() {
  const { put, box, finish } = batch();
  const glass = '#344064';
  const panel = (x, y, z, w, h, c) => box(x, y, z, w, h, 0.16, c);
  function arch(x, y, z, r, color, width) {
    put(new T.RingGeometry(r - width, r, 16, 1, 0, Math.PI), color, x, y, z);
  }
  function windowAt(x, y, z, w) {
    const r = w / 2;
    panel(x, y - 0.16 * w, z, w, 0.84 * w, '#ac9475');
    arch(x, y + 0.26 * w, z - 0.09, r, '#ac9475', r);
    panel(x, y - 0.16 * w, z - 0.11, 0.82 * w, 0.76 * w, glass);
    arch(x, y + 0.22 * w, z - 0.2, 0.41 * w, glass, 0.41 * w);
    panel(x, y - 0.15 * w, z - 0.23, 0.055 * w, 0.79 * w, trim);
    panel(x, y + 0.24 * w, z - 0.24, 0.86 * w, 0.06 * w, trim);
    panel(x, y - 0.59 * w, z - 0.14, w * 1.16, 0.1 * w, trim);
  }
  for (const s of [-1, 1]) {
    for (const x of [18.69, 25.41]) for (const y of [6.25, 12.07]) windowAt(s * x, y, 89.87, 3);
    windowAt(21 * s, 20.55, 90.6, 2.78);
    box(22.2 * s, 17.9, 89.97, 21.4, 0.57, 0.76, trim);
    box(22.2 * s, 16.99, 89.95, 21.4, 0.32, 0.59, '#a49e9f');
    box(22.2 * s, 2.6, 89.96, 21.4, 0.49, 0.66, stone);
    for (let i = 0; i < 13; i++) box(s * (14.5 + 1.47 * i), 17.42, 89.68, 0.45, 0.44, 0.4, trim);
    box(s * 6.06, 10.25, 87.47, 1.86, 20.5, 0.56, stone);
    box(s * 3.52, 9.51, 87.1, 0.45, 4.54, 0.42, '#663325', 0, s * 0.785);
    arch(2.53 * s, 11.45, 87.1, 2.8, gold, 0.55);
  }
  windowAt(0, 29.23, 93.8, 3.1);
  windowAt(0, 38.58, 97.25, 2.42);
  arch(0, 13.42, 87.09, 3.03, gold, 0.55);

  // Tall double door with a clipped top and two rows of iron straps.
  panel(0, 10.72, 87.3, 4.26, 0.56, '#6f402b');
  for (let i = -5; i < 5; i++) {
    const h = 11 - Math.max(0, Math.abs(i + 0.5) - 2);
    box(i + 0.5, (h - 0.38) / 2, 87.52, 0.99, h - 0.38, 0.26, i % 2 ? '#a05a32' : '#b67140');
  }
  for (const s of [-1, 1]) {
    panel(0.14 * s, 5.46, 87.25, 0.22, 10.93, '#653d33');
    for (const y of [3, 6.03]) {
      panel(3.6 * s, y, 87.25, 2.8, 1.03, '#414059');
      for (const x of [2.6, 3.6, 4.6]) panel(s * x, y, 87.11, 0.24, 0.24, gold);
    }
  }
  // A rose window with a golden crown, inset under the front gable.
  for (const [z, r, c] of [
    [87.28, 2.85, gold],
    [87.23, 2.57, '#475b91'],
    [87.18, 2.21, '#e95e92'],
  ])
    put(new T.CircleGeometry(r, 24).scale(1, 1.26, 1), c, 0, 21.89, z);
  for (const s of [-1, 1]) {
    box(s * 2.67, 25.97, 87.3, 0.48, 8.8, 0.52, trim, 0, s * 0.62);
    box(s * 1.15, 22, 87.1, 0.58, 2.36, 0.15, gold, 0, -s * 0.42);
  }
  panel(0, 22.14, 87.06, 0.67, 2.86, gold);
  panel(0, 20.87, 87.01, 2.35, 0.55, gold);
  panel(0, 22.07, 86.93, 0.45, 0.51, '#62e3ff');
  // The collision shell omits the rear elevation, which is visible on approach.
  // Continue the two tiled roof slopes behind the ridge.
  put(new T.BoxGeometry(61, 0.52, 9.46).rotateX(0.835), '#d83b4c', 0, 21.45, 107.12);
  box(0, 8.67, 109.12, 61.2, 18.68, 0.64, stone);
  box(0, 17.83, 109.22, 61.5, 0.52, 1.1, trim);
  box(0, 1.15, 109.21, 61.42, 1.27, 1, '#b8b4ae');
  for (const s of [-1, 1]) {
    box(34.97 * s, 8.63, 109.51, 8.78, 18.67, 6.06, stone);
    // Only the rear half of each turret is missing. Share the front
    // half's octagonal eave and apex so the two sides meet at one point.
    put(
      new T.CylinderGeometry(4.8, 4.8, 24.2, 4, 1, false, -Math.PI / 2, Math.PI),
      stone,
      35 * s,
      11.4,
      112.58,
    );
    put(
      new T.CylinderGeometry(0, 4.8, 5.5, 4, 1, false, -Math.PI / 2, Math.PI),
      '#d83b4c',
      35 * s,
      26.25,
      112.58,
    );
    panel(35 * s, 12, 117.41, 2.12, 3.7, glass);
    box(34.97 * s, 18.22, 109.51, 8.98, 0.63, 6.21, trim);
    for (let i = 1; i <= 4; i++) {
      panel(s * (i * 7 - 2), 10, 109.56, 2.7, 4, glass);
      arch(s * (i * 7 - 2), 12, 109.68, 1.35, glass, 1.35);
    }
  }
  return finish('palace-trim', false);
}

// The pennant follows the crease of the corner. The hanging cloth lies
// along the brick wall, with its point below the last gold stitch.
function foulMarker(sign, put, box) {
  const x = sign * 59.24,
    z = 59.42;
  put(new T.CylinderGeometry(0.154, 0.19, 10.05, 8), '#f6f1e5', x, 11.96, z);
  put(new T.SphereGeometry(0.355, 8, 6), '#e8e4d9', x, 17.2, z);
  put(new T.CylinderGeometry(0.235, 0.235, 0.24, 8), gold, x, 16.82, z);
  const crimson = '#c52f48',
    braid = '#ffca52';
  // One folded ribbon with piping along the free edges. Let the tip
  // stream a little toward home so the pennant reads from the plate.
  for (const [low, high, color] of [
    [0, 0.085, braid],
    [0.085, 0.915, crimson],
    [0.915, 1, braid],
  ]) {
    const sail = new T.BufferGeometry(),
      p = [],
      indices = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8,
        wave = 0.21 * Math.sin(2.4 * Math.PI * t);
      for (const v of [low, high]) {
        const h = 15.08 + 0.34 * t + v * 1.79 * (1 - t);
        p.push(x + sign * (0.16 + 2.16 * t), h + wave * 0.44, z - 0.85 * t + wave);
      }
      if (i) {
        const j = i * 2;
        indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
      }
    }
    sail.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    sail.setIndex(indices);
    sail.computeVertexNormals();
    put(sail, color, 0, 0, 0);
  }
  const yaw = sign * 1.202;
  const cloth = (u, y, offset, w, h, c, tilt = 0) => {
    box(
      sign * 58.41 + Math.cos(yaw) * u - Math.sin(yaw) * offset,
      y,
      60.2 - Math.sin(yaw) * u - Math.cos(yaw) * offset,
      w,
      h,
      0.048,
      c,
      yaw,
      tilt,
    );
  };
  put(new T.CylinderGeometry(0.26, 0.4, 0.32, 8), gold, x, 7.15, z);
  cloth(0, 7.04, 0.18, 2.95, 0.1, braid);
  cloth(0, 4.64, 0.11, 2.89, 4.82, braid);
  cloth(0, 4.64, 0.17, 2.65, 4.82, crimson);
  for (const [r, offset, c] of [
    [1.45, 0.11, braid],
    [1.325, 0.17, crimson],
  ]) {
    const shape = new T.Shape();
    shape.moveTo(-r, 2.24);
    shape.lineTo(r, 2.24);
    shape.lineTo(0, 2.24 - r);
    shape.closePath();
    put(
      new T.ShapeGeometry(shape),
      c,
      sign * 58.41 - Math.sin(yaw) * offset,
      0,
      60.2 - Math.cos(yaw) * offset,
      yaw,
    );
  }
  for (const side of [-1, 1]) {
    cloth(side * 0.98, 4.64, 0.22, 0.068, 4.82, braid);
    cloth(side * 0.49, 1.77, 0.22, 0.062, 1.39, braid, (-side * Math.PI) / 4);
    for (let i = 0; i < 14; i++)
      cloth(side * 1.166, 2.42 + 0.342 * i, 0.23, 0.068, 0.52, braid, side * (i % 2 ? 0.79 : -0.79));
  }
}

// Three scalloped cushions share a single plinth at each dugout.
function bench(sign, put, box) {
  // Between the rail corners at (23.80, -8.36) and (33.03, -1.15).
  const yaw = -sign * Math.atan2(7.21, 9.23);
  function at(u, y, d) {
    return [
      sign * 28.415 + u * Math.cos(yaw) + d * Math.sin(yaw),
      y,
      -4.755 - u * Math.sin(yaw) + d * Math.cos(yaw),
    ];
  }
  const velvet = '#c74a52';
  for (const i of [-1, 0, 1]) {
    const u = i * 3.38;
    box(...at(u, 1.56, 0.25), 3.36, 1.2, 0.55, velvet, yaw);
    box(...at(u, 1, 1), 3.36, 0.4, 1.83, '#ab3847', yaw);
    put(new T.CircleGeometry(1.69, 12, 0, Math.PI).scale(1, 0.29, 1), velvet, ...at(u, 2.15, 0.53), yaw);
    put(new T.RingGeometry(1.66, 1.81, 12, 1, 0, Math.PI).scale(1, 0.29, 1), gold, ...at(u, 2.14, 0.54), yaw);
  }
  for (const u of [-5.08, -1.69, 1.69, 5.08]) {
    box(...at(u, 0.44, 1.56), 0.18, 0.88, 0.22, '#844634', yaw);
    box(...at(u, 1.66, 0.53), 0.12, 1.05, 0.16, gold, yaw);
  }
  const crown = new T.Shape();
  crown.moveTo(-1.42, 0);
  for (const [x, y] of [
    [-1.8, 1.43],
    [-0.63, 0.79],
    [0, 1.84],
    [0.63, 0.79],
    [1.8, 1.43],
    [1.42, 0],
  ])
    crown.lineTo(x, y);
  crown.closePath();
  put(new T.ShapeGeometry(crown), gold, ...at(0, 4.48, -0.23), yaw);
  put(new T.SphereGeometry(0.34, 8, 6), red, ...at(0, 5.16, -0.18), yaw);
}

// The second wall behind the brick rail has crenellations and garden trees.
// The other half of the bowl has an open gallery below the upper seats.
function gardenDetails(shadows) {
  const { put, box, finish } = batch();
  const trees = batch();
  for (const sign of [-1, 1]) {
    function follow(points, spacing, draw) {
      for (let i = 1; i < points.length; i++) {
        const [a, b] = points[i - 1],
          [c, d] = points[i];
        const len = Math.hypot(c - a, d - b),
          n = Math.ceil(len / spacing);
        const yaw = Math.atan2(b - d, sign * (c - a));
        for (let k = 0; k < n; k++) {
          const t = (k + 0.5) / n;
          draw(sign * T.MathUtils.lerp(a, c, t), T.MathUtils.lerp(b, d, t), yaw, len / n, i === 1 && k === 0);
        }
      }
    }
    follow(
      [
        [39.8, 112.58],
        [51.21, 100.91],
        [65.38, 86.29],
        [76.19, 62.03],
        [77.33, 40.02],
        [72.7, 19],
      ],
      5,
      (x, z, yaw, w) => {
        box(x, 15.45, z, w + 0.12, 0.65, 1.48, stone, yaw);
        box(x, 16.42, z, w * 0.54, 1.4, 1.25, stone, yaw);
      },
    );
    for (const [x, z] of [
      [45, 94],
      [60, 77],
      [68, 54],
    ]) {
      trees.put(new T.CylinderGeometry(0.54, 0.97, 11, 7), '#956345', sign * x, 5.6, z);
      for (const [dx, dy, r, c] of [
        [-3, 12, 4.5, '#448536'],
        [2.5, 13, 5, '#599f30'],
        [0, 16, 4.6, '#80be36'],
      ])
        trees.put(new T.SphereGeometry(r, 7, 5), c, sign * (x + dx), dy, z);
      for (const [dx, dy] of [
        [-3.6, 15.4],
        [3.35, 16.3],
        [1.25, 19.8],
      ])
        trees.put(new T.SphereGeometry(1.88, 6, 4), '#79b939', sign * (x + dx), dy, z + 0.8);
    }
    follow(
      [
        [17, -27.7],
        [26.8, -18.11],
        [40.63, -6.54],
        [52.38, 7.08],
        [61, 22.97],
      ],
      10,
      (x, z, yaw, w, first) => {
        // A shared shaft at each joint. The arcade spans unequal bays,
        // but the spring line and cornice stay level across the stands.
        const r = w * 0.5,
          h = 6.96;
        // Close the stonework above the curve so the back rows can
        // only be seen through the openings.
        const panel = new T.Shape();
        panel.moveTo(-r, 4.12);
        panel.lineTo(r, 4.12);
        for (let j = 0; j <= 12; j++) {
          const theta = (j * Math.PI) / 12;
          panel.lineTo(r * Math.cos(theta), (10.97 - h) * Math.sin(theta));
        }
        panel.closePath();
        put(new T.ShapeGeometry(panel), stone, x, h, z, yaw);
        for (const [inset, outer, depth, color] of [
          [0.86, 0, 0.016, '#d3c9bc'],
          [0.77, -0.64, 0.035, trim],
          [0.32, -0.19, 0.035, trim],
        ]) {
          const arch = new T.RingGeometry(r - inset, r + outer, 12, 1, 0, Math.PI);
          arch.scale(1, (10.97 - h) / r, 1);
          put(arch, color, x + sign * depth * Math.sin(yaw), h, z + sign * depth * Math.cos(yaw), yaw);
        }
        for (const s of first ? [-1, 1] : [1]) {
          const u = x + Math.cos(yaw) * s * r,
            v = z - Math.sin(yaw) * s * r;
          put(new T.CylinderGeometry(0.64, 0.72, h - 2.6, 10), stone, u, (h + 2.6) / 2, v);
          for (const y of [2.92, h - 0.32]) {
            put(new T.CylinderGeometry(0.84, 0.85, 0.3, 10), '#d8cbb9', u, y, v);
          }
          box(u, h, v, 1.94, 0.42, 1.81, trim, yaw);
        }
        box(x, 10.79, z, w + 0.1, 0.49, 1.52, '#d5cbbf', yaw);
        box(x, 11.15, z, w + 0.09, 0.26, 1.74, trim, yaw);
      },
    );
    follow(
      [
        [12.85, -39.96],
        [23.77, -35.71],
        [34.68, -31.45],
        [51.41, -17.49],
        [65.05, -1.68],
        [75.68, 17.89],
      ],
      24,
      (x, z, yaw, w) => {
        box(x, 7.98, z, w + 0.16, 17.52, 0.65, stone, yaw);
        box(x, 16.81, z, w + 0.32, 0.73, 1.02, trim, yaw);
        box(x, 10.5, z, w + 0.32, 0.51, 0.96, '#d5c6ad', yaw);
        box(x, 1.2, z, w + 0.25, 1.1, 0.9, '#baae99', yaw);
      },
    );
    bench(sign, put, box);
    foulMarker(sign, put, box);
  }
  // Royal box at the top of the steps, facing the pitcher.
  box(0, 8.81, -38.94, 25.82, 19.22, 2.15, stone);
  box(0, 17.94, -39.91, 26.15, 0.66, 1.13, trim);
  box(0, 1.2, -40.04, 25.94, 1.1, 0.7, '#baae99');
  box(0, 4.16, -40.13, 6.5, 8.32, 0.37, '#835234');
  put(new T.CircleGeometry(3.25, 20, 0, Math.PI), '#835234', 0, 8.28, -40.34);
  put(new T.RingGeometry(3.24, 3.69, 20, 1, 0, Math.PI), gold, 0, 8.28, -40.4);
  for (const s of [-1, 1]) {
    box(s * 3.46, 4.1, -40.4, 0.46, 8.36, 0.31, gold);
    for (const x of [6, 10]) box(s * x, 9, -40.04, 1.03, 17.34, 0.74, trim);
  }
  put(new T.CircleGeometry(8.15, 22, 0, Math.PI).scale(1, 0.64, 1), stone, 0, 18.02, -37.61);
  box(0, 17.89, -37.52, 26, 0.7, 1.65, trim);
  box(0, 12.35, -37.68, 8.8, 10.35, 0.55, '#376283');
  put(new T.RingGeometry(7.65, 8.57, 22, 1, 0, Math.PI).scale(1, 0.64, 1), trim, 0, 18.02, -37.41);
  for (const s of [-1, 1]) {
    for (const j of [5.5, 10.4]) {
      put(new T.CylinderGeometry(0.71, 0.92, 12.2, 8), trim, s * j, 11, -37);
      box(s * j, 16.97, -37, 2.13, 0.74, 2.12, stone);
    }
    box(s * 1.63, 13.02, -37.17, 0.69, 3.21, 0.34, gold, 0, -s * 0.47);
  }
  box(0, 13.45, -37.13, 0.87, 3.76, 0.35, gold);
  box(0, 11.49, -37.05, 3.57, 0.66, 0.35, gold);
  gardenGallery(box);
  const details = finish('garden-trim', false);
  const grove = trees.finish('garden-trees', shadows);
  grove.material.flatShading = true;
  details.add(grove);
  return details;
}

export function buildGarden(group, geometry, surfaces, shadows) {
  const palace = new T.Group();
  palace.name = 'garden-palace';
  palace.position.z = gate;
  const material = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.94 });
  surfaces.shade(material);
  const shell = new T.Mesh(geometry, material);
  shell.castShadow = shell.receiveShadow = shadows;
  const detail = palaceDetails();
  shell.position.z = detail.position.z = -gate;
  palace.add(shell, detail);
  group.add(palace, gardenDetails(shadows));
  return palace;
}

// Group03, section 301. The straight wall runs to 1.034 m, then the
// shoulder turns into a flat crown. Clip the ends as well as the sides.
export function gardenHedge(spec, surfaces, shadows) {
  const [length, width, height] = spec.size,
    a = length / 2,
    b = width / 2 - 0.1,
    r = 0.58;
  const perimeter = [
    [a - r, -b],
    [a, -b + r],
    [a, b - r],
    [a - r, b],
    [-a + r, b],
    [-a, b - r],
    [-a, -b + r],
    [-a + r, -b],
  ];
  const positions = [],
    uv = [];
  function face(...points) {
    const [x, y, z] = points[0],
      [u, , w] = points[1];
    const dx = u - x,
      dz = w - z,
      span = Math.hypot(dx, dz);
    // Offset the pattern by whole rows so adjacent faces never repeat
    // the same arrangement of blossoms along their shared edge.
    const row = 2 * Math.round(spec.pos[0] + 3 * spec.pos[2] + x + z + y * 5);
    for (const k of points.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      const [px, py, pz] = points[k];
      const s = ((px - x) * dx + (pz - z) * dz) / span;
      positions.push(px, py, pz);
      uv.push(s, row / 1.92 + Math.hypot(py - y, ((px - x) * dz - (pz - z) * dx) / span));
    }
  }
  const crown = (x, z) => [Math.sign(x) * (a - r), height, Math.sign(z) * (b - r)];
  for (let i = 0; i < 8; i++) {
    const [x, z] = perimeter[i],
      [u, w] = perimeter[(i + 1) % 8];
    const p = [x, height - r, z],
      q = [u, height - r, w];
    face([x, 0, z], [u, 0, w], q, p);
    if (i % 2 === 0) face(p, q, crown(u, w));
    else face(p, q, crown(u, w), crown(x, z));
  }
  face(crown(a, -b), crown(a, b), crown(-a, b), crown(-a, -b));
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const material = new T.MeshStandardMaterial({ color: '#477f38', side: T.DoubleSide });
  surfaces.shade(material, 'boxwood');
  const hedge = new T.Mesh(geometry, material);
  hedge.position.set(...spec.pos);
  hedge.rotation.y = -T.MathUtils.degToRad(spec.heading ?? 0);
  hedge.castShadow = hedge.receiveShadow = shadows;
  return hedge;
}

// Measured radial section of the twenty-sided basin (Group02, 170).
export function gardenFountain(spec, surfaces) {
  const g = new T.Group();
  g.position.set(spec.pos[0], 0, spec.pos[2]);
  const profile = [
    [7.77, 0.032],
    [7.8, 0.094],
    [7.93, 0.195],
    [8.77, 0.195],
    [9.2, 0.024],
  ];
  const rim = new T.Mesh(
    new T.LatheGeometry(
      profile.map(([r, h]) => new T.Vector2(r, h)),
      20,
      Math.PI / 20,
    ),
    new T.MeshStandardMaterial({ color: '#fff2d4', side: T.DoubleSide }),
  );
  surfaces.shade(rim.material, 'limestone');
  const pool = new T.Mesh(
    new T.CircleGeometry(spec.radius + 0.12, 20, Math.PI / 20),
    new T.MeshBasicMaterial({ color: '#396580' }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.084;
  pool.name = 'garden-pool';
  surfaces.shade(pool.material, 'pool');
  const nozzle = batch();
  nozzle.put(new T.CylinderGeometry(0.36, 0.42, 0.12, 8), '#e0d4b4', 0, 0.15, 0);
  nozzle.put(new T.CylinderGeometry(0.22, 0.29, 0.19, 8), '#90a3a4', 0, 0.29, 0);
  nozzle.put(new T.CylinderGeometry(0.052, 0.18, 1.24, 8), '#ade9fc', 0, 0.98, 0);
  g.add(pool, rim, nozzle.finish('garden-jet', false));

  // sta_c4.c fn_3_F8878 and fn_3_F85B0. Opposing pairs launch three
  // frames apart. Each group of six swaps between two sets of spokes.
  const geo = new T.BufferGeometry(),
    clock = { value: 0 },
    particles = [];
  for (let i = 0; i < 42; i++) {
    const angle = T.MathUtils.degToRad(
      ((i % 6) - (i % 2)) * 60 + 180 * (i % 2) + 30 * (Math.floor(i / 6) % 2),
    );
    particles.push(0.05 * Math.cos(angle), 3 * i, 0.05 * Math.sin(angle));
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(particles, 3));
  geo.boundingSphere = new T.Sphere(new T.Vector3(0, 2, 0), 7);
  const spray = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { frame: clock },
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float frame;
      varying float alpha;
      void main(){
        float age=mod(frame-position.y,128.);
        float y=1.5+.123*age-.0015*age*(age-1.);
        vec4 p=modelViewMatrix*vec4(position.x*age,y,position.z*age,1.);
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp((63.+.78*age)*projectionMatrix[1][1]/max(1.,-p.z),1.25,25.);
        alpha=(1.-min(age,64.)*.009375-max(0.,age-64.)*.00625)*smoothstep(.1,.45,y);
      }`,
      fragmentShader: `
      varying float alpha;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=length(d*vec2(1.,.77));
        gl_FragColor=vec4(mix(vec3(1.),vec3(.53,.89,1.),smoothstep(.06,.27,r)),
                          (1.-smoothstep(.2,.49,r))*alpha);
        #include <colorspace_fragment>
      }`,
    }),
  );
  g.add(spray);
  return {
    object: g,
    idle: (t) => {
      clock.value = (60 * t) % 128;
    },
  };
}
