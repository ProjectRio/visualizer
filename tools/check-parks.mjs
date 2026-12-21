// Run with the standalone web server up. No remote assets or OBS needed.
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const base = process.env.RENDER_BASE || 'http://127.0.0.1:5261';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 870 }, deviceScaleFactor: 2 });
  const errors = [];
  let miniatureRequests = 0;
  page.on('request', (r) => {
    if (r.url().endsWith('/parks/miniatures.json')) miniatureRequests++;
  });
  page.on('pageerror', console.error);
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
  });
  page.on('request', (r) => {
    if (r.url().startsWith('http') && !r.url().startsWith(base + '/')) errors.push(r.url());
  });
  const out = process.env.SHOTS;
  if (out) await mkdir(out, { recursive: true });
  await page.goto(base + '/studio.html');
  await page.waitForSelector('body[data-ready]');
  const names = await page.locator('#park option').allTextContents();
  assert.equal(names.length, 7);
  for (const name of names) {
    await page.selectOption('#park', name);
    await page.waitForSelector('body[data-ready="' + name + '/studio"]');
    console.log(name, await page.locator('#stats').textContent());
    if (out) await page.locator('canvas').screenshot({ path: out + '/' + name + '.png', scale: 'css' });
    assert.deepEqual(errors, []);
  }
  for (const look of ['classic', 'paint', 'debug', 'studio']) {
    await page.selectOption('#look', look);
    await page.waitForSelector('body[data-ready$="/' + look + '"]');
  }
  await page.selectOption('#park', 'Mario Stadium');
  await page.waitForSelector('body[data-ready="Mario Stadium/studio"]');
  assert.equal(miniatureRequests, 0, 'Field view should not request the miniature models');
  for (const shot of ['Coast', 'Region', 'Infield', 'Plate']) {
    await page.selectOption('#shot', shot);
    if (out) await page.locator('canvas').screenshot({ path: out + '/Mario-' + shot + '.png', scale: 'css' });
  }
  // The full parks should leave the draw list when the map takes over.
  // Visit each destination in turn, including the return to Mario.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let overview;
  for (const name of [...names.filter((n) => n !== 'Mario Stadium'), 'Mario Stadium']) {
    await page.click('#world');
    await page.waitForFunction(
      () =>
        document.querySelectorAll('#places button').length === 7 &&
        [...document.querySelectorAll('#places button')].every((b) => b.offsetWidth > 0),
    );
    // Changing the active park must not rotate or shift the overview.
    const centers = await page
      .locator('#places button')
      .evaluateAll((buttons) =>
        buttons.map((b) => [b.style.left, b.style.top].map((s) => Math.round(parseFloat(s) * 100))),
      );
    if (overview) assert.deepEqual(centers, overview);
    overview = centers;
    const stats = await page.locator('#stats').textContent();
    assert.ok(parseInt(stats, 10) <= 12, stats);
    if (out && name === names[0])
      await page.locator('#viewport').screenshot({ path: out + '/World.png', scale: 'css' });
    await page.locator('#places').getByRole('button', { name, exact: true }).click();
    await page.waitForSelector('body[data-ready="' + name + '/studio"]');
    await page.waitForFunction(
      () => document.querySelector('#shot').value === 'Draft' && document.querySelector('#places').hidden,
    );
    assert.deepEqual(errors, []);
    console.log('World to', name, stats);
  }
  assert.equal(miniatureRequests, 1, 'The renderer should reuse one set of miniatures');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.check('#night');
  await page.waitForSelector('body[data-ready]');
  await page.check('#motion');
  await page.selectOption('#shot', 'Plate');
  await page.uncheck('#motion');
  await page.selectOption('#shot', 'Draft');
  for (const stadium of ['Mario Stadium', 'Bowser Castle', 'Yoshi Park', 'Peach Garden', 'DK Jungle', 'Wario Palace']) {
    const idle = await page.evaluate(async (stadium) => {
      const { HitRenderer } = await import('./renderer.js');
      const vp = document.createElement('div');
      vp.style = 'width:640px;height:360px';
      document.body.append(vp);
      const hr = new HitRenderer({
        viewport: vp,
        labels: document.createElement('div'),
        orbit: false,
        cinematic: true,
        night: stadium === 'Mario Stadium',
      });
      const data = await (await fetch('/api/stadium/' + encodeURIComponent(stadium))).json();
      hr.setStadium(stadium, data);
      await hr._stadiumBuild.ready;
      if (stadium === 'Mario Stadium') {
        if (hr._stadiumBuild.lights.length !== 2) throw Error('Missing island floodlights');
        if (!hr._stadiumBuild.group.getObjectByName('island-stands')) throw Error('Missing island scenery');
      }
      const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      const hit = await (
        await fetch('/api/simulate', {
          method: 'POST',
          body: JSON.stringify({ stadium, show_one_hit: true }),
        })
      ).json();
      if (hit.paths?.length !== 1) throw Error('Missing example hit');
      hr.setHit(hit);
      await wait(hr._totalAnimMs + 500);
      if (hr._playing) throw Error('Playback did not finish');
      const start = hr.renderer.info.render.frame;
      await wait(500);
      const result = [
        hr.renderer.info.render.frame - start,
        hr.renderer.getPixelRatio(),
        hr._stadiumBuild.lights.some((l) => l.castShadow),
        !!data.Paint,
        start > 0,
      ];
      hr.dispose();
      return result;
    }, stadium);
    assert.deepEqual(idle, [0, 1, false, false, true]);
    console.log(stadium, 'idle frames, pixel ratio, lamp shadows, paint, drew park', idle);
  }
  await page.goto(base + '/');
  await page.waitForSelector('#viewport canvas');
  await page.waitForFunction(() => document.querySelector('#detailsPre').textContent.length > 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
