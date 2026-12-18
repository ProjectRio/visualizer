// Block lettering laid directly in field coordinates. A single indexed mesh
// per park keeps fine strokes sharp without font dependencies or image maps.
import * as THREE from 'three';

const lettering = {
  F: '000444 0222',
  L: '040040',
  O: '011030414334140301',
  U: '040110304144',
};

// Each pair of digits gives x and z on the letter's four-unit grid.
export function fieldLettering(park) {
  const vertices = [],
    indices = [];
  function word(text, place) {
    for (let i = 0; i < text.length; i++) {
      if (text[i] === ' ') continue;
      const left = (i - text.length / 2) * 6.6 + 1.3;
      for (const line of lettering[text[i]].split(' ')) {
        for (let k = 2; k < line.length; k += 2) {
          const x = +line[k - 2],
            z = +line[k - 1];
          const dx = line[k] - x,
            dz = line[k + 1] - z;
          const len = Math.hypot(dx, dz);
          const u = dx / len,
            v = dz / len;
          const start = vertices.length / 3;
          for (const along of [-0.55, len + 0.55])
            for (const across of [-0.72, 0.72]) {
              vertices.push(...place(left + x + along * u - across * v, z + along * v + across * u - 2));
            }
          indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
        }
      }
    }
  }
  if (park === 'toy') {
    // The two foul lanes are five metres below the upper deck.
    for (const side of [-1, 1])
      for (const offset of [3, 21, 39]) {
        word('FOUL', (x, z) => [
          side * (offset + 14) + 0.36 * x - side * 0.45 * z,
          -4.92,
          offset + side * 0.36 * x + 0.45 * z,
        ]);
      }
  } else return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const letters = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({
      color: '#fffbe2',
      side: THREE.DoubleSide,
      emissive: '#88889a',
    }),
  );
  letters.receiveShadow = true;
  return letters;
}
