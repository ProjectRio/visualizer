// Challenge Mode geography in map units (east, south). Only the camera and
// overview use this scale. Collision and replay data stay in game metres.
import * as T from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { parkBlend } from './park-blend.js';
import { buildRelief, decks, northStream } from './relief.js';
import { landmarks, toyPlatform } from './landmarks.js';

export const destinations = {
  'Mario Stadium': [-9.94, 13.66],
  'Peach Garden': [-12, -7],
  'DK Jungle': [-1.35, -7.98],
  'Bowser Castle': [15.05, -7.84],
  'Wario Palace': [14.6, 10.02],
  // The game's windmill and pipe mark the edge of their platforms.
  // Center the full-size playing fields on the islands instead.
  'Yoshi Park': [0.48, 10.55],
  'Toy Field': [2.32, 26.35],
};
const SCALE = 46;
// The jungle opens directly onto the island. Leave just enough separation
// to keep the map below the pitch, also when baking down to the miniature.
const defaultClearance = 0.52;
// The lava is four metres below the floor and the miniature grows
// vertically by up to 40%. Leave room for both above the island.
const clearance = (name) => (name === 'Bowser Castle' ? 6.9 : name === 'DK Jungle' ? 0.08 : defaultClearance);

// Build static scenery in one batch, one more per selectable park. Bake the
// sunlight into vertex colors and the soft contact shadows into the SVG atlas.
function scenery(ctx, { height, inland }) {
  let origin = null;
  const shapes = new Map();
  let vertices = [],
    colors = [];
  const light = new T.Vector3(0.48, 0.8, 0.35).normalize();
  const vertex = new T.Vector3(),
    normal = new T.Vector3();
  const matrix = new T.Matrix4(),
    normals = new T.Matrix3();
  const spin = new T.Quaternion(),
    euler = new T.Euler();
  const ink = new T.Color();
  function put(key, create, x, y, z, w, h, d, color, yaw = 0, tilt = 0) {
    if (!shapes.has(key)) shapes.set(key, create());
    const geo = shapes.get(key);
    if (origin) {
      const { name, angle } = origin;
      const [u, v] = destinations[name];
      const c = Math.cos(angle),
        s = Math.sin(angle);
      [x, z] = [u + c * x + s * z, v - s * x + c * z];
      yaw += angle;
      y += decks[name] - (name === 'Toy Field' ? 0.04 : 0);
    }
    spin.setFromEuler(euler.set(0, yaw, tilt, 'YXZ'));
    matrix.compose(vertex.set(x, y, z), spin, normal.set(w, h, d));
    normals.getNormalMatrix(matrix);
    ink.set(color);
    for (let i = 0; i < (geo.index?.count ?? geo.attributes.position.count); i++) {
      const j = geo.index ? geo.index.getX(i) : i;
      vertex.fromBufferAttribute(geo.attributes.position, j).applyMatrix4(matrix);
      normal.fromBufferAttribute(geo.attributes.normal, j).applyNormalMatrix(normals);
      const lit = 0.55 + 0.15 * normal.y + 0.44 * Math.max(0, normal.dot(light));
      vertices.push(vertex.x, vertex.y, vertex.z);
      colors.push(ink.r * lit, ink.g * lit, ink.b * (lit * 0.86 + 0.14));
    }
  }
  const block = (...args) => put('block', () => new T.BoxGeometry(), ...args);
  const dome = (x, y, z, r, h, c) =>
    put(
      r > 0.86 ? 'hill' : 'tree',
      () => (r > 0.86 ? new T.SphereGeometry(1, 12, 8) : new T.IcosahedronGeometry(1, 0)),
      x,
      y,
      z,
      r,
      h,
      r,
      c,
    );
  const cone = (x, y, z, r, top, h, c, n = 9) =>
    put(n + '/' + top, () => new T.CylinderGeometry(top, 1, 1, n), x, y + h / 2, z, r, h, r, c);
  function shadow(x, z, r, w = r * 0.76) {
    ctx.save();
    ctx.translate(x - r * 0.18, z - r * 0.14);
    ctx.scale(r, w);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, '#26375566');
    g.addColorStop(0.64, '#224b5347');
    g.addColorStop(1, '#22404a00');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function batch() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    vertices = [];
    colors = [];
    return new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
    );
  }
  let seed = 543;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const greens = ['#7ed53f', '#51c853', '#29b86a', '#abdc40'];
  function tree(x, z, s, tropical = false) {
    // Use larger crowns on the map so the grove silhouettes survive zooming.
    if (inland(x, z) < 0.32) return;
    const y = height(x, z);
    s = tropical ? 0.36 + 0.32 * s : 0.25 + s * 0.26;
    shadow(x, z, s * 1.06);
    if (tropical) cone(x, y - 0.095, z, 0.069 * s, 0.62, 1.075 * s, '#a66339', 6);
    else block(x, y + 0.29 * s, z, 0.17 * s, 0.8 * s, 0.13 * s, '#a66339');
    if (tropical) {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.4;
        const leaf = (u, v, h) => [
          x + s * (Math.cos(a) * u - Math.sin(a) * v),
          y + s * h,
          z + s * (Math.sin(a) * u + Math.cos(a) * v),
        ];
        const bottom = leaf(0, 0, 0.93),
          tip = leaf(0.97, 0, 0.72 + (i % 2) * 0.18),
          ridge = leaf(0.42, 0, 1.26);
        for (const sign of [-1, 1]) {
          const side = leaf(0.42, sign * 0.22, 1.12);
          ink.set(sign === 1 ? '#99d739' : '#52b637');
          for (const p of [bottom, side, ridge, ridge, side, tip]) {
            vertices.push(...p);
            colors.push(ink.r, ink.g, ink.b);
          }
        }
      }
    } else {
      const c = greens[Math.floor(rand() * 4)];
      dome(x, y + s * 0.94, z, s * 0.78, s * 0.89, c);
    }
  }
  // Rolling headlands, orchard, jungle and the basalt rim.
  for (const [x, z, r, h, c] of [
    [-19, -6, 3, 4, 0x52b94c],
    [-16, -10, 2.1, 5.5, 0x85d548],
    [-13, -11, 2, 3, 0x45c076],
    [-9, -11, 2.4, 4.5, 0x8bd044],
    [-20, 1, 2.1, 3.5, 0x8ecc44],
    [-19, 4, 1.7, 2.5, 0x5ac469],
    [-19, 11, 1.7, 1.8, 0x66c457],
    [-17, 16, 1.35, 1.55, 0x83ce45],
    [-17.9, 20.4, 2.24, 2.82, 0x43be53],
    [-15.3, 21, 1.96, 2.4, 0x81d443],
    [-12.85, 20.6, 1.45, 1.93, 0x58cb45],
    [-20, 18, 1.6, 2.14, 0x6ed445],
    [-6, -11, 2.2, 4.2, 0x249962],
    [3, -10, 2, 4, 0x208578],
    [5, -8, 2.1, 3.3, 0x1d9f64],
    [4, -5, 1.5, 1.9, 0x44bc4a],
  ]) {
    shadow(x, z, r * 1.18);
    dome(x, height(x, z) - 0.24, z, r * 0.83, h * 0.71, c);
  }
  for (const [x, z, rx, rz, n] of [
    [-19, -3, 2.4, 5, 20],
    [-15, -9, 3, 1.2, 10],
    [-14, 1, 2.6, 2.3, 14],
    [-17, 6, 2, 2, 9],
    [-20, 10, 1, 3, 9],
    [-17, 17, 2, 1.3, 9],
    [-9, -1, 1.8, 2, 7],
    [-6, -7, 1.6, 3, 13],
    [3, -7, 1.5, 3, 9],
    [-3, -11, 3, 1, 9],
    [-4, -4, 1.4, 2, 6],
    [5, -2, 1.3, 1, 5],
    [-14, 20, 3.1, 1.3, 17],
    [-19, 19, 2.1, 3, 11],
    [-17, -6, 1.3, 2.6, 9],
    [-8, -4, 1.4, 2.4, 8],
  ])
    for (let i = 0; i < n; i++) {
      const a = i * 2.4,
        r = Math.sqrt((i + 0.5) / n);
      tree(x + rx * r * Math.cos(a), z + rz * r * Math.sin(a), 0.4 + rand() * 0.6);
    }
  for (const [x, z, s] of [
    [-13.25, 11.4, 0.86],
    [-13.6, 10.3, 0.61],
    [-15, 14, 0.73],
    [-13.6, 16.5, 0.85],
    [-7.74, 16.5, 0.8],
    [-7.67, 10.95, 0.72],
    [-7.5, 9.6, 0.56],
    [-12.4, 8.8, 0.9],
    [-13.87, 15.9, 0.84],
    [-14.56, 14.34, 0.78],
    [-7.3, 17.7, 0.61],
    [-8.3, 17.9, 0.8],
    [-11.6, 8.5, 0.52],
    [-6.64, 6.45, 0.66],
    [-4.68, -6, 1.55],
    [-4, -4.7, 1.13],
    [2, -5.3, 1.7],
    [3, -3, 1.32],
    [0.9, -2, 0.88],
    [11, 11, 1.3],
    [11.2, 12, 1],
    [18.3, 8, 1.44],
    [17.9, 12.5, 1],
    [13, 5.8, 1.12],
    [7.9, 1, 1.12],
    [14.5, 6.9, 1.3],
    [10.7, 11.9, 1.2],
    [17.4, 12.7, 1.15],
    [-6.1, -7.6, 1.18],
    [-4.6, -10.45, 1.27],
    [1.86, -9.87, 1.4],
    [4.15, -2.2, 1.13],
  ])
    tree(x, z, s, true);
  for (const [x, z, s] of [
    [-14.25, 15, 0.64],
    [-14.72, 15.6, 0.4],
    [-14.45, 15.75, 0.28],
    [-11.78, 16.57, 0.37],
    [-12.08, 16.82, 0.53],
    [-12.64, 16.93, 0.35],
    [-8.31, 17.6, 0.35],
    [-7.4, 18.4, 0.51],
    [-7.94, 18.2, 0.67],
    [-7.35, 9.56, 0.26],
    [-7.55, 9.88, 0.44],
    [-15.48, 6.9, 0.44],
    [-15.98, 6.48, 0.58],
    [-6.78, 7.13, 0.33],
    [-6.49, 6.92, 0.51],
    [-6.23, 6.56, 0.31],
    [-15.6, 14.6, 0.4],
    [-14, 8, 0.6],
    [-13, 17, 0.3],
    [-7.2, 9, 0.34],
    [-8, 17, 0.33],
  ]) {
    shadow(x, z, s * 1.12);
    cone(x, height(x, z) - s * 0.58, z, s * 0.95, 0.54, s * 1.21, '#cfbca0', 7);
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      r = rand() * 0.24 + 0.16;
    const x = -8.96 + Math.cos(a) * 0.65,
      z = 5.9 + Math.sin(a) * 0.66;
    dome(x, height(x, z), z, r, r * 0.78, '#66bb36');
  }
  for (let i = 0; i < 26; i++) {
    const a = i * 0.213 - 1.15,
      x = 15 + 7.3 * Math.sin(a),
      z = -7.8 + 5.4 * Math.cos(a),
      r = 0.75 + rand() * 0.73;
    // Clear the causeway through the rock rim at the keep entrance.
    if (Math.abs(a + 0.36) < 0.23) continue;
    shadow(x, z, r * 1.4);
    cone(x, height(x, z) - 0.63, z, r, 0.56, r * 1.38 + 0.63, i % 2 ? '#875435' : '#a9633a', 6);
  }
  for (const [x, z, s] of [
    [19.13, 5.16, 1.46],
    [11.5, 17.04, 1.46],
  ]) {
    shadow(x, z, s * 1.45);
    const y = height(x, z);
    cone(x, y - 0.36, z, s * 1.22, 0, s * 1.5, '#f6b146', 4);
    cone(x, y + s * 0.77, z, s * 0.31, 0, s * 0.47, '#ffdd68', 4);
  }
  // The two river crossings and the pier meet the trail endpoints.
  function bridge(x, z, xx, zz, w, wood) {
    const a = -Math.atan2(zz - z, xx - x),
      l = Math.hypot(xx - x, zz - z),
      n = Math.ceil(l * 4);
    const dot = (u, v) => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
    const start = height(x, z) + 0.07,
      end = height(xx, zz) + 0.07;
    const level = (t) => start * (1 - t) + end * t + 0.23 * Math.sin(Math.PI * t);
    for (let i = 0; i < n; i++) {
      const [px, pz] = dot(((i + 0.5) * l) / n, 0),
        h = level((i + 0.5) / n);
      const tilt = Math.atan2(level((i + 1) / n) - level(i / n), l / n);
      block(px, h, pz, (l / n) * 1.03, 0.11, w, i % 2 ? wood : '#f0bd85', a, tilt);
      for (const sign of [-1, 1]) {
        const [u, v] = dot(((i + 0.5) * l) / n, sign * w * 0.44);
        block(u, h + 0.25, v, (l / n) * 1.08, 0.059, 0.06, '#fff0c2', a, tilt);
        if (i % 3 === 0 || i === n - 1) {
          block(u, h * 0.5 + 0.1, v, 0.091, h + 0.46, 0.091, '#995337', a);
          block(u, h + 0.33, v, 0.113, 0.07, 0.113, '#ffe7a9', a);
        }
      }
    }
  }
  bridge(-9.42, 7.66, -2.78, 9.07, 0.66, '#d19464');
  bridge(-0.65, 0.5, 2.32, 0.56, 0.71, '#a05936');
  bridge(-2.4, -3.32, 0.72, -3.63, 0.68, '#a05936');
  // Color along the foot of the hills and the garden path.
  for (const [x, z, r] of [
    [-17, 2, 2.5],
    [-15, -4, 1.7],
    [-8.2, -5, 1.6],
    [-9, 2, 1.3],
    [-17.6, 13, 0.95],
    [-12.8, 18, 0.38],
  ]) {
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        rad = r * Math.sqrt(rand());
      const u = x + rad * Math.cos(a),
        v = z + rad * Math.sin(a);
      ctx.fillStyle = ['#fff6ca', '#ffae6d', '#ff8495'][i % 3];
      ctx.beginPath();
      ctx.arc(u, v, 0.025 + rand() * 0.036, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const [x, z, r, w] of [
    [-13.38, -8.45, 2.27, 1.9],
    [-1.5, -10.52, 2.36, 1.6],
    [2.28, 9.38, 0.58, 0.51],
    [1.32, 12.23, 0.53, 0.46],
    [14.5, -7.85, 3, 2.7],
    [16, 8.4, 2.68, 1.8],
  ])
    shadow(x, z, r, w);
  const anchor = (name) => {
    origin = { name, angle: bearing(name) };
  };
  const brushes = { block, cone, dome, anchor };
  landmarks(brushes);
  const terrain = batch();
  toyPlatform(brushes);
  const toy = batch();
  toy.material.transparent = true;
  toy.material.side = T.DoubleSide;
  toy.material.forceSinglePass = true;
  terrain.material.side = T.DoubleSide;
  terrain.material.transparent = true;
  terrain.material.forceSinglePass = true;
  for (const [name, [x, z]] of Object.entries(destinations)) {
    if (name !== 'Mario Stadium') shadow(x, z, 2.03, 1.86);
  }
  shapes.forEach((g) => g.dispose());
  return { terrain, toy };
}

// Point the centre-field gap at the inlet. Leave all replay coordinates
// untouched and turn the world around the active stadium instead.
// Positive angles turn counterclockwise on the north-up overview.
// Use the same pivot for the mini, its scenery and the camera approach.
const bearings = {
  'Mario Stadium': -Math.PI / 2,
  'Peach Garden': Math.PI / 4,
  'Yoshi Park': -Math.PI / 2,
  'Toy Field': -Math.PI / 4,
  'Bowser Castle': -0.39,
  'Wario Palace': -0.54,
};
const bearing = (name) => bearings[name] ?? 0;
function miniature(name, { vertices, indices }) {
  const positions = [],
    colors = [],
    ink = new T.Color();
  for (let i = 0; i < vertices.length; i += 4) {
    // The studio mirrors X. A half turn aligns the model with map north.
    positions.push(vertices[i] / 4, vertices[i + 1] / 100, 42 - vertices[i + 2] / 4);
    ink.setHex(vertices[i + 3]);
    colors.push(ink.r, ink.g, ink.b);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      toneMapped: false,
      fog: false,
      transparent: true,
      forceSinglePass: true,
    }),
  );
  const [x, z] = destinations[name];
  mesh.position.set(x, decks[name] + clearance(name) / SCALE, z);
  mesh.name = name;
  mesh.rotation.y = bearing(name);
  mesh.scale.setScalar(1 / SCALE);
  return mesh;
}

// At 46 metres per map unit the atlas can only give a path 12 pixels
// across. Sample the centre lines once, then reconstruct edges at the
// current camera resolution. One RG8 texture covers the whole network.
function trailDistances(svg) {
  const size = 1024;
  const texels = size / 32;
  const range = 0.35;
  const data = new Uint8Array(size * size * 2).fill(255);
  function segment(a, b, channel) {
    const u = a.x,
      v = a.y,
      dx = b.x - u,
      dy = b.y - v;
    const lengthSq = dx * dx + dy * dy;
    const pixel = (x) => Math.floor((x + 16) * texels);
    const x0 = Math.max(0, pixel(Math.min(u, b.x) - range)),
      x1 = Math.min(size - 1, pixel(Math.max(u, b.x) + range));
    const y0 = Math.max(0, pixel(Math.min(v, b.y) - range)),
      y1 = Math.min(size - 1, pixel(Math.max(v, b.y) + range));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const px = (x + 0.5) / texels - 16 - u,
          py = (y + 0.5) / texels - 16 - v;
        const t = lengthSq ? T.MathUtils.clamp((px * dx + py * dy) / lengthSq, 0, 1) : 0;
        const d = Math.sqrt((px - t * dx) ** 2 + (py - t * dy) ** 2);
        const i = 2 * (y * size + x) + channel;
        data[i] = Math.min(data[i], Math.round((d * 255) / range));
      }
  }
  const path = svg.getElementById('trails');
  const parsed = new SVGLoader().parse(`<svg>${path.outerHTML}</svg>`);
  for (const sub of parsed.paths[0].subPaths) {
    const points = sub.getPoints(48);
    for (let j = 1; j < points.length; j++) segment(points[j - 1], points[j], 0);
  }
  // The beach approach also carries a row of short round-ended dashes.
  const beach = svg.getElementById('beach-trail');
  const length = beach.getTotalLength();
  for (let d = 0; d < length; d += 0.38)
    segment(beach.getPointAtLength(d), beach.getPointAtLength(d + 0.05), 1);
  // The northern stream can share the southern boardwalk's distance
  // channel. Both are filtered with the same subpixel edge treatment.
  const outlet = (run) => ({ x: northStream(run), y: -7.57 - run });
  for (let i = -4; i < 158; i++) segment(outlet(i / 20), outlet((i + 1) / 20), 1);
  const texture = new T.DataTexture(data, size, size, T.RGFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function ocean(texture, trails, geometry) {
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: {
        atlas: { value: texture },
        trails: { value: trails },
        time: { value: 0 },
        approach: { value: 0 },
        meadow: { value: 0 },
        daylight: { value: 1 },
        reveal: { value: 1 },
      },
      vertexShader: `
      uniform float meadow;
      varying vec2 point; varying vec3 eye; varying vec3 slope; varying float altitude;
      void main(){
        point=position.xz; slope=normal;altitude=position.y;
        // From the diamond the field sits just above sea level. Compress
        // the high map cliffs toward the deck, keeping the island anchored.
        vec3 pos=position;
        float radius=distance(point,vec2(.48,4.55));
        float close=meadow*smoothstep(2.52,3.94,radius);
        float shelf=.56+.65*altitude*(1.-smoothstep(6.75,7.55,radius));
        pos.y=mix(pos.y,shelf-.042*max(0.,radius-7.),close);
        eye=(modelViewMatrix*vec4(pos,1.)).xyz;
        gl_Position=projectionMatrix*vec4(eye,1.);
      }`,
      fragmentShader: `
      uniform sampler2D atlas, trails;
      uniform float time,daylight,reveal,approach,meadow;
      varying vec2 point; varying vec3 eye; varying vec3 slope; varying float altitude;
      vec3 pathColor(vec3 base, vec2 p, vec2 d, float scale, float coverage) {
        float aa = clamp(.62*fwidth(d.r),.0012,.105);
        float sand = 1.-smoothstep(.195-aa,.195+aa,d.r);
        float shoulder = 1.-smoothstep(.232-aa,.232+aa,d.r);
        float boardwalk = step(0.,p.y)*(1.-smoothstep(.14-aa,.14+aa,d.r))*(1.-smoothstep(.25,.32,d.g));
        float studs = step(0.,p.y)*(1.-smoothstep(.06-aa,.06+aa,d.g))*(1.-smoothstep(.06,.17,scale));
        vec3 trail = mix(vec3(1.,.734,.301),vec3(.74,.413,.141),boardwalk);
        trail *= 1.-.1*smoothstep(.105,.205,d.r);
        trail = mix(trail,vec3(1.,.87,.63),studs);
        float land = smoothstep(.94,1.,coverage);
        vec3 rim = mix(base,vec3(.56,.296,.085),shoulder*land*.81);
        return mix(rim,trail,sand*land);
      }
      void main() {
        vec2 p=point;
        vec2 uv=vec2(p.x,-p.y)/64.+.5;
        vec4 land=texture2D(atlas,uv);
        float scale=max(fwidth(p.x),fwidth(p.y));
        vec2 distances=texture2D(trails,(p+vec2(0.,6.))/32.+.5).rg*.35;
        land.rgb=pathColor(land.rgb,p,distances,scale,land.a);
        // Break up reflections at three scales, fading each before it aliases.
        vec2 q=p+.16*vec2(sin(p.y*1.27+time),cos(p.x*.91+.31*p.y));
        float waves=sin(q.y*4.+sin(q.x*.93+time))+cos(q.y*9.+1.4*sin(p.x*2.-time)+time);
        float fleck=smoothstep(1.85,2.,waves)*smoothstep(.12,.84,sin(p.y*7.-p.x*4.+time));
        float tide=sin(q.y*31.+sin(q.x*5.+time)*1.4+time*2.)*sin(p.x*8.-p.y*16.);
        vec3 water=mix(vec3(.019,.26,.86),vec3(.019,.46,.99),.44+.14*cos(p.y*.24)+.06*sin(p.x*.28));
        water+=(.003*waves+.44*fleck)*(1.-smoothstep(.04,.2,scale));
        water+=.15*smoothstep(.83,.98,tide)*(1.-smoothstep(.01,.07,scale));
        // The inlet behind centre field stays at the same world position
        // down to field level. Haze hides the distant shore in the close views.
        float fade=approach*smoothstep(315.,510.,length(eye));
        fade=max(fade,meadow*smoothstep(6.9,7.45,distance(point,vec2(.48,4.55))));
        float knoll=1.-smoothstep(1.,1.25,length(p-vec2(6.06,4.)));
        fade*=1.-knoll;
        vec3 n=normalize(slope);
        float sun=dot(n,normalize(vec3(.47,.79,.39)));
        float scarp=(1.-smoothstep(.72,.91,n.y))*smoothstep(.08,.3,altitude);
        vec3 rock=mix(vec3(.59,.34,.16),vec3(.75,.51,.32),.5+.5*sin(altitude*16.));
        vec3 terra=mix(land.rgb,rock,scarp*.77*(1.-knoll));
        terra*=clamp(.44+.7*sun,.49,1.2);
        terra*=.94+.06*smoothstep(.1,.7,altitude);
        float breaker=sin(p.y*8.+waves+time*1.8);
        water+=.055*(1.+breaker)*smoothstep(.07,.45,land.a)*(1.-smoothstep(.54,.97,land.a))*(1.-fade);
        vec3 rgb=mix(water,terra,land.a*(1.-fade));
        // Follow the low ground to the ocean. Resolve the narrow banks
        // in screen space even when the entire island fits in the view.
        float run=-13.57-p.y;
        float edge=distances.g;
        float softness=clamp(fwidth(edge)*.63,.002,.114);
        if(run>-.18 && run<7.55 && edge<.29) {
          float w=.072+.016*smoothstep(3.8,6.7,run);
          float shallow=smoothstep(4.,7.,run);
          float ink=smoothstep(-.18,.03,run)*(1.-smoothstep(6.6,7.48,run));
          float foam=sin(39.*run-time*4.+sin(83.*edge+run*16.)+sin(p.x*57.));
          vec3 creek=mix(vec3(.009,.066,.085),vec3(.016,.29,.43),smoothstep(0.,3.9,run));
          creek=mix(creek,water,shallow);
          creek*=1.+.13*foam*(1.-smoothstep(.016,.065,scale));
          float bank=1.-smoothstep(w+.022-softness,w+.048+softness,edge);
          vec3 shore=mix(vec3(.036,.14,.07),creek,shallow);
          rgb=mix(rgb,mix(shore,creek,1.-smoothstep(w-softness,w+softness,edge)),ink*bank);
        }
        rgb=mix(rgb,vec3(.07,.40,.68),fade*.72);
        rgb=mix(rgb,vec3(.18,.56,.81),approach*smoothstep(650.,2200.,length(eye)));
        rgb=mix(rgb,vec3(.6,.9,.98),smoothstep(42.,105.,length(p)));
        gl_FragColor=vec4(rgb*mix(vec3(.09,.14,.31),vec3(1.),daylight),reveal);
        #include <colorspace_fragment>
      }`,
      transparent: true,
      depthWrite: true,
    }),
  );
}

export const WORLD_DISTANCE = 3600;
export const DETAIL_LIMIT = 1350;
export const BLEND_START = 790;
const smooth = T.MathUtils.smoothstep;
export async function buildArchipelago() {
  const source = await fetch(new URL('./parks/archipelago.svg', import.meta.url));
  if (!source.ok) throw Error('Missing world map');
  const svg = new DOMParser().parseFromString(await source.text(), 'image/svg+xml');
  const trails = trailDistances(svg);
  // The standalone SVG retains its illustrated trails. Exclude only their
  // paint when rasterising the terrain to avoid a blurred second outline.
  svg.getElementById('trail-paint').remove();
  const image = new Image();
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
  } finally {
    URL.revokeObjectURL(image.src);
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  ctx.setTransform(32, 0, 0, 32, 1024, 832);
  const relief = buildRelief(ctx, destinations);
  const { terrain, toy } = scenery(ctx, relief);
  const parks = {};
  const blend = parkBlend();
  const atlas = new T.CanvasTexture(canvas);
  atlas.colorSpace = T.SRGBColorSpace;
  atlas.anisotropy = 2;
  const sea = ocean(atlas, trails, relief.geometry);
  sea.position.z = 6;
  sea.renderOrder = -200;
  const group = new T.Group();
  group.add(sea, terrain, toy);
  let disposed = false,
    models;
  function loadModels() {
    return (models ??= fetch(new URL('./parks/miniatures.json', import.meta.url))
      .then((response) => {
        if (!response.ok) throw Error('Missing park miniatures');
        return response.json();
      })
      .then((data) => {
        if (disposed) return;
        for (const key of Object.keys(destinations)) {
          parks[key] = miniature(key, data[key]);
          group.add(parks[key]);
        }
      }));
  }
  group.scale.setScalar(SCALE);
  const camera = new T.PerspectiveCamera(),
    target = new T.Vector3(),
    dir = new T.Vector3();
  const projected = new T.Vector3();
  function update({ source, focus, name, distance, night, time }) {
    const [x, z] = destinations[name];
    const high = smooth(distance, DETAIL_LIMIT, WORLD_DISTANCE);
    const pan = smooth(distance, 850, WORLD_DISTANCE);
    const transition = smooth(distance, 180, 1150);
    relief.closeup(distance <= 175 ? name : null);
    const intro = name === 'Mario Stadium' || name === 'Yoshi Park' ? 1 : smooth(distance, 175, 390);
    const yaw = bearing(name);
    const cos = Math.cos(yaw),
      sin = Math.sin(yaw);
    group.rotation.y = Math.PI - yaw;

    group.position.set(
      (cos * x - sin * z) * SCALE,
      -clearance(name) - decks[name] * SCALE,
      42 + (sin * x + cos * z) * SCALE,
    );
    group.visible = intro > 0;
    const uniforms = sea.material.uniforms;
    uniforms.reveal.value = intro;
    const yoshi = name === 'Yoshi Park';
    uniforms.approach.value = 1 - smooth(distance, 175, yoshi ? 275 : 360);
    uniforms.meadow.value = yoshi ? uniforms.approach.value : 0;
    uniforms.time.value = time * 0.0006;
    uniforms.daylight.value = night ? transition : 1;
    toy.visible = distance > 175 || name === 'Toy Field';
    // Reveal the distant buildings with their foundations.
    const revealParks = yoshi ? 1 - uniforms.meadow.value : null;
    toy.material.opacity = revealParks ?? (name === 'Toy Field' ? intro : intro * smooth(distance, 185, 335));
    terrain.visible = distance > 175;
    terrain.material.opacity = intro * smooth(distance, 175, 275);
    const tint = uniforms.daylight.value;
    terrain.material.color.setRGB(0.16 + 0.84 * tint, 0.24 + 0.76 * tint, 0.5 + 0.5 * tint);
    for (const [key, mesh] of Object.entries(parks)) {
      mesh.material.color.copy(terrain.material.color);
      mesh.material.opacity = revealParks ?? intro * smooth(distance, 185, 355);
      mesh.visible = distance > 175 && (key !== name || distance >= DETAIL_LIMIT);
      // Stay at exact scale through the handoff. Allow small optical
      // enlargement only when all parks are reduced to map symbols.
      // Keep the narrow jungle stream aligned to the cut in the island.
      const growth = key === 'DK Jungle' ? 0 : high;
      mesh.scale.set((1 + 0.15 * growth) / SCALE, (1 + 0.4 * growth) / SCALE, (1 + 0.15 * growth) / SCALE);
    }
    // The controls retain their field-space orbit. Use a second camera so
    // changing the park at full zoom leaves every island in the same pixel.
    camera.copy(source);
    camera.far = 13000;
    camera.fov = T.MathUtils.lerp(source.fov, 35, transition);
    camera.updateProjectionMatrix();
    target.copy(focus).lerp(projected.set(0, 0, 42), transition);
    target.y += ((0.6 - decks[name]) * SCALE + defaultClearance - clearance(name)) * pan;
    target.x += (cos * x - sin * (z - 6.9)) * SCALE * pan;
    target.z += (sin * x + cos * (z - 6.9)) * SCALE * pan;
    dir.copy(source.position).sub(focus).normalize();
    const delta = Math.atan2(dir.x, -dir.z) - yaw;
    const azimuth = yaw + Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - transition);
    const pitch = T.MathUtils.lerp(Math.asin(dir.y), 0.95, transition);
    const radius = distance * T.MathUtils.lerp(1, Math.max(1, 1.24 / camera.aspect) * 1.06, pan);
    dir.set(Math.sin(azimuth) * Math.cos(pitch), Math.sin(pitch), -Math.cos(azimuth) * Math.cos(pitch));
    camera.position.copy(target).addScaledVector(dir, radius);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    return camera;
  }
  function project(name, label = false) {
    const [x, z] = destinations[name];
    return projected
      .set(x, decks[name] + (label ? 4.3 : 0), z - (label ? 3.15 : 0))
      .applyMatrix4(group.matrixWorld)
      .project(camera);
  }
  function dispose() {
    disposed = true;
    blend.dispose();
    group.removeFromParent();
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    atlas.dispose();
    trails.dispose();
  }
  return {
    group,
    update,
    project,
    composite(renderer, name, distance) {
      blend.draw(renderer, camera, group, parks[name], smooth(distance, BLEND_START, DETAIL_LIMIT));
    },
    dispose,
    loadModels,
    get ready() {
      return Object.keys(parks).length === Object.keys(destinations).length;
    },
  };
}
