// Local coordinates in map units, with the outfield towards negative Z.
// The field stays visible through the front of each architectural silhouette.
export function landmarks({ block, cone, anchor }) {
  const ivory = '#fff2ca',
    slate = '#57505a',
    ruby = '#ad4c32';

  anchor('Bowser Castle');
  // Basalt foundation under the open channels and the gate.
  cone(0, -0.045, 0, 1.86, 0.96, 0.068, '#514642', 16);
  // An open cutaway through the keep, with the actual indoor bowl below.
  const battlement = (x, z, w, h, yaw) => {
    block(x, h / 2, z, w, h, 0.4, slate, yaw);
    block(x, h - 0.21, z, w, 0.15, 0.45, ruby, yaw);
    const n = Math.ceil(w / 0.52);
    for (let i = 0; i < n; i++) {
      const dx = w * ((i + 0.5) / n - 0.5);
      block(x + Math.cos(yaw) * dx, h + 0.13, z - Math.sin(yaw) * dx, 0.32, 0.3, 0.42, '#837a79', yaw);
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
      cone(x, h - 0.04, z, 0.6, 1, 0.21, '#776865', 8);
      cone(x, h + 0.16, z, 0.48, 0, 0.6, '#353341', 8);
      block(x, h - 0.52, z + 0.5, 0.16, 0.35, 0.08, '#ff983b');
    }
    for (let j = 1; j <= 3; j++) block(i * j * 0.51, 1.38, -1.63, 0.16, 0.54, 0.07, '#ff932f');
  }
  block(0, 2.17, -1.88, 1.16, 1.22, 0.7, '#564b50');
  for (const i of [-1, 1]) cone(i * 0.46, 2.7, -1.86, 0.24, 0, 0.64, ivory);
  block(0, 2.31, -1.5, 0.62, 0.62, 0.1, '#ffa51a', 0, 0.785);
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
  // Leave the pipe at the western landing while the diamond turns.
  const px = -3.93 * Math.SQRT1_2,
    pz = 6.13 * Math.SQRT1_2;
  deck(px, pz, 2.13, 14);
  // Panel seams and alternating enamel tabs surround the inset diamond.
  for (let j = 0; j < 24; j++) {
    const a = (j * Math.PI) / 12;
    const stripe = (r, w, h, c, y = 0.045) => block(r * Math.sin(a), y, r * Math.cos(a), w, 0.015, h, c, a);
    stripe(2.31, 0.025, 0.92, '#7784a0', 0.039);
    stripe(2.51, 0.45, 0.11, j % 2 ? '#2678da' : '#f74743');
    stripe(2.16, 0.565, 0.085, '#f7f4c8');
  }
  cone(px, 0.04, pz, 1.14, 1, 0.08, '#4e5b74', 28);
  cone(px, 0.1, pz, 0.93, 1, 0.86, '#2cc454', 24);
  cone(px, 0.85, pz, 1.05, 1, 0.34, '#52de4f', 24);
  cone(px, 1.19, pz, 0.77, 1, 0.02, '#125241', 24);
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
