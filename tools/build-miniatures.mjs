// Run against the Studio server after changing park geometry or SVGs.
// The generated asset contains indexed, vertex-colored triangles in field
// metres. No image capture, game archive or extra runtime library is needed.
import { chromium } from 'playwright-core';
import { writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto((process.env.RENDER_BASE || 'http://127.0.0.1:5261') + '/studio.html');
  await page.waitForSelector('body[data-ready]');
  const parks = await page.evaluate(async () => {
    const T = await import('three');
    const { buildPark } = await import('./park.js');
    const { positionVolcano } = await import('./jungle.js');
    const { positionPalace } = await import('./garden.js');
    const { positionVillage } = await import('./meadow.js');
    const { getTheme } = await import('./themes.js');
    const { stadiums } = await (await fetch('/api/stadiums')).json();
    const result = {};
    const light = new T.Vector3(0.4, 0.88, -0.3).normalize();
    for (const name of stadiums) {
      const json = await (await fetch('/api/stadium/' + encodeURIComponent(name))).json();
      const theme = getTheme(name, false);
      const built = buildPark(json, theme, { broadcast: true, explore: true });
      await built.ready;
      const root = built.group;
      if (built.village) positionVillage(built.village.tower, built.village.house, Infinity);
      if (built.volcano) positionVolcano(built.volcano, Infinity);
      if (built.palace) positionPalace(built.palace, Infinity);
      root.updateMatrixWorld(true);
      const vertices = [],
        indices = [],
        lookup = new Map();
      const meshes = [];
      root.traverseVisible((o) => {
        if (!o.isMesh || !o.material.color || o.material.transparent || o.material.opacity < 0.9) return;
        for (let a = o; a; a = a.parent)
          if (['horizon', 'ridge', 'jungle-canopy', 'clouds', 'meadow-bank'].includes(a.name)) return;
        meshes.push(o);
      });
      // Keep the vector inlays in their original order. At world scale
      // one-metre position precision is finer than a pixel.
      const points = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
      const side = new T.Vector3(),
        normal = new T.Vector3(),
        color = new T.Color();
      const layers = new Map();
      for (const o of meshes.sort((a, b) => a.renderOrder - b.renderOrder)) {
        // Keep both dark silhouettes at map scale. Fine teeth, chains
        // and the moving sand are below a pixel in the overview.
        const chomp = o.name === 'palace-chomp';
        const block = o.parent.name === 'castle-thwomp';
        const geo = chomp ? new T.SphereGeometry(o.userData.radius, 10, 6)
          : block ? new T.BoxGeometry(10.8, 12.14, 9.8).translate(0, 6.07, 0) : o.geometry,
          attr = geo.attributes;
        if (o.name === 'garden-trim') continue;
        // Castle paving and pits already have real heights. Flattening the
        // SVG layers here would seal the pits and hide the diamond.
        const castle = name === 'Bowser Castle' && o.parent.name === 'field-plan';
        const plan = !castle && o.parent.name === 'field-plan';
        const peak = built.volcano && o.parent === built.volcano;
        const precise = castle || chomp || o.name === 'palace-bust' || (plan && name === 'Wario Palace') || ['jungle-falls', 'jungle-banner', 'jungle-tent', 'jungle-pool'].includes(o.name) || (plan && (built.village || built.palace || built.volcano));
        // A single depth-writing draw replaces the ordered SVG passes.
        // Keep successive colours apart and preserve the 6/8 cm button
        // rims and faces on Toy Field. Its SVG consists of floor studs.
        if (plan && !layers.has(o.renderOrder)) layers.set(o.renderOrder, layers.size);
        const lift = plan && name !== 'Toy Field' ? 3 + 3 * layers.get(o.renderOrder) : 2;
        const panel = name === 'Toy Field' && o !== built.base && !plan;
        const matrix = new T.Matrix4();
        // Avoid collapsing neighbouring wall faces onto the same plane.
        // Keep the gate, its inlays and the wall behind it on distinct planes.
        const palaceFacade = ['wario-trim', 'palace-stone', 'wario-ramparts'].includes(o.name);
        const step =
          palaceFacade || panel || o === built.base || o.parent === built.palace || peak || precise ? 0.25 : plan ? 1 : 1.5;
        for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
          if (o.isInstancedMesh) o.getMatrixAt(k, matrix);
          matrix.premultiply(o.matrixWorld);
          for (let i = 0; i < (geo.index?.count ?? attr.position.count); i += 3) {
            const getIndex = (j) => (geo.index ? geo.index.getX(i + j) : i + j);
            for (let j = 0; j < 3; j++) {
              const p = points[j].fromBufferAttribute(attr.position, getIndex(j)).applyMatrix4(matrix);
              p.x = step * Math.round(p.x / step);
              p.z = step * Math.round(p.z / step);
              p.y = plan ? lift / 100 : Math.round(p.y * 100) / 100;
              // The final SVG layer is the stone lip, just below the water.
              if (o.name === 'garden-pool') p.y = 0.42;
            }
            if (
              points.some(
                (p) => Math.abs(p.x) > 130 || (!peak && Math.abs(p.z - 42) > (built.village ? 180 : 140)),
              ) ||
              (o.name !== 'jungle-pool' && o.name !== 'castle-pits' && points.every((p) => p.y < -1))
            )
              continue;
            normal.subVectors(points[1], points[0]).cross(side.subVectors(points[2], points[0]));
            if (
              normal.lengthSq() < (o.name === 'castle-rims' ? 0.15 : precise || peak ? 0.001 : plan || panel ? 1 : o === built.base ? 16 : 42)
            )
              continue;
            normal.normalize();
            if (normal.y < 0) normal.negate();
            color.copy(o.material.color);
            if (block) color.set('#939da3');
            if (built.village && o.material.map) color.set('#fff3ca');
            if (o.name === 'jungle-banner') color.set('#d89938');
            if (o.name === 'jungle-tent') color.set('#c66a4a');
            if (attr.color) color.multiply(new T.Color().fromBufferAttribute(attr.color, getIndex(0)));
            // Keep the sand shader's raised violet centre in the flat map bake.
            if (name === 'Wario Palace' && o === built.base &&
                points.every(p => Math.hypot(p.x,p.z-17.85) < 4.26)) color.set('#876878');
            if (o.instanceColor) color.multiply(new T.Color().fromArray(o.instanceColor.array, k * 3));
            color.multiplyScalar(0.63 + 0.53 * Math.max(0, normal.dot(light)));
            const rgb = color.getHex();
            for (const p of points) {
              const entry = [p.x * 4, Math.round(p.y * 100), p.z * 4, rgb],
                key = entry.join(',');
              if (!lookup.has(key)) {
                lookup.set(key, vertices.length / 4);
                vertices.push(...entry);
              }
              indices.push(lookup.get(key));
            }
          }
        }
      }
      result[name] = { vertices, indices };
      built.dispose();
    }
    return result;
  });
  for (const [name, { vertices, indices }] of Object.entries(parks)) {
    if (!indices.length || vertices.some((v) => !Number.isInteger(v))) throw Error(name);
    console.log(name, vertices.length / 4, 'vertices', indices.length / 3, 'triangles');
  }
  await writeFile(new URL('../web/parks/miniatures.json', import.meta.url), JSON.stringify(parks) + '\n');
} finally {
  await browser.close();
}
