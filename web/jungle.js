// DK Jungle, in metres from home plate. Group01 section 20 places the
// volcano behind the palms, from Z 104.6 to a broken rim at Y 39.5.
import * as T from 'three';
import { batch } from './batch.js';

const tau = 2 * Math.PI;
// sta_c5.c lbl_3_data_1B824, in perimeter order. The zones stop short
// of the banks and the gaps between them are intentional.
const reaches = [
  [
    [-33.216, 75.687],
    [-36.503, 69.506],
    [-15.312, 58.239],
    [-12.026, 64.419],
  ],
  [
    [-9.67, 63.584],
    [-11.425, 57.847],
    [14.396, 49.953],
    [16.15, 55.69],
  ],
  [
    [20.255, 53.422],
    [16.481, 58.142],
    [30.415, 33.538],
    [34.188, 36.839],
  ],
];

export function inReach(index, x, z) {
  const corners = reaches[index];
  if (!corners || !Number.isFinite(x) || !Number.isFinite(z)) return false;
  for (let i = 0; i < 4; i++) {
    const [a, b] = corners[i],
      [u, v] = corners[(i + 1) % 4];
    if ((u - a) * (z - b) < (v - b) * (x - a)) return false;
  }
  return true;
}

// dkKlaptrapRoamUpdate and dkKlaptrapChaseUpdate. Advance in game
// frames, with a repeatable random stream for seeking the same replay.
export function riverPatrol(spec) {
  const index = Number(spec.id.split('-').at(-1));
  const [homeX, , homeZ] = spec.pos;
  const pose = {};
  let seed, turn, direction, timer, frame, target, turning;
  function reset() {
    seed = 5261 + 977 * index;
    frame = timer = turn = 0;
    turning = false;
    target = null;
    Object.assign(pose, { x: homeX, z: homeZ, yaw: 0, chasing: false });
  }
  reset();
  function roll(n) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  function step(fielders) {
    if (target === null && fielders?.length) {
      for (let i = 0; i < fielders.length; i++) {
        const f = fielders[i];
        if (f?.coords && (f.jumpY ?? 0) <= 0 && inReach(index, f.coords[0], f.coords[2])) {
          target = i;
          pose.chasing = true;
          return;
        }
      }
    }
    if (target !== null) {
      const coords = fielders?.[target]?.coords;
      if (!coords || !inReach(index, coords[0], coords[2])) {
        target = null;
        timer = 0;
        turning = pose.chasing = false;
        return;
      }
      const x = coords[0] - pose.x,
        z = coords[2] - pose.z;
      const dist = Math.hypot(x, z);
      if (dist < 1.25) return;
      pose.yaw = Math.atan2(-z, x);
      pose.x += (spec.chase * x) / dist;
      pose.z += (spec.chase * z) / dist;
      return;
    }
    if (turning) {
      if (turn > 0) {
        const d = Math.min(turn, 0.5);
        pose.yaw += (direction * d * Math.PI) / 180;
        turn -= d;
      } else {
        timer = 0;
        turning = false;
      }
      return;
    }
    if (timer === 20) {
      timer = 0;
      if (roll(10) < 8) {
        turning = true;
        turn = roll(60) + 1;
        // The original expression is 1 - rng(2), including holds.
        direction = 1 - roll(2);
      }
      return;
    }
    timer++;
    const x = pose.x + spec.roam * Math.cos(pose.yaw);
    const z = pose.z - spec.roam * Math.sin(pose.yaw);
    if (inReach(index, x, z)) {
      pose.x = x;
      pose.z = z;
    } else {
      const delta = Math.atan2(pose.z - homeZ, homeX - pose.x) - pose.yaw;
      const angle = Math.atan2(Math.sin(delta), Math.cos(delta));
      direction = Math.abs(angle) === Math.PI ? -1 : Math.sign(angle);
      turn = (Math.abs(angle) * 180) / Math.PI;
      turning = true;
    }
  }
  return {
    reset,
    sample(at, fielders) {
      if (!Number.isFinite(at)) return pose;
      if (at < frame) reset();
      while (frame < at) {
        step(fielders);
        frame++;
      }
      return pose;
    },
  };
}

// Keep the front foot behind the fence as the peak grows into the landmark.
// Studio and the miniature builder call this same function.
export function positionVolcano(peak, distance) {
  const t = T.MathUtils.smoothstep(distance, 180, 785);
  peak.scale.set(1 + 1.85 * t, 1 + 1.83 * t, 1 + 1.95 * t);
  peak.position.z = 105 + 27 * peak.scale.z;
  const plume = peak.getObjectByName('steam');
  plume.material.opacity = 0.84 * (1 - T.MathUtils.smoothstep(distance, 260, 780));
  plume.visible = plume.material.opacity > 0;
}

function volcano(surfaces) {
  const group = new T.Group();
  group.name = 'jungle-volcano';
  const rock = batch();
  const n = 20;
  const ring = (r, y, rough, tilt = 0) =>
    Array.from({ length: n }, (_, i) => {
      const a = (tau * i) / n,
        radius = r * (1 + 0.075 * Math.sin(a * 5) + 0.057 * Math.cos(a * 7));
      return [
        Math.sin(a) * radius,
        y + rough * (0.64 * Math.sin(a * 7) + 0.39 * Math.cos(a * 9)) + tilt * Math.cos(a),
        Math.cos(a) * radius * 0.92,
      ];
    });
  // The upper ledge turns inward to show the vent from overhead.
  const rings = [
    ring(27, -1.4, 0.5),
    ring(26, 4.1, 0.85),
    ring(16, 14, 1.4),
    ring(10.8, 25, 1.5),
    ring(6.45, 36.55, 2.9, 1),
    ring(4.65, 36.4, 2.9, 1),
    ring(4.1, 32, 0),
  ];
  // Recess the upper front face behind the centre-field cloth.
  for (const v of rings[2]) v[2] = Math.max(-16, v[2]);
  const colors = ['#61746b', '#85939e', '#85939e', '#85939e', '#bbc3bd', '#743e3c'];
  for (let j = 0; j < rings.length - 1; j++) {
    const g = new T.BufferGeometry(),
      indices = [];
    for (let i = 0; i < n; i++) {
      const k = (i + 1) % n;
      indices.push(i, k, n + k, i, n + k, n + i);
    }
    g.setIndex(indices);
    g.setAttribute('position', new T.Float32BufferAttribute([...rings[j], ...rings[j + 1]].flat(), 3));
    g.computeVertexNormals();
    rock.put(g, colors[j], 0, 0, 0);
  }
  rock.put(new T.CylinderGeometry(4.85, 4.8, 0.8, n), '#ff6731', 0, 32.7, 0);
  rock.put(new T.CylinderGeometry(3.25, 3.25, 0.22, n), '#ffbe47', 0, 33.2, 0);
  const cone = rock.finish('crater', false);
  // Smooth the shared contour normals between successive ledges.
  const { normal } = cone.geometry.attributes;
  for (let i = 0; i < n; i++)
    for (let j = 1; j <= 3; j++) {
      const a = (2 * j - 1) * n + i,
        b = a + n;
      const v = new T.Vector3()
        .fromBufferAttribute(normal, a)
        .add(new T.Vector3().fromBufferAttribute(normal, b))
        .normalize();
      normal.setXYZ(a, v.x, v.y, v.z);
      normal.setXYZ(b, v.x, v.y, v.z);
    }
  surfaces.shade(cone.material, 'basalt');

  group.add(cone);
  // A single pale steam plume, with the vent still visible from above.
  const steam = batch();
  for (const [x, y, z, r] of [
    [0, 37, 0, 3],
    [0.2, 40, 0.4, 3.6],
    [-1.7, 43, 1, 4.1],
    [1, 46, 1.5, 4.8],
    [3.8, 50, 1, 5],
    [0.6, 52, 2, 4.8],
    [5, 56, 3, 5.4],
    [9, 58, 4, 3.2],
  ])
    steam.put(new T.SphereGeometry(r, 9, 7), '#f5fcff', x, y, z);
  const plume = steam.finish('steam', false);
  plume.geometry.translate(0, -36, 0).scale(1.42, 1.85, 1.39).translate(0, 36, 0);
  plume.material.transparent = true;
  plume.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float facing = max(0., dot(normal, normalize(vViewPosition)));
      diffuseColor.a *= smoothstep(.06, .9, facing);
      outgoingLight = mix(outgoingLight, vec3(.92,.968,1.),.78);
      #include <opaque_fragment>
    `,
    );
  };
  plume.material.side = T.FrontSide;
  plume.material.depthWrite = false;
  group.add(plume);
  positionVolcano(group, 0);
  return group;
}

// Entry 26 section 15, measured across the two falls from lip to pool.
// Each row is centre XYZ followed by the half-width vector in XZ.
const falls = [
  [
    [-75.2, 19, 93, 0.07, 0.95],
    [-71.1, 16.6, 91.4, 0.8, 2],
    [-68.8, 12, 90.3, 1.28, 3.16],
    [-67.6, 6.1, 89.8, 1.5, 3.7],
    [-66.88, 0, 89.52, 1.5, 3.7],
  ],
  [
    [-66, 22.3, 109.45, 0.65, 0.77],
    [-63.35, 18.2, 105.4, 1.91, 1.28],
    [-62, 12.16, 103.23, 2.98, 2.01],
    [-61.54, 6.16, 102.46, 3.31, 2.24],
    [-61.12, 0, 101.85, 3.31, 2.24],
  ],
];
function waterfall(surfaces) {
  const geometry = new T.BufferGeometry(),
    vertices = [],
    uv = [],
    indices = [];
  for (const rows of falls) {
    for (const [i, [x, y, z, dx, dz]] of rows.entries()) {
      for (let k = 0; k <= 8; k++) {
        const side = k / 4 - 1,
          n = vertices.length / 3;
        const bulge = (1 - side * side) * 0.55;
        vertices.push(x + side * dx + bulge, y, z + side * dz - bulge);
        uv.push(k / 8, Math.sqrt(1 - y / rows[0][1]));
        if (i && k) indices.push(n - 10, n - 9, n, n - 10, n, n - 1);
      }
    }
  }
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mat = new T.MeshBasicMaterial({ color: '#b1e3ef', side: T.DoubleSide });
  surfaces.shade(mat, 'cascade');
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = 'jungle-falls';
  return mesh;
}

// Broad leaves fold along their midribs. Alternate shallow tears in the
// margins on the foreground palms only.
function frond(length, width, drop, split = false) {
  const leaf = new T.BufferGeometry(),
    colors = [],
    v = [],
    idx = [];
  const rows = split ? 16 : 4;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const w = Math.sin(Math.PI * t) ** 0.67 * length * width;
    const y = length * (0.29 * Math.sin(Math.PI * t) - drop * t);
    for (const side of [-1, 0, 1]) {
      const notch = split && side && i >= 4 && (i + side) % 3 === 0 ? 0.74 : 1;
      v.push(length * t, y + (side ? 0 : w * 0.46), side * w * notch);
      // Paint the fold and shaded edges once, without a foliage texture.
      const light = (side ? 0.59 : 1.29) * (0.76 + 0.38 * Math.sin(Math.PI * t));
      colors.push(light * (1 + 0.34 * t), light, light * (1 - 0.25 * t));
    }
    if (i)
      for (const k of [0, 1]) {
        const l = 3 * (i - 1) + k;
        if (i > 1) idx.push(l, l + 1, l + 4);
        if (i < rows) idx.push(l, l + 4, l + 3);
      }
  }
  leaf.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  leaf.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  leaf.setIndex(idx);
  leaf.computeVertexNormals();
  return leaf;
}

function crown(put, x, y, z, r, palette) {
  for (let j = 0; j < 9; j++) {
    const angle = (j * tau) / 9 + x;
    put(
      frond(r * (1 + 0.13 * Math.sin(j * 3.7)), 0.28, j % 2 ? 0.45 : 0.74),
      palette[j % palette.length],
      x,
      y,
      z,
      angle,
    );
  }
}

// A separate, unshadowed skyline recedes with the distant hills in Studio.
function forest() {
  // The editor uses overlapping illustrated tree lines (Group01 26/27).
  // Draw a seamless band of umbrella crowns, with dark fern silhouettes
  // between them. All the foliage shares one cutout and one draw.
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 2048),
    h = (canvas.height = 256);
  const c = canvas.getContext('2d');
  let seed = 26;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Each broad leaf bends around its central vein. A few short strokes
  // either side keep the lobes readable even on the low field camera.
  function leaf(x, y, dx, dy, r, light) {
    c.save();
    c.translate(x, y);
    c.rotate(-Math.atan2(dx, dy));
    const len = Math.hypot(dx, dy);
    const g = c.createLinearGradient(0, 0, 0, len);
    g.addColorStop(0, '#0c2833');
    g.addColorStop(0.5, light);
    g.addColorStop(1, '#123441');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-r * 1.7, len * 0.24, -r, len * 0.89, 0, len);
    c.bezierCurveTo(r, len * 0.86, r * 1.6, len * 0.25, 0, 0);
    c.fill();
    c.lineWidth = 1.1;
    c.strokeStyle = '#132f3b';
    c.stroke();
    c.clip();
    c.fillStyle = '#0e233838';
    c.fillRect(0, 0, r * 2, len);
    c.strokeStyle = '#91bf8318';
    c.lineWidth = 1;
    for (let i = 1; i < 11; i++) {
      const v = (len * i) / 11;
      c.beginPath();
      c.moveTo(-r, v - 5);
      c.lineTo(0, v);
      c.lineTo(r, v - 5);
      c.stroke();
    }
    c.restore();
  }
  c.fillStyle = '#123445';
  c.fillRect(0, 139, w, h - 139);
  for (let layer = 0; layer < 4; layer++) {
    const count = [10, 27, 42, 51][layer];
    for (let j = 0; j < count; j++) {
      const x = ((j + random() * 0.59) * w) / count;
      const y = layer ? layer * 45 + 23 + random() * 59 : 5 + random() * 77;
      const r = (layer ? 40 - layer * 3 : 52) * (1 + random() * 0.5);
      const light = ['#31685f', '#265954', '#346452', '#316647'][layer];
      for (const u of [x - w, x, x + w]) {
        if (u < -r * 2 || u > w + r * 2) continue;
        if (!layer) {
          c.fillStyle = '#102637';
          c.beginPath();
          c.ellipse(u, y + r * 0.8, r, r * 0.77, 0, 0, tau);
          c.fill();
          for (let k = -4; k <= 4; k++) {
            const t = k * 0.23;
            leaf(
              u + r * 0.46 * t,
              y + r * t * t * 0.5,
              r * t * 0.55,
              r * (1.63 - 0.55 * t * t),
              r * 0.19,
              light,
            );
          }
        } else {
          for (let k = -3; k <= 3; k++) {
            const a = k * 0.64 + 0.59 * Math.sin(j + layer * 5);
            leaf(u, y + r, r * 1.42 * Math.sin(a), -r * 1.32 * Math.cos(a), r * 0.38, light);
          }
        }
        for (let k = -4; k <= 4; k++) {
          const t = k * 0.26;
          const v = u + r * 0.92,
            b = y + (1.12 + 0.24 * Math.sin(5 * j)) * r;
          c.fillStyle = k % 2 ? '#103338' : '#183947';
          c.beginPath();
          c.moveTo(v, b);
          c.quadraticCurveTo(
            v + t * r * 0.4 - 6,
            b - r * 0.68,
            v + t * r * 0.77,
            b - r * (0.99 - 0.47 * t * t),
          );
          c.quadraticCurveTo(v + t * r * 0.4 + 6, b - r * 0.68, v, b);
          c.fill();
        }
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = 2;
  map.colorSpace = T.SRGBColorSpace;
  const geo = new T.CylinderGeometry(118, 118, 53, 64, 1, true);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    // Bow the rear part away from the game camera behind home.
    const z = pos.getZ(i);
    pos.setZ(i, 43 + z - Math.max(0, -z - 63) * 1.3);
    pos.setY(i, pos.getY(i) + 18);
  }
  const line = new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.BackSide, alphaTest: 0.48 }));
  line.name = 'jungle-canopy';
  return line;
}

// Project the grain before moving a beam into place. The long axis of
// each plank, brace or log runs along local Y.
function beam(wood, a, b, width, depth, color, sides = 0) {
  const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
  const len = axis.length();
  const geo = sides ? new T.CylinderGeometry(width, width, len, sides) : new T.BoxGeometry(width, len, depth);
  const { position, uv } = geo.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) + position.getZ(i) + a[1], position.getY(i) + a[0]);
  }
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
  wood.put(geo, color, ...a.map((v, i) => (v + b[i]) / 2));
}

// Section 8 has three parts. The disc and carriage are level even
// though the tube is elevated. In field space the muzzle faces -Z.
export function launcherCarriage(shadows, surfaces) {
  const frame = batch(true);
  const pad = new T.CylinderGeometry(10, 10, 1.15, 18);
  const { position, uv } = pad.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getZ(i), position.getX(i));
  // Extend the skirt down to the sloping earth under the pad.
  frame.put(pad, '#62463a', 0, -0.075, 0);
  for (const [z, y, r] of [
    [-4.4, 1.4, 1.04],
    [4.25, 1.75, 1.44],
  ]) {
    beam(frame, [-6.4, y, z], [6.4, y, z], r, 0, '#998a61', 6);
  }
  const iron = '#646959';
  beam(frame, [-6, 3.1, -3.34], [6, 3.1, -3.34], 0.34, 0, iron, 8);
  beam(frame, [-6.28, 7.15, -1.03], [6.28, 7.15, -1.03], 0.51, 0, iron, 8);
  for (const sign of [-1, 1]) {
    const at = (x, y, z) => [sign * x, y, z];
    beam(frame, at(5.08, 1.75, 4.26), at(5.08, 3.66, -6.57), 0.44, 1.72, '#a1885b');
    beam(frame, at(5.48, 1.4, -4.39), at(5.48, 7.96, -0.59), 0.42, 1.27, '#b69c6c');
    beam(frame, at(5.88, 1.75, 4.25), at(5.88, 8.07, -1.86), 0.42, 1.27, '#a28a60');
    for (const [y, z, x] of [
      [3.1, -3.34, 6],
      [7.15, -1.03, 6.28],
    ]) {
      beam(frame, at(x - 0.55, y, z), at(x + 0.07, y, z), 0.72, 0, iron, 4);
      beam(frame, at(x + 0.07, y, z), at(x + 0.1, y, z), 0.23, 0, '#757360', 6);
    }
  }
  const carriage = frame.finish('launcher-carriage', shadows);
  surfaces?.shade(carriage.material, 'lumber');
  return carriage;
}

function scenery(shadows, rails, group, surfaces) {
  const { put, box, finish } = batch();
  function rod(a, b, r, c, top = r, sides = 7) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const pipe = new T.CylinderGeometry(top, r, axis.length(), sides);
    pipe.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize()));
    put(pipe, c, ...a.map((v, i) => (v + b[i]) / 2));
  }
  function palm(x, z, h, lean) {
    const y = h;
    const p = (t) => [x + lean * t * t, h * t, z + 1.2 * t];
    for (let i = 0; i < 6; i++)
      rod(
        p(i / 6),
        p((i + 1) / 6),
        h * (0.059 - i * 0.003),
        i % 2 ? '#a2693e' : '#b27c47',
        h * (0.052 - i * 0.003),
      );
    for (let j = 0; j < 9; j++) {
      const a = (j * tau) / 9 + x,
        L = h * (j % 2 ? 0.46 : 0.58);
      put(
        frond(L, 0.19, j % 2 ? -0.045 : 0.29, true),
        ['#478f43', '#81b843', '#267553', '#549d42'][j % 4],
        x + lean,
        y,
        z + 1.2,
        a,
      );
    }
  }
  // Cut earth just outside the playable fence. Rounded lobes keep the
  // outer bank buried in the island instead of exposing a flat floor.
  function knoll(x, z, w, h, d, c, y = 0) {
    const geo = new T.SphereGeometry(1, 10, 6);
    const p = geo.attributes.position;
    const colors = [];
    for (let i = 0; i < p.count; i++) {
      const shade = 0.72 + 0.32 * p.getY(i) + 0.1 * Math.sin(7 * p.getX(i) + 3 * p.getZ(i));
      colors.push(shade, shade, shade);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    put(geo.scale(w, h, d), c, x, y, z);
  }
  // Broken grassy shoulders slope into the island. Bury their outer
  // edge below both the local horizon and the cut for the stream.
  function shoulder(x, z, w, d, h) {
    const loops = [[], [], []];
    for (let i = 0; i < 11; i++) {
      const a = (tau * i) / 10;
      const scale = 1 + 0.14 * Math.cos(a * 3 + x) + 0.08 * Math.sin(a * 5 + z);
      const u = w * Math.cos(a) * scale,
        v = d * Math.sin(a) * scale;
      const bump = 0.16 * Math.cos(a * 3 + z) + 0.13 * Math.sin(a * 2 + x);
      loops[0].push([x + 0.38 * u, h * (0.88 + bump), z + 0.38 * v]);
      loops[1].push([x + 0.7 * u, h * (0.23 + 0.6 * bump), z + 0.7 * v]);
      loops[2].push([x + u * 1.05, -7, z + v * 1.05]);
    }
    strip(
      loops[0].map((p) => [p, [x, h, z]]),
      '#4e8246',
      terrace.put,
    );
    for (const j of [0, 1])
      strip(
        loops[j].map((p, i) => [p, loops[j + 1][i]]),
        j ? '#31734a' : '#417d42',
        terrace.put,
      );
  }
  // Group01 24. The wall turns behind each shelter with short returns
  // at its ends. The soil continues across the top of the recess.
  const recesses = batch();
  const terrace = batch();
  const backstop = [
    [
      [-41.44, 0, 22.6],
      [-41.44, 4, 21.17],
    ],
    [
      [-32.61, 0, 8.46],
      [-33.08, 3.5, 8.06],
    ],
    [
      [-32.34, 0, 6.19],
      [-32.87, 4, 5.59],
    ],
    [
      [-24.72, 0, -1.17],
      [-25.3, 4, -1.98],
    ],
    [
      [-22.71, 0, -1.43],
      [-23.37, 3.5, -2.44],
    ],
    [
      [-15.67, 0, -8.47],
      [-16.1, 3.3, -9.52],
    ],
    [
      [-8.62, 0, -15.51],
      [-8.62, 3.5, -16.03],
    ],
    [
      [0.05, 0, -16.2],
      [0.5, 3.5, -17.75],
    ],
    [
      [8.74, 0, -15.51],
      [9.63, 3.5, -16.71],
    ],
    [
      [15.78, 0, -8.47],
      [16.73, 4, -9.59],
    ],
    [
      [22.82, 0, -1.43],
      [23.28, 3.5, -1.78],
    ],
    [
      [25.56, 0, -1.2],
      [25.5, 4, -1.91],
    ],
    [
      [31.78, 0, 5.74],
      [32.77, 4, 5.52],
    ],
    [
      [32.16, 0, 9.2],
      [32.88, 3.5, 8.31],
    ],
    [
      [36.84, 0, 14.33],
      [37.35, 3.5, 13.04],
    ],
  ];
  strip(backstop, '#795947', recesses.put);
  strip(
    backstop.map(([a]) => [a, [a[0] * 0.72, -0.04, 10 + 0.72 * (a[2] - 10)]]),
    '#38582c',
    terrace.put,
  );
  rails.push(...backstop.slice(1).map(([, b]) => b), [47.35, 3.5, 27.43]);
  // Start at the measured top edge and slope back into the island.
  // The timber screens rise above the soil on both river crossings.
  const edge = [...new Map(rails.map((p) => [p.join(), p])).values()];
  const az = ([x, , z]) => Math.atan2(x, z - 42);
  edge.sort((a, b) => az(a) - az(b));
  function bank(scale, height) {
    return edge.map(([x, y, z]) => [x * scale, height(x, y, z), 42 + (z - 42) * scale]);
  }
  const ridge = (x, y, z) => (z < 14 ? 3.6 : z > 60 ? 3.75 + 0.23 * Math.sin(z * 0.23 + x * 0.11) : 5.2);

  const land = [
    edge,
    bank(1.04, (_, y) => y + 0.18),
    bank(1.21, ridge),
    // Only the bridge approach needs a high landing. The earth behind
    // home runs out into grass at field level, before the island path.
    bank(1.34, (x, y, z) => ridge(x, y, z) - 0.68),
    bank(1.51, (x, y, z) => (z < 12 ? 1.46 + 0.68 * Math.cos(0.27 * x) : ridge(x, y, z) - 1.46)),
    bank(1.65, (x, y, z) => 0.15 + 0.46 * Math.sin(0.36 * x + 0.44 * z)),
    bank(1.8, () => -6.6),
  ];
  const slopeColors = ['#654d40', '#654d40', '#574138', '#493328', '#37542d', '#316944', '#326d48'].map(
    (c) => new T.Color(c),
  );
  for (let j = 1; j < land.length; j++) {
    const g = new T.BufferGeometry(),
      index = [];
    const n = edge.length;
    for (let k = 0; k < n; k++) {
      const next = (k + 1) % n;
      // Leave a cut through the terrace behind the three-board spillway.
      const bearing = (az(edge[k]) + az(edge[next])) / 2;
      if ((bearing > -1.01 && bearing < -0.635) || (bearing > 1.88 && bearing < 2.22)) continue;
      index.push(k, n + k, n + next, k, n + next, next);
    }
    g.setIndex(index);
    g.setAttribute('position', new T.Float32BufferAttribute([...land[j - 1], ...land[j]].flat(), 3));
    g.computeVertexNormals();
    const tint = new T.BufferAttribute(new Float32Array(6 * n), 3);
    for (let i = 0; i < n * 2; i++) {
      const c = slopeColors[i < n ? j - 1 : j];
      tint.setXYZ(i, c.r, c.g, c.b);
    }
    g.setAttribute('color', tint);
    terrace.put(g, 0xffffff, 0, 0, 0);
  }
  // Embed the temple in a stepped toe, including its exposed south
  // corner. The undercourse reaches below the local horizon as well.
  box(-60.4, -2.28, 9.7, 18.7, 4.8, 69.3, '#726c55');
  box(-60.4, -2.73, 9.7, 21, 3.65, 71.5, '#615f47');
  for (const [x, z, w, d, h] of [
    [-56, -25, 14, 10, 6],
    [-42, -19, 12, 10, 5.5],
    [-32, -30, 13, 10, 4.6],
    [-16, -43, 14, 8, 3.2],
    [17, -44, 11, 9, 4.3],
    [37, -32, 14, 12, 6.6],
    [-69, -9, 10, 17, 5],
    [-69, 28, 13, 18, 6],
  ]) {
    shoulder(x, z, w, d, h * 0.7);
  }
  // Two tall palms flank the volcano. The smaller banana trees
  // stand by the foul lines, between the wheel and the falls on the left.
  for (const side of [-1, 1]) {
    const trunk = [
      [26.72, 3.5, 1.29],
      [27.1, 10.8, 0.96],
      [28, 18.1, 0.7],
      [29.5, 25.5, 0.52],
    ];
    for (let i = 1; i < trunk.length; i++) {
      const [x, y, r] = trunk[i - 1],
        [u, v, t] = trunk[i];
      rod([side * x, y, 111.5], [side * u, v, 111.5], r, i === 2 ? '#796047' : '#86684a', t, 9);
    }
    for (const [dx, dz, h, dy] of [
      [-5, 13.5, 27.6, 19.9],
      [14.6, 0, 27.6, 19.9],
      [5.5, 12.9, 31.7, 24.8],
      [-15.5, 0, 30.3, 24],
      [7, -11.4, 32.2, 25],
      [3.5, -11.7, 27.2, 20.6],
      [-11.7, -9.8, 27.6, 20.1],
    ]) {
      const L = Math.hypot(dx, dz);
      const blade = frond(L, 0.185, (25.5 - dy) / L, true);
      const attr = blade.attributes.position;
      blade.computeBoundingBox();
      const scale = (h - 25.5) / blade.boundingBox.max.y;
      for (let i = 0; i < attr.count; i++) {
        const t = attr.getX(i) / L;
        attr.setY(
          i,
          attr.getY(i) + (scale - 1) * L * 0.29 * Math.sin(t * Math.PI) - Math.abs(attr.getZ(i)) * 0.53,
        );
      }
      blade.computeVertexNormals();
      put(blade, h > 29 ? '#7ca45b' : '#58854b', side * 29.5, 25.5, 111.5, Math.atan2(-dz, side * dx));
    }
  }
  for (const [x, z, h, lean] of [
    [-49.5, 62.2, 14.6, 2.3],
    [57, 63, 14.6, -2],
    [-73, 12, 27, -2],
    [-26, -11, 12, -4],
    [-74, 32, 27, -4],
  ])
    palm(x, z, h, lean);
  // Dense foliage behind the falls and canopy. Keep a clear opening for the peak.
  for (const [x, z, h, r] of [
    [-95, -17, 25, 18],
    [-96, 10, 21, 18],
    [-97, 40, 27, 19],
    [87, 91, 17, 10],
    [67, 71, 14, 12],
    [75, 61, 20, 10],
    [-41, -10, 9, 8],
    [-35, -14, 8, 8],
  ]) {
    knoll(x, z, r, h, r, h % 2 ? '#185645' : '#235940', 1);
    crown(put, x, h + 1, z, r * 1.23, ['#21694d', '#257955', '#3e914f', '#126954']);
    crown(put, x * 0.89, h * 0.7, 42 + (z - 42) * 0.89, r * 0.72, ['#579e3e', '#31784a', '#26824e']);
  }
  // Ferns underneath the palms and around the cannon platforms.
  for (const [x, z] of [
    [-21, 103],
    [-16, 106],
    [13, 105],
    [22, 103],

    [54, 68],
    [-52, 51],
    [-48, 41],
    [54, 46],
    [37, 0],
    [51, 33],
    [40, 3],
    [47, 8],
    [49, 47],
    [-38, 1],
    [-51, 59],
    [49, 74],
    [21, 111],
    [-13, 110],
    [-30, 111],

    [54, 88],
    [-44, 68],
  ]) {
    for (let i = 0; i < 8; i++)
      put(
        frond(3.8 + 0.7 * Math.cos(3 * i), 0.245, i % 2 ? -0.48 : -0.13),
        ['#15573f', '#428239', '#256f48'][i % 3],
        x,
        z > 60 ? 3.67 : x > 0 ? 3.44 : 5.27,
        z,
        (i * tau) / 8 + x,
      );
  }

  // Ferns at the foot of the peak, including the tall frond left of centre.
  for (const [x, z, h] of [
    [-10.5, 104, 7.7],
    [9.3, 103, 4.8],
    [-19, 105, 5.4],
    [18, 105, 6.1],
    [0, 102, 2.4],
    [38.8, 90, 2.3],
  ]) {
    for (let j = -1; j <= 1; j++) {
      const tip = [x + j * h * 0.7, 3.77 + h * (1 - 0.4 * Math.abs(j)), z + Math.cos(j * 4) * h * 0.28];
      rod([x, 3.7, z], tip, 0.08, '#5c8843', 0.035, 4);
      for (let i = 1; i <= 6; i++) {
        const t = i / 7;
        for (const d of [-1, 1]) {
          const r = h * 0.25 * Math.sin(t * Math.PI) ** 0.63;
          put(
            frond(r, 0.32, -0.64).rotateX(0.86),
            '#356448',
            x + (tip[0] - x) * t,
            3.71 + (tip[1] - 3.71) * t,
            z + (tip[2] - z) * t,
            d > 0 ? j * 0.5 : Math.PI - j * 0.5,
          );
        }
      }
    }
  }
  // Wide pool at field height. The two banks close against the gate
  // and the grey rock shelf returns all the way around the falls.
  function strip(rows, color, dest = put) {
    const g = new T.BufferGeometry(),
      idx = [];
    for (let i = 1; i < rows.length; i++) {
      const n = i * 2;
      idx.push(n - 2, n - 1, n, n, n - 1, n + 1);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    dest(g, color, 0, 0, 0);
  }
  const pool = [
    [
      [-43.1, 0.1, 69.1],
      [-33.35, 0.1, 86.7],
    ],
    [
      [-54.56, 0.1, 75.4],
      [-42, 0.1, 94.84],
    ],
    [
      [-65, 0.1, 78],
      [-48, 0.1, 104],
    ],
    [
      [-75, 0.1, 88],
      [-60, 0.1, 113],
    ],
  ];
  const water = batch(true);
  strip(pool, '#1c606a', water.put);
  // The measured channel passes under the bridge. Beyond it turn north
  // along the treehouse bluff, to the island stream at (1.30, -7.57).
  const banks = [
    [
      [37.35, 3.5, 13.04],
      [44.87, 3.5, 9],
      [53.9, 3.5, 6.6],
      [62.9, 2.9, -2.7],
      [73, 1.6, -10.4],
      [84, 0.4, -13.9],
      [96, 0.64, -14.5],
      [107, -0.1, -11],
      [116, -0.6, -6],
      [122, -0.8, 3],
      [125, -1.4, 13],
      [125, -5.8, 23],
    ],
    [
      [47.35, 3.5, 27.43],
      [53.35, 3.5, 24.81],
      [65, 3.5, 16.4],
      [73, 3, 7.4],
      [79, 2.4, 1.2],
      [87, 1.4, -2.6],
      [95, 0.7, -4.4],
      [103, 0.2, -2.4],
      [110, 0.6, 0.6],
      [115, -0.7, 6],
      [118.3, -1.3, 14],
      [119, -5.8, 23],
    ],
  ];
  // Start on the collision seam. Derive both water edges from the walls
  // so that even the low view from behind the bridge has no exposed gap.
  const seam = [
    [37.348347, 0, 17.360914],
    [44.22562, 0.011553, 26.828505],
  ];
  const drop = [-0.01, -0.04, -1.42, -2.97, -3, -3.02, -3.04, -3.06, -3.08, -3.1, -3.18, -6.2];
  const outflow = drop.map((y, i) => banks.map((bank) => [bank[i][0], y, bank[i][2]]));
  // Use distance along the centreline so ripples follow the bend.
  const rows = [seam, ...outflow];
  strip(rows, '#166877', (g, color) => {
    const uv = [];
    let along = 54,
      last;
    for (const [left, right] of rows) {
      const a = new T.Vector3(...left),
        b = new T.Vector3(...right);
      const width = a.distanceTo(b);
      const mid = a.lerp(b, 0.5);
      if (last) along += mid.distanceTo(last);
      uv.push(along, -width / 2, along, width / 2);
      last = mid;
    }
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    water.put(g, color, 0, 0, 0);
  });
  for (const [side, bank] of banks.entries()) {
    strip(
      bank.map(([x, y, z]) => [
        [x, -6.5, z],
        [x, y, z],
      ]),
      '#715442',
      recesses.put,
    );
    const far = side
      ? [
          [51.63, 3.81, 34.75],
          [57.3, 3.5, 31.9],
          [72, 3.5, 31],
          [78, 3.5, 18],
          [83, 3.8, 13],
          [89, 3.6, 9],
          [95, 3, 8],
          [100, 2.2, 8],
          [104, 1.7, 10],
          [107, 1.8, 15],
          [109, 1.4, 22],
          [112, -5.8, 27],
        ]
      : [
          [35.5, 3.8, 2.5],
          [38.3, 3.6, -0.5],
          [42, 4, -6],
          [50, 2.6, -14.8],
          [61, 1.1, -20],
          [77, 0.6, -24],
          [95, -0.6, -25],
          [111, -0.9, -20],
          [122, -1.4, -12],
          [130, -2.3, 0],
          [132, -3.9, 12],
          [131, -6, 23],
        ];
    strip(
      bank.map((v, i) => [v, far[i]]),
      '#574438',
      terrace.put,
    );
    // Let the outer bank run down to the island instead of building
    // a raised lip around the trees. The inner bank meets the bluff.
    const rim = far.slice(3);
    strip(
      rim.map(([x, y, z], i) => {
        const a = i * 0.21;
        return [
          [x, y, z],
          [x + (side ? -1 : 1) * 13 * Math.sin(a), -7, z + (side ? 1 : -1) * 13 * Math.cos(a)],
        ];
      }),
      '#347346',
      terrace.put,
    );
    const foot = side ? [47.35, 0.03, 28.3] : [36.84, 0.03, 14.33];
    strip(
      [
        [foot, seam[side]],
        [bank[0], outflow[0][side]],
      ],
      '#654939',
      recesses.put,
    );
  }
  // Tie the banks into the house and bridge landings. Keep the
  // cut open and carry the outlet into the tree line.
  strip(
    [
      [
        [47.35, 3.5, 27.43],
        [51.63, 3.81, 34.75],
      ],
      [
        [57.3, 3.5, 31.9],
        [52, 3.52, 52],
      ],
      [
        [72, 3.5, 31],
        [74, 3.5, 62],
      ],
    ],
    '#584237',
    terrace.put,
  );
  strip(
    [
      [
        [37.35, 3.5, 13.04],
        [32.88, 3.5, 8.31],
      ],
      [
        [35.5, 3.8, 2.5],
        [32.77, 4, 5.52],
      ],
      [
        [38.3, 3.6, -0.5],
        [29.8, 4, -5.6],
      ],
      [
        [42, 4, -6],
        [24.6, 4, -21],
      ],
    ],
    '#604737',
    terrace.put,
  );
  const greens = ['#3d853f', '#598f3d', '#256742', '#286c4a'];
  // A few trunks lean out from alternate banks. Their leaves overlap
  // above the running water, with daylight between the lower branches.
  function riverside(x, z, u, v, top, size) {
    const elbow = [x + (u - x) * 0.33, top * 0.55, z + (v - z) * 0.33];
    rod([x, -3, z], elbow, size * 0.092, '#6b4933', size * 0.064, 7);
    rod(elbow, [u, top, v], size * 0.065, '#775238', size * 0.042, 7);
    crown(put, u, top, v, size, greens);
  }
  riverside(61, -10, 66, -7, 8.7, 7.4);
  riverside(88, 3, 84, -1, 9.5, 8.9);
  riverside(91, -18, 95, -13, 6.4, 8.3);
  riverside(107, 5, 106, 0, 11, 10.1);
  riverside(122, -2, 116, 1, 6.6, 8.8);
  riverside(113, 15, 120, 13, 7.8, 10.5);
  riverside(127, 11, 124, 17, 4.6, 8);
  for (const [x, z, r, y] of [
    [43, -19, 6, 3],
    [-47, -24, 8, 2],
    [-25, -39, 6, 1],
    [13, -42, 5, 1],
    [97, 37, 6, 9],
    [97, 60, 8, 6],
    [101, 13, 6, 5],
  ]) {
    knoll(x, z, r * 0.61, r * 0.51, r * 0.6, '#215d3b', y);
    crown(put, x, y + r * 0.53, z, r, greens);
    crown(put, x + r * 0.55, y + r * 0.22, z - r * 0.3, r * 0.58, greens);
  }
  // Stagger the lower fronds along the waterline and the temple foot.
  for (const [x, z, r, y] of [
    [56, -12, 4.8, 3.4],
    [75, -14, 5, 2.8],
    [81, 3, 4.9, 4],
    [98, -1, 5.5, 3.6],
    [107, -14, 4.7, 1.6],
    [120, -8, 5.3, 0.7],
    [114, 10, 6, 2.1],
    [126, 5, 4.6, 0.6],
    [117, 18, 5, 0.6],
    [-58, -30, 6, 4],
    [-38, -28, 5, 3.5],
    [53, -19, 5, 2.4],
    [-10, -45, 4, 2.75],
    [-13, -43, 5, 3],
    [84, 61, 6, 13.8],
  ]) {
    crown(put, x, y, z, r, greens);
  }
  for (const [x, z, r] of [
    [65, -4, 1.8],
    [76, 4, 1.4],
    [82, -13, 1.9],
    [85, -14, 1.3],
    [93, -4, 1.7],
    [103, -2, 1.5],
    [115, -6, 1.6],
    [116, 7, 1.2],
  ]) {
    const rock = new T.CylinderGeometry(r * 0.54, r * 1.2, r * 1.5, 7);
    put(
      rock
        .scale(1, 0.82, 1.38)
        .rotateX(0.26)
        .rotateZ(0.31 * Math.sin(z)),
      '#777764',
      x,
      -2.68,
      z,
      x,
    );
  }
  // Broad shelf on the far bank, behind the tree house.
  const bluff = [
    [67, 3.4, 18],
    [74, 3.45, 22],
    [73, 3.48, 42],
    [74, 3.46, 62],
  ];
  strip(
    bluff.map(([x, y, z]) => [
      [x, y, z],
      [x + 7, 13.6, z],
    ]),
    '#775641',
    recesses.put,
  );
  const crest = bluff.map(([x, , z]) => [x + 7, 13.6, z]);
  const rimBluff = [
    [89, 12.4, 18],
    [93, 13.5, 22],
    [98, 13, 42],
    [95, 12.9, 62],
  ];
  strip(
    crest.map((p, i) => [p, rimBluff[i]]),
    '#416833',
    terrace.put,
  );
  // Lower the three outer faces in two steps around the trees.
  const brow = [crest[0], ...rimBluff, crest.at(-1)];
  const ledge = [
    [74, 5, 13],
    [94, 6.1, 9],
    [103, 7, 17],
    [109, 6.3, 40],
    [102, 8, 66],
    [79, 5.2, 69],
  ];
  const foot = [
    [70, -7, 16],
    [96, -7, 2],
    [110, -7, 13],
    [116, -7, 40],
    [109, -7, 71],
    [76, -7, 78],
  ];
  strip(
    brow.map((p, i) => [p, ledge[i]]),
    '#517839',
    terrace.put,
  );
  strip(
    ledge.map((p, i) => [p, foot[i]]),
    '#437c3c',
    terrace.put,
  );
  for (const [x, z] of [
    [85, 24],
    [85, 44],
    [91, 57],
  ]) {
    rod([x, 13, z], [x + 0.8, 23, z], 3.2, '#73543a', 1.7, 8);
    crown(put, x, 24, z, 6, ['#367d44', '#457f44', '#5c974a']);
  }
  const basin = water.finish('jungle-pool', false);
  surfaces.shade(basin.material, 'river');
  group.add(basin);
  for (const side of [0, 1]) {
    const shore = pool.map((row) => row[side]);
    strip(
      shore.map(([x, y, z]) => [
        [x, -1, z],
        [x, 3.57, z],
      ]),
      '#594034',
    );
    strip(
      shore.map(([x, y, z]) => [
        [x, 3.57, z],
        [x + (side ? 8 : -5), 3.54, z + (side ? 5 : -6)],
      ]),
      '#543d2f',
    );
  }
  const stoneShelf = batch();
  for (const [x, z, w, h, d] of [
    [-55.7, 104, 3.6, 6.9, 4.1],
    [-50.3, 105.6, 6.9, 10, 8.4],
    [-62.4, 77, 5.5, 9, 6.7],
    [-41, 116, 8, 10, 7.5],
  ]) {
    const boulder = new T.SphereGeometry(1, 8, 5);
    const pos = boulder.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i),
        b = pos.getY(i),
        c = pos.getZ(i);
      const f = 1 + 0.13 * Math.sin(6 * a + 4 * b + 2 * c);
      pos.setXYZ(i, w * (a * f - 0.23 * b), h * (b * f - 0.13), d * (c * f + 0.32 * b));
    }
    boulder.computeVertexNormals();
    stoneShelf.put(boulder, '#85959d', x, 0, z);
  }
  // Side profiles follow the ledges in Group01 primitive 22, leaving
  // two notches for the water. Rear row slopes away from the field.
  const cliff = [
    [-79, 36, 14, -86, 40],
    [-74, 62, 21, -87, 59],
    [-64, 75, 23, -80, 68],
    [-62, 78, 20, -77, 80],
    [-67, 83, 19, -77, 83],
    [-70, 86, 21, -77, 86],
    [-69, 90, 18.9, -75.3, 93],
    [-68, 95, 23, -77.5, 96.5],
    [-65, 98, 25.4, -73, 106.6],
    [-63, 102, 28, -73, 112],
    [-62.8, 104, 26.5, -68.8, 115.6],
    [-62, 106, 22.2, -66, 109.5],
    [-57, 106, 24, -58, 113],
    [-51, 102, 24, -56, 121],
    [-46, 105, 16, -51, 115],
    [-39, 116, 16, -43, 141],
    [-21, 132, 17, -32, 143],
    [-6, 136, 11, -21, 149],
    [21, 135, 7, 24, 146],
    [31, 131, 9, 37, 147],
    [48, 124, 16.6, 44, 143],
    [56, 117, 15, 59, 125],
    [77, 115, 17, 65, 131],
  ];
  const levels = cliff.map(([x, z, h, u, v], i) => [
    [x, -2, z],
    [x + 0.19 * (u - x), 0.46 * h, z + 0.19 * (v - z)],
    [x + 0.64 * (u - x), h * (0.83 + 0.06 * Math.cos(i * 4)), z + 0.64 * (v - z)],
    [u, h, v],
    [u - 8, h * 0.51, v + 5],
    [u - 14, -2, v + 10],
  ]);

  for (let i = 1; i < 6; i++)
    strip(
      levels.map((r) => [r[i], r[i - 1]]),
      ['', '#85959d', '#909fa8', '#98a6ac', '#7c929c', '#5b746c'][i],
      stoneShelf.put,
    );
  const shelf = stoneShelf.finish('jungle-rocks', false);
  surfaces.shade(shelf.material, 'basalt');
  group.add(shelf);
  for (const rows of falls) {
    const [x, , z, dx, dz] = rows.at(-1);
    for (let k = -3; k <= 3; k++) {
      const t = k / 3;
      knoll(x + t * dx, z + t * dz, 1.45, 0.38 + 0.41 * Math.cos(k * 1.8) ** 2, 1.58, '#cae6e6', 0.14);
    }
  }
  // Group01 49, 52 and 54 share the same three-course timber and pins.
  const wood = batch(true);
  function screen(x, z, yaw, w, base, h, posts, sunlit = false) {
    const at = (u, y, v = 0) => [
      x + u * Math.cos(yaw) + v * Math.sin(yaw),
      base + y,
      z - u * Math.sin(yaw) + v * Math.cos(yaw),
    ];
    const bottom = posts === 3 ? 0.69 : 0,
      rise = (h - bottom - 0.45) / 3;
    for (let i = 0; i < 3; i++) {
      const y = bottom + (i + 0.5) * rise;
      const board = new T.BoxGeometry(w, rise - 0.08, 0.76, 4, 3);
      const tint = [];
      const { position, uv } = board.attributes;
      for (let j = 0; j < position.count; j++) {
        const u = position.getX(j),
          v = position.getY(j);
        uv.setXY(j, v + y, u);
        const d = Math.abs(v) > 0.42 * rise ? 0.52 : 1.07;
        tint.push(d, d, d);
        position.setY(j, v - 0.14 * Math.cos((5 * u) / w) + 0.04 * Math.sin((7 * u) / w + i));
      }
      board.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
      board.computeVertexNormals();
      const colors = sunlit ? ['#af9d7d', '#a49376', '#b39e7d'] : ['#857661', '#766955', '#81715b'];
      wood.put(board, colors[i], ...at(0, y), yaw);
    }
    for (let j = 0; j < posts; j++) {
      const u = (j / (posts - 1) - 0.5) * (w - 1.52);
      const upright = new T.BoxGeometry(1.52, h, 0.89);
      const { position, uv } = upright.attributes;
      for (let k = 0; k < position.count; k++) uv.setXY(k, position.getX(k) + u, position.getY(k));
      wood.put(upright, sunlit ? '#ad956e' : '#786953', ...at(u, h / 2, -0.44), yaw);
      for (const y of [bottom + 0.48 * rise, h - 1.28]) {
        box(...at(u, y, -0.91), 0.46, 0.46, 0.12, '#383830', yaw, Math.PI / 4);
        box(...at(u, y, -0.99), 0.11, 0.11, 0.06, '#968467', yaw);
      }
    }
  }
  screen(-38, 77.75, -1.065, 19.83, 0, 6.86, 3);
  screen(41.6, 21.5, Math.PI - 0.944, 19.1, 0, 6.34, 3, true);
  screen(46.93, 87.52, 0.847, 17.62, 3.5, 7.96, 2);

  // Each dugout has two split-log benches under eight short roof planks.
  for (const sign of [-1, 1]) {
    const at = (u, v, y) => [sign * (u + v) * Math.SQRT1_2, y, (u - v) * Math.SQRT1_2];
    const yaw = (-sign * Math.PI) / 4;
    for (let i = 0; i < 8; i++) {
      const u = 15.875 + 1.75 * i;
      const roof = new T.BoxGeometry(1.7, 0.55, 5.3);
      const { position, uv } = roof.attributes;
      for (let k = 0; k < position.count; k++)
        uv.setXY(k, position.getX(k) + position.getY(k) + u, position.getZ(k));
      wood.put(roof, i % 2 ? '#89785e' : '#917f63', ...at(u, 16.94, 4.19), yaw);
    }
    for (const u of [15, 29]) beam(wood, at(u, 14.45, 0), at(u, 14.5, 5.18), 0.43, 0, '#a18963', 6);
    for (const u of [18.8, 25.2]) {
      beam(wood, at(u - 2.96, 17, 0.64), at(u + 2.96, 17, 0.64), 0.4, 0, '#95603b', 7);
      for (const off of [-1.95, 1.95])
        beam(wood, at(u + off, 16.15, 0.19), at(u + off, 17.86, 0.19), 0.21, 0, '#875333', 6);
    }
  }
  // Bridge endpoints in Group01 41 and 79. Both rails follow the deck.
  const yaw = -Math.atan2(47.3, 25.12);
  const bridge = (t, s, h) => [
    33.3 + 25.12 * t + s * 4 * Math.sin(yaw),
    12.35 + 0.66 * t - 12.75 * t * (1 - t) + h,
    -12.1 + 47.3 * t + s * 4 * Math.cos(yaw),
  ];
  for (let j = 0; j < 32; j++) {
    const t = (j + 0.5) / 32;
    const plank = new T.BoxGeometry(1.71, 0.53, 8.13).rotateZ(
      Math.atan((0.66 - 12.75 * (1 - 2 * t)) / 53.55),
    );
    const { position, uv } = plank.attributes;
    for (let k = 0; k < position.count; k++) uv.setXY(k, position.getX(k) + j, position.getZ(k));
    wood.put(plank, j % 2 ? '#8b775b' : '#9d8765', ...bridge(t, 0, -0.26), yaw);
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 16; j++) {
      for (const y of [2.97, 3.43]) rod(bridge(j / 16, s, y), bridge((j + 1) / 16, s, y), 0.16, '#715d49');
      rod(bridge(j / 16, s, 2.97), bridge((j + 0.5) / 16, s, 0.03), 0.17, '#867058');
      rod(bridge((j + 0.5) / 16, s, 0.03), bridge((j + 1) / 16, s, 2.97), 0.17, '#867058');
    }
    for (const t of [0, 1]) rod(bridge(t, s, -0.65), bridge(t, s, 4.1), 0.39, '#735e44');
  }
  for (const s of [-1, 1]) beam(wood, bridge(1, s, -9.66), bridge(1, s, -0.39), 0.54, 0, '#896b4c', 7);
  // The near end is seated in the high terrace.
  strip(
    [
      [
        [27.4, 3.5, -4.5],
        [28.92, 12, -10.1],
      ],
      [
        [38.3, 3.6, -0.5],
        [37.45, 12, -14.66],
      ],
      [
        [44.87, 3.5, 9],
        [39.34, 7.9, -14.2],
      ],
    ],
    '#80614f',
    recesses.put,
  );
  strip(
    [
      [
        [28.92, 12, -10.1],
        [37.45, 12, -14.66],
      ],
      [
        [24.1, 11.7, -20.6],
        [34.31, 11.86, -24.22],
      ],
    ],
    '#497035',
    terrace.put,
  );
  // Grass on the high bank, clear of the end of the walkway.
  strip(
    [
      [
        [24.1, 11.7, -20.6],
        [34.31, 11.86, -24.22],
      ],
      [
        [20, 11.2, -32],
        [34, 11.3, -32],
      ],
    ],
    '#537a37',
    terrace.put,
  );
  for (const [x, z] of [
    [25, -23],
    [32, -27],
  ]) {
    rod([x, 11, z], [x + 0.4, 18.1, z], 2.24, '#805b40', 1.13, 8);
    crown(put, x, 18, z, 5.2, ['#327045', '#48874b', '#50883e']);
  }
  // The cabin's gable faces the diamond at an angle. Stack the cut
  // ends under the ridge, then run the roof boards down to the eaves.
  const angle = 0.489;
  const cabin = (u, y, v) => [
    61.89 + u * Math.cos(angle) + v * Math.sin(angle),
    y,
    40.43 - u * Math.sin(angle) + v * Math.cos(angle),
  ];
  const plank = (u, y, v, w, h, d, ink, tilt = 0) => {
    const geo = new T.BoxGeometry(w, h, d);
    const { position, uv } = geo.attributes;
    for (let k = 0; k < position.count; k++)
      uv.setXY(k, position.getY(k) + y, position.getX(k) + position.getZ(k));
    wood.put(geo, ink, ...cabin(u, y, v), angle, tilt);
  };
  rod([61, 3.4, 41], [61, 12.7, 41], 5.2, '#644634', 3.16, 10);
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7;
    rod([61 + 6 * Math.cos(a), 3.45, 41 + 6 * Math.sin(a)], [61, 8, 41], 0.66, '#654832', 1.83);
  }
  for (let i = 0; i < 11; i++) {
    const a = (tau * i) / 11;
    beam(
      wood,
      [61 + 5 * Math.cos(a), 3.45, 41 + 5 * Math.sin(a)],
      [61 + 3 * Math.cos(a + 0.13), 12.62, 41 + 3 * Math.sin(a + 0.13)],
      0.57,
      0,
      '#75593d',
      5,
    );
  }
  for (let i = -4; i <= 4; i++) plank(0, 12.79, i * 1.44, 15.25, 0.6, 1.4, '#90785b');
  plank(0, 15.35, 0, 8.94, 4.54, 7.12, '#503623');
  for (let i = 0; i < 4; i++) plank(0, 13.66 + i * 1.13, 0, 9.04, 1.06, 7.24, i % 2 ? '#ac895b' : '#99784e');
  for (let i = 0; i < 5; i++) plank(0, 17.9 + 0.78 * i, 0, 9.05, 0.711, 7.83 - 1.42 * i, '#936f48');
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const roof = new T.BoxGeometry(12.05, 0.54, 1.11).rotateX(side * 0.83);
      const { position, uv } = roof.attributes;
      for (let k = 0; k < position.count; k++) uv.setXY(k, i + position.getZ(k), position.getX(k));
      wood.put(
        roof,
        i % 2 ? '#9e7b4a' : '#b18a54',
        ...cabin(0, 21.65 - 4.1 * t, side * (0.67 + 3.68 * t)),
        angle,
      );
    }
  }
  plank(0, 21.65, 0, 12.98, 0.56, 1.52, '#aa804b');
  plank(-4.59, 14.68, 0, 0.25, 3.15, 3.53, '#614931');
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI * i) / 8,
      b = (Math.PI * (i + 1)) / 8;
    rod(
      cabin(-4.73, 16.17 + 1.06 * Math.sin(a), 1.64 * Math.cos(a)),
      cabin(-4.73, 16.17 + 1.06 * Math.sin(b), 1.64 * Math.cos(b)),
      0.21,
      '#69513a',
    );
  }
  for (let i = -2; i <= 2; i++)
    plank(-4.78, 15.1 - 0.09 * i * i, 0.59 * i, 0.23, 4.02 - 0.18 * i * i, 0.57, '#be965e');
  for (const s of [-1, 1])
    for (const y of [15.18, 15.93]) plank(-4.93, y, s * 0.34, 0.08, 0.55, 0.48, '#422f1e');
  // Landing at the ladder extends past the gable.
  plank(-7.57, 12.79, -4.12, 3.08, 0.58, 4.85, '#937654');
  for (const s of [-1, 1])
    rod([52.2, 3.36, 40.2 + s * 1.44], [52.2, 13.63, 40.2 + s * 1.44], 0.16, '#b2965f');
  for (let j = 0; j < 7; j++)
    rod([52.2, 3.75 + j * 1.5, 38.76], [52.2, 3.75 + j * 1.5, 41.64], 0.16, '#a08253');
  const soil = terrace.finish('jungle-shelf', shadows);
  surfaces.shade(soil.material, 'shelf');
  group.add(soil);
  const backs = recesses.finish('dugout-walls', shadows);
  surfaces.shade(backs.material, 'bank');
  group.add(backs);
  const timbers = wood.finish('jungle-timbers', shadows);
  surfaces.shade(timbers.material, 'lumber');
  group.add(timbers);
  // Five casks stacked behind the right palm only (Group01, 67).
  function cask(x, y, z, tilt = 0, angle = 0, r = 2.8) {
    const point = (t) => [
      x + t * Math.sin(tilt) * Math.sin(angle),
      y + t * Math.cos(tilt),
      z + t * Math.sin(tilt) * Math.cos(angle),
    ];
    for (const sign of [-1, 1]) {
      rod(point(0), point(sign * r * 1.18), r, '#995e2e', 0.88 * r, 10);
      for (const d of [0.52, 1.1])
        rod(
          point(sign * r * (d - 0.06)),
          point(sign * r * (d + 0.06)),
          r * (1.04 - 0.1 * d),
          '#514337',
          r * (1.04 - 0.1 * d),
          10,
        );
      rod(point(sign * r * 1.18), point(sign * r * 1.2), r * 0.77, '#bd8443', r * 0.77, 10);
    }
  }
  for (let i = 0; i < 5; i++) {
    const j = i < 3 ? i : i - 2.5;
    cask(25.9 + 4.98 * j, i < 3 ? 6.35 : 11.1, 120.7 - 2.7 * j, Math.PI / 2, 0.5);
  }
  // Group01 sections 43–47. The raised terrace ends outside the fence.
  const stone = ['#958e73', '#9b967d', '#898674', '#a4997f'];
  const rim = '#beb494',
    recess = '#645f4c',
    moss = '#497539';
  box(-60.4, 3.2, 9.7, 17.6, 6.4, 68, recess);
  for (let i = 0; i < 13; i++) {
    const z = -21.68 + 5.23 * i;
    for (let j = 0; j < 3; j++) {
      box(-60.4, 1.24 + j * 2.5, z, 17.65, 2.44, 5.16, stone[(i * 3 + j) % 4]);
    }
  }
  for (let i = 0; i < 5; i++)
    for (let j = 0; j < 6; j++) {
      const h = 7.45 - 0.52 * i;
      // Follow the receding third-base wall as it turns towards the wheel.
      if (i + j > 6) continue;
      box(-50.85 + i * 1.6, h / 2, 14.7 + j * 5.2, 1.6, h, 5.13, stone[(i + 3 * j) % 4]);
    }
  // Broken rear wall, with staggered joints and gaps among the last courses.
  for (let j = 0; j < 4; j++) {
    for (let i = 0; i <= 13; i++) {
      if (i >= 8 && [[9], [8, 11], [9, 12], [11]][j].includes(i)) continue;
      const a = -24.3 + ((i - 0.5 * (j % 2)) * 68) / 13;
      const start = Math.max(-24.3, a),
        end = Math.min(43.7, a + 68 / 13);
      if (end <= start) continue;
      box(-68.2, 8.75 + 2.5 * j, (start + end) / 2, 2, 2.41, end - start - 0.09, stone[(j + i * 3) % 4]);
    }
  }
  // Shadow courses above and below the carved lintel.
  box(-62.55, 17.81, 9.7, 13.3, 0.62, 68, recess);
  box(-62.55, 18.31, 9.7, 13.5, 0.38, 68, rim);
  box(-62.8, 19.79, 9.7, 12.8, 2.58, 67.94, '#827e67');
  box(-62.55, 21.18, 9.7, 13.5, 0.3, 68, recess);
  for (let i = 0; i < 13; i++) {
    const z = -21.68 + i * 5.23;
    box(-62.55, 21.9, z, 13.5, 1.14, 5.18, stone[(i + 1) % 4]);
    if (i % 3 !== 1) box(-56.6, 22.48, z, 1.6, 0.08, 4.75, '#75834a');
  }
  for (let i = 0; i < 26; i++) {
    const z = -23 + i * 2.61;
    put(new T.TorusGeometry(0.64, 0.15, 4, 9, 4.85).rotateY(Math.PI / 2), rim, -56.32, 19.8, z);
    box(-56.26, 19.76, z, 0.36, 0.56, 0.56, '#aaa58a', Math.PI / 2, 0.78);
  }

  function vine(x, y, z, length) {
    const point = (t) => [x + 0.25 * Math.sin(t * 0.81), y - t, z + 0.78 * Math.cos(t * 0.7)];
    for (let i = 0; i < length; i++) {
      rod(point(i), point(i + 1), 0.084, '#325332', 0.095, 4);
      put(frond(1.1, 0.33, 0.65), i % 2 ? moss : '#699041', ...point(i), i % 2 ? 1.15 : -1.15);
    }
  }
  for (const z of [-8.3, 11.7, 31.7]) {
    // Three slender shafts under the projecting stone heads.
    for (let j = 0; j < 5; j++)
      put(new T.CylinderGeometry(1, 1.04, 1.74, 8), stone[j % 4], -54.85, 9 + 1.76 * j, z);
    for (const sign of [-1, 1]) {
      box(-54.85, 12.5 + sign * 4.66, z, 3, 0.68, 3, rim);
      put(
        new T.CylinderGeometry(sign > 0 ? 1.61 : 1.13, sign > 0 ? 1.13 : 1.61, 0.72, 8),
        '#817b61',
        -54.85,
        12.5 + sign * 4.02,
        z,
      );
    }
    vine(-53.77, 16.9, z, 9);
    box(-54.41, 18.92, z, 4.23, 2.86, 3.86, stone[1]);
    box(-52.85, 17.74, z, 3.56, 0.59, 3.14, '#463f30', 0, 0.19);
    box(-53.12, 16.93, z, 3.56, 0.66, 2.86, stone[0], 0, 0.42);
    box(-52.4, 18.68, z, 3.1, 1.36, 3.72, rim, 0, 0.13);
    for (const sign of [-1, 1]) {
      put(new T.CylinderGeometry(0.37, 0.06, 1.52, 5), '#ded1a3', -51.46, 17.47, z + sign * 1.31, 0, -0.24);
      box(-53.45, 19.51, z + sign * 1.93, 1.28, 0.58, 0.28, recess, 0, -0.31);
      box(-53.85, 19.98, z + sign * 1.95, 2.36, 0.55, 0.44, rim, 0, -0.29);
      box(-50.87, 18.87, z + sign * 1.09, 0.21, 0.38, 0.48, recess);
    }
  }
  vine(-55.79, 22.43, 40.2, 5);
  vine(-50.95, 7.5, 7.2, 4);
  // Group01 48. A tilted twelve-sided stone with an open, deep bore.
  const stoneWheel = batch(true);
  const axis = new T.Vector3(0.81374, 0.41248, -0.40948).normalize();
  const rotation = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), axis);
  function wheelPart(geo, ink) {
    const { position, uv } = geo.attributes;
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
    stoneWheel.put(geo.applyQuaternion(rotation), ink, -68.895, 9.996, 53.746);
  }
  for (const side of [-1, 1]) {
    wheelPart(new T.RingGeometry(2.7, 9, 12).translate(0, 0, 3.6 * side), '#93764c');
  }
  wheelPart(new T.CylinderGeometry(9, 9, 7.2, 12, 1, true).rotateX(Math.PI / 2), '#746044');
  wheelPart(new T.CylinderGeometry(2.7, 2.7, 7.2, 12, 1, true).rotateX(Math.PI / 2), '#29291e');
  const wheel = stoneWheel.finish('jungle-wheel', shadows);
  surfaces.shade(wheel.material, 'millstone');
  group.add(wheel);
  // Group01 61. Each of the ten faces spans half a repeat of texture
  // 46. Keep the broad panels, paired pinstripes and gold piping.
  put(new T.CylinderGeometry(14.5, 16, 8, 10).scale(0.91, 1, 1), '#654536', 59, 3.5, 106);
  const red = '#ac3028',
    linen = '#fff2d6',
    gold = '#d6a637';
  const cloth = batch(true);
  const thread = document.createElement('canvas');
  thread.width = 64;
  thread.height = 2;
  const ink = thread.getContext('2d');
  for (const [x, col] of [
    [0, gold],
    [2, red],
    [12, gold],
    [16, linen],
    [26, red],
    [30, gold],
    [34, red],
    [38, linen],
    [48, gold],
    [52, red],
    [62, gold],
  ]) {
    ink.fillStyle = col;
    ink.fillRect(x, 0, 64 - x, 2);
  }
  const weave = new T.CanvasTexture(thread);
  weave.colorSpace = T.SRGBColorSpace;
  weave.wrapS = T.RepeatWrapping;
  function clothPanel(a, b, c, d, repeat = 1) {
    const g = new T.PlaneGeometry(1, 1, repeat * 6, 1);
    const { position, uv } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i);
      const [l, r] = uv.getY(i) ? [c, d] : [a, b];
      position.setXYZ(i, ...l.map((v, k) => v + (r[k] - v) * u));
      uv.setX(i, u * repeat);
    }
    g.computeVertexNormals();
    cloth.put(g, 0xffffff, 0, 0, 0);
  }
  const pole = (j, r, y) => [62.96 + r * Math.cos((j * tau) / 10), y, 110.02 + r * Math.sin((j * tau) / 10)];
  const contours = [
    [6.86, 7.59],
    [6, 10.2],
    [5.76, 12.8],
    [5.76, 18.3],
    [3.34, 20.11],
    [1.7, 21.67],
  ];
  for (let j = 0; j < 10; j++) {
    if (j === 5 || j === 6) continue;
    for (let k = 1; k < contours.length; k++) {
      const l = contours[k - 1],
        h = contours[k];
      clothPanel(pole(j, ...l), pole(j + 1, ...l), pole(j, ...h), pole(j + 1, ...h));
    }
  }
  const awning = [
    [
      [49.33, 17.3, 103.65],
      [53.3, 17.3, 98.18],
    ],
    [
      [49.33, 18.3, 103.65],
      [53.3, 18.3, 98.18],
    ],
    [pole(5, 5.76, 18.3), pole(7, 5.76, 18.3)],
    [pole(5, 3.34, 20.11), pole(7, 3.34, 20.11)],
    [pole(5, 1.7, 21.67), pole(7, 1.7, 21.67)],
  ];
  for (let i = 1; i < awning.length; i++) clothPanel(...awning[i - 1], ...awning[i], 2);
  for (const [x, , z] of awning[0]) rod([x, 7.5, z], [x, 19.5, z], 0.34, '#905e2b');
  const canvas = cloth.finish('jungle-tent', shadows);
  canvas.material.map = canvas.material.emissiveMap = weave;
  canvas.material.emissive.set('#656565');
  group.add(canvas);
  for (let i = 0; i < 5; i++)
    put(
      new T.CylinderGeometry(1.7 - 0.232 * (i + 1), 1.7 - 0.232 * i, 0.265, 10).rotateY(Math.PI / 10),
      i % 2 ? red : linen,
      62.96,
      21.8025 + i * 0.265,
      110.02,
    );
  knoll(63.13, 110.15, 0.8, 0.8, 0.8, '#eab953', 24.38);
  rod([63.1, 22.98, 110.15], [63.1, 23.88, 110.15], 0.55, linen, 0.2);
  box(58.64, 9.42, 106.63, 6.56, 3.8, 2.7, '#885633', Math.PI * 0.3);
  box(58.64, 11.41, 106.63, 6.85, 0.44, 2.97, '#604631', Math.PI * 0.3);
  cask(65.5, 10.5, 100.5, 0, 0, 2.56);
  cask(54, 10.5, 114, 0, 0, 2.56);
  // The paired drums sit below the booth on the right.
  for (const [x, z] of [
    [56, 87],
    [61, 84],
  ]) {
    put(new T.CylinderGeometry(3.1, 2.75, 6.8, 12), '#aa5c20', x, 7, z);
    for (const y of [4.1, 6.1, 9.1]) put(new T.CylinderGeometry(3.12, 3.12, 0.32, 12), '#75421e', x, y, z);
    put(new T.CylinderGeometry(2.77, 3.15, 0.62, 12), '#ffdeb0', x, 10.75, z);
  }
  for (const side of [-1, 1]) {
    rod([side * 13.6, 17.5, 111.5], [side * 29.1, 22.9, 111.5], 0.103, '#ae7942');
    rod([side * 13.6, 9.5, 111.5], [side * 26.8, 5.9, 111.5], 0.103, '#795330');
  }
  group.add(finish('jungle-scenery', shadows));
}

// Bowed cloth at the four Group01 section 42 ties. Keep the hem unlettered.
function banner() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9b4134';
  ctx.fillRect(0, 0, 512, 128);
  const gold = ctx.createLinearGradient(0, 0, 0, 128);
  gold.addColorStop(0, '#c39646');
  gold.addColorStop(0.38, '#dcba59');
  gold.addColorStop(1, '#bc913f');
  ctx.fillStyle = gold;
  ctx.fillRect(13, 12, 486, 104);
  ctx.fillStyle = '#9b4134';
  for (let j = 0; j < 34; j++) {
    const x = 13 + (486 * j) / 34;
    ctx.beginPath();
    ctx.moveTo(x, 116);
    ctx.lineTo(x + 7.15, 103);
    ctx.lineTo(x + 14.3, 116);
    ctx.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const geo = new T.PlaneGeometry(27.3, 8, 12, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i);
    pos.setXY(i, x * (1 - 0.055 * (1 - (y / 4) ** 2)), y * (0.825 + 0.175 * (x / 13.65) ** 2));
  }
  const face = new T.Mesh(geo, new T.MeshBasicMaterial({ map, side: T.DoubleSide, toneMapped: false }));
  face.name = 'jungle-banner';
  face.position.set(0, 13.5, 111.5);
  return face;
}

export function buildJungle(group, shadows, rails, surfaces) {
  const peak = volcano(surfaces);
  scenery(shadows, rails, group, surfaces);
  group.add(peak, waterfall(surfaces), forest(), banner());
  return peak;
}
