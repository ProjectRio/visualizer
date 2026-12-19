// The two rakes in Group03. Each line joins the foot of an aisle to its
// top, in metres. Mirror the banks on the other side of the royal box.
import * as T from 'three';

const banks = [
  {
    low: 2.604,
    high: 5.808,
    rows: 4,
    aisles: [
      [23.88, -23.59, 26.63, -29.79],
      [32.75, -18.42, 36.95, -23.73],
      [39.78, -12.53, 44.12, -17.73],
      [46.59, -5.83, 51.73, -10.24],
      [52.59, 1.12, 57.91, -3.08],
      [58.09, 9.11, 64, 5.79],
      [62.85, 17.88, 69.01, 15.04],
    ],
  },
  {
    low: 11.808,
    high: 17.401,
    rows: 6,
    aisles: [
      [29.53, -19.74, 34.94, -27.75],
      [37.98, -12.67, 44.3, -19.92],
      [45.37, -5.64, 52.44, -12.17],
      [52.09, 2.15, 59.75, -3.69],
      [57.94, 11.03, 66.18, 6.05],
      [62.62, 19.63, 71.34, 15.61],
    ],
  },
];

export function gardenGallery(box) {
  for (const { low, high, rows, aisles } of banks)
    for (const sign of [-1, 1]) {
      const rise = (high - low) / rows;
      for (let row = 0; row < rows; row++) {
        // Preserve the row divisions even when the camera is below the seat tops.
        const stone = row % 2 ? '#d7ccc1' : '#c5b9ae';
        const t = (row + 0.5) / rows,
          y = low + (row + 1) * rise;
        const at = ([x, z, u, v]) => [sign * T.MathUtils.lerp(x, u, t), T.MathUtils.lerp(z, v, t)];
        for (let i = 1; i < aisles.length; i++) {
          const [x, z] = at(aisles[i - 1]),
            [u, v] = at(aisles[i]);
          const w = Math.hypot(u - x, v - z),
            dx = (u - x) / w,
            dz = (v - z) / w;
          const yaw = Math.atan2(-dz, dx),
            depth = (rows === 4 ? 6.83 : 9.62) / rows;
          box((x + u) / 2, y - rise * 0.51, (z + v) / 2, w - 1.58, rise, depth + 0.19, stone, yaw);
          for (const end of i === 1 ? [0, 1] : [1]) {
            // Leave a stone coping along the outside of the last bay.
            const outside = end && i === aisles.length - 1;
            const px = end ? u : x,
              pz = end ? v : z;
            for (const j of [-0.25, 0.25]) {
              box(
                px + sign * dz * j * depth,
                y + rise * (j - 0.25) + 0.14,
                pz - sign * dx * j * depth,
                1.78,
                rise * 0.53,
                depth * 0.52,
                outside ? '#dfd2be' : '#ad4850',
                yaw,
              );
            }
          }
        }
      }
    }
}
