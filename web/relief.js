import * as T from 'three';

// Width of the shoreline and the height of each plateau are independent.
// Keep a level shelf under every field, including during the camera handoff.
export const decks = {
  'Mario Stadium': 0.35,
  'Peach Garden': 1.25,
  'DK Jungle': 1.32,
  'Bowser Castle': 1.04,
  'Wario Palace': 0.87,
  'Yoshi Park': 0.72,
  'Toy Field': 0.62,
};
const smooth = T.MathUtils.smoothstep;
// Centre of the stream in map units, measured north from the local mesh.
export function northStream(run) {
  return 1.3 + 0.15 * Math.sin(run * 2.3) - 0.75 * smooth(run, 0, 2.8) + 0.53 * smooth(run, 3.8, 6.6);
}
export function buildRelief(ctx, destinations) {
  // Use the SVG alpha before contact shadows are added. Two distance passes
  // provide the same shoreline for the terrain, the surf and the vegetation.
  const size = 512;
  const mask = document.createElement('canvas');
  mask.width = mask.height = size;
  const m = mask.getContext('2d');
  m.drawImage(ctx.canvas, 0, 0, size, size);
  const pixels = m.getImageData(0, 0, size, size).data,
    dist = new Float32Array(size * size);
  for (let i = 0; i < dist.length; i++) dist[i] = pixels[4 * i + 3] > 250 ? 128 : 0;
  for (const s of [1, -1]) {
    for (
      let i = s > 0 ? size + 1 : dist.length - size - 2;
      i >= size + 1 && i < dist.length - size - 1;
      i += s
    ) {
      if (dist[i])
        dist[i] = Math.min(
          dist[i],
          dist[i - s] + 1,
          dist[i - size * s] + 1,
          dist[i - size * s - s] + 1.414,
          dist[i - size * s + s] + 1.414,
        );
    }
  }
  const inland = (x, z) => (dist[Math.floor((z + 26) * 8) * size + Math.floor((x + 32) * 8)] || 0) / 8;
  const [jx, jz] = destinations['DK Jungle'];
  const sites = Object.entries(destinations).filter(([name]) => name !== 'Toy Field');
  const hill = (x, z, rx, rz) => Math.max(0, 1 - (x / rx) ** 2 - (z / rz) ** 2) ** 2;
  function relief(x, z) {
    const d = inland(x, z);
    if (!d) return 0;
    // A rounded grass cap in the channel east of the park.
    if (x > 4.8 && x < 7.25 && z > 8.7 && z < 11.25) {
      const r = Math.hypot((x - 6.06) / 0.94, (z - 10) / 0.97);
      return 0.69 * Math.max(0, 1 - r * r) ** 0.62;
    }
    const beach = hill(x + 11, z - 12, 10, 10);
    let h =
      0.64 +
      0.23 * Math.cos(x * 0.74 + Math.sin(z * 0.7)) +
      0.18 * Math.sin(z * 0.55) +
      0.07 * Math.cos(1.7 * x + z);
    h += 1.03 * hill(x + 14, z + 5, 10, 9) + 1.15 * hill(x + 1, z + 10, 8, 7);
    h += 1.55 * hill(x + 17, z - 20, 7, 5) + 1.05 * hill(x + 19, z - 8, 5, 6);
    h +=
      1.66 * hill(x + 13, z - 17.9, 4, 2.5) +
      1.06 * hill(x + 12, z - 8, 4, 2.5) +
      0.78 * hill(x + 15.2, z - 13, 2.8, 3.3);
    h += 0.91 * hill(x - 18, z - 19, 9, 6) + 0.6 * hill(x - 17, z - 6, 6, 4);
    h += 0.9 * hill(x - 15, z + 8, 10, 8);
    h *= 1 - 0.43 * beach;
    // Dunes either side of the centre-field opening. Keep the slope into
    // the sand long enough to read from the lower camera above the stands.
    h +=
      1.22 * hill(x + 9.1, z - 18.65, 3.4, 2.55) +
      0.92 * hill(x + 8.72, z - 9.6, 2.05, 1.56) +
      0.85 * hill(x + 15.6, z - 10.5, 3.25, 4.1);
    h *= smooth(d, 0, 1.6 + beach * 1.55);
    for (const [name, [u, v]] of sites) {
      const r = Math.hypot(x - u, z - v);
      if (r > 4.4) continue;
      const width = name === 'Mario Stadium' ? 2.26 : name === 'Wario Palace' ? 3 : 2.45;
      h = T.MathUtils.lerp(decks[name], h, smooth(r, width, name === 'Yoshi Park' ? 3.45 : 4.4));
    }
    // Cut below the field outlet, then slope the valley north to the
    // shore. Leave the level deck at home and under the infield alone.
    const east = x - jx,
      south = z - jz;
    if (east > 0.48 && east < 4.35 && south < 2.55) {
      const run = -7.57 - z;
      const width = smooth(east, 0.48, 1.16) * (1 - smooth(east, 3.54, 4.35));
      const valley = smooth(south, -0.5, 0.36) * (1 - smooth(south, 1.68, 2.55));
      const coast = 1 - smooth(Math.abs(x - northStream(run)), 0.46, 1.15);
      const cut = Math.max(width * valley, coast * smooth(run, -1.25, -0.34));
      const bed = (decks['DK Jungle'] - 0.122) * (1 - smooth(run, 0.46, 6.5));
      h = T.MathUtils.lerp(h, bed, cut);
    }
    return Math.max(0, h);
  }

  // Denser around the beaches and river. The outer two strips are open sea.
  const axis = (start, end, lo, hi) => {
    const a = [-190];
    for (let v = start; v <= end; v += v >= lo && v < hi ? 0.48 : 0.75) a.push(v);
    a.push(190);
    return a;
  };
  const xs = axis(-28, 28, -17, 5),
    zs = axis(-17, 31, 4, 19);
  // Resolve the little island with a few extra grid lines.
  for (const [axis, center] of [
    [xs, 6.06],
    [zs, 10],
  ]) {
    const first = axis.findIndex((v) => v > center - 1.18);
    axis.splice(
      first,
      axis.findIndex((v) => v > center + 1.18) - first,
      ...Array.from({ length: 11 }, (_, i) => center + (i - 5) * 0.21),
    );
  }
  const w = xs.length,
    points = [],
    indices = [];
  for (let j = 0; j < zs.length; j++)
    for (let i = 0; i < w; i++) {
      const x = xs[i],
        z = zs[j],
        k = j * w + i;
      points.push(x, relief(x, z), z - 6);
      if (i && j) indices.push(k - w - 1, k - 1, k - w, k - w, k - 1, k);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Draw just the local coastline during close field shots.
  // The perimeter joins the same hazy horizon using a handful of long triangles.
  const fullCount = indices.length;
  const band = (axis, center) =>
    axis.flatMap((v, i) => (i === 0 || i === axis.length - 1 || Math.abs(v - center) < 9 ? [i] : []));
  const ranges = {};
  for (const name of ['Mario Stadium', 'Yoshi Park']) {
    const [mx, mz] = destinations[name],
      start = indices.length;
    const u = band(xs, mx),
      v = band(zs, mz);
    for (let j = 1; j < v.length; j++)
      for (let i = 1; i < u.length; i++) {
        const a = v[j - 1] * w,
          b = v[j] * w;
        indices.push(a + u[i - 1], b + u[i - 1], a + u[i], a + u[i], b + u[i - 1], b + u[i]);
      }
    ranges[name] = { start, count: indices.length - start };
  }
  geometry.setIndex(indices);
  function closeup(name) {
    const range = ranges[name];
    geometry.setDrawRange(range?.start ?? 0, range?.count ?? fullCount);
  }
  // Interpolate on the same triangle the GPU draws, including on slopes.
  function height(x, z) {
    const i = xs.findIndex((t) => t > x) - 1,
      j = zs.findIndex((t) => t > z) - 1;
    const u = (x - xs[i]) / (xs[i + 1] - xs[i]),
      v = (z - zs[j]) / (zs[j + 1] - zs[j]);
    const y = (k) => points[(j * w + i + k) * 3 + 1];
    return u + v <= 1
      ? y(0) * (1 - u - v) + u * y(1) + v * y(w)
      : y(w + 1) * (u + v - 1) + (1 - u) * y(w) + (1 - v) * y(1);
  }
  return { geometry, height, inland, closeup };
}
