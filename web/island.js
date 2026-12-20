// Mario Stadium scenery. Dimensions from the day and night model sections
// inspected in MSSB-Editor. This is separate from the mesh used for raycasts.
// The shell, roof panels and trusses share one draw with vertex colours.
import * as THREE from 'three';

// Static panoramic sky. Draw it once per park build, so moving the camera
// reveals different cloud banks without a cloud mesh or per-frame noise.
export function coastalSky(night, meadow = false, jungle = false) {
  const canvas = document.createElement('canvas');
  const width = (canvas.width = 1536);
  const height = (canvas.height = width / 2);
  const ctx = canvas.getContext('2d');
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  const stops = night
    ? [
        [0, '#03061d'],
        [0.34, '#122b61'],
        [0.495, '#435d92'],
        [0.5, '#294878'],
        [0.515, '#132844'],
      ]
    : [
        [0, '#1156ae'],
        [0.3, '#3496eb'],
        [0.43, '#75caf6'],
        [0.499, meadow ? '#a4ddff' : '#deffff'],
        [0.5, meadow ? '#a5dfff' : '#6cbfe0'],
        [0.515, meadow ? '#afe4ff' : '#3793cc'],
      ];
  for (const [at, ink] of stops) sky.addColorStop(at, ink);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  let seed = 335;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  if (night) {
    for (let i = 0; i < 640; i++) {
      ctx.globalAlpha = 0.26 + 0.6 * random();
      ctx.fillStyle = '#ffffff';
      const r = 0.45 + random();
      ctx.fillRect(random() * width, (0.07 + random() * 0.38) * height, r, r);
    }
  }
  for (let row = 0; row < 2; row++) {
    const count = row ? 10 : 19;
    for (let k = 0; k < count; k++) {
      const x = ((k + random()) * width) / count;
      const y = height * (meadow ? .52 : .5) - (row ? 30 + random() * 54 : 5 + random() * 11);
      const size = (row ? 12 : 18) + random() * 19;
      ctx.globalAlpha = night ? 0.16 : row ? 0.88 : 0.76;
      const grad = ctx.createLinearGradient(0, y - size * 1.35, 0, y + size * 0.12);
      grad.addColorStop(0, night ? '#97bdec' : '#ffffff');
      grad.addColorStop(0.6, night ? '#6a89b5' : '#f7fdff');
      grad.addColorStop(1, night ? '#274174' : '#abd8f1');
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let i = -5; i <= 5; i++) {
        const r = (0.32 + 0.52 * Math.cos(i * 0.31)) * (0.62 + 0.52 * random()) * size;
        for (const shift of [-width, 0, width]) {
          const u = x + shift + i * 0.32 * size;
          ctx.moveTo(u + r, y - r * 0.52);
          ctx.ellipse(u, y - r * 0.52, r, r * 0.73, 0, 0, Math.PI * 2);
        }
      }
      ctx.fill();
    }
  }
  if (jungle) {
    // Hazy blue-grey light above the canopy at DK Jungle.
    ctx.globalAlpha = .91;
    const haze = ctx.createLinearGradient(0, height*.26, 0, height*.5);
    haze.addColorStop(0, '#5f768b');
    haze.addColorStop(.68, '#9eb2c4');
    haze.addColorStop(1, '#c4d4da');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, width, height);
    // Layer soft cloud banks at several scales. Matching the first and
    // last column of each band keeps the panorama continuous.
    const band=document.createElement('canvas');
    const paint=band.getContext('2d');
    for (const step of [32,16,8,4]){
      band.width=width/step+1;
      band.height=height/step;
      for(let y=0;y<band.height;y++) {
        for(let x=0;x<band.width-1;x++){
          const value=Math.floor(random()*194+61);
          paint.fillStyle='rgb('+value+','+(value+8)+','+(value+14)+')';
          paint.fillRect(x,y,1,1);
          if(x===0)paint.fillRect(band.width-1,y,1,1);
        }
      }
      ctx.globalAlpha=step===32?.38:step===16?.22:.11;
      ctx.drawImage(band,-step/2,0,width+step,height);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// One light per bank. Keep the visual bulbs instanced. The field shader
// supplies the broad falloff without six shadow-map passes per light.
export const floodlights = [-1, 1].map((side) => ({
  x: side * 68.5,
  y: 46.5,
  z: side === 1 ? 38.23 : 35.26,
  color: '#fff1cf',
  intensity: 103,
  decay: 1,
  glow: 0,
}));

export function buildIsland({ explore, night, shadows, glow }) {
  const group = new THREE.Group();
  group.name = 'island-stands';
  const positions = [],
    colors = [];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const quad = (a, b, c, d, ink) => {
    const color = new THREE.Color(ink);
    for (const p of c.equals(d) || a.equals(d) ? [a, b, c] : [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      colors.push(color.r, color.g, color.b);
    }
  };
  const ivory = '#fff4d7',
    steel = '#b4d2db',
    shade = '#6586a0';
  function beam(a, b, w, color) {
    const axis = b.clone().sub(a).normalize();
    const u = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0))
      .normalize();
    const v = axis.clone().cross(u);
    const ring = (p) =>
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([s, t]) =>
        p
          .clone()
          .addScaledVector(u, (s * w) / 2)
          .addScaledVector(v, (t * w) / 2),
      );
    const bottom = ring(a),
      top = ring(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      quad(bottom[i], bottom[j], top[j], top[i], color);
    }
    quad(...top, color);
    quad(...bottom.reverse(), color);
  }

  // Each of the four grandstands has three short barrel vaults. Interpolate
  // between measured corners to retain the non-mirrored outfield geometry.
  for (const [ax, az, bx, bz, dx, dz] of [
    [26.9, 108.68, 68.54, 66.31, 15.75, 15.48],
    [-78.32, 55.59, -46.84, 105.96, -18.73, 11.7],
    [23.62, -35.47, 66.28, 5.87, 15.37, -15.86],
    [-66.28, 5.87, -23.62, -35.47, -15.37, -15.86],
  ]) {
    const point = (u, y, v) => V(ax + (bx - ax) * u + dx * v, y, az + (bz - az) * u + dz * v);
    // The roof skin falls 2.16 m towards the back. The four posts
    // sit on the bay boundaries, with diagonal braces under each gutter.
    const rise = [0, 0.97, 1.72, 2.14, 2.27, 2.14, 1.72, 0.97, 0];
    for (let joint = 0; joint <= 3; joint++) {
      const at = (y, v) => point(joint / 3, y, v);
      beam(at(-3, 0.89), at(30.8, 0.89), 1.48, ivory);
      beam(at(25.69, 0.84), at(31.3, 0.415), 0.84, steel);
      beam(at(30.23, 0.99), at(32.4, 0), 0.62, ivory);
    }
    for (let bay = 0; bay < 3; bay++) {
      const arc = (i, v, h = 0) => point((bay + 0.014 + (0.972 * i) / 8) / 3, 32.4 + rise[i] - 2.16 * v + h, v);
      for (let i = 0; i < 8; i++) {
        const a = arc(i, 0),
          b = arc(i + 1, 0),
          c = arc(i + 1, 1),
          d = arc(i, 1);
        quad(a, b, c, d, i % 2 ? '#718495' : '#7a8e9d');
        quad(a, b, arc(i + 1, 0, -0.49), arc(i, 0, -0.49), ivory);
        if (i % 2 === 0) beam(a, d, 0.21, steel);
        // Strips laid along the panels keep the lattice in one draw and
        // avoid modelling every small rib as a six-sided beam.
        for (const v of [0, 0.25, 0.5, 0.75]) {
          const strip = (u, w, depth) =>
            quad(
              arc(u, v, 0.043),
              arc(w, v + 0.25, 0.043),
              arc(w, v + 0.25 - depth, 0.043),
              arc(u, v + depth, 0.043),
              '#546d83',
            );
          strip(i, i + 1, 0.018);
          strip(i + 1, i, 0.018);
          quad(
            arc(i, v, 0.075),
            arc(i + 1, v, 0.075),
            arc(i + 1, v + 0.008, 0.075),
            arc(i, v + 0.008, 0.075),
            steel,
          );
        }
        // The open lattice follows the curve below the rear half.
        const low = arc(i, 0.84, -3.7),
          next = arc(i + 1, 0.84, -3.7);
        quad(low, next, arc(i + 1, 0.84, -3.38), arc(i, 0.84, -3.38), ivory);
        quad(low, arc(i, 0.84), arc(i, 0.85), arc(i, 0.85, -3.7), ivory);
        const j = i % 2 ? i + 1 : i,
          k = i % 2 ? i : i + 1;
        quad(arc(j, 0.84, -3.7), arc(k, 0.84), arc(k, 0.84, -0.4), arc(j, 0.84, -4.1), ivory);
      }
    }
  }

  // Close the back of the seating bowl along the measured upper edge.
  // The collision mesh only needs the decks facing the playing field.
  for (const run of [
    [
      [-80.1, 3.5],
      [-71, -12],
      [-31.2, -50.4],
      [-12.5, -59],
      [12.5, -59],
      [31.2, -50.4],
      [71, -12],
      [80.1, 3.5],
    ],
    [
      [37.3, 122.4],
      [79.7, 79.7],
      [85.4, 68.7],
    ],
    [
      [-93.6, 61.9],
      [-67.9, 103.5],
      [-49.8, 117],
    ],
  ]) {
    for (let i = 1; i < run.length; i++) {
      const [x, z] = run[i - 1],
        [xx, zz] = run[i];
      const at = (t, y) => V(x + (xx - x) * t, y, z + (zz - z) * t);
      if (explore) {
        // Leave the canopy supports open. A single sloped underside
        // follows the rake of the seats back to the sand.
        const foot = (t) => at(t, -1).lerp(V(0, -1, 32), 0.15);
        quad(foot(0), foot(1), at(1, 20.4), at(0, 20.4), '#92b6cf');
        beam(at(0, 20.45), at(1, 20.45), 0.58, ivory);
        continue;
      }
      for (const [y0, y1, ink] of [
        [-3.1, 1.1, shade],
        [1.1, 7.8, '#6988a6'],
        [7.8, 9.6, ivory],
        [9.6, 12.6, '#446886'],
        [12.6, 15.1, steel],
        [15.1, 20.45, '#d4e6e7'],
      ])
        quad(at(0, y0), at(1, y0), at(1, y1), at(0, y1), ink);
      const count = Math.ceil(Math.hypot(xx - x, zz - z) / 10);
      for (let j = 0; j < count; j++) beam(at(j / count, -3.1), at(j / count, 20.5), 1.16, ivory);
      beam(at(0, 9), at(1, 9), 1.1, ivory);
      beam(at(0, 20.5), at(1, 20.5), 0.9, steel);
    }
  }
  if (!explore) {
    // A continuous terrace just below the playing surface. Ground the
    // freestanding towers and close the gap behind the backstop.
    const rim = [
      [-96, 57],
      [-92, 4],
      [-77, -18],
      [-34, -59],
      [-15, -67],
      [15, -67],
      [34, -59],
      [77, -18],
      [92, 4],
      [92, 70],
      [39, 129],
      [-51, 124],
      [-73, 108],
    ];
    const terrace = ([x, z], y) => V(x, y, z);
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i],
        b = rim[(i + 1) % rim.length];
      const top = terrace(a, -0.24),
        next = terrace(b, -0.24);
      quad(top, next, V(0, -0.24, 32), V(0, -0.24, 32), '#b9cecf');
      quad(terrace(a, -3.2), terrace(b, -3.2), next, top, '#87a7b2');
      beam(top, next, 0.42, '#fff7dc');
    }
  }
  // Floodlight faces above the foul-side stands, in the same two banks
  // as the original stadium. Draw all lenses in one instanced mesh.
  const lamps = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.78, 10),
    new THREE.MeshBasicMaterial({ color: night ? '#fff6d6' : '#e4f4fd', side: THREE.DoubleSide }),
    2 * 4 * 20,
  );
  const pose = new THREE.Matrix4().makeRotationY(Math.PI / 2);
  let lens = 0;
  for (const light of floodlights) {
    const side = Math.sign(light.x),
      z0 = light.z - 22,
      x = side * 69.4;
    beam(V(x, 46.55, z0), V(x, 46.55, z0 + 44), 1.6, shade);
    quad(V(x, 42, z0), V(x, 51, z0), V(x, 51, z0 + 44), V(x, 42, z0 + 44), '#355878');
    for (const y of [42, 51]) beam(V(x, y, z0), V(x, y, z0 + 44), 0.54, steel);
    for (let i = 0; i < 20; i++)
      for (let row = 0; row < 4; row++) {
        pose.setPosition(light.x, 43.2 + row * 2.22, z0 + 1.1 + i * 2.2);
        lamps.setMatrixAt(lens++, pose);
      }
    for (const z of [z0 + 3, z0 + 41]) {
      const post = (y, k) => V(side * (79 - y * 0.21), y, z + k);
      for (const k of [-1.45, 1.45]) beam(post(0, k), post(43, k), 0.54, ivory);
      for (let i = 0; i < 10; i++) {
        const y = 4.2 * i;
        beam(post(y, -1.45), post(y + 4.2, 1.45), 0.27, steel);
        beam(post(y, 1.45), post(y + 4.2, -1.45), 0.27, steel);
        beam(post(y, -1.45), post(y, 1.45), 0.33, ivory);
      }
    }
  }
  group.add(lamps);
  if (night) glow.push(lamps);

  // Draped bunting at the original wall panel centres. Follow the angles
  // of the five fence segments, keeping the trim just clear of the padding.
  for (const [x, z, dx, dz] of [
    [-54.15, 62.55, 0.53, 0.848],
    [-44.6, 77.85, 0.53, 0.848],
    [-27.34, 91.45, 0.853, 0.522],
    [-7.45, 99.88, 1, 0],
    [10.08, 99.88, 1, 0],
    [27.36, 87.92, 0.7, -0.715],
    [45.5, 69.36, 0.7, -0.715],
  ]) {
    // Pleated fabric, a gold binding and a scalloped white hem. Offset
    // each fold along the inward wall normal so it never enters the wall.
    const fan = (i, r) => {
      const t = (Math.PI * i) / 24,
        fold = i % 2;
      const radius = r * (1 - 0.039 * fold);
      const width = radius * Math.cos(t),
        depth = 0.07 + r * (0.047 + 0.045 * fold);
      return V(x + dx * width + dz * depth, 4.12 - radius * Math.sin(t) * 1.09, z + dz * width - dx * depth);
    };
    for (const [r0, r1, ink] of [
      [0, 1.24, '#ff3026'],
      [1.24, 1.55, '#ffda26'],
      [1.55, 1.83, '#fffadc'],
      [1.83, 2.75, '#1949b3'],
      [2.75, 3.19, '#fffff2'],
    ]) {
      for (let k = 0; k < 24; k++) {
        quad(fan(k, r0), fan(k, r1), fan(k + 1, r1), fan(k + 1, r0), ink);
      }
    }
    for (let i = 1; i < 24; i += 2) {
      const pt = fan(i, 2.29);
      pt.x += dz * 0.1;
      pt.z -= dx * 0.1;
      const tip = (u, v) => pt.clone().add(V(dx * u, v, dz * u));
      quad(tip(0, 0.25), tip(0.21, 0), tip(0, -0.25), tip(-0.21, 0), '#fffce8');
    }
  }

  // Raised beach building beyond right centre, with paired pitched roofs.
  const hut = (x, y, z) => V(19.8 + 0.906 * x - 0.423 * z, y, 144.3 + 0.423 * x + 0.906 * z);
  for (const end of [-1, 1]) {
    const x = end * 14.8;
    for (const z of [-8, 0, 8]) beam(hut(x, -3, z), hut(x, 11, z), 0.55, ivory);
    quad(hut(x, 5.4, -8), hut(x, 10.7, -8), hut(x, 10.7, 8), hut(x, 5.4, 8), steel);
  }
  quad(hut(-15, 5.4, -8), hut(15, 5.4, -8), hut(15, 5.4, 8), hut(-15, 5.4, 8), ivory);
  quad(hut(-15, 5.4, -8), hut(15, 5.4, -8), hut(15, 10.7, -8), hut(-15, 10.7, -8), '#68b9cc');
  for (const x of [-12, -6, 0, 6, 12]) {
    quad(
      hut(x - 1.8, 6.6, -8.1),
      hut(x + 1.8, 6.6, -8.1),
      hut(x + 1.8, 9.6, -8.1),
      hut(x - 1.8, 9.6, -8.1),
      '#365772',
    );
    beam(hut(x - 2, 6.5, -8.2), hut(x + 2, 6.5, -8.2), 0.32, ivory);
  }
  for (const ridge of [-5, 5])
    for (const z of [ridge - 5, ridge + 5]) {
      quad(hut(-16, 10.7, z), hut(16, 10.7, z), hut(16, 15.5, ridge), hut(-16, 15.5, ridge), shade);
      beam(hut(-16, 10.7, z), hut(16, 10.7, z), 0.48, ivory);
      for (const end of [-16, 16]) beam(hut(end, 10.7, z), hut(end, 15.5, ridge), 0.38, ivory);
    }

  // Rounded headlands on both sides of the cove. Each rock has a
  // sloping foot below the tide line and a closed, grass-topped crown.
  function bluff(x, z, w, d, h, phase) {
    const ring = (i, t, scale) => {
      const a = (i * Math.PI) / 6;
      const r = scale * (1 + 0.09 * Math.sin(3 * a + phase) + 0.045 * Math.sin(5 * a));
      return V(
        x + w * Math.cos(a) * r,
        -4 + (h + 4) * t * (1 + 0.14 * scale * Math.cos(2 * a + phase)),
        z + d * Math.sin(a) * r,
      );
    };
    for (let i = 0; i < 12; i++) {
      for (const [t, r, u, s, col] of [
        [0, 1, 0.32, 0.85, '#b29973'],
        [0.32, 0.85, 0.76, 0.64, '#d4b48c'],
        [0.76, 0.64, 0.87, 0.66, '#71aa50'],
        [0.87, 0.66, 0.96, 0.52, '#90c64d'],
        [0.96, 0.52, 1, 0, '#9dd258'],
      ]) {
        quad(ring(i, t, r), ring(i + 1, t, r), ring(i + 1, u, s), ring(i, u, s), col);
      }
    }
  }
  if (!explore)
    for (const [i, data] of [
      [-148, 20, 30, 55, 22],
      [-129, -42, 27, 39, 15],
      [-139, 79, 30, 39, 31],
      [-128, 114, 18, 22, 12],
      [131, 78, 27, 51, 32],
      [124, 123, 24, 33, 20],
      [118, 150, 17, 20, 9],
      [145, 23, 34, 41, 26],
      [128, -36, 27, 42, 15],
      [104, -69, 15, 23, 8],
      [-91, -88, 16, 23, 8],
      [-124, 39, 11, 16, 8],
      [-134, -4, 18, 27, 12],
      [-148, -15, 9, 14, 9],
      [123, 47, 12, 18, 10],
      [113, 106, 12, 21, 14],
      [112, -63, 14, 16, 11],
      [-115, -74, 15, 22, 10],
      [-95, -104, 10, 12, 5],
      [84, -91, 10, 13, 4],
      [140, 49, 22, 18, 13],
      [154, -19, 13, 19, 9],
      [-124, 97, 10, 18, 9],
      [139, 140, 12, 14, 5],
      [-164, 75, 12, 21, 10],
      [-119, 122, 12, 13, 6],
    ].entries())
      bluff(...data, i);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const shell = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({
      color: night ? '#b4c2e0' : '#ffffff',
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  shell.castShadow = shadows;
  group.add(shell);
  return group;
}
