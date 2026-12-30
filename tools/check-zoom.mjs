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
      body: (await response.text()) + '\nwindow.zoomTest=()=>({hr,explore,map,DETAIL_LIMIT,gameCamera});',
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
      const { village, palace, volcano } = hr._stadiumBuild;
      if (name === 'DK Jungle') {
        const { position, target } = window.zoomTest().gameCamera(name);
        hr.controls.target.fromArray(target);
        hr.camera.position.fromArray(position);
        explore(0);
        hr.world.updateMatrixWorld(true);
        const eye = new T.Vector3(...position);
        const trees = hr._stadiumBuild.group.getObjectsByProperty('name', 'jungle-canopy');
        if (!trees.some((tree) => tree.visible)) throw Error('Missing tree line in game view');
        for (const spot of [[0, 0, 0], [-19, 0, 19], [19, 0, 19], [0, 0, 97]]) {
          const line = new T.Vector3(...spot).sub(eye);
          const ray = new T.Raycaster(eye, line.clone().normalize(), 0, line.length());
          if (ray.intersectObjects(trees).length) throw Error('Canopy blocks the game camera');
        }
        const park = hr._stadiumBuild.group;
        const bounds = (name) => {
          const part=park.getObjectByName(name);
          part.geometry.computeBoundingBox();
          return part.geometry.boundingBox.clone().applyMatrix4(part.matrix);
        };
        const falls = bounds('jungle-falls');
        if (Math.abs(falls.min.z - 85.82)>.04 || Math.abs(falls.max.z-110.22)>.04 ||
            Math.abs(falls.max.y-22.3)>.01 || falls.min.y!==0)
          throw Error('Waterfalls no longer meet the pool at the measured positions');
        const channel = bounds('jungle-pool');
        if (channel.max.x < 124 || channel.min.z > -14 || channel.min.y > -6)
          throw Error('Downstream channel ends above the lower bend');
        const water = park.getObjectByName('jungle-pool').geometry.attributes.position;
        const span = i => Math.hypot(water.getX(i)-water.getX(i+1),water.getZ(i)-water.getZ(i+1));
        const mouth = water.count - 2;
        if (Math.abs(span(mouth)-6) > .1 || span(mouth-12) < 10) throw Error('Expected a tapered bend under the trees');
        const wheel = bounds('jungle-wheel');
        if (Math.abs(wheel.getCenter(new T.Vector3()).x + 68.895) > .01)
          throw Error('Millstone shifted from left field');
        const banner = bounds('jungle-banner');
        if (Math.abs(banner.max.x-13.65)>.01 || banner.min.y!==9.5 || banner.max.z!==111.5)
          throw Error('Banner shifted off the centre-field ropes');
        const launchers = hr._stadiumBuild.group.getObjectsByProperty('name', 'barrel-launcher');
        if (launchers.length !== 2) throw Error('Missing barrel launcher');
        for (const launcher of launchers) {
          const frame = launcher.getObjectByName('launcher-carriage');
          const extent = new T.Box3().setFromObject(frame, true);
          if (Math.abs(extent.min.y-3.35)>.02 || extent.max.y < 12.4 || extent.max.y > 13)
            throw Error('Barrel support displaced from its bank');
          const mouth = launcher.getObjectByName('muzzle');
          const direction = mouth.getWorldDirection(new T.Vector3());
          const center = mouth.getWorldPosition(new T.Vector3());
          // Both axes must cross the centre line inside the field.
          const crossZ = center.z - center.x * direction.z / direction.x;
          if (direction.z >= 0 || center.x * direction.x >= 0 || Math.abs(crossZ - 68.089) > .01 ||
              Math.abs(Math.abs(direction.x) + direction.z) > .001 ||
              Math.abs(direction.y - .391) > .01 || Math.abs(center.y - 15.38) > .06)
            throw Error('Barrel launcher misses the cross-field rest pose');
        }
        if (!volcano?.getObjectByName('crater')) throw Error('Missing jungle peak');
        mini.geometry.computeBoundingBox();
        const rim = volcano.getObjectByName('crater').geometry;
        rim.computeBoundingBox();
        if (Math.abs(mini.geometry.boundingBox.max.y - rim.boundingBox.max.y * 2.83) > .01)
          throw Error('Volcano height mismatch at handoff');
      }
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
        if (name === 'Bowser Castle' && [430, DETAIL_LIMIT, 3600].includes(d)) {
          // Check the three grate recesses and both open channels against
          // the terrain at full size, at handoff and with map exaggeration.
          const island = map.group.children.find(o => o.material?.uniforms?.atlas);
          for (const [x, z] of [[0, 77], [-42, 57], [42, 57], [-45, 23], [45, 23]]) {
            const origin = mini.localToWorld(new T.Vector3(x, 0, 42 - z));
            const ray = new T.Raycaster(origin, new T.Vector3(0, -1, 0));
            const lava = ray.intersectObject(mini).find(hit => hit.distance > 3.8);
            const terrain = ray.intersectObject(island)[0];
            if (!lava || !terrain || lava.distance >= terrain.distance)
              throw Error('Missing or buried castle lava at ' + [x, z, d]);
          }
        }
        if (volcano) {
          if (d === 430 || d === DETAIL_LIMIT || d === 3600) {
            // Check the real island triangles, not just the nominal deck height.
            const sea = map.group.children.find(o => o.material?.uniforms?.atlas);
            const below = new T.Raycaster();
            const groundAt = (x,z) => {
              below.set(new T.Vector3(-x,40,z), new T.Vector3(0,-1,0));
              return below.intersectObject(sea)[0].point.y;
            };
            const deck = groundAt(0,0);
            if (Math.abs(deck+.08) > .002) throw Error('Jungle deck height mismatch '+[d,deck]);
            for (const [x,z] of [[61,11],[68,2],[76,-4],[87,-8],[96,-9],[106,-6],[113,-2],[119,5],[122,13]]) {
              if (groundAt(x,z) >= -3.15) throw Error('Island covers the stream at '+[x,z,d]);
            }
          }
          const foot = volcano.position.z - 27 * volcano.scale.z;
          if (Math.abs(foot - 105) > .001 || volcano.rotation.y) throw Error('Volcano shifted at ' + d);
          if (d >= BLEND_START && volcano.getObjectByName('steam').visible) throw Error('Steam past blend');
        }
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
