import * as T from 'three';
import { applyPolishedLayer } from './maskedLayers.js';

// Retain the editor's baked vertex lighting, sampler settings and GX layer
// metadata. A global per-mesh depth offset exposes the underside of the field.
export function prepare(root, entry, kind, url) {
  let restored = 0;
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const src = mesh.material;
    if (src.userData.maskedLayer) {
      if (src.alphaMap?.channel !== 0 || src.map?.channel !== 1 || !mesh.geometry.hasAttribute('uv1')) {
        throw Error('Missing independent mask UVs. Update MSSB-Editor and restart the reference server.');
      }
      restored++;
    }
    const { decal = 0, blend, dim } = src.userData;
    const mario = entry === 8 || entry === 9;
    const waves = url === '/model/21/2.glb';
    const additive = blend === 'add' || waves;
    const field = kind === 'park';
    const tex = Number(/^tex(\d+)/.exec(src.name)?.[1]);

    const layer = decal || additive || src.transparent;
    const mat = new T.MeshBasicMaterial({
      name: src.name,
      map: src.map,
      alphaMap: src.alphaMap,
      color: src.color,
      vertexColors: src.vertexColors,
      side: T.DoubleSide,
      forceSinglePass: true,
      opacity: dim ?? src.opacity,
      alphaTest: src.alphaTest,
      transparent: Boolean(layer),
      depthWrite: !layer,
      blending: additive ? T.AdditiveBlending : T.NormalBlending,
      polygonOffset: Boolean(decal),
      polygonOffsetFactor: 0,
      polygonOffsetUnits: -2,
    });
    if (mat.map) mat.map.anisotropy = 2;
    applyPolishedLayer(src, mat);
    mesh.material = mat;
    if (decal) mesh.renderOrder = decal;
    if (/glare|加算光/i.test(mesh.name + mesh.parent.name)) mesh.visible = false;
    if (kind === 'sky') {
      mat.depthWrite = false;
      mat.transparent = false;
      mesh.renderOrder = -100;
    }
    // The lamp glow pack belongs to the night sky. Wave highlights
    // and surf are additive over the static sea.
    if (url === '/model/21/16.glb') {
      if (entry === 8) mesh.visible = false;
      else mat.opacity *= 0.16;
    }
    if (mario && field && tex === (entry === 8 ? 118 : 91)) mat.blending = T.AdditiveBlending;
    if (waves) mat.opacity *= entry === 8 ? 0.56 : 0.32;
    // Moving water uses intensity textures and a color register. Use
    // static tints for the reference view where the export lacks that register.
    if (url === '/model/26/15.glb' || url === '/model/26/17.glb') {
      if (tex === 1) {
        mat.color.set('#81c9e2');
        mat.blending = T.AdditiveBlending;
        mat.opacity = 0.42;
        mesh.renderOrder = 2;
      } else if (mesh.name.includes('river')) {
        mat.color.set('#40aaca');
        mesh.renderOrder = 1;
      }
    }
    if (url === '/model/25/15.glb') {
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          'diffuseColor.rgb *= vec3(.05,.34,.54) * (.55 + 20. * texture2D(map,vMapUv).r);',
        );
      };
    }
    // On the paper edges the full-resolution corrugation is much finer
    // than the console's pixel footprint. Filter the original sampler.
    if (entry === 15 && field && (tex === 36 || tex === 37)) {
      mat.map.anisotropy = 1;
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          'diffuseColor *= texture2D(map,vMapUv,1.65);',
        );
      };
    }
  });
  // Group01 carries the emblem and mound. Group03 has seven raised rim sections.
  if (entry === 15 && kind === 'park' && restored < 10) {
    throw Error('Incomplete Yoshi Park masks. Restart with the corrected MSSB-Editor exporter.');
  }
}
