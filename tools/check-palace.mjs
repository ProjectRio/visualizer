// Use actual PyRio hits, including a tornado release that reaches a Chomp.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const base = process.env.RENDER_BASE || 'http://127.0.0.1:5261';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
  });
  await page.route('**/studio.js', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + '\nwindow.palaceTest=()=>hr;' });
  });
  await page.goto(base + '/studio.html?park=Wario%20Palace&shot=Game%20view');
  for (const look of ['studio', 'classic', 'paint']) {
    await page.selectOption('#look', look);
    await page.waitForSelector('body[data-ready="Wario Palace/' + look + '"]');
    await page.evaluate(async () => {
      const T = await import('three');
      const mesh = window.palaceTest()._stadiumBuild.base;
      mesh.updateWorldMatrix(true, true);
      for (const side of [1, -1]) {
        const ray = new T.Raycaster(new T.Vector3(side * 36, 2, 40), new T.Vector3(side, 0, 0), 0, 17);
        if (ray.intersectObject(mesh, false).length) throw Error('Visible wall across pen ' + side);
        const hit = ray.intersectObject(mesh, true)[0];
        if (!hit || hit.object.visible || Math.abs(hit.distance - 14.83) > 0.05)
          throw Error('Missing collision plane ' + side);
      }
    });
  }
  await page.selectOption('#look', 'studio');
  await page.waitForSelector('body[data-ready="Wario Palace/studio"]');
  await page.evaluate(async () => {
    const park = window.palaceTest()._stadiumBuild;
    await park.ready;
    const field = park.group.getObjectByName('infield');
    const geo = field.geometry;
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const vertices = geo.attributes.position;
    function hasPoint(x, z) {
      for (let i = 0; i < vertices.count; i++)
        if (Math.abs(vertices.getX(i) - x) < 0.002 && Math.abs(vertices.getZ(i) - z) < 0.002) return true;
      return false;
    }
    if (
      Math.abs(min.z + 7.342) > 0.002 ||
      Math.abs(max.z - 48.213) > 0.002 ||
      !hasPoint(28.398, 24.33) ||
      !hasPoint(-28.399, 24.33) ||
      !hasPoint(-18.383, 40.908)
    )
      throw Error('Palace infield fan or home apron changed');
    const mats = park.group.getObjectByName('mats').geometry;
    mats.computeBoundingBox();
    const { min: rear, max: front } = mats.boundingBox;
    if (
      Math.abs(rear.x + 2.96) > 0.002 ||
      Math.abs(front.x - 2.96) > 0.002 ||
      Math.abs(rear.z + 3.54) > 0.002 ||
      Math.abs(front.z - 1.69) > 0.002
    )
      throw Error('Palace home rugs no longer align with the foul lines and steps');
    if (!park.group.getObjectByName('wario-ramparts')) throw Error('Missing Palace outer walls');
    // Cast outward from each trunk toward its own angled section of the backstop.
    const T = await import('three');
    park.base.updateWorldMatrix(true, false);
    for (let i = 0; i < 4; i++) {
      const palm = park.group.getObjectByName('palm-' + i);
      const { x, z } = palm.position;
      const direction = new T.Vector3(Math.sign(x) * 0.78, 0, -1).normalize();
      for (const y of [0.2, 2.5, 4.8]) {
        const ray = new T.Raycaster(new T.Vector3(x, y, z), direction, 0, 2);
        const wall = ray.intersectObject(park.base, false)[0];
        if (!wall || wall.distance < 0.62) throw Error('Palm ' + i + ' misplaced at wall height ' + y);
      }
    }
    const fire = park.group.getObjectByName('wario-flames');
    if (!fire) throw Error('Missing brazier flames');
    park.update(1500);
    if (fire.material.uniforms.time.value !== 1.5) throw Error('Flames out of sync with park clock');
    park.update(0);
    if (fire.material.uniforms.time.value !== 0) throw Error('Flames failed to reset');
  });
  for (const [heading, seed, id] of [
    [610, 0, 0],
    [1438, 1, 1],
  ]) {
    const response = await page.request.post(base + '/api/simulate', {
      data: {
        stadium: 'Wario Palace',
        show_one_hit: true,
        override_horizontal_angle: heading,
        override_vertical_angle: 180,
        override_power: 174,
        hazard_seed: seed,
      },
    });
    const { events } = (await response.json()).paths[0];
    const result = await page.evaluate(
      ({ events, id }) => {
        const hr = window.palaceTest(),
          hz = hr._hazards;
        hz.setEvents(events);
        const nado = hz.group.getObjectByName('tornado-' + id);
        const cloud = nado.getObjectByName('palace-sand'),
          bird = nado.getObjectByName('palace-vane');
        const head = hz.group.getObjectByName('chomp-' + id).getObjectByName('palace-chomp');
        const cap = events.find((e) => e.type === 'capture'),
          rel = events.find((e) => e.type === 'release');
        const lunge = events.find((e) => e.result === 'lunge');
        const at = (f) => hz.update(0, f);
        at(cap.frame - 1);
        if (cloud.visible) throw Error('Storm present before capture');
        const home = head.position.clone(),
          rest = bird.rotation.y;
        at(cap.frame + 10);
        if (!cloud.visible || Math.abs(bird.rotation.y - rest - (44 * cap.spin * Math.PI) / 180) > 0.001)
          throw Error('Wrong spin');
        hr._renderFrame(0, false, hr.camera);
        at(rel.frame + 75);
        if (!cloud.visible || Math.abs(cloud.material.opacity - 0.5) > 0.001) throw Error('Wrong fade');
        at(rel.frame + 150);
        if (cloud.visible) throw Error('Storm remained after release');
        at(lunge.frame + 5);
        const moved = head.position.clone();
        if (
          Math.abs(Math.hypot(moved.x - home.x, moved.z - home.z) - 1.3) > 0.001 ||
          Math.abs(moved.y - home.y - 1.1) > 0.001
        )
          throw Error('Lunge out of sync');
        at(lunge.frame + 110);
        if (!head.position.equals(home)) throw Error('Chomp did not return');
        at(lunge.frame + 5);
        if (!head.position.equals(moved)) throw Error('Chomp seek changed the pose');
        at(0);
        if (!head.position.equals(home) || cloud.visible || bird.rotation.y !== rest)
          throw Error('Stale pose after rewind');
        return { spin: cap.spin, capture: cap.frame, release: rel.frame, lunge: lunge.frame };
      },
      { events, id },
    );
    assert.equal(result.spin, id ? 1 : -1);
    console.log('Wario Palace', id, result);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
