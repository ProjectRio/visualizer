import * as THREE from 'three';
import { meadowBases } from './meadow.js';
import { MOUND_Z } from './stadium.js';

// Fair/foul boundary azimuth per side, measured from the collision mesh:
// foul-side ground triangles carry the 0x80 flag, so the true painted
// line belongs exactly at the border between flagged and unflagged ground
// — NOT on the 1B/3B base corners, which sit slightly fair of it. Per
// side, the boundary is bracketed between the widest fair centroid and
// the narrowest foul centroid; their midpoint is the line.
function computeFoulAz(json) {
  const fairMax = { right: -Infinity, left: -Infinity };
  const foulMin = { right: Infinity, left: Infinity };
  for (const box of json['Triangle Collections']) {
    for (const coll of box['Triangles']) {
      const pts = coll['Points'];
      const step = coll['CollectionType'] === 0 ? 3 : 1;
      for (let i = 0; i + 2 < pts.length; i += step) {
        const t = pts[i + 2].CollisionType;
        const base = t & 0x0f;
        if (base === 0x02 || base === 0x03 || base === 0x05) continue; // walls / oob / back
        const cx = (pts[i].Point.X + pts[i + 1].Point.X + pts[i + 2].Point.X) / 3;
        const cz = (pts[i].Point.Z + pts[i + 1].Point.Z + pts[i + 2].Point.Z) / 3;
        const r = Math.hypot(cx, cz);
        if (r < 18 || r > 100) continue; // skip the home-plate area + beyond the wall
        const az = Math.atan2(cx, cz);
        if (Math.abs(az) > 1.1) continue;
        const side = az >= 0 ? 'right' : 'left';
        const a = Math.abs(az);
        if ((t & 0xf0) === 0x80) {
          if (a < foulMin[side]) foulMin[side] = a;
        } else if (a > fairMax[side]) fairMax[side] = a;
      }
    }
  }
  const out = {};
  for (const side of ['right', 'left']) {
    let az = null;
    if (foulMin[side] < Infinity && fairMax[side] > -Infinity) {
      az = (foulMin[side] + fairMax[side]) / 2;
    }
    // sanity window (34°–54°); a degenerate read falls back to true 45°
    out[side] = az != null && az > 0.6 && az < 0.95 ? az : Math.PI / 4;
  }
  return out;
}

// Per-azimuth outfield-wall distance profile (game coords, horizontal),
// measured from wall-typed collision triangles. Azimuth 0 = dead center
// field; ±~45° = the foul lines. Used to stop the hero crane at the fence.
export function computeWallProfile(json) {
  const N = 24,
    HALF = Math.PI / 3.2; // wedge slightly wider than fair territory
  const buckets = new Array(N).fill(Infinity);
  const all = [];
  for (const box of json['Triangle Collections']) {
    for (const coll of box['Triangles']) {
      const pts = coll['Points'];
      const step = coll['CollectionType'] === 0 ? 3 : 1;
      for (let i = 0; i + 2 < pts.length; i += step) {
        if ((pts[i + 2].CollisionType & 0x0f) !== 0x02) continue; // wall only
        const cx = (pts[i].Point.X + pts[i + 1].Point.X + pts[i + 2].Point.X) / 3;
        const cz = (pts[i].Point.Z + pts[i + 1].Point.Z + pts[i + 2].Point.Z) / 3;
        const d = Math.hypot(cx, cz);
        if (d < 40) continue; // backstop / dugout walls
        const az = Math.atan2(cx, cz);
        if (Math.abs(az) > HALF) continue;
        const b = Math.min(N - 1, Math.floor(((az + HALF) / (2 * HALF)) * N));
        buckets[b] = Math.min(buckets[b], d);
        all.push(d);
      }
    }
  }
  if (!all.length) return null;
  all.sort((a, b) => a - b);
  return { buckets, half: HALF, median: all[(all.length - 1) >> 1] };
}

// Wall distance (m from home) at a game-coords azimuth: nearest populated
// bucket, falling back to the stadium's median wall distance.
export function wallDistanceAt(wp, az) {
  if (!wp) return null;
  const N = wp.buckets.length;
  const b0 = Math.max(0, Math.min(N - 1, Math.floor(((az + wp.half) / (2 * wp.half)) * N)));
  for (let r = 0; r < N; r++) {
    for (const b of r === 0 ? [b0] : [b0 - r, b0 + r]) {
      if (b >= 0 && b < N && wp.buckets[b] < Infinity) return wp.buckets[b];
    }
  }
  return wp.median;
}

// Visual bags have clipped corners, a tapered shoulder and a shallow
// crown. Dimensions below are measured in metres in the park models.
// Share the three identical bags without changing PyRio's throw targets.
function baseBag(surface, jungleSurfaces) {
  const castle = surface === 'castle',
    wood = surface === 'jungle',
    gold = surface === 'palace',
    toy = surface === 'toy';
  // Half-width, height, corner cut, relative brightness. The base of
  // the bottom course overlaps the playing surface by a few millimetres.
  const courses = castle
    ? [
        [0.515, -0.006, 0.092, 0.45],
        [0.486, 0.11, 0.061, 0.66],
        [0.414, 0.14, 0.017, 0.87],
      ]
    : wood
      ? [
          [0.485, -0.01, 0.012, 0.57],
          [0.46, 0.09, 0.012, 0.75],
          [0.415, 0.16, 0.022, 1],
        ]
      : toy
        ? [
            [0.916, -0.01, 0.13, 0.59],
            [0.753, 0.044, 0.044, 0.94],
          ]
        : [
            [0.52, -0.01, 0.096, 0.57],
            [0.513, 0.052, 0.085, 0.78],
            [0.479, 0.105, 0.065, 0.92],
            [0.34, 0.155, 0.015, 1],
          ];
  const rgb = new THREE.Color(
    castle
      ? '#ece1c0'
      : wood
        ? '#ffa46e'
        : gold
          ? '#ffc442'
          : surface === 'garden'
            ? '#fff6dd'
            : surface === 'meadow'
              ? '#dedde1'
              : '#fffaf3',
  );
  const positions = [],
    colors = [],
    faces = [];
  function vertex(x, y, z, level) {
    positions.push(x, y, z);
    colors.push(level * rgb.r, level * rgb.g, level * rgb.b);
  }
  for (const [w, y, cut, level] of courses) {
    const r = w - cut,
      start = positions.length / 3;
    for (const [x, z] of [
      [w, r],
      [w, -r],
      [r, -w],
      [-r, -w],
      [-w, -r],
      [-w, r],
      [-r, w],
      [r, w],
    ])
      vertex(x, y, z, level);
    if (start)
      for (let j = 0; j < 8; j++) {
        const a = start + j,
          b = start + ((j + 1) % 8);
        faces.push(a - 8, b - 8, a, b - 8, b, a);
      }
  }
  const apex = positions.length / 3;
  vertex(0, castle ? 0.27 : wood ? 0.162 : toy ? 0.046 : 0.18, 0, 1.06);
  for (let i = 0; i < 8; i++) faces.push(apex - 8 + i, apex - 8 + ((i + 1) % 8), apex);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(faces);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (wood) jungleSurfaces?.shade(material, 'baseWood');
  const shape = wood || castle ? geo.toNonIndexed() : geo;
  shape.computeVertexNormals();
  const bag = new THREE.Mesh(shape, material);
  bag.name = 'base-bag';
  return bag;
}

// Visible bases can differ slightly from the game's throwing targets.
export function buildInfield(
  group,
  json,
  theme,
  {
    paint = false,
    classic = false,
    shadows = false,
    jungleSurfaces,
    profile = computeWallProfile(json),
  } = {},
) {
  // Render positions are measured from the visible field. Leave pyrio's
  // throw targets and the actual fair/foul test untouched.
  const meadow = theme.surface === 'meadow';
  const jungle = theme.surface === 'jungle';
  const keep = theme.surface === 'castle' && json.Plan?.authored && !paint && !classic;
  const desert = theme.surface === 'palace';
  const measured =
    (keep || meadow || jungle || desert || theme.surface === 'island' || theme.surface === 'garden') &&
    json.Plan?.authored &&
    !paint &&
    !classic;
  const foulAz = measured ? null : computeFoulAz(json);
  const diamond = json.Diamond;
  const moundZ = diamond?.mound[2] ?? MOUND_Z;
  const infield = theme.infield || {};
  const white = new THREE.MeshLambertMaterial({
    color: measured && jungle ? 0xffac70 : measured && desert ? 0xffebbc : keep ? 0xe5d9b5 : 0xf4f2ea,
    side: THREE.DoubleSide,
  });

  if (measured && jungle) jungleSurfaces?.shade(white, 'baseWood');

  // mound: low dirt cone + rubber, centered on the pitching coordinate. A
  // painted park already shows its own mound (stone at Bowser Castle, the
  // sun emblem at Wario Palace), so there only the rubber is added.
  const toy = theme.surface === 'toy' && !paint && !classic;
  const painted = paint && !!json?.Paint && theme.paint !== false;
  // The authored island plan colours the actual raised collision surface.
  if (!painted && !measured && !toy) {
    const dirt = new THREE.MeshLambertMaterial({ color: infield.mound || 0xb98d5e });
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 3.0, 0.42, 32), dirt);
    mound.castShadow = mound.receiveShadow = shadows;
    mound.position.set(0, 0.21, moundZ);
    group.add(mound);
  }
  const rubber = new THREE.Mesh(
    measured || toy ? new THREE.BoxGeometry(1.54, 0.05, 0.3) : new THREE.BoxGeometry(0.9, 0.06, 0.22),
    white,
  );
  if (keep) rubber.position.set(0, 0.447, 18.52);
  else if (toy) rubber.position.set(0, 0.246, 18.52);
  else if (measured) rubber.position.set(0, 0.246, 18.52);
  else rubber.position.set(0, painted ? 0.06 : 0.46, moundZ);
  group.add(rubber);

  // 1B/2B/3B; corners face the basepaths
  const BASES =
    measured && meadow
      ? meadowBases
      : measured && jungle
        ? [
            [18.797, 19.445],
            [0, 38.789],
            [-18.797, 19.445],
          ]
        : measured
          ? [
              [18.8, 19.456],
              [-0.006, 38.795],
              [-18.805, 19.456],
            ]
          : (diamond?.bases.slice(1).map(([x, , z]) => [x, z]) ?? [
              [18.95, 19.4],
              [0.1, 39],
              [-18.95, 19.4],
            ]);
  const bag =
    measured || toy
      ? baseBag(theme.surface, jungleSurfaces)
      : new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 1.15), white);
  const level = keep ? 0.156 : toy || meadow ? 0.06 : jungle ? 0.013 : desert ? 0.014 : 0.04;
  const anchors = toy
    ? [
        [1.815, 7.09],
        [0, 8.91],
        [-1.815, 7.09],
      ]
    : BASES;
  for (const [x, z] of anchors) {
    const base = bag.clone();
    base.rotation.y = Math.PI / 4;
    base.position.set(x, measured || toy ? level : 0.08, z);
    group.add(base);
  }

  // painted foul lines: out to the outfield wall along each side's TRUE
  // fair/foul boundary (measured from the collision mesh — see
  // computeFoulAz), length from the stadium's wall profile. A thin white
  // strip just above the grass, built along +z inside a group so a
  // Y-rotation aims it down its azimuth; starts past the batter's boxes
  // so it never paints through them.
  // A painted park carries the game's own foul lines, so none are added there.
  const FOUL_START_M = 3.2,
    FOUL_W = 0.24;
  for (const sx of painted || measured ? [] : [1, -1]) {
    const az = sx * (foulAz?.[sx === 1 ? 'right' : 'left'] ?? Math.PI / 4);
    const len = Math.max((wallDistanceAt(profile, az) ?? 95) - FOUL_START_M, 1);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(FOUL_W, len), white);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.05, FOUL_START_M + len / 2);
    const holder = new THREE.Group();
    holder.add(strip);
    holder.rotation.y = az;
    group.add(holder);
  }

  // home plate: proper pentagon — flat edge toward the pitcher (+z), point
  // toward the catcher. Scaled up like the bases so it reads on broadcast.
  // Shape y maps to -z after rotation.x = -PI/2, so front edge = shape -y.
  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.575, -0.35);
  plateShape.lineTo(0.575, -0.35); // flat front edge (faces pitcher)
  plateShape.lineTo(0.575, 0.05);
  plateShape.lineTo(0, 0.62); // point (faces catcher)
  plateShape.lineTo(-0.575, 0.05);
  plateShape.closePath();
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.1, bevelEnabled: false });
  const plateMaterial = measured && desert ? new THREE.MeshLambertMaterial({ color: 0xffc556 }) : white;
  const plate = new THREE.Mesh(plateGeo, plateMaterial);
  plate.rotation.x = -Math.PI / 2;
  const [homeX, , homeZ] = diamond?.bases[0] ?? [0.05, 0, 0.25];
  if (measured) {
    plate.scale.set(1, 1.18, 0.25);
    plate.position.set(0, keep ? 0.196 : 0.026, keep ? 0.735 : 0.751);
  } else plate.position.set(homeX, 0.02, homeZ);
  group.add(plate);

  // batter's boxes flanking the plate. Handedness (from behind home looking
  // at the pitcher): a RIGHT-handed batter stands on the third-base side —
  // 3B is game-x -18.95, which renders screen-LEFT (world X is flipped;
  // 1B at game-x +18.95 renders on the right).
  const [BOX_W, BOX_D, BOX_OFF] = measured ? [1.85, 2.83, 1.765] : [1.35, 2.35, 1.5];
  const makeBox = (gx) => {
    const g = new THREE.Group();
    const hw = BOX_W / 2,
      hd = BOX_D / 2;
    const outlineMat = new THREE.LineBasicMaterial({
      // a painted park has its own chalk boxes: ours only shows for the batter's side
      color: 0xf4f2ea,
      transparent: true,
      opacity: painted || measured ? 0 : 0.5,
    });
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-hw, 0, -hd),
        new THREE.Vector3(hw, 0, -hd),
        new THREE.Vector3(hw, 0, hd),
        new THREE.Vector3(-hw, 0, hd),
      ]),
      outlineMat,
    );
    outline.position.y = 0.035;
    g.add(outline);
    const fillMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(BOX_W * 0.92, BOX_D * 0.92), fillMat);
    fill.rotation.x = -Math.PI / 2;
    fill.position.y = 0.03;
    g.add(fill);
    if (measured) g.position.set(gx, keep ? 0.19 : 0, 0.003);
    else g.position.set(homeX + gx, 0, homeZ + 0.05);
    g.userData = { fillMat, outlineMat, restOpacity: outlineMat.opacity };
    group.add(g);
    return g;
  };
  return {
    Right: makeBox(-BOX_OFF), // third-base side
    Left: makeBox(BOX_OFF), // first-base side
  };
}
