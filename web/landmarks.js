// Local coordinates in map units, with the outfield towards negative Z.
// The field stays visible through the front of each architectural silhouette.
export function landmarks({ block, cone, dome, anchor }) {
  const ivory = '#fff2ca',
    gold = '#ffc039',
    pink = '#ef496b',
    slate = '#414368',
    ruby = '#b52c35';
  const tower = (x, z, r, h, c, roof) => {
    cone(x, 0, z, r, 1, h, c);
    cone(x, h - 0.17, z, r * 1.14, 1, 0.18, ivory);
    cone(x, h, z, r * 1.36, 0, r * 2.6, roof);
    cone(x, h + r * 2.6 - 0.08, z, 0.064, 1, 0.43, gold, 5);
    block(x + 0.17, h + r * 2.6 + 0.24, z, 0.35, 0.2, 0.055, roof);
    block(x, h - 0.47, z + r, 0.17, 0.33, 0.055, slate);
  };
  anchor('Peach Garden');
  block(0, 0.83, -2.03, 3.32, 1.66, 0.82, '#ffe5d1');
  block(0, 1.61, -2.03, 3.44, 0.18, 0.95, pink);
  for (const i of [-1, 1]) {
    tower(i * 1.54, -1.84, 0.35, 1.8, ivory, pink);
    tower(i * 0.81, -2.24, 0.31, 2.11, '#ffdcc5', pink);
    for (const j of [0.55, 1.1]) block(i * j, 1.21, -1.59, 0.19, 0.41, 0.06, slate);
  }
  tower(0, -2.03, 0.6, 2.55, '#fff6dd', pink);
  block(0, 0.77, -1.44, 0.52, 1.25, 0.09, '#943155');
  dome(0, 1.46, -1.38, 0.26, 0.26, gold);

  anchor('DK Jungle');
  const peak = -3.32;
  cone(0, -0.38, peak, 2.04, 0.64, 1.12, '#518334', 13);
  cone(0, 0.74, peak, 1.54, 0.47, 1.78, '#84543c', 13);
  cone(0, 2.5, peak, 0.77, 0.94, 0.27, '#503434', 13);
  cone(0, 2.78, peak, 0.62, 1, 0.04, '#ff6222', 13);
  cone(0, 2.83, peak, 0.34, 1, 0.03, '#ffbc23', 13);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    dome(1.46 * Math.sin(a), 0.49, peak + 1.26 * Math.cos(a), 0.49, 0.54, i % 2 ? '#46983a' : '#237954');
  }

  anchor('Yoshi Park');
  // Keep the mill behind right field and the boardwalk clear on the left.
  const mx = 1.54,
    mz = -1.76;
  cone(mx, 0, mz, 0.59, 0.69, 1.68, ivory, 12);
  cone(mx, 1.64, mz, 0.66, 0, 0.78, '#e63f30', 12);
  block(mx, 0.3, mz + 0.55, 0.3, 0.6, 0.1, '#95452d');
  for (let i = 0; i < 4; i++) {
    const angle = 0.65 + (i * Math.PI) / 2;
    const sail = (d, w, h, c, dz) =>
      block(mx + Math.cos(angle) * d, 1.48 + Math.sin(angle) * d, mz + dz, w, h, 0.07, c, 0, angle);
    sail(0.66, 1.33, 0.102, '#91572b', 0.68);
    sail(0.85, 0.92, 0.26, ivory, 0.74);
    for (let j = 0; j < 3; j++) sail(0.6 + 0.26 * j, 0.041, 0.26, '#cf965c', 0.79);
  }
  dome(mx, 1.48, mz + 0.82, 0.17, 0.17, gold);
  for (const [x, z] of [
    [-1.58, -1.58],
    [2.25, 0.24],
    [-0.64, -2.57],
  ]) {
    block(x, 0.36, z, 0.93, 0.69, 0.78, '#ffe2aa');
    block(x, 0.24, z + 0.4, 0.22, 0.46, 0.06, '#ae6935');
    for (const s of [-1, 1]) block(x + s * 0.29, 0.42, z + 0.42, 0.21, 0.23, 0.06, '#509db2');
    for (const i of [-1, 1]) block(x + i * 0.28, 0.82, z, 0.69, 0.14, 0.97, '#dd4531', 0, -i * 0.53);
  }

  anchor('Bowser Castle');
  // An open cutaway through the keep, with the actual indoor bowl below.
  const battlement = (x, z, w, h, yaw) => {
    block(x, h / 2, z, w, h, 0.4, slate, yaw);
    block(x, h - 0.21, z, w, 0.15, 0.45, ruby, yaw);
    const n = Math.ceil(w / 0.52);
    for (let i = 0; i < n; i++) {
      const dx = w * ((i + 0.5) / n - 0.5);
      block(x + Math.cos(yaw) * dx, h + 0.13, z - Math.sin(yaw) * dx, 0.32, 0.3, 0.42, '#656083', yaw);
    }
  };
  battlement(0, -1.86, 4.3, 1.93, 0);
  for (const i of [-1, 1]) {
    battlement(i * 2, 0, 3.7, 1.05, Math.PI / 2);
    battlement(i * 1.35, 1.76, 1.21, 0.48, 0);
    for (const z of [-1.72, 1.65]) {
      const x = i * 1.95,
        h = z < 0 ? 2.27 : 1.02;
      cone(x, 0, z, 0.52, 1, h, slate, 8);
      cone(x, h - 0.22, z, 0.62, 1, 0.18, ruby, 8);
      cone(x, h - 0.04, z, 0.6, 1, 0.21, '#514d6d', 8);
      cone(x, h + 0.16, z, 0.48, 0, 0.6, '#282c47', 8);
      block(x, h - 0.52, z + 0.5, 0.16, 0.35, 0.08, '#ff983b');
    }
    for (let j = 1; j <= 3; j++) block(i * j * 0.51, 1.38, -1.63, 0.16, 0.54, 0.07, '#ff932f');
  }
  block(0, 2.17, -1.88, 1.16, 1.22, 0.7, '#4c4058');
  for (const i of [-1, 1]) cone(i * 0.46, 2.7, -1.86, 0.24, 0, 0.64, ivory);
  block(0, 2.31, -1.5, 0.62, 0.62, 0.1, '#ffa51a', 0, 0.785);
  // The desert park already has the palace walls. Accentuate its golden
  // centrepiece, purple bands, flanking columns and entry stair.
  anchor('Wario Palace');
  block(0, 1.07, -2.32, 3.37, 2.1, 0.64, '#e39745');
  for (const i of [-1, 1]) {
    for (const z of [-1.65, 1.34]) {
      const x = i * (z < 0 ? 1.96 : 1.64),
        h = z < 0 ? 2.28 : 1.37;
      cone(x, 0, z, 0.42, 0.83, h, '#ffc465', 8);
      cone(x, h - 0.29, z, 0.45, 1, 0.24, '#713b9b', 8);
      cone(x, h - 0.04, z, 0.53, 0, 0.66, gold, 8);
    }
    block(i * 1.35, 1.6, -1.95, 0.21, 0.74, 0.12, '#683775');
  }
  block(0, 2.12, -2.28, 3.54, 0.2, 0.85, gold);
  dome(0, 2.48, -2.23, 0.85, 0.77, '#ffcb3b');
  block(0, 2.06, -1.47, 1.54, 0.84, 0.21, '#673181');
  for (let i = 0; i < 4; i++)
    block(-0.4275 + i * 0.285, 2.07, -1.345, 0.14, 0.61, 0.08, gold, 0, i % 2 ? -0.48 : 0.48);
  for (let i = 0; i < 4; i++)
    block(0, 0.15 - i * 0.032, 1.97 + i * 0.17, 1.2 + i * 0.15, 0.14, 0.19, '#fff2b0');
}

export function toyPlatform({ block, cone, anchor }) {
  anchor('Toy Field');
  const deck = (x, z, r, n) => {
    cone(x, -0.68, z, r * 0.94, 1, 0.6, '#354768', 48);
    cone(x, -0.56, z, r, 1, 0.13, '#5a84bb', 48);
    cone(x, -0.28, z, r, 1, 0.16, '#ffb52d', 48);
    cone(x, -0.13, z, r, 1, 0.13, '#9aadc3', 48);
    cone(x, 0, z, r - 0.21, 1, 0.017, '#526681', 48);
    cone(x, 0.017, z, r - 0.33, 1, 0.018, '#bac6d0', 48);
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * i) / n,
        s = Math.sin(a),
        c = Math.cos(a);
      const at = (d, y, w, h, l, k) => block(x + d * s, y, z + d * c, w, h, l, k, a);
      at(r - 0.02, -0.2, 0.52, 0.53, 0.39, '#657ba0');
      at(r - 0.02, 0.077, 0.54, 0.045, 0.41, '#c7d7e0');
      at(r - 0.49, 0.046, 0.15, 0.019, 0.15, '#485778');
      at(r - 0.49, 0.062, 0.09, 0.016, 0.09, '#e7f6fd');
      at(r + 0.18, -0.19, 0.29, 0.08, 0.032, i % 2 ? '#59eaff' : '#fff7a8');
    }
  };
  deck(0, 0, 3.28, 20);
  deck(-5.03, 1.1, 2.13, 14);
  // Panel seams and alternating enamel tabs surround the inset diamond.
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    const stripe = (r, w, h, c, y = 0.045) => block(r * Math.sin(a), y, r * Math.cos(a), w, 0.015, h, c, a);
    stripe(2.31, 0.025, 0.92, '#7784a0', 0.039);
    stripe(2.51, 0.45, 0.11, j % 2 ? '#2678da' : '#f74743');
    stripe(2.16, 0.565, 0.085, '#f7f4c8');
  }
  cone(-5.03, 0.04, 1.1, 1.14, 1, 0.08, '#4e5b74', 28);
  cone(-5.03, 0.1, 1.1, 0.93, 1, 0.86, '#2cc454', 24);
  cone(-5.03, 0.85, 1.1, 1.05, 1, 0.34, '#52de4f', 24);
  cone(-5.03, 1.19, 1.1, 0.77, 1, 0.02, '#125241', 24);
  for (const a of [1.22, -1.22, Math.PI]) {
    const x = 2.62 * Math.sin(a),
      z = 2.62 * Math.cos(a);
    cone(x, 0.02, z, 0.25, 0.54, 1.39, '#3a4e68');
    block(x, 1.5, z, 0.71, 0.43, 0.28, '#234181', a);
    block(x, 1.74, z, 0.78, 0.08, 0.32, '#f8c938', a);
    for (const u of [-0.16, 0.16])
      block(
        x + Math.cos(a) * u - 0.16 * Math.sin(a),
        1.49,
        z - Math.sin(a) * u - 0.16 * Math.cos(a),
        0.24,
        0.23,
        0.09,
        '#fff1a3',
        a,
      );
  }
}
