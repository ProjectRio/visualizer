// Wario Palace scenery in field metres. Keep the original low terraces.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { batch } from './batch.js';
import { palaceBust } from './palaceBust.js';

const cream = '#efd8ae',
  stone = '#c09d79',
  gold = '#f5bb56',
  bronze = '#a57547',
  plum = '#87606d',
  jade = '#687d71',
  shadow = '#4a3440';
const sides = [-1, 1];

export function buildPalaceScene(group, surfaces, shadows, bust) {
  const fire = [],
    trim = batch(),
    plaster = batch(true),
    masonry = batch(true);
  const { box, put } = trim;
  function stonework(geo, color, x, y, z, yaw = 0) {
    // Courses in metres, with a continuous wrap around each tower.
    const { position, uv } = geo.attributes;
    const { width, depth, radiusBottom } = geo.parameters;
    for (let i = 0; i < position.count; i++) {
      const u = width ? (i < 8 ? depth : width) : Math.PI * 2 * radiusBottom;
      const topOrBottom = width && i >= 8 && i < 16;
      uv.setXY(i, uv.getX(i) * u, topOrBottom ? uv.getY(i) * depth : y + position.getY(i));
    }
    masonry.put(geo, color, x, y, z, yaw);
  }
  function block(x, y, z, w, h, d, color, yaw) {
    stonework(new T.BoxGeometry(w, h, d), color, x, y, z, yaw);
  }
  function ring(x, z, y, h, r, top, color, n = 8, yaw = 0) {
    put(new T.CylinderGeometry(top, r, h, n), color, x, y + h / 2, z, yaw);
  }
  function jewel(x, y, z, w, h, d, color) {
    put(new T.SphereGeometry(1, 10, 6).scale(w, h, d), color, x, y, z);
  }
  function panel(points, color, x, y, z, yaw = 0) {
    const shape = new T.Shape(points.map(([a, b]) => new T.Vector2(a, b)));
    put(new T.ShapeGeometry(shape), color, x, y, z, yaw);
  }
  function arch(w, h) {
    return [
      [-w, 0],
      [-w, h * 0.63],
      [-w * 0.74, h * 0.82],
      [0, h],
      [w * 0.74, h * 0.82],
      [w, h * 0.63],
      [w, 0],
    ];
  }

  // The front gate has deep reveals following the angular crown of the doors.
  block(0, 11.8, 136.9, 46, 14.1, 37.8, stone);
  block(0, 19.98, 133.8, 47, 2.28, 44.2, '#f5cf98');
  box(0, 18.9, 111.64, 47.3, 0.32, 0.5, bronze);
  box(0, 21, 111.6, 47.3, 0.36, 0.65, cream);
  ring(0, 139.958, 21.1, 6.16, 13, 11.13, stone, 12);
  ring(0, 139.958, 22, 0.51, 12.82, 12.66, plum, 12);
  ring(0, 139.958, 24.9, 0.51, 11.97, 11.82, plum, 12);
  const opening = [
    [7.12, 4.8],
    [12, 11.64],
    [8, 14.8],
    [4, 9.84],
    [0, 14.8],
  ];
  const inset = [
    [10.6, 4.8],
    [15.4, 11.93],
    [7.66, 18],
    [4.14, 13.76],
    [0, 18.3],
  ];
  // Fit the ornament to the four mitred segments on each half of the W.
  // All mouldings, inlays and timber share the existing trim draw.
  function gateTrim(i, side) {
    const point = (t, depth) => {
      const xy = [0, 1].map((axis) => {
        const lerp = (j) => T.MathUtils.lerp(opening[j][axis], inset[j][axis], depth);
        return T.MathUtils.lerp(lerp(i), lerp(i + 1), t);
      });
      return [side * xy[0], xy[1]];
    };
    const band = (lo, hi, color, z) =>
      panel([point(0, lo), point(1, lo), point(1, hi), point(0, hi)], color, 0, 0, z);
    band(0, 1, '#c49658', 111.69);
    band(0.04, 0.956, '#f0d5a3', 111.57);
    const count = [7, 8, 5, 5][i];
    const pattern = [point(0, 0.26), point(0, 0.82), point(1, 0.82), point(1, 0.26)];
    for (let j = count - 1; j >= 0; j--) {
      for (const [u, v] of [
        [0.84, 0.26],
        [0.78, 0.49],
        [0.85, 0.56],
        [0.78, 0.68],
        [0.5, 0.72],
        [0.22, 0.68],
        [0.15, 0.56],
        [0.22, 0.49],
        [0.16, 0.26],
      ])
        pattern.push(point((j + u) / count, v));
    }
    panel(pattern, '#609187', 0, 0, 111.46);
  }
  for (const s of sides) {
    block(s * 17.5, 11.8, 115.1, 11, 14.05, 5.94, stone);
    for (let i = 0; i < 6; i++) {
      const x = s * (1 + 2 * i);
      box(x, 10.55, 117.91, 1.97, 12, 0.3, i % 2 ? '#9d8063' : '#b29a76');
      box(x, 10.55, 117.7, 0.085, 11.8, 0.17, bronze);
    }
    const face = [[0, 18.84], [21, 18.84], [21, 4.8], ...opening];
    panel(
      face.map(([x, y]) => [x * s, y]),
      cream,
      0,
      0,
      111.89,
    );
    // Recessed plum panels between the pale stone jambs and the crown.
    const border = [
      [10.89, 5.55],
      [15.98, 12.04],
      [8.85, 17.86],
      [19.6, 17.86],
      [19.6, 5.55],
    ];
    const enamel = [
      [11.51, 5.91],
      [16.49, 12.13],
      [9.94, 17.5],
      [19.24, 17.5],
      [19.24, 5.91],
    ];
    const mount = (points, color, z) =>
      panel(
        points.map(([x, y]) => [s * x, y]),
        color,
        0,
        0,
        z,
      );
    mount(border, '#b78a51', 111.71);
    mount(enamel, '#96778a', 111.58);
    mount(
      [
        [1.05, 17.82],
        [4.14, 14.62],
        [6.86, 17.82],
      ],
      '#b78a51',
      111.71,
    );
    mount(
      [
        [1.92, 17.48],
        [4.1, 15.24],
        [6.07, 17.48],
      ],
      '#96778a',
      111.58,
    );
    for (let j = 0; j < 6; j++) {
      const y = 6.98 + j * 1.88;
      const left = 16.6 - Math.abs(y - 12.1) * (y < 12.1 ? 0.79 : 1.18);
      for (let x = 18.42 - (j % 2) * 0.94; x > left + 0.29; x -= 1.88)
        mount(
          [
            [x - 0.29, y],
            [x, y + 0.43],
            [x + 0.29, y],
            [x, y - 0.43],
          ],
          '#b69091',
          111.46,
        );
    }
    for (let j = 0; j < 8; j++)
      block(s * (j % 2 ? 21.66 : 21.32), 5.69 + j * 1.73, 111.86, j % 2 ? 2.64 : 3.32, 1.7, 0.52, '#cca77a');
    for (let i = 0; i < 4; i++) {
      const [a, b] = opening[i],
        [c, d] = opening[i + 1];
      box(
        ((a + c) * s) / 2,
        (b + d) / 2,
        114.9,
        Math.hypot(a - c, b - d),
        0.27,
        6.22,
        '#806a59',
        0,
        Math.atan2(d - b, s * (c - a)),
      );
      gateTrim(i, s);
    }
  }
  // A legible silhouette at game distance, on the original statue plinth.
  block(0, 4.29, 104.9, 4, 2.63, 4, '#d9b795');
  box(0, 5.6, 104.9, 4.2, 0.22, 4.2, cream);
  ring(0, 104.9, 5.7, 0.42, 1.39, 1.27, shadow);
  ring(0, 104.9, 6.12, 0.49, 1.22, 0.42, bronze);
  ring(0, 104.9, 6.61, 0.91, 0.42, 0.29, gold);
  ring(0, 104.9, 7.52, 0.71, 0.29, 1.19, gold, 12);
  ring(0, 104.9, 8.23, 1.46, 1.19, 1.52, '#ffcb55', 12);
  ring(0, 104.9, 9.69, 0.16, 1.61, 1.61, '#ffe298', 12);
  ring(0, 104.9, 9.85, 0.02, 1.39, 1.39, bronze, 12);
  for (const s of sides) {
    put(new T.TorusGeometry(0.79, 0.14, 5, 14).scale(1, 1.15, 1), gold, s * 1.39, 8.73, 104.9);
  }

  // Layer the border and enamel pin in the same batch as the cloth.
  function banner(x, z, yaw) {
    const at = (depth) => [x - Math.sin(yaw) * depth, z - Math.cos(yaw) * depth];
    const width = 1.89;
    const cloth = (w, tip, c, depth) => {
      const [u, v] = at(depth);
      panel(
        [
          [-w, 22.63],
          [w, 22.63],
          [w, 15.54],
          [0, tip],
          [-w, 15.54],
        ],
        c,
        u,
        0,
        v,
        yaw,
      );
    };
    cloth(width, 13.82, '#853c38', 0);
    cloth(1.51, 14.17, '#cf985a', 0.09);
    cloth(1.28, 14.41, '#794f62', 0.18);
    // Small woven diamonds along the two gold selvedges.
    for (const s of sides) {
      const [u, v] = at(0.24);
      for (let j = 0; j < 8; j++)
        box(
          u + s * 1.43 * Math.cos(yaw),
          16.04 + j * 0.83,
          v - s * 1.43 * Math.sin(yaw),
          0.19,
          0.19,
          0.08,
          '#ffe0a1',
          yaw,
          Math.PI / 4,
        );
    }
    box(x, 22.66, z, 4.62, 0.24, 0.29, bronze, yaw);
    for (const [radius, depth, c] of [
      [0.61, 0.28, gold],
      [0.47, 0.39, '#475477'],
    ]) {
      const [u, v] = at(depth);
      put(new T.CylinderGeometry(radius, radius, 0.12, 10).rotateX(Math.PI / 2), c, u, 15.77, v, yaw);
    }
  }

  function tower(x, z, open) {
    // Section 3, draws 65 and 69–72. The corner minarets have a vertex
    // toward home. The smaller ones have a flat face toward the field.
    const yaw = open ? 0 : Math.PI / 6;
    function course(y, h, r, t, color) {
      if (color) ring(x, z, y, h, r, t, color, 6, yaw);
      else stonework(new T.CylinderGeometry(t, r, h, 6), '#cbb198', x, y + h / 2, z, yaw);
    }
    course(4.78, 0.83, open ? 7.19 : 5.43, open ? 6.01 : 4.2, '#c99353');
    if (open) {
      course(5.61, 1.19, 5.52, 6.4);
      course(6.8, 9.65, 6.4, 5.1);
      course(16.45, 5.15, 5.1, 5.1);
      course(21.6, 5.81, 5.1, 6.18);
      course(27.41, 0.89, 6.18, 7.1, cream);
      // Each arch runs from the sill to the dome. Mitre the full-height
      // ends on the same radial planes so adjacent halves share one pier.
      const radius = 7.1,
        inner = 5.18;
      const bay = new T.Shape();
      bay.moveTo(-radius / 2, 37.59);
      bay.lineTo(-radius / 2, 28.3);
      bay.lineTo(-2.28, 28.3);
      bay.lineTo(-2.28, 33.53);
      bay.quadraticCurveTo(-2.28, 34.97, 0, 36.12);
      bay.quadraticCurveTo(2.28, 34.97, 2.28, 33.53);
      bay.lineTo(2.28, 28.3);
      bay.lineTo(radius / 2, 28.3);
      bay.lineTo(radius / 2, 37.59);
      const apothem = Math.cos(Math.PI / 6);
      const arcade = new T.ExtrudeGeometry(bay, {
        depth: (radius - inner) * apothem,
        curveSegments: 4,
        bevelEnabled: false,
      });
      const { position, uv } = arcade.attributes;
      const light = [];
      for (let j = 0; j < position.count; j++) {
        const r = inner + position.getZ(j) / apothem;
        const u = position.getX(j);
        const shade = r < radius - 0.01 ? 0.53 : 1;
        light.push(shade, shade, shade);
        uv.setXY(j, (u / radius + 0.5) * 8.1, (position.getY(j) - 28.3) * 0.92);
        position.setXYZ(j, (u * r) / radius, position.getY(j), r * apothem);
      }
      arcade.setAttribute('color', new T.Float32BufferAttribute(light, 3));
      arcade.computeVertexNormals();
      arcade.setIndex(Array.from({ length: position.count }, (_, j) => j));
      for (let i = 0; i < 6; i++) {
        const a = ((i + 0.5) * Math.PI) / 3;
        masonry.put(arcade.clone(), '#d8c1a6', x, 0, z, a);
        // Crossed ribs follow the flare at the foot of the dome.
        for (const s of sides) {
          const rib = new T.BoxGeometry(7.28, 0.24, 0.18).rotateZ(s * 0.315).rotateX(0.64);
          put(rib, '#d1ae8d', x + Math.sin(a) * 7.09, 38.73, z + Math.cos(a) * 7.09, a);
        }
      }
      course(37.59, 2.25, 7.14, 9.06, '#bf9e84');
      course(39.84, 2.25, 9.06, 10.13, '#ddbb92');
      course(42.09, 1.6, 10.13, 10.21, '#d9b592');
      course(43.69, 0.89, 10.21, 10.26, cream);
      course(44.58, 1.42, 10.26, 10.33, '#d9b592');
      course(46, 3.59, 10.33, 7.62, '#e7c39a');
      course(49.59, 4.31, 7.62, 0.28, '#eecba3');
      course(53.9, 5.29, 0.54, 0.03, bronze);
      banner(x - Math.sign(x) * 6.48, z, (Math.sign(x) * Math.PI) / 2);
    } else {
      course(5.61, 1.39, 3.6, 4.3);
      course(7, 10.7, 4.3, 3.35);
      course(17.7, 5.1, 3.35, 3.4);
      course(22.8, 4.11, 3.4, 4.63);
      course(26.91, 0.89, 4.63, 5.24, cream);
      course(27.8, 5.8, 5.04, 5.04, '#ddc19d');
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        panel(arch(1.56, 4.78), '#57686b', x + Math.sin(a) * 4.46, 27.8, z + Math.cos(a) * 4.46, a);
      }
      course(33.6, 4, 5.03, 6, '#e1b879');
      course(34.57, 0.41, 5.31, 5.41, cream);
      course(37.6, 1.9, 6, 5.31, '#edc985');
      course(39.5, 2.98, 5.31, 0.14, '#f1d39c');
      course(42.48, 4.72, 0.39, 0.03, bronze);
      if (z < 150) banner(x, z - 4.38, 0);
    }
  }

  group.add(palaceBust(bust, shadows));

  function rampart(x, z, u, v, h, outer = false) {
    const yaw = Math.atan2(z - v, u - x),
      w = Math.hypot(x - u, z - v);
    const midX = (x + u) / 2,
      midZ = (z + v) / 2;
    const wall = new T.BoxGeometry(w + 0.25, h, 3.6);
    const uv = wall.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (i < 8 ? 3.6 : w), h * (1 - uv.getY(i)));
    plaster.put(wall, outer ? '#c5a98d' : '#dac4ac', midX, h / 2, midZ, yaw);
    box(midX, h - 0.3, midZ, w + 0.54, 0.63, 4.34, cream, yaw);
    box(midX, h - 2, midZ, w + 0.37, 0.32, 3.95, stone, yaw);
    if (outer) return;
    const stands = midZ < 32;
    if (stands) {
      const sign = Math.sign(midX);
      const along = (t, r) => [
        midX + t * Math.cos(yaw) - r * Math.sin(yaw),
        midZ - t * Math.sin(yaw) - r * Math.cos(yaw),
      ];
      const [px, pz] = along(0, 1.92);
      panel(arch(4.15, 9.44), bronze, px, 1.28, pz, yaw);
      const [dx, dz] = along(0, 2.07);
      panel(arch(3.58, 8.84), '#49353c', dx, 1.26, dz, yaw);
      for (const i of sides) {
        const [tx, tz] = along(i * 1.65, 2.22);
        box(tx, 4.31, tz, 3.2, 5.84, 0.2, '#775347', yaw);
        const [wx, wz] = along(i * w * 0.29, 1.91);
        box(wx, 13.21, wz, 5.89, 5.47, 0.32, cream, yaw);
        for (const j of sides) {
          const [ux, uz] = along(i * w * 0.29 + j * 1.33, 2.18);
          panel(arch(1.17, 4.69), '#365f69', ux, 10.9, uz, yaw);
          box(ux, 12.86, uz, 1.16, 1.16, 0.12, '#95b0a6', yaw, 0.785);
        }
      }
      if (Math.abs(midX) > 47) {
        const [ax, az] = along(0, 4.22);
        put(new T.BoxGeometry(10.44, 0.38, 5.84).rotateX(-0.27), '#507371', ax, 9.44, az, yaw);
        for (const i of sides) {
          const [tx, tz] = along(i * 4.74, 6.58);
          ring(tx, tz, 1, 7.88, 0.25, 0.19, bronze, 6);
        }
        const [bx, bz] = along(sign * w * 0.36, -1.42);
        block(bx, h + 1.17, bz, w * 0.31, 2.35, 6.64, stone, yaw);
        box(bx, h + 2.45, bz, w * 0.32, 0.34, 6.9, cream, yaw);
      }
      return;
    }
    const count = Math.floor(w / 13);
    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count;
      for (const [offset, size, c] of [
        [1.86, 1.77, cream],
        [1.93, 1.37, shadow],
      ]) {
        const dx = x + (u - x) * f - offset * Math.sin(yaw),
          dz = z + (v - z) * f - offset * Math.cos(yaw);
        put(new T.CylinderGeometry(size, size, 0.16, 6).rotateX(Math.PI / 2), c, dx, h * 0.56, dz, yaw);
      }
    }
  }

  // The low gate belongs to the backstop. A second, much larger portal
  // frames it across the courtyard, with a striped dome and two minarets.
  function entrance() {
    const front = -53.79;
    const curve = [
      [0, 14.12],
      [3.18, 13.36],
      [6.75, 11.96],
      [9.92, 8.76],
      [9.92, 2.94],
    ];
    const gate = new T.Shape();
    gate.moveTo(-6.63, 0);
    gate.lineTo(-6.63, 4.1);
    gate.quadraticCurveTo(0, 5.23, 6.63, 4.1);
    gate.lineTo(6.63, 0);
    gate.closePath();
    put(new T.ShapeGeometry(gate), '#543831', 0, 0, -19.71);
    box(0, 0.26, -19.55, 13.4, 0.24, 0.24, bronze);
    box(0, 2.44, -19.51, 0.2, 4.47, 0.23, gold);
    put(new T.TorusGeometry(2.08, 0.13, 5, 24), '#ce943e', 0, 2.45, -19.46);
    for (const s of sides) {
      box(s * 7.94, 2.94, -19.57, 2.94, 5.87, 3.32, stone);
      box(s * 7.94, 6.19, -19.57, 3.49, 1.09, 3.68, cream);
      box(s * 7.94, 6.93, -19.57, 3.07, 0.41, 3.24, stone);
      box(s * 3.95, 2.45, -19.48, 3.71, 0.2, 0.24, bronze);
      for (let i = 0; i < 6; i++) {
        const x = (i + 0.5) * 1.1;
        box(s * x, 4.69 - 0.014 * x * x, -19.56, 1.15, 0.2, 0.25, gold, 0, -s * x * 0.028);
      }
      // Buttresses and curved shoulders, leaving a clear road into the arch.
      block(s * 15.93, 10.75, -65.9, 12.02, 15.61, 24.17, '#d2ad88');
      for (let i = 0; i < curve.length - 2; i++) {
        const [a, b] = curve[i],
          [c, d] = curve[i + 1];
        const width = Math.hypot(c - a, d - b);
        const angle = Math.atan2(d - b, s * (c - a));
        box((s * (a + c)) / 2, (b + d) / 2, -65.81, width + 0.12, 0.6, 24, '#a97d5e', 0, angle);
        box((s * (a + c)) / 2, (b + d) / 2 + 0.44, front + 0.09, width + 0.45, 0.96, 0.51, cream, 0, angle);
        box((s * (a + c)) / 2, (b + d) / 2 + 0.44, -79.32, width + 0.45, 0.96, 0.51, cream, 0, angle);
        panel(
          [
            [s * a, b],
            [s * c, d],
            [s * c, 18.61],
            [s * a, 18.61],
          ],
          stone,
          0,
          0,
          front,
        );
      }
      box(s * 10.2, 5.87, front + 0.08, 1.04, 6.05, 0.5, cream);
      box(s * 10.2, 5.87, -79.32, 1.04, 6.05, 0.5, cream);
      box(s * 16, 2.08, -78.4, 12, 4.16, 1.1, stone);
      put(new T.TorusGeometry(0.64, 0.13, 5, 12), gold, s * 1.23, 6.9, -79.56);
      const x = s * 18.1,
        z = -48.7;
      ring(x, z, 2.96, 2.26, 4.32, 3.53, cream, 6);
      ring(x, z, 5.22, 8.1, 3.53, 2.36, stone, 6);
      ring(x, z, 13.32, 4.98, 2.36, 2.36, '#e8caa4', 6);
      ring(x, z, 18.3, 2.68, 2.36, 3.52, stone, 6);
      ring(x, z, 20.98, 4.04, 3.52, 3.21, '#c89e6e', 6);
      ring(x, z, 25.02, 2.28, 3.21, 3.61, cream, 6);
      ring(x, z, 27.3, 2.14, 3.61, 0.18, '#e2ba7c', 6);
      box(x, 11.27, z, 5.37, 0.65, 5.24, cream);
    }
    block(0, 9.26, -78.36, 20, 18.52, 1.45, stone);
    box(0, 8.78, -77.48, 19.93, 12.11, 0.47, '#422933');
    panel(
      [
        ...curve,
        ...curve
          .slice(1)
          .reverse()
          .map(([x, y]) => [-x, y]),
      ],
      '#704738',
      0,
      0,
      -79.21,
    );
    box(0, 8.38, -79.36, 0.28, 11.28, 0.23, bronze);
    for (const y of [4.1, 8.08]) box(0, y, -79.36, 19.52, 0.34, 0.24, bronze);
    block(0, 1.22, -74, 20, 3.27, 7.2, '#a57d5c');
    box(0, 17.04, -66.29, 20.2, 3.04, 24.44, stone);
    box(0, 19.1, -66.48, 44.4, 1.28, 25.66, cream);
    ring(0, -68.07, 19.61, 4.4, 9.21, 9.21, stone);
    ring(0, -68.07, 24.01, 5.29, 9.21, 10.36, jade);
    ring(0, -68.07, 29.3, 3, 10.36, 9.17, '#d7b574');
    ring(0, -68.07, 32.3, 4.66, 9.17, 0, jade);
    ring(0, -68.07, 26, 0.86, 9.76, 9.98, '#debf87');
    block(0, 20.87, -57, 37.04, 3.59, 17.69, '#d0b08a');
    box(0, 23.56, -45, 38, 0.45, 0.51, bronze);
    const swag = new T.Shape();
    swag.moveTo(-16.5, 23.52);
    swag.lineTo(16.5, 23.52);
    swag.quadraticCurveTo(12, 18.56, 8.48, 22.81);
    swag.bezierCurveTo(7, 13.6, -7, 13.6, -8.48, 22.81);
    swag.quadraticCurveTo(-12, 18.56, -16.5, 23.52);
    put(new T.ShapeGeometry(swag), cream, 0, 0, -44.7);
    box(0, 20.7, -44.54, 2.2, 2.2, 0.12, '#bd894b', 0, 0.785);
    // Walkway behind the gate and the steps at the island entrance.
    block(0, 1.35, -45.7, 47, 3.13, 49.5, '#ac8666');
    for (let i = 0; i < 5; i++)
      box(0, 1.2 - i * 0.24, -78.9 - i * 1.59, 23 + i * 1.95, 3.32 - i * 0.48, 1.8, cream);
  }
  entrance();

  // Align the recessed rooms with the two collision spans beside home.
  function dugout(s) {
    const yaw = -s * 0.795;
    function place(geo, color, x, y, z) {
      put(
        geo,
        color,
        s * 29.42 + x * Math.cos(yaw) + z * Math.sin(yaw),
        y,
        0.46 + z * Math.cos(yaw) - x * Math.sin(yaw),
        yaw,
      );
    }
    function slab(x, y, z, w, h, d, color) {
      place(new T.BoxGeometry(w, h, d), color, x, y, z);
    }
    const wall = (x, y, z, w, h, d) =>
      block(
        s * 29.42 + x * Math.cos(yaw) + z * Math.sin(yaw),
        y,
        0.46 + z * Math.cos(yaw) - x * Math.sin(yaw),
        w,
        h,
        d,
        stone,
        yaw,
      );
    wall(0, 2.76, -6.28, 14.4, 5.6, 0.68);
    slab(0, 0.012, -3, 14.4, 0.12, 6.34, '#774759');
    slab(0, 0.085, -3.2, 13.55, 0.05, 5.54, '#ad7750');
    slab(0, 0.12, -3.2, 12.97, 0.05, 5.02, '#6e4541');
    slab(0, 5.16, -3, 14.52, 0.4, 6.24, '#906449');
    for (const side of sides) {
      wall(6.97 * side, 2.69, -3.02, 0.74, 5.4, 6.56);
      place(new T.CylinderGeometry(0.26, 0.83, 4.35, 9), '#799843', side * 6.9, 2.17, 0.53);
      place(new T.CylinderGeometry(0.33, 0.43, 0.54, 9), gold, side * 6.9, 4.49, 0.53);
      for (const [offset, color] of [
        [0, '#548540'],
        [0.34, '#7fa040'],
        [0.6, '#a3b64f'],
      ]) {
        const drape = new T.Shape();
        drape.moveTo(0, 5.31);
        drape.quadraticCurveTo(side * 3.4, 4.85 + offset, side * 6.96, 5.3);
        drape.quadraticCurveTo(side * 3.6, 1.66 + offset * 2.9, 0, 5.31);
        place(new T.ShapeGeometry(drape, 10), color, 0, 0, 0.53 + offset * 0.1);
      }
    }
    place(new T.CylinderGeometry(0.47, 0.73, 1.47, 10), '#a85938', -5.31, 0.87, -4.7);
    place(new T.CylinderGeometry(0.38, 0.47, 0.47, 10), '#ca8551', -5.31, 1.82, -4.7);
    place(new T.CylinderGeometry(0.94, 0.94, 0.17, 16).rotateX(Math.PI / 2), gold, 0, 5, 0.68);
    place(new T.BoxGeometry(0.85, 0.85, 0.12).rotateZ(0.785), jade, 0, 5, 0.8);
  }

  // The asymmetric lookout is visible above the third-base gallery.
  const lookoutX = -94,
    lookoutZ = 6;
  block(-83.8, 6.5, lookoutZ, 23, 13, 11.55, stone);
  box(-83.8, 13.23, lookoutZ, 23.6, 0.6, 12.21, cream);
  for (const [h, t, r, u, c] of [
    [0, 24, 7.4, 6.68, stone],
    [24, 26, 7.89, 7.89, bronze],
    [26, 32, 6.67, 6.24, cream],
    [32, 33, 7, 7, '#955b4c'],
    [33, 44, 6.24, 5.38, stone],
    [44, 46, 6.31, 6.31, bronze],
    [46, 54, 5.72, 5.95, cream],
    [54, 60, 5.95, 7.97, '#b36f54'],
    [60, 65, 7.97, 7.22, cream],
    [65, 70, 7.22, 0.61, '#bd7359'],
    [70, 75, 0.53, 0.03, bronze],
  ])
    ring(lookoutX, lookoutZ, h, t - h, r, u, c);
  for (const s of sides) {
    tower(s * 27.59, 115.34, false);
    tower(s * 27.59, 153.03, false);
    tower(s * 59.33, 59.26, true);
    for (const [x, z, u, v, h] of [
      [27.6, 124, 55.83, 92.7, 19],
      [55.83, 92.7, 60.78, 60.91, 19],
      [60.78, 60.91, 83, 60.91, 19],
      [83, 60.91, 83, 18, 19],
      [83, 18, 59, -14, 19],
      [59, -14, 38, -38, 21],
      [38, -38, 19, -52, 20],
      [21, 155, 64, 142, 31.6],
      [64, 142, 92, 107, 31.6],
      [92, 107, 83, 58, 31.6],
    ]) {
      if (s > 0) rampart(x, z, u, v, h, h > 30);
      else rampart(-u, v, -x, z, h, h > 30);
    }
    box(s * 55.83, 20.28, 92.7, 6.4, 7.5, 6.4, cream);
    box(s * 55.83, 23.85, 92.7, 7.52, 0.64, 7.52, '#f7e5bf');
    for (const [offset, size, color] of [
      [3.23, 1.08, cream],
      [3.31, 0.87, shadow],
    ]) {
      put(
        new T.CylinderGeometry(size, size, 0.12, 6).rotateX(Math.PI / 2),
        color,
        s * 55.83,
        20.61,
        92.7 - offset,
        Math.PI,
      );
    }
    ring(s * 55.83, 92.7, 24, 2.1, 5.37, 0.1, '#d3ad76', 4, Math.PI / 4);
    // Kinked braziers stand between the two rows of ramparts.
    for (const [x, z] of [
      [49, 131.5],
      [73.7, 108.8],
    ]) {
      // The six-sided braziers kink at unequal heights. Connect each
      // course to the centre of the next one instead of stacking tilted tubes.
      const stations = [
        [2.84, 1, 3.1],
        [12, 1, 2.1],
        [22, -0.51, 2.52],
        [28.3, 1.43, 2.86],
        [36.16, -0.5, 3.37],
        [41.72, 0, 5.71],
      ];
      for (let i = 1; i < stations.length; i++) {
        const [h, dx, r] = stations[i - 1],
          [top, end, t] = stations[i];
        const geo = new T.CylinderGeometry(t, r, top - h, 6).rotateY(0.34);
        const pos = geo.attributes.position;
        for (let j = 0; j < pos.count; j++) pos.setX(j, pos.getX(j) + (s * (end - dx) * pos.getY(j)) / (top - h));
        geo.computeVertexNormals();
        stonework(geo, '#624547', s * (x + (dx + end) / 2), (top + h) / 2, z);
        ring(s * (x + end), z, top - 0.45, 0.81, t + 0.23, t + 0.24, '#e2ae5d', 6, 0.34);
      }
      ring(s * x, z, 41.95, 0.36, 5.85, 5.95, gold, 6, 0.34);
      fire.push(new T.CylinderGeometry(2.2, 4.18, 15, 16, 12, true).translate(s * x, 49.58, z));
    }
    dugout(s);
    // Continuous stone court between the recessed shops and the backstop.
    const paving = new T.Shape(
      [
        [8, -20],
        [23, -9],
        [38, 4],
        [51, 25],
        [73, 26],
        [74, 60],
        [83, 60],
        [83, 18],
        [59, -14],
        [38, -38],
        [19, -52],
        [8, -52],
      ].map(([x, z]) => new T.Vector2(x * s, z)),
    );
    put(new T.ShapeGeometry(paving).rotateX(Math.PI / 2), '#b69273', 0, 2.76, 0);
    // Fill the ground under the outside courts, clear of the field.
    const court = new T.Shape(
      [
        [22, 110],
        [39, 87],
        [55, 64],
        [83, 60],
        [92, 107],
        [64, 142],
        [22, 154],
      ].map(([x, z]) => new T.Vector2(s * x, z)),
    );
    put(new T.ShapeGeometry(court).rotateX(Math.PI / 2), '#c09368', 0, 2.85, 0);
    ring(s * 51.5, 52.3, 4.92, 12, 0.23, 0.16, gold);
    jewel(s * 51.5, 17, 52.3, 0.46, 0.46, 0.46, gold);
    for (let i = 0; i < 3; i++)
      panel(
        [
          [0, 0],
          [-s * 1.37, -0.73],
          [0, -1.39],
        ],
        plum,
        s * 51.5,
        16.45 - i * 1.63,
        52.3,
      );
  }
  const flames = new T.Mesh(mergeGeometries(fire), plumeMaterial(surfaces));
  flames.name = 'wario-flames';
  group.add(flames);
  const walls = masonry.finish('palace-stone', shadows);
  surfaces.shade(walls.material, 'palaceStone');
  const ramparts = plaster.finish('wario-ramparts', shadows);
  surfaces.shade(ramparts.material, 'stucco');
  group.add(ramparts, walls, trim.finish('wario-trim', shadows));
}

// All four plumes use the field's noise and clock. Follow a parcel of
// rising air through the column so the outline and its hot core move together.
function plumeMaterial(surfaces) {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: surfaces.time, noiseMap: { value: surfaces.noise } },
    vertexShader: `
      uniform float time;
      varying vec3 flow;
      varying float facing, height;
      void main() {
        height = uv.y;
        float rise = height - .245*time;
        vec3 axis = position - vec3(normal.x,0.,normal.z)*mix(4.18,2.2,height);
        float phase = axis.x*.77 + axis.z*.32;
        float roll = 10.5*rise + phase;
        vec3 p = position;
        float swell = .19*sin(roll) + .095*sin(roll*1.7+phase);
        p.xz += normal.xz * (swell*3.2-.52)*smoothstep(0.,.22,height);
        p.x += height * (1.32*sin(roll*.68)+.86*sin(phase+time*.58));
        p.z += height * cos(roll*.83);
        flow = vec3(position.xz*.61, rise*6.);
        vec4 eye = modelViewMatrix * vec4(p,1.);
        facing = dot(normalize(normalMatrix*normal), normalize(-eye.xyz));
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `
      uniform sampler2D noiseMap;
      varying vec3 flow;
      varying float facing, height;
      float grain(vec2 p) { return texture2D(noiseMap,p/256.).r-.5; }
      void main() {
        vec2 q = vec2(flow.x+.39*flow.y,flow.z+.35*flow.y);
        float drift = grain(q*.78);
        float heat = .68*drift + .37*grain(q*vec2(2.6,1.55)+drift)
                   + .16*grain(q*vec2(6.,3.2));
        float plume = 1.-height+.42*heat;
        float density = smoothstep(.09,.59,plume)*smoothstep(0.,.91,facing);
        density *= 1.-smoothstep(.74,1.,height);
        float core = smoothstep(.09,1.21,plume+.35*heat+.37*facing-.35);
        vec3 color = mix(vec3(1.,.135,.016), vec3(1.,.72,.19),core);
        gl_FragColor = vec4(color, .86*density);
        #include <colorspace_fragment>
      }`,
  });
}
