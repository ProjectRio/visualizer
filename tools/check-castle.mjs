// Run against the Studio server. Preview events come from two real PyRio hits.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const base = process.env.RENDER_BASE || 'http://127.0.0.1:5261';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({
    viewport: { width: 960, height: 720 },
    reducedMotion: 'no-preference',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
  });
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()) + '\nwindow.castleTest=()=>({hr,castleDemo});',
    });
  });
  await page.goto(base + '/studio.html?park=Bowser%20Castle&shot=Game%20view&motion=1');
  await page.waitForFunction(() => window.castleTest?.().castleDemo?.ready);
  await page.uncheck('#motion');
  await page.waitForFunction(() => window.castleTest().castleDemo.start === null);
  await page.evaluate(async () => {
    const { Raycaster, Vector3 } = await import('three');
    const { group, base } = window.castleTest().hr._stadiumBuild;
    group.updateWorldMatrix(true, true);
    const visible = [base, group.getObjectByName('castle-towers'), group.getObjectByName('castle-trim')];
    function cast(origin, direction) {
      return new Raycaster(
        group.localToWorld(new Vector3(...origin)),
        new Vector3(...direction).transformDirection(group.matrixWorld),
      );
    }
    // Follow the middle of a full apron facet away from home plate.
    const infield = group.getObjectByName('castle-infield');
    const apron = [7, 7.28, 7.47].map((z) => cast([0, 1, -z], [0, -1, 0]).intersectObject(infield, false)[0]);
    if (
      !apron.every(Boolean) ||
      apron[1].distance <= apron[0].distance ||
      apron[2].distance <= apron[1].distance
    )
      throw Error('Home apron bevel missing or inverted');
    // The playable backstop is solid for the ball, but the dressed
    // passage continues to the gate. Its landing opens past the rails.
    const deck = group.getObjectByName('castle-deck');
    const gate = cast([0, 1, -12], [0, 0, -1]).intersectObjects(visible, false)[0];
    if (!gate || Math.abs(gate.distance - 19.935) > 0.08) throw Error('Home gate obstructed');
    for (const side of [-1, 1]) {
      const landing = cast([side * 9, 6, -27], [0, -1, 0]).intersectObjects([...visible, deck], false)[0];
      if (landing?.object !== deck || Math.abs(landing.distance - 6) > 0.01)
        throw Error('Missing or obstructed gate landing on side ' + side);
      const rail = cast([0, 1, -27], [side, 0, 0]).intersectObjects(visible, false)[0];
      if (rail && rail.distance < 10) throw Error('Gate return extends across landing');
      // Four physical treads fit the 3.2 m run. At the sides only the
      // coplanar wall should be visible, with no projecting step blocks.
      const along = Math.atan2(15.34, 11.55);
      const sn = Math.sin(along),
        cs = Math.cos(along);
      function stairHeight(u, d) {
        const ray = cast([side * (51.99 + cs * u - sn * d), 6, 6.71 + sn * u + cs * d], [0, -1, 0]);
        return 6 - ray.intersectObjects(visible, false)[0]?.distance;
      }
      for (const [u, d, h] of [
        [0, 0.4, 4.32],
        [0, 1.2, 3.84],
        [0, 2, 3.36],
        [0, 2.8, 2.88],
        [-4.9, 0.5, 2.4],
        [4.9, 0.5, 2.4],
      ]) {
        if (!(Math.abs(stairHeight(u, d) - h) < 0.02)) throw Error('Side stair profile at ' + [side, u, d]);
      }
      // The purple beam spans the full width of each side gallery.
      for (const z of [25.8, 35.5]) {
        const ray = cast([side * 57, 3.94, z], [side, 0, 0]);
        const cap = ray.intersectObjects(visible, false)[0];
        if (cap?.object.name !== 'castle-trim' || Math.abs(cap.distance - 3.455) > 0.02)
          throw Error('Incomplete gallery rail at ' + [side, z, cap?.object.name, cap?.distance]);
      }
      // The drawbridge leans away from the upright collision plane. Both
      // are needed, and only the deck should be visible.
      for (const h of [2, 14]) {
        const ray = cast([side * 50, h, 49.28], [side, 0, 0]);
        const surface = ray.intersectObjects(visible, false)[0];
        const barrier = ray.intersectObject(base, true)[0];
        if (
          !surface ||
          Math.abs(surface.distance - (7.45 + (h + 0.03) * Math.tan((25 * Math.PI) / 180))) > 0.04
        )
          throw Error('Drawbridge slope or visible barrier at ' + [side, h]);
        if (!barrier || barrier.object.visible || Math.abs(barrier.distance - 4.59) > 0.03)
          throw Error('Lost bridge collision at ' + [side, h, barrier?.distance]);
      }
      // Look straight through the lower part of the arch from the landing.
      const dx = side * Math.sin((46 * Math.PI) / 180),
        dz = Math.cos((46 * Math.PI) / 180);
      const ray = cast([side * 51.77 - 5 * dx, 5.5, 75.73 - 5 * dz], [dx, 0, dz]);
      const recess = ray.intersectObjects(visible, false)[0];
      if (!recess || Math.abs(recess.distance - 6.28) > 0.04)
        throw Error('Doorway obstructed on side ' + side);
    }
  });
  const result = await page.evaluate(() => {
    const { hr } = window.castleTest(),
      hz = hr._hazards,
      camera = hr.camera;
    const blocks = hz.group.getObjectsByProperty('name', 'castle-thwomp');
    const trails = hz.group.getObjectByName('castle-trails');
    const sparks = hz.group.getObjectByName('castle-particles');
    const fires = Array.from({ length: 6 }, (_, i) => hz.group.getObjectByName('fire-' + i));
    const center = camera.position.clone(),
      orientation = camera.quaternion.clone();
    function check(condition, why) {
      if (!condition) throw Error(why);
    }
    function sample(frame) {
      hz.update(0, frame);
      const view = hz.cameraFor(camera);
      check(trails.geometry.instanceCount <= fires.filter((b) => b.visible).length, 'Detached fire trail');
      const delta = view.position.clone().sub(center).applyQuaternion(orientation.clone().invert());
      check(
        camera.position.equals(center) &&
          camera.quaternion.equals(orientation) &&
          view.quaternion.equals(orientation),
        'Camera drift',
      );
      check(
        Math.abs(delta.z) < 1e-6 && Math.max(Math.abs(delta.x), Math.abs(delta.y)) <= 10 / 17 + 1e-6,
        'Shake outside camera plane or amplitude',
      );
      return {
        y: blocks.map((b) => b.position.y),
        angry: blocks.map((b) => b.getObjectByName('castle-angry').visible),
        shake: view !== camera,
        offset: delta.toArray(),
        particles: sparks.geometry.instanceCount,
        fire: fires.filter((b) => b.visible).map((b) => b.position.toArray()),
      };
    }
    check(blocks.length === 6 && !sparks.visible && !fires.some((b) => b.visible), 'Stopped preview');
    check(
      sample(82).y[0] === 18 &&
        sample(92).y[0] === 20.5 &&
        sample(93).y[0] === 20.5 &&
        sample(94).y[0] === 15.5,
      'Windup or pause',
    );
    check(
      !sample(81).angry[0] && sample(82).angry[0] && sample(204).angry[0] && !sample(205).angry[0],
      'Perched expression timing',
    );
    check(!sample(96).shake && sample(97).shake, 'First landing');
    const impact = sample(114);
    check(
      impact.y[0] === 5 &&
        impact.y[1] === 5 &&
        impact.y[2] === 20.5 &&
        impact.fire.length > 0 &&
        trails.visible &&
        trails.geometry.instanceCount > 0 &&
        impact.particles >= 24,
      'Left corner impact',
    );
    hr._renderFrame(1900, true);
    const draws = hr.renderer.info.render.calls;
    check(sample(139).y[0] === 5 && sample(140).y[0] === 5.2, 'Hold and ascent');
    check(
      sample(177).shake && !sample(178).shake && sample(204).y[0] === 18,
      'Overlapping shakes and return',
    );
    check(
      sample(403).y[3] === 5 &&
        sample(429)
          .y.slice(3)
          .every((y) => y === 5),
      'Right corner',
    );
    const later = sample(832);
    check(
      JSON.stringify(impact) === JSON.stringify(sample(114)) &&
        JSON.stringify(later) === JSON.stringify(sample(832)),
      'Reverse seek',
    );
    const frames = hz.group.getObjectsByProperty('name', 'castle-star-frame');
    check(frames.length === 8, 'Missing star frame');
    for (const [hazard, x, z, direction] of [
      ['star-ground-0', -23, 72, -1],
      ['star-wall-0', -12.891, 87.961, 1],
    ]) {
      const frame = frames.find(
        ({ parent }) => Math.hypot(parent.position.x - x, parent.position.z - z) < 0.01,
      );
      const insert = frame.parent.getObjectByName('castle-star-insert');
      const p = insert.geometry.attributes.position;
      check(Math.abs(p.getY(2) - direction * 1.695) < 0.001, hazard + ' tip orientation');
      hz.setEvents([{ hazard, type: 'star', frame: 100 }]);
      sample(129);
      check(insert.visible && insert.scale.x > 1, hazard + ' pickup');
      sample(130);
      check(!insert.visible && frame.visible && frame.parent.visible, hazard + ' frame disappeared');
      sample(99);
      check(insert.visible && insert.scale.x === 1, hazard + ' seek');
    }
    const slam = { hazard: 'thwomp-0', result: 'slam', frame: 0, fall: 3 };
    const last = hz.setEvents([slam, { ...slam, frame: 180 }, { ...slam, result: 'land', frame: 196 }]);
    check(!sample(16).shake && sample(17).shake && sample(124).y[0] === 18, 'Slam without land event');
    check(!sample(195).shake && sample(196).shake && last === 304, 'Repeat or authoritative landing');
    const idle = sample(null);
    check(
      !trails.visible &&
        !idle.angry.some(Boolean) &&
        !idle.shake &&
        !idle.fire.length &&
        !idle.particles &&
        idle.y.every((y) => y === 18),
      'Idle reset',
    );
    hz.update(0);
    hz.update(1900);
    check(fires.some((b) => b.visible) && !blocks.some((b) => b.position.y !== 18), 'Ambient host');
    return { draws, fireballs: impact.fire.length, particles: impact.particles };
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  assert.ok(
    await page.evaluate(() => {
      const { hr } = window.castleTest();
      hr._hazards.update(0, 17);
      return (
        hr._hazards.cameraFor(hr.camera) === hr.camera &&
        hr._hazards.group.getObjectByName('castle-thwomp').position.y === 5
      );
    }),
  );
  // Exercise the actual broadcast loop with a ball in flight. Both renderers
  // must use the same temporary view and restore the original on the last frame.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(async () => {
    const { HitRenderer } = await import('./renderer.js');
    const viewport = document.createElement('div');
    viewport.style = 'width:640px;height:360px';
    document.body.append(viewport);
    const hr = new HitRenderer({
      viewport,
      labels: document.createElement('div'),
      orbit: false,
      cinematic: true,
      broadcast: true,
    });
    try {
      const name = 'Bowser Castle';
      hr.setStadium(name, await (await fetch('/api/stadium/' + encodeURIComponent(name))).json());
      await hr._stadiumBuild.ready;
      const hit = await (
        await fetch('/api/simulate', {
          method: 'POST',
          body: JSON.stringify({
            stadium: name,
            show_one_hit: true,
            override_horizontal_angle: 1330,
            override_vertical_angle: 190,
            override_power: 160,
            hazard_seed: 3,
          }),
        })
      ).json();
      let view,
        sawShake = false,
        mismatch = false;
      const render = hr.renderer.render.bind(hr.renderer);
      hr.renderer.render = (scene, camera) => {
        view = camera;
        if (view !== hr.camera) sawShake = true;
        render(scene, camera);
      };
      const labels = hr.labelRenderer.render.bind(hr.labelRenderer);
      hr.labelRenderer.render = (scene, camera) => {
        if (camera !== view) mismatch = true;
        labels(scene, camera);
      };
      hr.setHit(hit);
      await new Promise((resolve) => setTimeout(resolve, hr._totalAnimMs + 300));
      if (
        !sawShake ||
        mismatch ||
        view !== hr.camera ||
        hr._hazards.group.getObjectByName('castle-particles').visible
      )
        throw Error('Broadcast camera or particle reset');
    } finally {
      hr.dispose();
      viewport.remove();
    }
  });
  const lighting = () => page.evaluate(() => {
    const { hr } = window.castleTest();
    const glow = hr._stadiumBuild.group.getObjectByName('championship-glow');
    return [hr.night, !!glow, hr._stadiumBuild.lights.length];
  });
  const normal = await lighting();
  assert.deepEqual(normal.slice(0, 2), [false, false]);
  assert.equal(await page.textContent('#nightLabel'), 'Championship');
  await page.check('#night');
  await page.waitForSelector('body[data-ready="Bowser Castle/studio"]');
  assert.deepEqual(await lighting(), [true, true, 0]);
  await page.uncheck('#night');
  await page.waitForSelector('body[data-ready="Bowser Castle/studio"]');
  assert.deepEqual(await lighting(), normal);
  await page.evaluate(async () => {
    const { getRenderTheme } = await import('./themes.js');
    if (getRenderTheme('Bowser Castle').championship ||
        !getRenderTheme('Bowser Castle', true).championship ||
        !getRenderTheme('Mario Stadium').stars) throw Error('Still lighting defaults');
  });
  assert.deepEqual(errors, []);
  console.log('Bowser Castle impact, seek, reduced motion and reset passed', result);
} finally {
  await browser.close();
}
