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
      body: (await response.text()) + '\nwindow.zoomTest=()=>({hr,explore,map,detailLimit});',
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
      const { hr, explore, map, detailLimit } = window.zoomTest();
      const T = await import('three');
      const gl = hr.renderer.getContext(),
        w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight;
      const mini = map.group.getObjectByName(name);
      const limit = detailLimit(name);
      const stops = [
        100,
        162,
        178,
        260,
        430,
        600,
        limit - 1,
        limit + 1,
        900,
        1175,
        1350,
        1360,
        1600,
        2050,
        2700,
        3600,
      ].sort((a, b) => a - b);
      const frames = [];
      hr.camera.fov = 44;
      hr.controls.target.set(0, 0, 42);
      for (const d of [...stops, ...stops.map((v) => v * 0.99).reverse()]) {
        hr.camera.position.set(0, 80, -142).setLength(d).add(hr.controls.target);
        hr.camera.lookAt(hr.controls.target);
        const camera = explore(0);
        const small = d >= limit;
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
        const read = () => {
          const pixels = new Uint8Array(width * height * 4);
          hr.renderer.render(hr.scene, camera);
          gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          return pixels;
        };
        const a = read(),
          near = camera.near;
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
} finally {
  await browser.close();
}
