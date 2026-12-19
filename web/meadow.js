// Render-only details. Keep the replay, contact points and hazard sheet in field metres.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const meadowBases = [
  [18.797, 19.438],
  [0, 38.781],
  [-18.797, 19.438],
];
const tau = 2 * Math.PI;

// Scale the cutout and the printed face around the same foot.
export function fruitTreePoint(x, y, z) {
  const scale = 1.16;
  return [-20 + (x + 20) * scale, y * scale, 114 + (z - 114) * scale];
}

// Each set of pieces sharing a pivot becomes one draw, including the rail fence.
function batch(fence = false) {
  const pieces = [];
  function put(geo, color, x, y, z, yaw = 0, tilt = 0) {
    geo.rotateZ(tilt).rotateY(yaw).translate(x, y, z);
    if (fence) {
      // Each board has its own UV square. Other cutouts in this batch
      // use the centre of the square to skip the edge shading.
      if (!geo.hasAttribute('uv')) {
        const uv = new Float32Array(geo.attributes.position.count * 2).fill(0.5);
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      }
    } else geo.deleteAttribute('uv');
    const c = new T.Color(color),
      attr = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    for (let i = 0; i < attr.count; i++) attr.setXYZ(i, c.r, c.g, c.b);
    geo.setAttribute('color', attr);
    pieces.push(geo);
  }
  function box(x, y, z, w, h, d, color, yaw, tilt) {
    put(new T.BoxGeometry(w, h, d), color, x, y, z, yaw, tilt);
  }
  function finish(name, shadows) {
    const geo = mergeGeometries(pieces);
    const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = shadows;
    return mesh;
  }
  return { put, box, finish };
}

// Five radial samples follow the shallow arch in Group03. Colour the fibres
// themselves, including the two sloping edges. There is no black underlay.
function lips(surfaces) {
  const positions = [],
    colors = [],
    indices = [];
  function band(x, z, r, w, h, palette) {
    const start = positions.length / 3;
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i * tau) / count;
      for (let j = 0; j < 5; j++) {
        const d = r + w * (j / 2 - 1);
        positions.push(x + d * Math.cos(a), 0.024 + h * [0, 0.66, 1, 0.66, 0][j], z + d * Math.sin(a));
        colors.push(...new T.Color(palette[j]).toArray());
        if (j === 4) continue;
        const u = start + 5 * i + j,
          v = start + 5 * ((i + 1) % count) + j;
        indices.push(u, v, u + 1, v, v + 1, u + 1);
      }
    }
  }
  const turf = ['#58933e', '#65a941', '#6aaf43', '#63a341', '#548e40'];
  band(0, 0, 5.8, 0.6, 0.07, turf);
  for (const [x, z] of meadowBases) band(x, z, 5, 0.6, 0.07, turf);
  band(0, 17.82, 4.93, 0.545, 0.05, ['#e67930', '#ff983a', '#ffad42', '#ff9932', '#eb802e']);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  // The game lights the nap as a continuation of the flat playing surface.
  const up = new Float32Array(positions.length);
  for (let i = 1; i < up.length; i += 3) up[i] = 1;
  geo.setAttribute('normal', new T.BufferAttribute(up, 3));
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  surfaces.shade(material, 'meadow');
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'raised-rims';
  mesh.receiveShadow = true;
  return mesh;
}

// Flower centres measured on Group03. Folded leaves and alternating petals
// share a single vertex-colour buffer, even viewed from behind home plate.
function flowers() {
  const pink = [
    [-13.13, 38.34],
    [-33.25, 58.24],
    [-37.07, 65.45],
    [-26.3, 75.19],
    [25.06, 65.19],
    [34.52, 52.8],
    [35.71, 64.16],
    [17.9, 31.81],
    [19.85, 36.3],
    [40.39, 28.79],
    [35.28, 23.81],
    [-40.33, 22.52],
    [-33.5, 21.38],
    [-46.79, 36.93],
    [48.88, 40.37],
    [-19.57, 48.91],
    [25.24, 79.37],
  ];
  const gold = [
    [-16.18, 34.14],
    [-28.69, 62.23],
    [-43.38, 53.07],
    [40.05, 65.81],
    [40.09, 58.86],
    [12.24, 39.31],
    [41.86, 23.83],
    [-38.07, 29.02],
    [-7.8, 84.5],
  ];
  const points = [],
    colors = [];
  function bloom(x, z, y, r, n, c) {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n + x,
        s = Math.sin(a) * r,
        b = Math.cos(a) * r;
      const root = [x, y, z],
        tip = [x + s, y + r * 0.32, z + b];
      for (const dir of [-1, 1]) {
        points.push(
          ...root,
          ...tip,
          x + 0.67 * s + dir * b * 0.32,
          y + r * 0.17,
          z + 0.67 * b - dir * s * 0.32,
        );
        for (const k of [0.63, 1, 0.94]) colors.push(...new T.Color(c).multiplyScalar(k).toArray());
      }
    }
  }
  for (const group of [pink, gold])
    for (const [x, z] of group) {
      bloom(x, z, 0.03, 0.94, 5, '#408639');
      bloom(x + 1.97 * Math.sin(x), z + 2.1 * Math.cos(x), 0.025, 0.53, 4, '#489337');
      bloom(x, z, 0.15, 0.78, 6, group === pink ? '#ffb8ed' : '#ffc450');
      bloom(x, z, 0.2, 0.24, 5, '#fff5af');
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
}

// Coloured faces and exposed kraft edges are separate faces of every sheet.
// All coordinates are local to the foot of the landmark.
const kraft = '#d3a568',
  cut = '#f0cf87',
  milk = '#fff8e5';
function panels(kit) {
  function face(p, ink) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3));
    g.setIndex(p.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
    g.computeVertexNormals();
    kit.put(g, ink, 0, 0, 0);
  }
  function sheet(front, offset, ink) {
    const back = front.map((p) => p.map((v, i) => v + offset[i]));
    face(front, ink);
    face([...back].reverse(), ink);
    for (let i = 0; i < front.length; i++) {
      const j = (i + 1) % front.length;
      face([front[i], front[j], back[j], back[i]], i % 2 ? cut : kraft);
    }
  }
  return { face, sheet };
}

function mill(shadows) {
  const kit = batch(),
    { box } = kit,
    { face } = panels(kit);
  // Group02, panels 724–728. Six folded faces, with the corner folds
  // clipped short to expose a strip of cardboard at each joint.
  const levels = [
    [-1, 10.75],
    [3.36, 10.6],
    [6.36, 10.38],
    [7.84, 9.7],
    [10.86, 8.22],
    [15.36, 7.12],
    [18.5, 7.12],
    [19.25, 7.12],
    [20.45, 7.38],
    [24.27, 7.38],
    [25.7, 7.05],
    [28.36, 5.06],
    [30.03, 0.79],
  ];
  for (let i = 0; i < 6; i++) {
    const angle = (i * tau) / 6,
      sn = Math.sin(angle),
      cs = Math.cos(angle);
    const point = (u, y, r) => [sn * r + cs * u, y, -cs * r + sn * u];
    const strip = ([y, r], t) => point(t * (0.5 * r - 0.47), y, 0.866 * r);
    for (let j = 1; j < levels.length; j++) {
      const lo = levels[j - 1],
        hi = levels[j];
      const tone = j > 10 ? '#e64330' : j === 3 || j === 7 ? '#bcb496' : j === 1 ? '#d6ceb3' : milk;
      face([strip(lo, -1), strip(hi, -1), strip(hi, 1), strip(lo, 1)], tone);
      const bevel = ([y, r]) => point(0.5 * r + 0.235, y, 0.866 * r - 0.407);
      face([strip(lo, 1), strip(hi, 1), bevel(hi), bevel(lo)], j > 10 ? '#c07d43' : kraft);
    }
    const panel = (y, r, w, h, ink) => box(...point(0, y, r), w, h, 0.24, ink, -angle);
    if (i === 0) {
      panel(2.45, 9.28, 2.96, 5.02, '#ddb47a');
      panel(2.39, 9.43, 2.36, 4.7, '#ac6832');
    }
    for (const [y, r] of [
      [4.32, 9.26],
      [16.16, 6.34],
    ]) {
      if (i === 0 && y < 5) continue;
      panel(y, r, 2.1, 2.78, '#476679');
      panel(y, r + 0.15, 2.2, 0.17, '#f8e8ba');
      panel(y, r + 0.15, 0.17, 2.91, '#f8e8ba');
    }
  }
  box(0, 30.02, 0, 1.35, 0.08, 1.35, '#d73d2d');
  return kit.finish('mill-tower', shadows);
}

// One house, with a long ridge, a lower transverse wing and an entry.
// Derive the gable and both roof faces from the same ridge and eaves.
function cottage(shadows) {
  const kit = batch(),
    { box } = kit,
    { face, sheet } = panels(kit);
  function gable(x, z, w, d, eave, ridge, side) {
    const p = (u, y, v) => (side ? [x + v, y, z - u] : [x + u, y, z + v]);
    const half = w / 2;
    const block = (u, y, v, a, b, c, ink) => box(...p(u, y, v), a, b, c, ink, side ? Math.PI / 2 : 0);
    block(0, (eave - 1) / 2, 0, w, eave + 1, d, milk);
    const over = 0.55;
    const eaveY = eave - (over * (ridge - eave)) / half;
    for (const s of [-1, 1]) {
      const end = (s * d) / 2;
      face([p(-half, eave, end), p(0, ridge, end), p(half, eave, end)], milk);
      const rim = s * (half + over),
        depth = d / 2 + 0.48;
      sheet(
        [p(0, ridge, -depth), p(rim, eaveY, -depth), p(rim, eaveY, depth), p(0, ridge, depth)],
        [0, 0.71, 0],
        '#df4232',
      );

      for (const v of [-1, 1]) {
        block(s * (half - 0.11), eave / 2, v * (d / 2 - 0.1), 0.36, eave + 0.12, 0.42, kraft);
        block(s * w * 0.28, 2.8, v * (d / 2 + 0.035), 1.61, 2.18, 0.14, '#537381');
        block(s * w * 0.28, 2.8, v * (d / 2 + 0.135), 1.66, 0.14, 0.14, '#fff1bd');
        block(s * w * 0.28, 2.8, v * (d / 2 + 0.135), 0.13, 2.2, 0.14, '#fff1bd');
      }
    }
    block(0, 1.84, -d / 2 - 0.1, 1.7, 3.68, 0.25, '#a66d3f');
  }
  gable(5.55, 0.45, 10.69, 22, 4.64, 11.02, false);
  gable(-2.35, 5.24, 9.06, 14.95, 5.78, 8.8, true);
  gable(0.6, -4.55, 5.77, 6.58, 4.7, 7.52, true);
  for (const [x, z, h] of [
    [-6, 5.24, 12.3],
    [5.55, -6.2, 14],
  ]) {
    box(x, h - 3.18, z, 2.08, 6, 2.09, '#d8aa6b');
    box(x, h - 0.32, z, 2.54, 0.64, 2.55, '#e9c488');
    box(x, h, z, 1.73, 0.05, 1.74, '#755032');
  }
  return kit.finish('cottage', shadows);
}

// The same pivot transforms are sampled when baking the overview. Stop
// growing before the crossfade so both render passes have identical footprints.
export function positionVillage(tower, house, distance) {
  const t = T.MathUtils.smoothstep(distance, 180, 785);
  tower.position.set(-50.64 - 9 * t, 0, 122.6 + 14 * t);
  tower.scale.setScalar(1 + 2.42 * t);
  house.position.set(75 + 12 * t, 0, 85 + 5 * t);
  house.scale.setScalar(1 + 1.65 * t);
}

// Low turf apron around the actual diamond. In Studio it sinks back into
// the shared terrain. Playback continues the slope down to its own sea.
function bank(surfaces, explore, shadows) {
  const vertices = [],
    colors = [],
    indices = [];
  const n = 56;
  const stages = explore ? [0, 65, 77, 88, 98, 109, 120] : [0, 65, 77, 88, 98, 109, 120, 134, 143, 149];
  for (const [j, r] of stages.entries())
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n;
      const x = r * Math.sin(a),
        z = 42 + r * Math.cos(a);
      const hill = (u, v, width) => Math.max(0, 1 - ((x - u) ** 2 + (z - v) ** 2) / width ** 2) ** 2;
      // The inner fan must be flat. Raising even one perimeter vertex
      // would push a whole triangle through the markings at centre field.
      const rise =
        2.8 * hill(-80, 114, 28) +
        2.7 * hill(42, 132, 30) +
        1.6 * hill(-85, 49, 28) +
        1.2 * hill(82, 11, 29) +
        1.6 * hill(5, 134, 36);
      const drop = explore ? 0 : 15 * T.MathUtils.smoothstep(r, 119, 149);
      const y = -0.16 + (r <= 65 ? 0 : rise) - drop;
      vertices.push(x, y, z);
      // Let the approach path reach the backstop under the turf apron.
      const fade = explore ? (1 - T.MathUtils.smoothstep(r, 68, 120)) * T.MathUtils.smoothstep(z, -22, -12) : 1;
      colors.push(...new T.Color(r > 135 ? '#a9b79a' : '#77c744').toArray(), fade);
      if (!j) continue;
      const left = j * n + i,
        right = j * n + ((i + 1) % n);
      indices.push(left - n, left, right, right, right - n, left - n);
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    transparent: explore,
    depthWrite: !explore,
  });
  surfaces.shade(material, 'meadow');
  const mesh = new T.Mesh(geo, material);
  mesh.name = 'meadow-bank';
  mesh.renderOrder = -160;
  mesh.receiveShadow = shadows;
  return mesh;
}

export function buildMeadow(group, surfaces, shadows, rails, explore = false) {
  group.add(bank(surfaces, explore, shadows));
  if (!explore) {
    const islet = new T.Mesh(new T.SphereGeometry(1, 28, 12), new T.MeshLambertMaterial({ color: '#75c040' }));
    islet.position.set(-25, -17, 298);
    islet.scale.set(43, 31, 45);
    group.add(islet);
  }
  group.add(lips(surfaces), flowers());
  const tower = new T.Group(),
    house = cottage(shadows);
  tower.name = 'windmill';
  const body = mill(shadows);
  surfaces.shade(body.material, 'paper');
  surfaces.shade(house.material, 'paper');
  tower.add(body);
  positionVillage(tower, house, 0);
  group.add(tower, house);
  const kit = batch(true);
  const { box, finish } = kit;
  const { sheet, face } = panels(kit);
  const posts = new Map();
  for (const [[x, , z], [u, , v]] of rails) {
    const length = Math.hypot(u - x, v - z),
      a = Math.atan2(z - v, u - x);
    if (length < 0.1) continue;
    const out = Math.min(z, v) > 57.9;
    const pen = Math.abs((x + u) / 2) > 20.4 && Math.max(z, v) < 8.4;
    const hi = out ? 4.05 : pen ? 1.47 : 3;
    if (out) {
      const n = Math.ceil(length / 1.17);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n,
          h = hi + (i % 6 === 0 ? 0.34 : 0.085 * Math.sin(4.1 * i + x));
        box(
          x + t * (u - x),
          h / 2 - 0.1,
          z + t * (v - z),
          length / n,
          h + 0.2,
          0.56,
          ['#fff5d9', '#e8dcbd', '#faf2dc', '#f1e7cc'][i % 4],
          a,
        );
      }
    } else {
      for (const y of [0.34, 0.76])
        box((x + u) / 2, hi * y, (z + v) / 2, length + 0.08, hi * 0.29, 0.44, '#d1ad6d', a);
      const n = Math.ceil(length / 4.6);
      // Collision edges run in either direction. Keep the taller post
      // at each shared corner where the low dugout rail meets the fence.
      for (let i = 0; i <= n; i++) {
        const px = x + ((u - x) * i) / n,
          pz = z + ((v - z) * i) / n;
        const key = Math.round(px * 100) + ',' + Math.round(pz * 100);
        if (!posts.has(key) || posts.get(key).hi < hi) posts.set(key, { px, pz, hi, a });
      }
    }
  }
  for (const { px, pz, hi, a } of posts.values()) {
    box(px, hi / 2 - 0.12, pz, 0.62, hi + 0.48, 0.82, '#b59154', a);
  }
  // Die-cut branches and faceted crowns. The exposed edge follows
  // the whole outline, including the V where the two leaves meet.
  for (const [x, z, h, ink, angle] of [
    [-80, 110, 19, '#94bd2c', 0.65],
    [-67, 138, 16, '#ee8a24', 0.19],
    [-87, 79, 14, '#36a499', 0.42],
    [86, 48, 14, '#39a0b1', -0.62],
  ]) {
    const point = (u, v, d = 0) => [
      x + h * (u * Math.cos(angle) + d * Math.sin(angle)),
      h * v,
      z + h * (d * Math.cos(angle) - u * Math.sin(angle)),
    ];
    const thickness = [Math.sin(angle) * 1.24, 0, Math.cos(angle) * 1.24];
    sheet(
      [point(-0.075, -0.08), point(0.072, -0.08), point(0.02, 0.62), point(-0.1, 0.69)],
      thickness,
      '#c98635',
    );
    for (const s of [-1, 1]) {
      sheet(
        [point(-0.04, 0.34), point(s * 0.32, 0.66), point(s * 0.31, 0.76), point(-0.04, 0.51)],
        thickness,
        '#d69239',
      );
      const cx = s * 0.175,
        cy = s > 0 ? 0.89 : 0.74;
      const rim = [
        [-0.25, -0.12],
        [-0.19, -0.235],
        [0.105, -0.26],
        [0.265, -0.07],
        [0.21, 0.14],
        [0.085, 0.24],
        [-0.16, 0.23],
        [-0.27, 0.08],
      ];
      const at = ([u, v]) => point(cx + u, cy + v, -0.1 + s * 0.05 + u * 0.38 * s);
      const center = at([0, 0]);
      for (let i = 0; i < rim.length; i++) {
        const a = at(rim[i]),
          b = at(rim[(i + 1) % rim.length]);
        const back = (p) => p.map((v, k) => v + thickness[k]);
        face([center, a, b], s > 0 ? ink : '#39853e');
        face([back(center), back(b), back(a)], s > 0 ? ink : '#39853e');
        face([a, back(a), back(b), b], cut);
      }
    }
  }
  // Ink on the front face of the fruit sign.
  for (const x of [-13.42, -12.14]) box(...fruitTreePoint(x, 12.1, 113.245), 0.22, 1.17, 0.075, '#793730');
  for (let i = -3; i <= 3; i++)
    box(
      ...fruitTreePoint(-12.77 + i * 0.3, 10.67 + 0.048 * i * i, 113.23),
      0.42,
      0.15,
      0.075,
      '#793730',
      0,
      0.29 * i,
    );
  const boards = finish('board-fence', shadows);
  surfaces.shade(boards.material, 'cardboard');
  group.add(boards);
  return { tower, house };
}
