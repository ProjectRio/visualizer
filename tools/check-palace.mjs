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
    const { events, points } = (await response.json()).paths[0];
    const result = await page.evaluate(
      ({ events, points, id }) => {
        const hr = window.palaceTest(),
          hz = hr._hazards;
        // Legacy event-only paths with no stalking record launch directly.
        hz.setEvents(events.filter((e) => e.result !== 'stalk'));
        const nado = hz.group.getObjectByName('tornado-' + id);
        const cloud = nado.getObjectByName('palace-sand'),
          haze = nado.getObjectByName('palace-ground-dust'),
          bird = nado.getObjectByName('palace-vane');
        const profile = cloud.geometry.attributes.position;
        for (let i = 0; i < profile.count; i++) {
          if (profile.getY(i) <= 7 && Math.hypot(profile.getX(i), profile.getZ(i)) < 4.95)
            throw Error('Pinched tornado below the vane');
        }
        const head = hz.group.getObjectByName('chomp-' + id).getObjectByName('palace-chomp');
        const cap = events.find((e) => e.type === 'capture'),
          rel = events.find((e) => e.type === 'release');
        const lunge = events.find((e) => e.result === 'lunge');
        const at = (f) => hz.update(0, f);
        at(cap.frame - 1);
        if (cloud.visible || haze.visible) throw Error('Storm present before capture');
        const home = head.position.clone(),
          rest = bird.rotation.y;
        at(cap.frame + 10);
        const puff = haze.material.uniforms;
        if (!haze.visible || puff.frame.value !== 10 || puff.spin.value !== cap.spin)
          throw Error('Ground dust out of sync');
        if (!cloud.visible || Math.abs(bird.rotation.y - rest - (44 * cap.spin * Math.PI) / 180) > 0.001)
          throw Error('Wrong spin');
        hr._renderFrame(0, false, hr.camera);
        at(rel.frame + 75);
        if (!haze.visible || puff.opacity.value !== 0.5 || haze.scale.x !== 1 || haze.scale.z !== 1)
          throw Error('Ground dust should fade in place');
        if (!cloud.visible || Math.abs(cloud.material.opacity - 0.5) > 0.001) throw Error('Wrong fade');
        at(rel.frame + 150);
        if (cloud.visible || haze.visible) throw Error('Storm remained after release');
        at(lunge.frame + 5);
        const moved = head.position.clone();
        if (
          Math.abs(Math.hypot(moved.x - home.x, moved.z - home.z) - 1.3) > 0.001 ||
          Math.abs(moved.y - home.y - 1.1) > 0.001
        )
          throw Error('Lunge out of sync');
        const chain = head.parent.getObjectByName('palace-chain');
        const landing = head.parent.getObjectByName('chomp-landing');
        const contact = events.find((e) => e.surface === 'chain chomp' || e.result === 'bite');
        const side = Math.sign(home.x);
        const socket = () => Array.from(chain.instanceMatrix.array);
        const same = (a, b) => a.every((v, i) => v === b[i]);
        const end = hz.setEvents(events, null, points);
        if (chain.count !== 7 || end < contact.frame + 28) throw Error('Incomplete chain or return');
        at(10);
        if (head.morphTargetInfluences[1] !== 1) throw Error('Awake jaw cycle');
        const stalk = events.find((e) => e.result === 'stalk').frame;
        if (stalk !== 175 + id || lunge.frame !== stalk + 44 || contact.frame !== lunge.frame + 8)
          throw Error('Expected two hops, a lunge on the second landing and a bite');
        const faces = (p) => Math.cos(head.rotation.y + Math.atan2(p[2] - home.z, p[0] - home.x)) > 0.999999;
        at(1);
        if (!faces(points[1]) || !head.position.equals(home)) throw Error('No long-range tracking');
        at(stalk - 1);
        if (!faces(points[stalk - 1]) || !head.position.equals(home)) throw Error('Early hop');
        at(stalk + 8);
        if (!faces(points[stalk])) throw Error('Heading drifted during hop');
        if (head.morphTargetInfluences[1] !== 1 || head.position.y < home.y + 2)
          throw Error('Missing stalk or fast open jaw');
        at(stalk + 12);
        if (head.morphTargetInfluences.some(Boolean)) throw Error('Jaw did not close');
        at(stalk + 22);
        if (!landing.visible || !faces(points[stalk + 22])) throw Error('First landing did not re-aim');
        at(stalk + 30);
        if (head.position.x !== home.x || !faces(points[stalk + 22])) throw Error('Premature launch');
        at(lunge.frame);
        if (!faces(lunge.pos) || !landing.visible || !head.position.equals(home)) throw Error('Stalk landing');
        at(lunge.frame + 5);
        if (Math.abs(head.position.y - home.y - 0.78) > 0.001) throw Error('Stalk launch velocity');
        const sample = socket(),
          jaw = [...head.morphTargetInfluences];
        if (!sample.every(Number.isFinite)) throw Error('Invalid chain transform');
        at(contact.frame);
        const impact = head.position.clone();
        const forward = head.rotation.y;
        at(contact.frame + 1);
        if (
          Math.cos(head.rotation.y - forward) >= 0 ||
          (head.position.x - impact.x) * side <= 0 ||
          Math.abs(head.position.y - impact.y - 0.2) > 0.001
        )
          throw Error('Wrong return turn or hop');
        at(end);
        if (
          Math.hypot(head.position.x - side * 60, head.position.z - 40) > 5 ||
          head.position.y !== home.y ||
          landing.visible ||
          head.position.equals(home)
        )
          throw Error('Chomp should stop on a landing by its stake');
        if (same(sample, socket())) throw Error('Static chain');
        at(lunge.frame + 5);
        if (!same(sample, socket()) || !same(jaw, head.morphTargetInfluences)) throw Error('Seek changed rig');
        at(0);
        if (!head.position.equals(home) || cloud.visible || bird.rotation.y !== rest || landing.visible)
          throw Error('Stale pose after rewind');
        // Without ball contact the end-to-end tether, not the head centre,
        // limits the attack. It reaches full extension after about 51 ticks.
        const missEnd = hz.setEvents([lunge]);
        at(lunge.frame + 50);
        if (Math.abs(head.position.x - home.x) < 12) throw Error('Tether stopped early');
        at(lunge.frame + 53);
        if (Math.cos(head.rotation.y - forward) >= 0) throw Error('Missed taut-chain turn');
        at(missEnd);
        if (head.position.y !== home.y || !socket().every(Number.isFinite)) throw Error('Missed return');
        hz.setEvents([], null, points.slice(0, 30));
        at(18);
        if (!faces(points[18]) || !head.position.equals(home)) throw Error('No gaze without hazard events');
        hz.setEvents([]);
        if (!head.position.equals(home)) throw Error('Stale pose after clearing events');
        return { spin: cap.spin, capture: cap.frame, release: rel.frame, stalk, lunge: lunge.frame, bite: contact.frame };
      },
      { events, points, id },
    );
    assert.equal(result.spin, id ? 1 : -1);
    console.log('Wario Palace', id, result);
  }
  // Both balls strike the sleeping head after a tornado release. The
  // ball goes foul before touchdown, so the animation needs its own tail.
  for (const [id, angle, seed, wake] of [[0, 610, 17, 235], [1, 1438, 28, 237]]) {
    const response = await page.request.post(base + '/api/simulate', {
      data: {
        stadium: 'Wario Palace',
        show_one_hit: true,
        override_horizontal_angle: angle,
        override_vertical_angle: 180,
        override_power: 174,
        hazard_seed: seed,
      },
    });
    const { events, points } = (await response.json()).paths[0];
    const steps = events.filter(e => e.hazard === 'chomp-' + id);
    assert.deepEqual(steps.map(e => [e.frame, e.result || e.surface]),
      [[0, 'sleep'], [wake, 'chain chomp'], [wake, 'wake']]);
    await page.evaluate(({ id, events, points, wake }) => {
      const hr = window.palaceTest(), hz = hr._hazards;
      const end = hz.setEvents(events, null, points);
      const pen = hz.group.getObjectByName('chomp-' + id);
      const head = pen.getObjectByName('palace-chomp');
      const marks = pen.getObjectByName('chomp-sleep');
      const dust = pen.getObjectByName('chomp-landing');
      const at = f => hz.update(0, f);
      at(0);
      const yaw = head.rotation.y, y = head.position.y, jaw = head.morphTargetInfluences;
      if (!marks.visible || jaw[0] < 0.7 || jaw[0] > 0.75 || jaw[1]) throw Error('Wrong sleep pose');
      at(100);
      hr._renderFrame(0, false, hr.camera);
      if (!marks.visible || marks.material.uniforms.frame.value !== 100 || jaw[0] !== 1)
        throw Error('Breathing or sleep marks failed');
      at(wake - 1);
      if (!marks.visible || head.rotation.y !== yaw || head.position.y !== y)
        throw Error('Sleeping Chomp moved');
      at(wake);
      if (marks.visible || jaw[1] !== 1 || head.position.y !== y) throw Error('Wake pose');
      at(wake + 13);
      if (Math.abs(head.position.y - y - 3.38) > 0.001 || head.rotation.y !== yaw || jaw[1] !== 1)
        throw Error('Wrong wake height or aim');
      at(wake + 26);
      if (dust.visible || jaw[1] !== 1) throw Error('Early wake landing');
      at(wake + 27);
      if (!dust.visible || head.position.y !== y || end <= wake + 27) throw Error('Wake landing');
      at(80);
      if (!marks.visible || dust.visible || head.rotation.y !== yaw) throw Error('Sleep rewind');
      hz.setEvents([]);
      if (marks.visible || jaw.some(Boolean)) throw Error('Sleep state leaked into next play');
    }, {id, events, points, wake});
    console.log('Chomp', id, 'wake', wake, 'land', wake + 27);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
