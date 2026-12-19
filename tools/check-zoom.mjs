// Compare the same projected diamond with two different depth ranges.
// Hidden faces fighting for a pixel will change colour as precision changes.
// Capture both images synchronously, before WebGL clears the drawing buffer.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const base = process.env.RENDER_BASE || 'http://127.0.0.1:5261';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 850 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()) + '\nwindow.zoomTest=()=>({hr,explore,map,DETAIL_LIMIT});',
    });
  });
  await page.goto(base + '/studio.html');
  await page.waitForSelector('body[data-ready]');
  await page.selectOption('#shot', 'Region');
  await page.waitForFunction(() => window.zoomTest().map?.ready);
  const names = await page.locator('#park option').allTextContents();
  assert.equal(names.length, 7);
  for (const name of names) {
    await page.selectOption('#park', name);
    await page.waitForSelector('body[data-ready="' + name + '/studio"]');
    const result = await page.evaluate(async (name) => {
      const { hr, explore, map, DETAIL_LIMIT } = window.zoomTest();
      const T = await import('three');
      const gl = hr.renderer.getContext(),
        w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight;
      const mini = map.group.getObjectByName(name);
      const { BLEND_START } = await import('./archipelago.js');
      const middle = (BLEND_START + DETAIL_LIMIT) / 2;
      const stops = [
        100,
        162,
        178,
        260,
        430,
        600,
        BLEND_START - 1,
        BLEND_START + 1,
        middle,
        DETAIL_LIMIT - 1,
        DETAIL_LIMIT + 1,
        900,
        1175,
        DETAIL_LIMIT,
        1360,
        1600,
        2050,
        2700,
        3600,
      ].sort((a, b) => a - b);
      const frames = [];
      const { village, palace } = hr._stadiumBuild;
      if (name === 'Peach Garden') {
        if (!palace || !palace.getObjectByName('palace-trim')) throw Error('Missing palace');
        // The miniature must include the same central spire at the final scale.
        const spire = new T.Box3().setFromObject(palace).max.y / palace.scale.y;
        mini.geometry.computeBoundingBox();
        if (Math.abs(mini.geometry.boundingBox.max.y - spire * 2.55) > .01)
          throw Error('Palace height mismatch at handoff');
      }
      if (name === 'Yoshi Park') {
        if (!village || !village.tower.getObjectByName('mill-sails')) throw Error('Detached sails');
        // Check both dugouts against the actual fence, including its bends.
        const { forEachTriangle } = await import('./stadium.js');
        const { COLLISION_TYPE_KEYS } = await import('./themes.js');
        const rails = [];
        forEachTriangle(hr.stadiumJsonCache, (a, b, c, type) => {
          if (COLLISION_TYPE_KEYS[type & 15] !== 'back') return;
          const edge = [a.Point, b.Point, c.Point]
            .filter((p) => Math.abs(p.Y) < 0.02)
            .sort((p, q) => p.X - q.X);
          if (edge.length === 2 && edge[1].X > edge[0].X) rails.push(edge);
        });
        const plan = hr._stadiumBuild.group.getObjectByName('field-plan');
        const clay = plan.getObjectByName('bullpens').geometry.attributes.position;
        const snapped = new Set();
        let contacts = 0;
        for (let i = 0; i < clay.count; i++) {
          const x = clay.getX(i),
            z = clay.getZ(i);
          const [a, b] = rails.find(([l, r]) => l.X - 0.0001 <= x && x <= r.X + 0.0001);
          const gap = z - T.MathUtils.lerp(a.Z, b.Z, (x - a.X) / (b.X - a.X));
          if (gap < -0.001) throw Error('Dugout dirt beyond rail at ' + [x, z]);
          if (Math.abs(gap) < 0.001) contacts++;
          snapped.add([Math.round(x * 4), Math.round(z * 4)].join());
        }
        if (contacts !== 12) throw Error('Expected six rail contacts per dugout, got ' + contacts);
        // The miniature stores the second SVG layer at 6 cm, on a 25 cm grid.
        const pos = mini.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          if (Math.abs(pos.getY(i) - 0.06) > 0.0001) continue;
          const key = [pos.getX(i) * 4, (42 - pos.getZ(i)) * 4].join();
          if (!snapped.delete(key)) throw Error('Unexpected miniature dugout vertex ' + key);
        }
        if (snapped.size) throw Error('Missing miniature dugout vertices ' + [...snapped]);
        const ground = hr._stadiumBuild.group.getObjectByName('meadow-bank');
        const ray = new T.Raycaster();
        const below = (x, z) => {
          ray.set(new T.Vector3(-x, 12, z), new T.Vector3(0, -1, 0));
          const hit = ray.intersectObject(ground)[0];
          if (!hit || hit.point.y >= 0) throw Error('Slope crossing field at ' + [x, z]);
        };
        ground.updateWorldMatrix(true, false);
        for (let x = -57; x <= 57; x++) below(x, Math.abs(x) + 0.06);
        for (let x = -15; x <= 16; x++) for (let z = 52; z <= 86; z++) below(x, z);
      }
      hr.camera.fov = 44;
      hr.controls.target.set(0, 0, 42);
      for (const d of [...stops, ...stops.map((v) => v * 0.99).reverse()]) {
        hr.camera.position.set(0, 80, -142).setLength(d).add(hr.controls.target);
        hr.camera.lookAt(hr.controls.target);
        const camera = explore(0);
        if (palace) {
          const t = T.MathUtils.smoothstep(d, 185, 785);
          if (palace.rotation.y || palace.position.z !== 87.6 || Math.abs(palace.scale.y - (1 + 1.55*t)) > 1e-5)
            throw Error('Palace moved or scaled incorrectly at ' + d);
        }
        if (village) {
          const { tower, house } = village;
          const t = T.MathUtils.smoothstep(d, 180, 785);
          if (tower.rotation.y || house.rotation.y) throw Error('Landmark rotated on zoom');
          if (
            Math.abs(tower.scale.x - (1 + 2.42 * t)) > 1e-5 ||
            Math.abs(house.scale.x - (1 + 1.65 * t)) > 1e-5
          )
            throw Error('Landmark scale mismatch at ' + d);
        }
        const small = d >= DETAIL_LIMIT;
        if (hr.world.visible === small || (map.group.visible && mini.visible) !== small)
          throw Error(name + ' handoff ' + d);
        const center = new T.Vector3(0, 0, 42);
        if (small) mini.getWorldPosition(center);
        const distance = center.distanceTo(camera.position);
        center.project(camera);
        const size = Math.ceil(
          ((name === 'Toy Field' ? 65 : 50) * h) / (2 * distance * Math.tan((camera.fov * Math.PI) / 360)),
        );
        const x = Math.max(0, Math.round(((center.x + 1) * w) / 2) - size);
        const y = Math.max(0, Math.round(((center.y + 1) * h) / 2) - size);
        const width = Math.min(size * 2, w - x),
          height = Math.min(size * 2, h - y);
        const read = (blend = true) => {
          const pixels = new Uint8Array(width * height * 4);
          hr.renderer.render(hr.scene, camera);
          if (blend && map.group.visible) map.composite(hr.renderer, name, d);
          gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const a = read(),
          near = camera.near;
        if (d === middle) {
          // Both parks should project the same bases and centre field.
          for (const [u, v] of [
            [0, 0],
            [-18, 18],
            [18, 18],
            [0, 98],
          ]) {
            const full = new T.Vector3(u, 0, v).applyMatrix4(hr.world.matrixWorld);
            const symbol = new T.Vector3(u, 0, 42 - v).applyMatrix4(mini.matrixWorld);
            if (full.distanceTo(symbol) > 0.001) throw Error(name + ' shifted on approach');
          }
          // Check actual output, including the overlay and sRGB conversion.
          const field = read(false);
          mini.visible = true;
          hr.world.visible = false;
          const model = read(false);
          mini.visible = false;
          hr.world.visible = true;
          let wrong = 0;
          for (let j = 0; j < a.length; j++) {
            if (Math.abs(a[j] - (field[j] + model[j]) / 2) > 3) wrong++;
          }
          if (wrong > 4) throw Error(name + ' midpoint mismatch in ' + wrong + ' colour channels');
        }
        camera.near = d * 0.32;
        camera.updateProjectionMatrix();
        const b = read();
        camera.near = near;
        camera.updateProjectionMatrix();
        let changed = 0;
        for (let j = 0; j < a.length; j += 4) {
          if (Math.abs(a[j] - b[j]) + Math.abs(a[j + 1] - b[j + 1]) + Math.abs(a[j + 2] - b[j + 2]) > 65)
            changed++;
        }
        frames.push({ d, changed, total: width * height, ratio: changed / (width * height) });
      }
      return frames.sort((a, b) => b.ratio - a.ratio);
    }, name);
    console.log(
      name,
      result.length,
      'views, worst',
      result
        .slice(0, 3)
        .map((f) => f.d + 'm ' + f.changed + '/' + f.total)
        .join(', '),
    );
    // Allow isolated edge coverage differences from multisampling, but
    // reject patches of ground or button faces that switch colours.
    for (const f of result) {
      assert.ok(
        f.total > 0 && f.changed <= Math.max(3, f.total * 0.0002),
        name + ' unstable at ' + f.d + ' m: ' + f.changed + ' of ' + f.total + ' pixels',
      );
    }
    assert.deepEqual(errors, []);
  }
  // A click on the windmill should land at Yoshi even though the
  // windmill is now northeast of the field rather than directly above it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.selectOption('#shot', 'World');
  await page.waitForSelector('#places button:visible');
  const mill = await page.evaluate(async () => {
    const T = await import('three');
    const { map, explore } = window.zoomTest();
    const camera = explore(0);
    const mini = map.group.getObjectByName('Yoshi Park');
    const point = mini.localToWorld(new T.Vector3(-59.64, 77.7, 42 - 136.6)).project(camera);
    const rect = document.querySelector('#viewport').getBoundingClientRect();
    return [rect.left + ((point.x + 1) * rect.width) / 2, rect.top + ((1 - point.y) * rect.height) / 2];
  });
  await page.mouse.click(...mill);
  await page.waitForFunction(
    () =>
      document.body.dataset.ready === 'Yoshi Park/studio' && document.querySelector('#shot').value === 'Draft',
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
