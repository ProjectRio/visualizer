// Run with the local editor-backed viewer open. The actual game stays local.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';

const base = process.env.REFERENCE_BASE || 'http://127.0.0.1:5278';
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.addInitScript(() => {
    // Check view links without replacing the user's clipboard.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: (url) => (window.copied = url) } });
  });
  await page.goto(base + '/?park=15&shot=Field%20plan');
  const ready = (id) => page.waitForSelector('body[data-ready="' + id + '"]');
  await ready(15);
  const downloading = page.waitForEvent('download');
  await page.click('#save');
  const file = await downloading;
  const { readFile } = await import('node:fs/promises');
  const png = await readFile(await file.path());
  const field = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    function sample(x, z) {
      const i =
        4 *
        (Math.round(c.height / 2 + ((40 - z) * c.height) / 148) * c.width +
          Math.round(c.width / 2 + (x * c.height) / 148));
      return px.slice(i, i + 3);
    }
    function ring(x, z, radius) {
      const points = Array.from({ length: 120 }, (_, k) => {
        const a = (k * Math.PI) / 60;
        return sample(x + radius * Math.cos(a), z + radius * Math.sin(a));
      });
      return points.filter(([r, g, b]) => g > r && g > b && g > 95).length;
    }
    // Sweep the narrow edges as well as the centre of each grass strip.
    let darkEdges = 0;
    for (const [x, z, r] of [
      [0, 0, 5.8],
      [18.8, 19.44, 5],
      [-18.8, 19.44, 5],
      [0, 38.78, 5],
    ]) {
      for (let i = 0; i < 720; i++) {
        const a = (i * Math.PI) / 360;
        for (let j = -14; j <= 14; j++) {
          const radius = r + j * 0.05;
          if (Math.max(...sample(x + radius * Math.cos(a), z + radius * Math.sin(a))) < 55) darkEdges++;
        }
      }
    }
    let black = 0;
    for (let z = -5; z < 87; z += 0.25)
      for (let x = -35; x < 35; x += 0.25) {
        if (Math.max(...sample(x, z)) < 36) black++;
      }
    return {
      size: [c.width, c.height],
      green: [ring(0, 0, 5.8), ring(18.8, 19.44, 5), ring(-18.8, 19.44, 5), ring(0, 38.78, 5)],
      orange: Array.from(sample(4.85, 17.83)),
      black,
      darkEdges,
    };
  }, png.toString('base64'));
  assert.deepEqual(field.size, [2449, 1884]);
  assert(
    field.green.every((n) => n >= 100),
    JSON.stringify(field),
  );
  assert(field.orange[0] > 195 && field.orange[1] < 185, JSON.stringify(field));
  assert.equal(field.darkEdges, 0);
  assert(field.black < 20, JSON.stringify(field));
  console.log('Yoshi Park', field);
  await page.selectOption('#shot', 'Game view');
  await page.locator('canvas').dblclick();
  await page.locator('#cut').fill('20');
  await page.click('#copy');
  const link = await page.evaluate(() => window.copied);
  const eye = await page.locator('#pose').textContent();
  await page.goto(link);
  await ready(15);
  assert.equal(await page.locator('#pose').textContent(), eye);
  assert.equal(await page.inputValue('#cut'), '20');
  for (const id of await page.locator('#park option').evaluateAll((os) => os.map((o) => o.value))) {
    await page.selectOption('#park', id);
    await ready(id);
    console.log(await page.locator('#park option:checked').textContent());
  }
  assert.deepEqual(errors, []);
  await page.close();
} finally {
  await browser.close();
}

console.log('Reference checks passed.');
