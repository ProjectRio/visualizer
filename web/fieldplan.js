// The field plan: a park's playing field as clean vector shapes.
//
// Each park has an editable SVG in web/parks, drawn by hand or with
// tools/trace_fields.py. It describes dirt, pads, paths and field markings
// in metres, x across and y the distance out from home plate. This lays those
// shapes on the ground as geometry with procedural materials. Each edge is as
// sharp from a metre away as it is from the stands. Nothing here is a picture.
//
//   const plan = buildFieldPlan(json.Plan, { tint, shadows });
//   group.add(plan.group);          // fills in once the SVG has loaded
//   await plan.ready;
//
// SVG support is what the plans use: filled paths (with holes, even-odd),
// circles, rects, polygons, and stroked lines. Elements paint in document
// order. The element with id="ground" is skipped: the park's own ground
// triangles are drawn in that colour (json.Plan.ground) instead.

import { castleField } from './castle.js';
import { fieldSurface } from './surfaces.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';

const LIFT = 0.02; // metres above the ground the plan lies
const CURVE_STEPS = 48; // straight pieces per curve: a 9 m circle stays round

// A flat shape or stroke from the loader (x, y in the z = 0 plane) laid on the
// ground: x stays, y becomes z, faces and normals turned to look up.
function onGround(geometry, paving) {
  const src = geometry.getAttribute('position');
  const pos = new Float32Array(src.count * 3);
  const up = new Float32Array(src.count * 3);
  for (let i = 0; i < src.count; i++) {
    pos[i * 3] = src.getX(i);
    pos[i * 3 + 1] = LIFT;
    pos[i * 3 + 2] = src.getY(i);
    up[i * 3 + 1] = 1;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(up, 3));
  const index = geometry.getIndex();
  const order = index ? Array.from(index.array) : Array.from({ length: src.count }, (_, i) => i);
  // swapping x-y for x-z mirrors the winding; put the front face on top again
  for (let i = 0; i < order.length; i += 3) [order[i + 1], order[i + 2]] = [order[i + 2], order[i + 1]];
  out.setIndex(order);
  if (paving) {
    // ShapeGeometry has one group per SVG contour. Map each run across
    // its own width so the two bevels follow diagonal and mitred cuts.
    const uv = new THREE.BufferAttribute(new Float32Array(src.count * 2), 2);
    const dx = paving[0],
      dz = paving[1];
    for (const { start, count } of geometry.groups) {
      let lo = Infinity,
        hi = -Infinity;
      for (let k = start; k < start + count; k++) {
        const i = order[k],
          x = src.getX(i),
          z = src.getY(i);
        const v = z * dx - x * dz;
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
        uv.setXY(i, x * dx + z * dz, v);
      }
      const mid = (lo + hi) / 2;
      for (let k = start; k < start + count; k++) {
        const i = order[k];
        // The two wide mitres at home are single corner stones.
        if (hi - lo > 2) uv.setXY(i, 0.77, 0);
        else uv.setY(i, src.getY(i) * dx - src.getX(i) * dz - mid);
      }
    }
    out.setAttribute('uv', uv);
  }
  geometry.dispose();
  return out;
}

/**
 * Build the plan named by `plan` ({ svg, ground, gain }).
 * `tint` (THREE.Color) multiplies every colour: the theme's light for the park.
 * Returns { group, ready }; the group is empty until `ready` resolves.
 */
export function buildFieldPlan(
  plan,
  { tint = new THREE.Color('#ffffff'), shadows = false, surfaces, park, signal, glow } = {},
) {
  const group = new THREE.Group();
  group.name = 'field-plan';
  const materials = new Map();
  const material = (style, layer, id) => {
    const key = `${style}|${layer}`;
    if (!materials.has(key)) {
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color().setStyle(style).multiply(tint),
        roughness: 0.9,
        // A field inlay must never win the depth test against a raised base
        // or the chalk. Offset grows with the camera distance, so avoid it.
        depthWrite: false,
      });
      surfaces?.shade(mat, fieldSurface(park, style, id));
      materials.set(key, mat);
    }
    return materials.get(key);
  };
  const diagonal = Math.SQRT1_2;
  const axes = {
    descending: [diagonal, -diagonal],
    ascending: [diagonal, diagonal],
    horizontal: [1, 0],
    vertical: [0, 1],
  };
  const add = (geometry, style, layer, id) => {
    const mesh = new THREE.Mesh(
      onGround(geometry, park === 'garden' && axes[id]),
      material(style, layer, id),
    );
    mesh.name = id || '';
    mesh.renderOrder = -500 + layer;
    mesh.receiveShadow = shadows;
    group.add(mesh);
  };

  const base = import.meta.url;
  const drawing = plan.source
    ? Promise.resolve(plan.source)
    : fetch(new URL(`./parks/${plan.svg}`, base), { signal }).then((response) => {
        if (!response.ok) throw Error(`${plan.svg}: ${response.status}`);
        return response.text();
      });
  const ready = drawing
    .then((text) => {
      if (signal?.aborted) return;
      const { paths } = new SVGLoader().parse(text);
      if (park === 'castle' && paths.some(p => p.userData.node.id === 'deck')) {
        castleField(group, paths, surfaces, shadows, glow);
        return;
      }
      paths.forEach((path, layer) => {
        if (path.userData.node?.id === 'ground') return;
        const style = path.userData.style;
        if (park === 'palace' && path.userData.node?.id === 'infield')
          surfaces?.setFanEdge(path.subPaths[0], plan.ground);
        if (park === 'jungle' && path.userData.node?.id === 'earth')
          surfaces?.setSoilEdge(
            path.subPaths,
            paths.find((p) => p.userData.node?.id === 'banks')?.subPaths,
            plan.ground,
            style.fill,
            tint,
          );
        if (style.fill && style.fill !== 'none') {
          const shapes = Number(THREE.REVISION) >= 185 ? path.toShapes() : SVGLoader.createShapes(path);
          if (shapes.length)
            add(
              new THREE.ShapeGeometry(shapes, park === 'meadow' ? 10 : CURVE_STEPS),
              style.fill,
              layer,
              path.userData.node?.id,
            );
        }
        if (style.stroke && style.stroke !== 'none') {
          // Subpaths of the same SVG stroke share one material and depth.
          const strokes = path.subPaths
            .map((sub) => SVGLoader.pointsToStroke(sub.getPoints(CURVE_STEPS), style))
            .filter(Boolean);
          if (strokes.length) {
            const geometry = strokes.length === 1 ? strokes[0] : mergeGeometries(strokes);
            add(geometry, style.stroke, layer, path.userData.node?.id);
          }
        }
      });
    })
    .catch((error) => {
      if (!signal?.aborted) throw error;
    });
  return { group, ready };
}
