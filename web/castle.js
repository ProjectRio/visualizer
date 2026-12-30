import * as T from 'three';
import { batch } from './batch.js';
import { castleTowers } from './castleTowers.js';

// The SVG describes horizontal cuts through the dressed stone. Each colour
// shares a draw with the rest of its material, including the bevels.
function masonry() {
  const positions = [],
    colors = [];
  function vertex(p, y, color, shade = 1) {
    positions.push(p.x, y, p.y);
    colors.push(color.r * shade, color.g * shade, color.b * shade);
  }
  function cap([outer, ...holes], y, color) {
    const points = outer.concat(...holes);
    for (const [a, b, c] of T.ShapeUtils.triangulateShape(outer, holes)) {
      for (const i of [c, b, a]) vertex(points[i], y, color);
    }
  }
  function skirt(top, bottom, height, base, color, light = 1, dark = 0.54) {
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      vertex(top[i], height, color, light);
      vertex(bottom[i], base, color, dark);
      vertex(top[j], height, color, light);
      vertex(bottom[i], base, color, dark);
      vertex(bottom[j], base, color, dark);
      vertex(top[j], height, color, light);
    }
  }
  function finish(group, name, material, shadows) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    material.vertexColors = true;
    material.side = T.DoubleSide;
    const mesh = new T.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = shadows;
    group.add(mesh);
    return mesh;
  }
  // The gate casts the same silhouette as the field inlay. Back the
  // cutouts with dark metal and step the gilded edge forward.
  function gateSeal(loops) {
    const [rim, ...holes] = loops;
    const points = loops.flat();
    function cast(indices, scale, z, tint) {
      const color = new T.Color(tint);
      for (const face of indices)
        for (const i of face) {
          const { x, y } = points[i];
          vertex(new T.Vector2(x * scale, z), 4.98 + (y - 57.1) * scale, color, 0.83 + (y - 46.8) * 0.017);
        }
    }
    const outline = T.ShapeUtils.triangulateShape(rim, []);
    cast(outline, 0.256, -31.74, '#6b4217');
    cast(outline, 0.245, -31.7, '#251914');
    const face = T.ShapeUtils.triangulateShape(rim, holes);
    cast(face, 0.247, -31.66, '#ce852b');
    cast(face, 0.233, -31.615, '#f3b64b');
  }
  return { cap, skirt, gateSeal, finish };
}

// Offset the two meeting edges together so the corner stays watertight.
function outset(points, width) {
  const normals = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    return new T.Vector2(a.y - b.y, b.x - a.x).normalize();
  });
  return points.map((p, i) => {
    const n = normals[i],
      prev = normals[(i + points.length - 1) % points.length];
    return p.clone().addScaledVector(prev.clone().add(n), width / Math.max(0.45, 1 + n.dot(prev)));
  });
}

export function castleField(group, paths, surfaces, shadows, glow) {
  const shapes = {},
    ink = {};
  for (const path of paths) {
    const id = path.userData.node.id;
    shapes[id] = path.subPaths.map((s) => {
      const pts = s.getPoints();
      if (pts[0].equals(pts[pts.length - 1])) pts.pop();
      return pts;
    });
    ink[id] = new T.Color(path.userData.style.fill);
  }
  const stone = masonry(),
    paving = masonry(),
    molten = masonry();
  stone.cap(shapes.deck, 0, ink.deck);
  // Carry the deck through the opening to the two gate towers.
  const landing = [
    [7.424, -15.451],
    [-7.424, -15.451],
    [-7.424, -24.73],
    [-12.8, -24.73],
    [-12.8, -32.31],
    [12.8, -32.31],
    [12.8, -24.73],
    [7.424, -24.73],
  ].map(([x, z]) => new T.Vector2(x, z));
  stone.cap([landing], 0, ink.deck);
  stone.skirt(landing, landing, 0, -3.99, ink.deck);
  paving.gateSeal(shapes.crest);
  // Taper the fractures into the stone. Keep them in the deck batch so
  // they share the same mineral grain, lighting and slab joints.
  for (const line of shapes.fissures ?? []) {
    const left = [],
      right = [];
    for (let i = 0; i < line.length; i++) {
      const d = line[Math.min(i + 1, line.length - 1)].clone().sub(line[Math.max(0, i - 1)]);
      const width = Math.min(0.13, 0.011 * line.length) * (1 - i / line.length);
      const n = new T.Vector2(-d.y, d.x).setLength(width * (0.82 + 0.2 * Math.sin(9 * i)));
      left.push(line[i].clone().add(n));
      right.push(line[i].clone().sub(n));
    }
    stone.cap([left.concat(right.reverse())], 0.025, ink.fissures);
  }
  const pits = shapes.deck.slice(1);
  pits.forEach((edge, i) => {
    const floor = shapes.lava[i];
    stone.skirt(edge, floor, 0, -3.969, new T.Color('#897567'), 0.77, 1.24);
    molten.cap([floor], -3.969, ink.lava);
  });
  const rims = bronzeBands(true);
  const up = new T.Vector3(0, 1, 0);
  for (const id of ['left-rim', 'center-rim', 'right-rim']) {
    const [outer, hole] = shapes[id];
    // The SVG holes wind backwards, starting opposite outer vertex 1.
    // Pair the actual mitres so the studs stay centred through each turn.
    const sides = outer.map((p, i) => {
      const q = hole[(hole.length + 1 - i) % hole.length];
      return new T.Vector3(q.x - p.x, 0, q.y - p.y);
    });
    const corners = outer.map((p) => new T.Vector3(p.x, 0.16, p.y));
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      const count = Math.max(1, Math.round(corners[i].distanceTo(corners[j]) / 2.25));
      rims.band(corners[i], corners[j], sides[i], count, up, sides[j]);
    }
  }
  const metal = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  surfaces.shade(metal, 'castleTrim');
  const rimMesh = new T.Mesh(rims.geometry(), metal);
  rimMesh.name = 'castle-rims';
  rimMesh.receiveShadow = shadows;
  group.add(rimMesh);

  paving.cap(shapes.joints, 0.014, ink.joints);
  for (const id of ['edging', 'pavers', 'bags', 'coping']) {
    const rim = id === 'coping';
    for (const outline of shapes[id]) {
      const p = outline[0];
      const h = rim ? 0.203 : id === 'edging' && p.y > 36 ? 0.18 : 0.156;
      const color = ink[id].clone().multiplyScalar(1 + 0.059 * Math.sin(p.x * 11 + p.y * 5));
      paving.cap([outline], h, color);
      const shoulder = outset(outline, 0.067);
      paving.skirt(outline, shoulder, h, 0.102, color, 1.065, 0.9);
      paving.skirt(shoulder, outset(outline, 0.105), 0.102, 0.005, color, 0.86, 0.67);
    }
  }
  // Section 3, Group02/6. The pitcher's table sits forward of the
  // circular apron. Heights are relative to the slab at -0.204 m.
  let ring = shapes.mound[0],
    level = 0.024,
    ringZ = 17.835;
  for (const [radius, z, y] of [
    [4.11, 17.835, 0.027],
    [2.8, 18.36, 0.28],
    [2, 18.8, 0.356],
    [1.19, 18.94, 0.422],
  ]) {
    const inner = ring.map((p) => new T.Vector2(p.x, p.y - ringZ).setLength(radius).add(new T.Vector2(0, z)));
    paving.skirt(inner, ring, y, level, ink.mound, 1, 0.96);
    ring = inner;
    level = y;
    ringZ = z;
  }
  paving.cap([ring], level, ink.mound);
  const apron = shapes.home[0];
  // The twelve faces turn down towards the outer lip. Ease the cut
  // out at the two narrow notches where the baselines enter the stone.
  const lip = outset(apron, -0.055);
  const top = lip.map((p) =>
    p.clone().multiplyScalar(1 - 0.044 * T.MathUtils.smoothstep(p.length(), 7.16, 7.65)),
  );
  paving.cap([top], 0.139, ink.home);
  paving.skirt(top, lip, 0.139, 0.083, ink.home, 1.04, 0.78);
  paving.skirt(lip, apron, 0.083, 0, ink.home, 0.76, 0.57);
  paving.cap(shapes.inlay.slice(0, 2), 0.176, ink.inlay);
  for (const points of shapes.inlay.slice(2)) {
    const inner = outset(points, -0.14);
    paving.skirt(inner, points, 0.205, 0.174, ink.inlay, 1.23, 0.76);
    paving.cap([inner], 0.205, ink.inlay);
  }
  for (const points of shapes.inlay) paving.skirt(points, outset(points, 0.075), 0.174, 0.1, ink.inlay);
  // The centre medallion and the six arrowheads have shallow facets.
  const center = shapes.plate[0];
  const bevel = outset(center, -0.24);
  paving.skirt(bevel, center, 0.184, 0.15, ink.plate, 1.08, 0.76);
  paving.cap([bevel], 0.184, ink.plate);
  paving.skirt(shapes.plate[0], outset(shapes.plate[0], 0.065), 0.15, 0.1, ink.plate);
  for (let i = 0; i < 2; i++) paving.cap([shapes.boxes[i], shapes.boxes[3 - i]], 0.195, ink.boxes);

  paving.cap(shapes.crest, 0.15, ink.crest);
  for (const loop of shapes.crest) paving.skirt(loop, outset(loop, 0.095), 0.15, 0, ink.crest);
  for (const [part, name, finish] of [
    [stone, 'castle-deck', 'slate'],
    [paving, 'castle-infield', 'paving'],
  ]) {
    const mat = new T.MeshStandardMaterial({ roughness: 0.86 });
    surfaces.shade(mat, finish);
    part.finish(group, name, mat, shadows);
  }
  const lava = new T.MeshBasicMaterial({ toneMapped: false });
  surfaces.shade(lava, 'lava');
  glow?.push(molten.finish(group, 'castle-pits', lava, false));
}

// Use the same rolled edges, inset fasteners and finish on the wall
// and the narrower grate surrounds. Only the latter need exposed sides.
function bronzeBands(grate = false) {
  const scale = grate ? 0.65 : 1;
  const vertices = [],
    colors = [],
    triangles = [];
  function vertex(p, ink) {
    colors.push(...ink.toArray());
    vertices.push(...p.toArray());
    return colors.length / 3 - 1;
  }
  const bronze = new T.Color('#896437'),
    edge = new T.Color('#624526'),
    lip = new T.Color('#a67540'),
    collar = new T.Color('#4c3c28'),
    rim = new T.Color('#806a49'),
    stud = new T.Color('#988e74');
  const folds = [];
  function band(start, end, across, studs, facing, far = across, plane) {
    const line = end.clone().sub(start);
    const normal = new T.Vector3().crossVectors(line, across).normalize();
    // At each return use the opening as the reference for the normal.
    // It faces across the recess instead of towards the infield.
    const winding = normal.dot(facing) < 0 ? -1 : 1;
    normal.multiplyScalar(winding);
    // The small flare at the foot of a jamb changes the geometric
    // normal. Light both halves as one sheet, even across the mitre.
    if (plane) normal.copy(plane);
    const first = vertices.length / 3;
    const point = (u, v, h) =>
      start
        .clone()
        .addScaledVector(line, u)
        .addScaledVector(across, v * (1 - u))
        .addScaledVector(far, v * u)
        .addScaledVector(normal, h < 0 ? h : h * scale);
    let last;
    for (const [v, h, ink] of [
      ...(grate ? [[-0.12, -0.18, edge]] : []),
      [0, 0, edge],
      [0.045, 0.044, lip],
      [0.087, 0.05, bronze],
      [0.115, 0.022, edge],
      [0.14, 0.022, bronze],
      [0.86, 0.022, bronze],
      [0.885, 0.022, edge],
      [0.913, 0.05, bronze],
      [0.955, 0.044, lip],
      [1, 0, edge],
      ...(grate ? [[1.12, -0.18, edge]] : []),
    ]) {
      const j = vertex(point(0, v, h), ink);
      vertex(point(1, v, h), ink);
      if (last !== undefined) triangles.push(last, last + 1, j, j, last + 1, j + 1);
      last = j;
    }
    if (plane) folds.push([first, vertices.length / 3, plane.clone().multiplyScalar(winding)]);
    const along = line.clone().normalize(),
      side = new T.Vector3().crossVectors(normal, along).normalize();
    for (let i = 0; i < studs; i++) {
      const center = point((i + 0.5) / studs, 0.5, 0);
      if (plane && line.y > 0) center.y -= 0.53 * (1 - i / studs);
      const middle = vertex(center.clone().addScaledVector(normal, 0.117 * scale), stud);
      let prev;
      for (const [r, h, ink] of [
        [0.156, 0.105, stud],
        [0.255, 0.058, collar],
        [0.31, 0.023, rim],
      ]) {
        const ring = vertices.length / 3;
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          vertex(
            center
              .clone()
              .addScaledVector(normal, h * scale)
              .addScaledVector(along, r * scale * Math.cos(a))
              .addScaledVector(side, r * scale * Math.sin(a)),
            ink,
          );
          const next = (k + 1) % 8;
          if (prev === undefined) triangles.push(middle, ring + k, ring + next);
          else triangles.push(prev + k, ring + k, prev + next, prev + next, ring + k, ring + next);
        }
        prev = ring;
      }
    }
  }
  function geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.setIndex(triangles);
    g.computeVertexNormals();
    for (const [start, end, n] of folds)
      for (let j = start; j < end; j++) g.attributes.normal.setXYZ(j, n.x, n.y, n.z);
    return g;
  }
  return { band, geometry };
}

// Entry 11, Group04/1. The bronze liner folds over the wall, then
// returns along both jambs. Each fastener sits in its panel's own plane.
function thwompRail(trim, s) {
  const { band, geometry } = bronzeBands();
  const pt = (x, y, z) => new T.Vector3(s * x, y, z);
  const up = pt(0, 1, 0),
    field = pt(-1, 0, -1);
  const run = [
    [26.9, 83.35],
    [36.55, 78.06],
    [45.21, 69.99],
    [52.02, 61.06],
  ];
  const returns = [pt(0.546, 0, 1.169), pt(0.77, 0, 1.05), pt(0.98, 0, 0.87), pt(1.102, 0, 0.67)];
  // The face is one folded strip. Join the two profiles along the
  // diagonal through each inside corner, including both rolled lips.
  const widths = [pt(-1.32, 0, 0.422), pt(0, 0, 0), pt(0, 0, 0), pt(0.7, 0, -1.2)];
  const planes = run.slice(1).map(([x, z], i) => pt(z - run[i][1], 0, run[i][0] - x).normalize());
  const lower = run.map(([x, z], i) => pt(x, 3.84, z).add(widths[i]));
  const mitres = widths.map((w) => pt(0, 1.29, 0).sub(w));
  for (let i = 1; i < run.length; i++) {
    const [x, z] = run[i - 1],
      [u, v] = run[i];
    const a = pt(x, 5.13, z),
      b = pt(u, 5.13, v);
    band(lower[i - 1], lower[i], mitres[i - 1], 4, field, mitres[i], planes[i - 1]);
    // Share the back edge across the mitres to close the band at each bend.
    band(a, b, returns[i - 1], 4, up, returns[i]);
  }
  for (const [i, length] of [
    [0, 5.36],
    [3, 11.74],
  ]) {
    const [x, z] = run[i];
    const width = widths[i];
    const back = returns[i];
    const top = pt(x, 12.13, z);
    band(
      lower[i],
      top.clone().add(width),
      mitres[i],
      3,
      field,
      width.clone().negate(),
      planes[i === 0 ? 0 : 2],
    );
    band(pt(x, 5.13, z), top, back, 2, width.clone().negate());
    band(top, top.clone().add(back.clone().setLength(length)), width, i === 0 ? 2 : 4, up);
  }
  trim.put(geometry(), '#ffffff', 0, 0, 0);
}

export function castleTrim(group, shadows, surfaces, glow) {
  const trim = batch();
  const { box } = trim;
  const cap = '#858564';
  function beam(a, b, y, h, d, color) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      w = Math.hypot(dx, dz);
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2;
    box(x, y, z, w + 0.025, h, d, color, -Math.atan2(dz, dx));
  }
  for (const s of [-1, 1]) {
    thwompRail(trim, s);
    // Separate coping stones on a recessed bed. Keep the gaps closed
    // underneath and follow both returns around the lava posts.
    function coping(a, b, n, y = 12) {
      const point = (i) => [s * (a[0] + ((b[0] - a[0]) * i) / n), a[1] + ((b[1] - a[1]) * i) / n];
      beam(point(0), point(n), y - 0.3, 0.72, 1.05, '#514d40');
      for (let i = 0; i < n; i++)
        beam(
          point(i + 0.017),
          point(i + 0.983),
          y - 0.18,
          0.83,
          1.28,
          y === 12 ? (i % 2 ? '#84836c' : '#8d8a73') : i % 2 ? cap : '#7c7d5d',
        );
    }
    coping([0, 88.99], [8.14, 88.99], 4);
    coping([8.14, 88.99], [17.48, 87.09], 5);
    coping([21.04, 85.41], [25.62, 83.92], 2);
    coping([52.75, 59.84], [54.45, 57.16], 1);
    coping([25.68, -5.77], [34.69, 0.06], 5, 3.2);
    coping([34.69, 0.06], [45.99, 11.62], 8, 3.2);
    coping([45.99, 11.62], [54.59, 25.48], 8, 3.2);
    coping([54.59, 25.48], [54.59, 41.43], 8, 3.2);
  }
  castleTowers(group, trim, surfaces, shadows, glow);
  const detail = trim.finish('castle-trim', shadows);
  surfaces.shade(detail.material, 'castleTrim');
  group.add(detail);
}

// Texture 2 is mirrored at the nose. Draw one half of the resting
// expression, including the thin stripe under each closed eyelid.
function sleepingFace(face) {
  for (const s of [-1, 1]) {
    const socket = (lift, color, z) => {
      const p = new T.Shape();
      p.moveTo(0, 6.72 + lift);
      p.bezierCurveTo(1.05 * s, 7.12 + lift, 1.65 * s, 10.61 + lift, 3.38 * s, 8.37 + lift);
      p.bezierCurveTo(2.05 * s, 9.1 + lift, 2.13 * s, 7.62, 2.22 * s, 6.74);
      p.quadraticCurveTo(2.47 * s, 6.64, 2.75 * s, 6.5);
      p.bezierCurveTo(1.78 * s, 6.58, 1.14 * s, 5.6, 0.53 * s, 6.39);
      p.quadraticCurveTo(0.28 * s, 6.32, 0, 6.33);
      face(p, color, z, 12);
    };
    socket(0.16, '#747e82', -3.65);
    socket(0, '#30323a', -3.68);
    const lid = new T.Shape();
    lid.moveTo(0.63 * s, 6.74);
    lid.bezierCurveTo(0.88 * s, 7.25, 1.51 * s, 7.53, 1.66 * s, 6.98);
    lid.quadraticCurveTo(1.4 * s, 6.55, 0.63 * s, 6.74);
    face(lid, '#575c63', -3.71);
    const edge = new T.Shape();
    edge.moveTo(0.67 * s, 6.54);
    edge.quadraticCurveTo(1.23 * s, 6.41, 1.63 * s, 6.76);
    edge.quadraticCurveTo(1.32 * s, 6.21, 0.67 * s, 6.54);
    face(edge, '#868a8c', -3.72);

    // A shallow centre dip joins the two raised corners. The lower
    // stone lip follows the same curve all the way around the ends.
    function crease(offset, color, z) {
      const p = new T.Shape();
      p.moveTo(0, 5.13 - offset);
      p.quadraticCurveTo(0.35 * s, 5.13 - offset, 1.04 * s, 5.43 - offset);
      p.bezierCurveTo(1.61 * s, 4.91 - offset, 2.23 * s, 4.36 - offset, 2.85 * s, 4.21 - offset);
      p.bezierCurveTo(3.32 * s, 4.29 - offset, 3.15 * s, 3.06 - offset, 2.77 * s, 3.64 - offset);
      p.bezierCurveTo(2.42 * s, 4.06 - offset, 1.65 * s, 4.35 - offset, 1.02 * s, 4.96 - offset);
      p.quadraticCurveTo(0.43 * s, 4.71 - offset, 0, 4.72 - offset);
      face(p, color, z);
    }
    crease(0.48, '#575d62', -3.65);
    crease(0.275, '#747d82', -3.68);
    crease(0, '#303137', -3.71);
  }
}

// Prop bank 22/6. The face is a chamfered octagon on a narrower slab.
// Only the projecting teeth reach the outer 10.82 by 12.14 m bounds.
export function castleBlock(shadows, surfaces, angry) {
  const pieces = batch();
  const face = (path, color, z, segments = 6) => {
    const geometry = new T.ShapeGeometry(path, segments);
    pieces.put(geometry.toNonIndexed(), color, 0, 0, z);
  };
  const slab = (points, z, depth, bevel, color, front) => {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth,
      bevelSegments: 1,
      bevelSize: bevel,
      bevelThickness: bevel,
    });
    // Tint the front cap of the light stone itself. Its outline and
    // the side bevel then meet exactly, even from an oblique view.
    if (front) {
      const light = new T.Color(color),
        dark = new T.Color(front);
      const normals = geometry.attributes.normal;
      const ink = new T.BufferAttribute(new Float32Array(normals.count * 3), 3);
      for (let i = 0; i < normals.count; i++) {
        const c = normals.getZ(i) < -0.999 ? dark : light;
        ink.setXYZ(i, c.r, c.g, c.b);
      }
      geometry.setAttribute('color', ink);
    }
    pieces.put(geometry, front ? '#ffffff' : color, 0, 0, z);
  };
  const outline = [
    [2.86, 1.4],
    [3.8, 2.51],
    [3.8, 9.43],
    [2.86, 10.54],
    [-2.86, 10.54],
    [-3.8, 9.43],
    [-3.8, 2.51],
    [-2.86, 1.4],
  ];
  const granite = '#899395';
  // Taper the rim back towards the two flat faces.
  const profile = [
    [0.97, 1.4],
    [1.42, 0],
    [2.06, 0.13],
    [2.82, 1.25],
    [3.14, 0.44],
    [4.58, 0.57],
    [4.8, 0.91],
    [4.57, 2.38],
    [3.86, 2.78],
    [5.12, 3.31],
    [5.21, 4.06],
    [3.86, 4.92],
    [5.42, 5.72],
  ];
  const mirror = (points, sx, sy) =>
    points
      .slice()
      .reverse()
      .map(([x, y]) => [sx ? -x : x, sy ? 12.1 - y : y]);
  const right = profile.concat(mirror(profile, false, true));

  // Centre teeth bridge the two halves.
  const teeth = [
    ...right,
    [0.34, 12.12],
    [-0.34, 12.12],
    ...mirror(right, true, false),
    [-0.34, 0],
    [0.34, 0],
  ];
  slab(teeth, -2.12, 4.24, 0.055, granite);
  slab(outline, -3.5, 6.89, 0.12, '#919da1', '#646e71');
  if (!angry) {
    sleepingFace(face);
  } else {
    const dark = '#34383e';
    for (const s of [-1, 1]) {
      const brow = (lift, c, z) => {
        const p = new T.Shape();
        p.moveTo(0, 6.6 + lift);
        p.bezierCurveTo(s * 1.27, 7.07 + lift, s * 1.57, 11.42 + lift, s * 3.43, 8.74 + lift);
        p.bezierCurveTo(s * 2.26, 9.58 + lift, s * 2.14, 7.94 + lift, s * 2.31, 7.05 + lift);
        p.lineTo(s * 2.74, 6.86 + lift);
        p.bezierCurveTo(s * 1.76, 6.9 + lift, s * 1.51, 5.91 + lift, s * 0.66, 6.4 + lift);
        p.lineTo(0, 6.42 + lift);
        face(p, c, z);
      };
      brow(0.18, '#7c8789', -3.65);
      brow(0, dark, -3.68);
      const ellipse = (x, y, w, h, color, z) => {
        const path = new T.Shape();
        path.absellipse(x * s, y, w, h, 0, Math.PI * 2, false, s * 0.69);
        face(path, color, z);
      };
      ellipse(1.14, 6.98, 0.79, 0.59, '#48535a', -3.7);
      ellipse(1.07, 6.86, 0.59, 0.46, '#bec5c2', -3.72);
      ellipse(0.89, 6.65, 0.236, 0.273, '#343536', -3.74);
      ellipse(0.8, 6.75, 0.07, 0.068, '#d6d6cc', -3.76);
    }
    const mouth = (extra, c, z) => {
      const p = new T.Shape();
      p.moveTo(0, 5.27 + extra);

      p.bezierCurveTo(1.46, 5.26 + extra, 1.97, 6.42 + extra, 2.56 + extra, 5.86 + extra);
      p.bezierCurveTo(3.17 + extra, 5.23, 3.22 + extra, 2.41 - extra, 2.19, 3.02 - extra);
      p.quadraticCurveTo(1.26, 3.51 - extra, 0, 3.51 - extra);
      p.quadraticCurveTo(-1.26, 3.51 - extra, -2.19, 3.02 - extra);
      p.bezierCurveTo(-3.22 - extra, 2.41, -3.17 - extra, 5.23, -2.56 - extra, 5.86 + extra);
      p.bezierCurveTo(-1.97, 6.42 + extra, -1.46, 5.26 + extra, 0, 5.27 + extra);
      face(p, c, z);
    };
    mouth(0.2, '#757f82', -3.66);
    mouth(0.105, '#485258', -3.69);
    mouth(0, '#2e3033', -3.72);
    for (let i = 0; i < 6; i++) {
      const a = 0.846 * (i - 3) + 0.047,
        b = a + 0.75;
      for (const side of [-1, 1]) {
        const top = (x) => 4.35 + side * (0.65 + 0.117 * x * x);
        const bottom = (x) => 4.35 + side * (0.24 + 0.072 * x * x);
        const p = new T.Shape();
        p.moveTo(a, top(a) - side * 0.14);
        p.quadraticCurveTo(a, top(a), a + 0.13, top(a + 0.13));
        p.lineTo(b - 0.13, top(b - 0.13));
        p.quadraticCurveTo(b, top(b), b, top(b) - side * 0.14);
        p.lineTo(b, bottom(b) + side * 0.12);
        p.quadraticCurveTo(b, bottom(b), b - 0.12, bottom(b - 0.12));
        p.lineTo(a + 0.12, bottom(a + 0.12));
        p.quadraticCurveTo(a, bottom(a), a, bottom(a) + side * 0.12);
        face(p, Math.abs(i - 2.5) > 2 ? '#7d898c' : '#919c9d', -3.74);
      }
    }
    const crease = new T.Shape();
    crease.moveTo(-1, 2.86);
    crease.quadraticCurveTo(0, 3.33, 1, 2.86);
    crease.quadraticCurveTo(0, 3.01, -1, 2.86);
    face(crease, '#465056', -3.73);
  }
  const result = pieces.finish(
    angry ? 'castle-angry' : 'castle-idle',
    shadows,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }),
  );
  result.castShadow = false;
  surfaces?.shade(result.material, 'carving');
  const { normal, color } = result.geometry.attributes;
  for (let i = 0; i < normal.count; i++) {
    const light = 0.64 + 0.265 * Math.abs(normal.getZ(i)) + 0.21 * normal.getY(i) + 0.12 * normal.getX(i);
    color.setXYZ(i, color.getX(i) * light, color.getY(i) * light, color.getZ(i) * light);
  }
  return result;
}

// The collision hull fills the mouth, hands and shoulders. Build the visible
// carving separately, in metres, using the centre and side views of 11/3.
// Cross sections follow the direction of a carving (including curved claws).
export function castleStatue(group, surfaces) {
  const sculpture = batch();
  const stone = '#8d816a',
    highlight = '#958873',
    shade = '#786e5b';
  // Broad forms that occlude the sky. Evaluate the projected solid angle
  // once per vertex, including the recesses under the brow and shell.
  const blockers = [
    [0, 17.9, 89.4, 1.8],
    [0, 21.4, 93.9, 2.25],
    [0, 17, 104, 8],
  ];
  for (const side of [-1, 1]) {
    blockers.push(
      [side * 1.5, 20.62, 90.2, 1.13],
      [side * 1.69, 17.24, 89.6, 1.81],
      [side * 3.1, 17.7, 92.4, 1.4],
      [side * 6, 20.15, 98.35, 2.47],
      [side * 5.1, 16.24, 97.91, 2.32],
      [side * 8, 13.6, 94.6, 2.35],
    );
  }
  function add(geo, c) {
    const n = geo.attributes.normal,
      pos = geo.attributes.position;
    const tint = new Float32Array(n.count * 3);
    for (let i = 0; i < n.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      const nx = n.getX(i),
        ny = n.getY(i),
        nz = n.getZ(i);
      let visibility = 1;
      for (const [u, v, w, r] of blockers) {
        const dx = u - x,
          dy = v - y,
          dz = w - z;
        const facing = nx * dx + ny * dy + nz * dz;
        if (facing <= 0) continue;
        const d2 = dx * dx + dy * dy + dz * dz;
        visibility *= 1 - (0.89 * Math.min(1, (r * r) / d2) * facing) / Math.sqrt(d2);
      }
      // Cool overhead key, light along the far silhouette, and a warmer
      // bounce facing the grate. The cuffs and hands shade into the ledge.
      const key = Math.max(0, -0.48 * nx + 0.82 * ny - 0.31 * nz);
      const rim = Math.pow(Math.max(0, 0.74 * nx + 0.41 * ny + 0.51 * nz), 2);
      const open = visibility * (0.51 + 0.4 * T.MathUtils.smoothstep(y, 11.8, 19));
      const ambient = 0.16 - 0.053 * nz + 0.065 * ny;
      const warmth = Math.max(0, -0.76 * ny - 0.65 * nz) * T.MathUtils.smoothstep(102 - z, 1, 13);
      // The muzzle reflects light into the stone beneath each brow,
      // where the key is occluded by both the forehead and the cheek.
      const socket = Math.hypot(Math.abs(x) - 1.54, y - 19.55, z - 90.95);
      const bounce = 0.145 * (1 - T.MathUtils.smoothstep(socket, 0.8, 2.18)) * (1 - open);
      tint[3 * i] = bounce + open * (ambient + key * 1.08 + rim * 0.96 + warmth * 0.32);
      tint[3 * i + 1] = bounce + open * (ambient + key * 1.07 + rim * 0.94 + warmth * 0.2);
      tint[3 * i + 2] = bounce + open * (ambient * 1.16 + key * 1.13 + rim * 1.08 + warmth * 0.115);
    }
    geo.setAttribute('color', new T.BufferAttribute(tint, 3));
    sculpture.put(geo, c, 0, 0, 0);
  }
  // Join polygonal outlines with broad planes. Soften the lighting across
  // adjacent cuts just enough for the whole carving to read as one stone.
  function loft(c, rings, soften = 0.38) {
    const n = rings[0].length;
    const index = [];
    for (let i = 1; i < rings.length; i++) {
      for (let j = 0; j < n; j++) {
        const k = i * n + j,
          next = i * n + ((j + 1) % n);
        index.push(k - n, next - n, k, k, next - n, next);
      }
    }
    const end = (rings.length - 1) * n;
    for (let j = 1; j < n - 1; j++) index.push(0, j + 1, j, end, end + j, end + j + 1);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(rings.flat(2), 3));
    geo.setIndex(index);
    geo.computeVertexNormals();
    const facets = geo.toNonIndexed();
    facets.computeVertexNormals();
    const normal = new T.Vector3(),
      smooth = new T.Vector3();
    for (let i = 0; i < index.length; i++) {
      normal.fromBufferAttribute(facets.attributes.normal, i);
      smooth.fromBufferAttribute(geo.attributes.normal, index[i]);
      normal.lerp(smooth, soften).normalize();
      facets.attributes.normal.setXYZ(i, normal.x, normal.y, normal.z);
    }
    add(facets, c);
  }
  // Sections start on the symmetry plane and run out to the cheek.
  // A single continuous surface keeps the centre ridge and lip unbroken.
  function profile(c, sections, soften) {
    const full = sections
      .slice(1)
      .reverse()
      .map(([x, ...yz]) => [-x, ...yz])
      .concat(sections);
    loft(
      c,
      full.map(([x, ...yz]) =>
        Array.from({ length: yz.length / 2 }, (_, i) => [x, yz[i * 2], yz[i * 2 + 1]]),
      ),
      soften,
    );
  }
  function carve(c, path, n = 7) {
    const centers = path.map(([x, y, z]) => new T.Vector3(x, y, z));
    let u;
    loft(
      c,
      path.map(([, , , r, depth = r], i) => {
        const axis = centers[Math.min(path.length - 1, i + 1)]
          .clone()
          .sub(centers[Math.max(0, i - 1)])
          .normalize();
        if (!u) u = Math.abs(axis.z) < 0.92 ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0);
        const v = axis.clone().cross(u).normalize();
        u = v.clone().cross(axis).normalize();
        return Array.from({ length: n }, (_, j) => {
          const a = (2 * Math.PI * j) / n;
          return centers[i]
            .clone()
            .addScaledVector(u, r * Math.cos(a))
            .addScaledVector(v, depth * Math.sin(a))
            .toArray();
        });
      }),
    );
  }

  // The rolled lip dips round the neck, rises over the shoulders and
  // sweeps down to the base. Interpolate along the lip, keeping the
  // cross-section faceted so the top and underside catch different light.
  const lip = [
    [0, 21.76, 96.24],
    [2.8, 20.64, 95.92],
    [4.32, 20.05, 96.22],
    [6.02, 20.25, 97.45],
    [7.57, 20.32, 99.43],
    [8.44, 19.2, 101.2],
    [8.6, 16.2, 103.59],
    [7.8, 13.28, 106.34],
    [5.32, 11.34, 109.04],
    [2.64, 10.81, 110.95],
    [0, 10.74, 111.55],
  ];
  const outline = lip
    .concat(
      lip
        .slice(1, -1)
        .reverse()
        .map(([x, y, z]) => [-x, y, z]),
    )
    .reverse();
  const curve = new T.CatmullRomCurve3(
    outline.map((p) => new T.Vector3(...p)),
    true,
  );
  const rim = Array.from({ length: outline.length * 2 }, (_, i) => curve.getPoint(i / (outline.length * 2)));
  function band(scale, y, z) {
    return rim.map((p) => [p.x * scale, y + (p.y - 16.25) * scale, z + (p.z - 103.9) * scale]);
  }
  loft(
    stone,
    [
      band(0.84, 14.83, 102.86),
      band(0.94, 15.1, 102.99),
      band(0.985, 15.58, 103.3),
      band(1, 16.25, 103.9),
      band(0.965, 16.72, 104.21),
      band(0.89, 16.92, 104.15),
      band(0.83, 16.84, 104.11),
    ],
    0.56,
  );
  loft(
    '#887b66',
    [
      band(0.825, 16.42, 103.84),
      band(0.84, 17.38, 104.58),
      band(0.75, 19.22, 105.23),
      band(0.5, 21.64, 106.2),
      band(0.23, 22.85, 107.1),
    ],
    0.62,
  );
  // Group03/0. The eight-sided sockets share a 3.05 m point.
  // Extend their roots into the shell along the measured spine axis.
  function spine(x, y, z, tx, ty, tz) {
    const base = new T.Vector3(x, y, z);
    const axis = new T.Vector3(tx, ty, tz).sub(base).normalize();
    const section = (h, r) => [...base.clone().addScaledVector(axis, h).toArray(), r];
    carve(stone, [section(-1.72, 1.45), section(-0.83, 1.77), section(-0.35, 1.64), section(0, 1.15)], 8);
    carve(highlight, [section(-0.04, 1.15), section(3.05, 0.012)], 8);
  }
  spine(0, 24.33, 100.99, 0, 27.28, 100.19);
  spine(0, 24.17, 106.2, 0, 27.07, 107.16);
  spine(0, 20.88, 110.44, 0, 22.71, 112.88);
  carve(
    shade,
    [
      [0, 4, 102, 5.8, 6.6],
      [0, 9, 102, 6.9, 6.8],
      [0, 12, 102, 6.71, 5.46],
      [0, 15, 102.25, 6.35, 6.45],
      [0, 19.4, 101, 4.6, 5.1],
    ],
    12,
  );
  // The collar slopes down towards the chin. Put the studs between
  // the band corners, with their bases just inside each flat face.
  const neck = new T.Vector3(0, 17.35, 96.2);
  const tilt = new T.Vector3(0, -0.4, 0.9165).normalize();
  const section = (d, r) => [...neck.clone().addScaledVector(tilt, d).toArray(), r];
  carve(shade, [section(-1.56, 3.1), section(0.62, 3.39), section(2.36, 4.56)], 10);
  function radial(a) {
    return new T.Vector3(Math.sin(a), tilt.z * Math.cos(a), -tilt.y * Math.cos(a));
  }
  function collar(d, r) {
    const center = neck.clone().addScaledVector(tilt, d);
    return Array.from({ length: 10 }, (_, i) =>
      center
        .clone()
        .addScaledVector(radial(((0.5 - i) * Math.PI) / 5), r)
        .toArray(),
    );
  }
  loft('#786752', [collar(-0.84, 3.69), collar(-0.73, 3.87), collar(0.73, 3.87), collar(0.84, 3.69)], 0.21);
  for (let i = 0; i < 10; i++) {
    const dir = radial((i * Math.PI) / 5);
    const stud = (d, r) => [...neck.clone().addScaledVector(dir, d).toArray(), r];
    carve('#968871', [stud(3.41, 0.77), stud(3.81, 0.64), stud(4.44, 0.05)], 8);
  }

  // The collision proxy also covered the stone shelf under the hands.
  // Continue the coping back to the statue so the fingers rest on it.
  const shelf = new T.BoxGeometry(24, 1.28, 4.69, 24, 1, 6).translate(0, 11.395, 91.75);
  const edge = shelf.attributes.position;
  const light = new T.BufferAttribute(new Float32Array(edge.count * 3), 3);
  for (let i = 0; i < edge.count; i++) {
    const x = Math.abs(edge.getX(i)),
      z = edge.getZ(i);
    const palm = Math.hypot((x - 8.35) * 0.52, z - 92.38);
    const chin = Math.hypot(x * 0.48, z - 93);
    const open = 0.45 + 0.55 * T.MathUtils.smoothstep(Math.min(palm, chin), 0.32, 2.15);
    light.setXYZ(i, open, open, open);
  }
  shelf.setAttribute('color', light);
  sculpture.put(shelf.toNonIndexed(), '#60564a', 0, 0, 0);
  // Skull and bridge. The eye sockets in the editor are bare recessed
  // planes under the projecting brow, with no separate eyeball spheres.
  profile(stone, [
    [0, 22, 91, 23, 94.9, 20, 97.6, 15, 96.6, 16, 92.5, 18.9, 89.7, 20, 89.55],
    [0.52, 21.8, 91.5, 22.7, 94.8, 19.8, 97.4, 15.3, 96.6, 16, 92.7, 18.95, 90.33, 20, 90.36],
    [1.8, 21.2, 91.9, 22, 94.9, 20, 97.2, 15.5, 96.3, 16.4, 92.5, 18.7, 91.15, 20.5, 91.29],
    [2.8, 20.9, 92.5, 21, 94.8, 19, 96.3, 16.5, 95, 16.5, 93, 18.8, 91.9, 20, 92.1],
    [3.24, 20, 93.6, 20, 94.2, 19.5, 95.1, 18, 94.7, 17.3, 93.5, 18.9, 92.8, 19.4, 93],
  ]);
  // Muzzle. Each row runs from the top ridge back to the cheek, under
  // the lip and up the front. The central keystone projects past both lobes.
  profile(stone, [
    [0, 19.44, 88.32, 18.98, 90.7, 17.2, 92.8, 16.6, 90.6, 16.49, 88.73, 16.75, 87.41, 18.49, 87.04],
    [1.07, 19.02, 88.62, 18.67, 90.9, 17.1, 92.75, 16.28, 90.66, 16.2, 88.79, 16.92, 87.9, 18.32, 87.43],
    [1.34, 18.76, 88.88, 18.63, 90.86, 17.22, 92.41, 16.13, 90.42, 15.74, 89.08, 16.53, 88.27, 17.96, 87.88],
    [2.28, 18.56, 89.3, 19.1, 91.45, 17.66, 92.96, 16.58, 91.1, 16.07, 89.51, 16.58, 88.56, 17.91, 88.1],
    [2.95, 18.44, 90.47, 19.46, 91.97, 17.44, 93.92, 17.29, 92.53, 16.88, 90.79, 16.95, 89.72, 17.72, 88.91],
    [3.54, 18.76, 91.15, 19.43, 92.35, 17.27, 94.4, 16.16, 93.85, 16.73, 92.41, 17.23, 91.66, 17.83, 90.88],
    [4.11, 18.83, 92.04, 19.05, 92.96, 17.63, 94.07, 16.87, 93.42, 17.04, 92.73, 17.63, 92.01, 18.21, 91.61],
  ]);
  // Shallow, folded stone palate between the rows of teeth.
  profile(
    '#70644f',
    [
      [0, 17.18, 93.16, 17.5, 95.65, 13.17, 94.4, 14.14, 92.55, 15.12, 92.94, 15.94, 93.19],
      [0.35, 17.19, 93.29, 17.4, 95.56, 13.41, 94.47, 14.25, 92.65, 15.26, 92.55, 16.06, 93.07],
      [0.64, 17.21, 93.31, 17.32, 95.4, 13.48, 94.51, 14.2, 92.71, 15.4, 92.87, 16.14, 92.97],
      [1.02, 17.49, 93.35, 17.24, 95.27, 13.54, 94.51, 14.4, 93.23, 15.57, 93.36, 16.24, 93.32],
      [1.62, 17.65, 93.36, 17.2, 95.1, 13.65, 94.5, 14.71, 93.28, 15.56, 93.68, 16.32, 93.47],
      [2.76, 17.78, 92.73, 16.86, 94.45, 14.17, 94.43, 15.02, 93.23, 15.58, 93.17, 16.37, 93.04],
    ],
    0.76,
  );
  profile(stone, [
    [0, 14.53, 91.88, 14.39, 94.5, 13.35, 95, 12.69, 92, 13.23, 91.34, 13.94, 91.34],
    [0.88, 14.48, 91.91, 14.42, 94.8, 13.42, 95.1, 12.53, 91.73, 13.23, 91.41, 13.94, 91.43],
    [1.76, 14.38, 92.05, 15.34, 95.2, 13.68, 95.24, 12.53, 92.09, 13.22, 91.7, 13.94, 91.79],
    [2.52, 16.35, 92.88, 17.21, 94.97, 14.18, 95.43, 13.31, 93.65, 13.72, 92.89, 14.73, 92.67],
    [3.03, 17.34, 93.34, 17.44, 94.9, 15.12, 95.03, 14.42, 94.03, 14.84, 93.28, 15.32, 93.04],
  ]);
  // Swept stone crest. The front ridge hooks back at its tip.
  carve(
    stone,
    [
      [0, 21.48, 93.26, 2.03, 1.74],
      [0, 22.5, 93.13, 1.9, 1.26],
      [0, 23.41, 93.26, 1.46, 0.97],
      [0, 24.81, 93.65, 0.82, 0.52],
      [0, 25.68, 94.57, 0.03],
    ],
    7,
  );
  carve(
    stone,
    [
      [0, 21.68, 94.38, 1.75],
      [0, 23.34, 95.11, 1.24],
      [0, 24.07, 96.51, 0.53],
      [0, 24.18, 97.83, 0.01],
    ],
    6,
  );
  for (const side of [-1, 1]) {
    const cut = (c, points, n = 6) =>
      carve(
        c,
        points.map(([x, ...rest]) => [side * x, ...rest]),
        n,
      );
    spine(5.02 * side, 22.78, 102.28, 6.98 * side, 25.12, 102.16);
    spine(5.65 * side, 20.42, 106.83, 8.02 * side, 21.89, 108.08);
    spine(5.06 * side, 16.72, 109.61, 7.24 * side, 16.96, 111.73);
    // Forked ends of the brow and layered locks behind the horn.
    cut(stone, [
      [0.37, 19.57, 89.86, 0.13, 0.14],
      [1.08, 20.18, 90.19, 0.66, 0.49],
      [1.94, 20.89, 90.73, 0.88, 0.81],
      [2.41, 21, 91.49, 0.63, 0.71],
      [2.79, 21.05, 92.48, 0.016],
    ]);
    for (let i = 0; i < 3; i++)
      cut(
        stone,
        [
          [1.68, 21.15 - 0.32 * i, 90.76, 0.53],
          [2.47, 21.45 - 0.4 * i, 91.38, 0.54 - 0.053 * i],
          [2.91, 21.07 - 0.45 * i, 92.59 - 0.35 * i, 0.01],
        ],
        5,
      );
    cut(stone, [
      [1.25, 21.55, 92.74, 0.43],
      [1.65, 22.37, 94.15, 0.75],
      [1.72, 22.04, 95.87, 0.56],
      [1.56, 21.34, 97.83, 0.01],
    ]);
    cut(stone, [
      [2.02, 21.18, 94.42, 0.59],
      [2.42, 21.13, 96.38, 0.55],
      [2.37, 20.84, 98.71, 0.01],
    ]);
    cut(
      highlight,
      [
        [2.37, 20.53, 93.65, 1.13],
        [3.05, 20.88, 93.91, 0.98],
        [3.88, 21.85, 94.09, 0.74],
        [4.18, 22.85, 93.77, 0.45],
        [3.98, 24.03, 92.88, 0.01],
      ],
      7,
    );
    // Three teeth per row on each side. The tips trail the upper
    // roots and lead the lower ones as the rows turn into the cheek.
    for (const [x, y, z, tx, ty, tz] of [
      [1.75, 16.33, 89.86, 1.55, 15.05, 90.39],
      [2.24, 16.94, 90.89, 2, 15.71, 91.54],
      [2.58, 17.68, 91.54, 2.3, 16.52, 92.27],
      [1.32, 13.93, 92.65, 1.12, 15.05, 91.82],
      [1.69, 14.71, 93.66, 1.48, 15.57, 92.57],
      [2.09, 15.91, 93.83, 1.82, 16.57, 92.62],
    ]) {
      // Each fang has a wide chisel face, tapering into a single point.
      const root = new T.Vector3(side * x, y, z),
        tip = new T.Vector3(side * tx, ty, tz);
      const axis = tip.clone().sub(root).normalize();
      const width = new T.Vector3(1, 0, 0);
      const depth = axis.clone().cross(width).normalize();
      width.crossVectors(depth, axis);
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) =>
        root
          .clone()
          .addScaledVector(width, 0.345 * u)
          .addScaledVector(depth, 0.425 * v),
      );
      const points = corners.flatMap((a, i) => [
        ...a.toArray(),
        ...corners[(i + 1) % 4].toArray(),
        ...tip.toArray(),
      ]);
      const tooth = new T.BufferGeometry();
      tooth.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      tooth.computeVertexNormals();
      add(tooth, '#a19277');
    }
    // Shoulder and hip folds emerge from beneath the shell.
    cut(
      shade,
      [
        [2.9, 8, 101, 3.83],
        [5.31, 8, 100.5, 3.32],
        [7.86, 8.16, 99.3, 2.24],
        [9.91, 7.91, 97.8, 1.59],
      ],
      8,
    );

    // Both bands have the same 1.44 m width. The two grips rotate the
    // wrist studs differently, so construct each band in its own plane.
    function cuff(center, first, second) {
      const origin = new T.Vector3(...center);
      const u = new T.Vector3(...first).sub(origin).normalize();
      const axis = u
        .clone()
        .cross(new T.Vector3(...second).sub(origin))
        .normalize();
      const v = axis.clone().cross(u).normalize();
      const at = (dir, d, r) => [...origin.clone().addScaledVector(dir, d).toArray(), r];
      cut(
        '#81745e',
        [at(axis, -0.72, 1.96), at(axis, -0.61, 2.17), at(axis, 0.61, 2.17), at(axis, 0.72, 1.96)],
        10,
      );
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const out = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        cut('#706450', [at(out, 1.81, 0.59), at(out, 2.13, 0.64), at(out, 2.76, 0.016)], 8);
      }
    }
    const dx = side > 0 ? 0.34 : -0.32,
      dy = side > 0 ? 0.21 : -0.23;
    const shoulder = side > 0 ? [6.06, 15.88, 98.04] : [5.99, 15.61, 98.57];
    const wrist = side > 0 ? [8.47, 13.28, 96.14] : [8.29, 12.72, 96.21];
    cut(
      stone,
      [
        [3.66, 16.58, 100.54, 2.15],
        [...shoulder, 1.86],
        [8.1 + dx, 15.26 + dy, 98.1, 1.96],
        [8.3 + dx, 14.44 + dy, 97.24, 1.87],
        [...wrist, 1.61],
        [8.13 + dx, 13.1 + dy, 94.3, 1.46],
      ],
      8,
    );
    if (side > 0) {
      cuff(shoulder, [4.94, 16.35, 95.59], [6.34, 18.61, 96.91]);
      cuff(wrist, [9.98, 14.9, 94.44], [11.15, 13.67, 96.58]);
    } else {
      cuff(shoulder, [6.56, 17.15, 96.11], [7.95, 17.83, 98.65]);
      cuff(wrist, [8.53, 14.92, 94.63], [10.67, 14.03, 96.07]);
    }

    cut(
      stone,
      [
        [8.14 + dx, 13.15 + dy, 95.63, 1.76, 1.32],
        [8.25 + dx, 13.04 + dy, 93.74, 2.23, 1.17],
        [8.28 + dx, 13.31 + dy, 92.87, 1.88, 0.88],
      ],
      7,
    );
    // Different grips on the coping. The left outside claw reaches across
    // the cap, while the right thumb is visible from home plate.
    const grip =
      side < 0
        ? [
            [7.48, 7.05, 6.55, 13.96, 91.62, 12.02],
            [8.37, 8.22, 8, 13.73, 91.23, 11.98],
            [9.24, 10.07, 10.57, 13.24, 91.14, 11.98],
          ]
        : [
            [7.86, 8.03, 8.04, 13.94, 90.96, 12.01],
            [9.12, 9.39, 9.49, 13.75, 91.31, 12.01],
            [10, 10.55, 10.89, 13.31, 91.66, 12.0],
          ];
    for (const [root, knuckle, tip, h, z, base] of grip) {
      cut(stone, [
        [root, 13.11 + dy, 93.76, 0.93],
        [root, h, 92.65, 0.8],
        [knuckle, h - 0.06, z + 0.59, 0.73],
        [knuckle, h - 0.44, z + 0.11, 0.62],
        [(knuckle + tip) / 2, base + 0.55, z - 0.06, 0.49],
        [tip, base, z - 0.11, 0.085],
      ]);
    }
    if (side < 0)
      cut(stone, [
        [7.91, 13.07, 94.14, 0.87],
        [7.06, 12.74, 93.71, 0.69],
        [6.33, 12.12, 93.35, 0.14],
      ]);
    else
      cut(stone, [
        [7.27 + dx, 13.01 + dy, 93.96, 0.98],
        [6.46 + dx, 12.86 + dy, 93.04, 0.78],
        [5.61 + dx, 12.46, 92.34, 0.63],
        [5.33 + dx, 12.09, 91.64, 0.16],
      ]);
  }
  const bust = sculpture.finish(
    'castle-statue',
    false,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false }),
  );
  surfaces.shade(bust.material, 'carving');
  group.add(bust);
}
// Entry 11, Group01. Headings about the actual mountain ring, centred on
// z=28.8 (not on the outfield). Keep the saddle above the statue and the
// high peaks to its left and in the right corner. Interpolate the flank
// between the measured heights with a few broken shelves.
export function castleRange(surfaces) {
  const skyline = [
    [-180, 28],
    [-171, 33],
    [-167, 35],
    [-157, 24],
    [-148, 18],
    [-140, 25],
    [-136, 23],
    [-131, 31],
    [-125, 27],
    [-116, 30],
    [-106, 38],
    [-98, 31],
    [-90, 22],
    [-83, 26],
    [-74, 31],
    [-69, 35],
    [-62, 30],
    [-55, 25],
    [-51, 30],
    [-44, 21],
    [-40, 18],
    [-37, 19],
    [-32, 22],
    [-28, 21],
    [-23, 24],
    [-16, 38.5],
    [-14, 37],
    [-8, 31],
    [-4, 30],
    [0, 30],
    [6, 24],
    [8, 24],
    [11, 26],
    [15, 28],
    [19, 21],
    [22, 20],
    [24, 21],
    [28, 26],
    [32, 28],
    [36, 26],
    [40, 23],
    [44, 24],
    [47, 23],
    [55, 38],
    [58, 34],
    [62, 30],
    [69, 24],
    [75, 28],
    [83, 18],
    [90, 17],
    [97, 22],
    [101, 20],
    [105, 23],
    [111, 20],
    [118, 30],
    [122, 35],
    [125, 33],
    [133, 23],
    [140, 24],
    [148, 28],
    [156, 21],
    [161, 21],
    [165, 28],
    [169, 33],
    [172, 34],
    [180, 28],
  ];
  const positions = [],
    colors = [],
    indices = [];
  const cuts = [
    [94, -17],
    [99, 0],
    [105, 0.4],
    [114, 0.75],
    [124, 1],
    [134, 0.72],
    [165, -17],
  ];
  for (let i = 0; i < skyline.length; i++) {
    const [degrees, height] = skyline[i];
    const a = T.MathUtils.degToRad(degrees);
    for (let j = 0; j < cuts.length; j++) {
      const [radius, level] = cuts[j];
      const offset = Math.sin(a * 17 + j * 2) * 1.54 + Math.cos(11 * a - j) * 0.88;
      const r = radius + offset + 3.5 * Math.sin(a) ** 2;
      const y = level < 0 ? level : height * level + (level === 1 ? 0 : offset * 0.83);
      positions.push(Math.sin(a) * r, y, 28.8 + Math.cos(a) * r);
      const light = 0.74 + 0.195 * Math.sin(15 * a + j * 0.56) + 0.14 * Math.cos(28 * a - j) + 0.18 * level;
      const c = new T.Color('#685b43').multiplyScalar(Math.max(0.37, light));
      colors.push(c.r, c.g, c.b);
      const n = i * cuts.length + j;
      if (i && j) indices.push(n - cuts.length - 1, n - 1, n, n, n - cuts.length, n - cuts.length - 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  const group = new T.Group();
  group.name = 'ridge';
  const rock = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false });
  surfaces.shade(rock, 'crags');
  group.add(new T.Mesh(geo, rock));
  // The sky in section 4 is enclosed by a band of dark clouds.
  const sky = new T.MeshBasicMaterial({ side: T.BackSide, toneMapped: false, fog: false, depthWrite: false });
  surfaces.shade(sky, 'ashSky');
  const dome = new T.Mesh(new T.SphereGeometry(325, 40, 12), sky);
  dome.renderOrder = 100;
  group.add(dome);
  return group;
}
