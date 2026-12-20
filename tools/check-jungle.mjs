// Run with Studio serving the same checkout. Verify game-frame movement
// and measure the actual direction of travel in the rendered river.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
  });
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.jungleTest=()=>hr;' });
  });
  await page.goto((process.env.RENDER_BASE || 'http://127.0.0.1:5261') + '/studio.html');
  await page.waitForSelector('body[data-ready]');
  await page.selectOption('#park', 'DK Jungle');
  await page.waitForSelector('body[data-ready="DK Jungle/studio"]');
  const results = await page.evaluate(async () => {
    const { riverPatrol, inReach } = await import('./jungle.js');
    const T = await import('three');
    const hr = window.jungleTest();
    const specs = hr.stadiumJsonCache.Park.hazards.filter((s) => s.kind === 'klaptrap');
    if (specs.length !== 3) throw Error('Missing river patrol');
    for (const spec of specs) {
      const index = Number(spec.id.split('-').at(-1));
      const [x, , z] = spec.pos;
      const patrol = riverPatrol(spec);
      let last = { ...patrol.sample(0) };
      let turns = 0;
      for (let f = 1; f <= 3600; f++) {
        const pose = patrol.sample(f);
        const step = Math.hypot(pose.x - last.x, pose.z - last.z);
        const angle = Math.abs(pose.yaw - last.yaw);
        if (
          !inReach(index, pose.x, pose.z) ||
          step > 0.080001 ||
          angle > Math.PI / 360 + 1e-6 ||
          (angle && step)
        )
          throw Error(spec.id + ' invalid move at frame ' + f);
        if (angle) turns++;
        // The narrow final reach turns the swimmer back after twelve steps.
        if (f === 20 && Math.abs(pose.x - x - (index === 2 ? 0.96 : 1.6)) > 0.0001)
          throw Error('Wrong opening run');
        last = { ...pose };
      }
      patrol.sample(0);
      if (!turns || JSON.stringify(last) !== JSON.stringify(patrol.sample(3600))) throw Error('Replay drift');
      const fielder = { coords: [x - 1.5, 0, z + 1.5], jumpY: 1 };
      patrol.reset();
      if (patrol.sample(1, [fielder]).chasing) throw Error('Chased jumping fielder');
      patrol.reset();
      fielder.jumpY = 0;
      const chase = patrol.sample(2, [fielder]);
      if (!chase.chasing || Math.abs(Math.hypot(chase.x - x, chase.z - z) - 0.12) > 1e-6)
        throw Error(spec.id + ' did not chase at the game speed');
      if (patrol.sample(3, []).chasing) throw Error('Missing fielder retained');
    }
    const gl = hr.renderer.getContext(),
      w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight;
    // Ten pixels per metre, +X right and +Z up (readPixels is bottom-up).
    const camera = new T.OrthographicCamera(-w / 20, w / 20, h / 20, -h / 20, 0.1, 80);
    camera.up.set(0, 0, 1);
    function read(t) {
      hr._renderFrame(t, false, camera);
      const buf = new Uint8Array(96 * 96 * 4);
      gl.readPixels(Math.floor(w / 2) - 48, Math.floor(h / 2) - 48, 96, 96, gl.RGBA, gl.UNSIGNED_BYTE, buf);
      return buf;
    }
    return [
      [-18, 64.5],
      [0, 57],
      [34, 32],
      [95, -9],
      [119, 5],
    ].map(([x, z]) => {
      camera.position.set(-x, 6, z);
      camera.lookAt(-x, 0, z);
      // Subtraction removes the fixed gravel and isolates the moving water.
      const t0 = read(500),
        t1 = read(900),
        t2 = read(1250),
        t3 = read(1650);
      const a = Int16Array.from(t0, (v, i) => v - t2[i]),
        b = Int16Array.from(t1, (v, i) => v - t3[i]);
      let best = Infinity,
        shift;
      // Match the green channel in a two-metre patch across 400 ms.
      for (let dz = -18; dz <= 18; dz++)
        for (let dx = -18; dx <= 18; dx++) {
          let error = 0;
          for (let i = 38; i < 58; i++)
            for (let j = 38; j < 58; j++) {
              const k = 4 * (96 * i + j) + 1;
              error += (a[k] - b[k + 4 * (96 * dz + dx)]) ** 2;
            }
          if (error < best) {
            best = error;
            shift = [dx, dz];
          }
        }
      return { x, z, shift };
    });
  });
  console.log(results);
  for (const {
    x,
    shift: [dx, dz],
  } of results) {
    const downstream = x === 119 ? dz : x === 95 ? dx : dx * 0.83 - dz * 0.557;
    assert.ok(downstream > (x >= 95 ? 3 : 7), 'No downstream motion at x=' + x);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
