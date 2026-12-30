import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Each set of pieces sharing a pivot becomes one draw, including the rail fence.
export function batch(fence = false) {
  const pieces = [];
  function put(geo, color, x, y, z, yaw = 0, tilt = 0) {
    geo.rotateZ(tilt).rotateY(yaw).translate(x, y, z);
    if (fence) {
      // Each board has its own UV square. Other cutouts in this batch
      // use the centre of the square to skip the edge shading.
      if (!geo.hasAttribute('uv')) {
        const uv = new Float32Array(geo.attributes.position.count * 2).fill(0.5);
        geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      }
    } else geo.deleteAttribute('uv');
    const c = new T.Color(color),
      attr = new T.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    const tint = geo.getAttribute('color');
    for (let i = 0; i < attr.count; i++) {
      if (tint) attr.setXYZ(i, c.r * tint.getX(i), c.g * tint.getY(i), c.b * tint.getZ(i));
      else attr.setXYZ(i, c.r, c.g, c.b);
    }
    geo.setAttribute('color', attr);
    pieces.push(geo);
  }
  function box(x, y, z, w, h, d, color, yaw, tilt) {
    put(new T.BoxGeometry(w, h, d), color, x, y, z, yaw, tilt);
  }
  function finish(name, shadows, material) {
    const geo = mergeGeometries(pieces);
    const mesh = new T.Mesh(geo, material ?? new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = shadows;
    return mesh;
  }
  return { put, box, finish };
}
