// Chrome's --dump-dom can finish before the SVG fetch and WebGL compilation.
// Wait for the actual render, including readback, and fail on shader errors.
import { chromium } from 'playwright-core';
const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' },
);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1130 } });
  const errors = [];
  page.on('requestfailed', (r) => console.error(r.url(), r.failure()));
  page.on('pageerror', (e) => console.error(e));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 300));
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text());
  });
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () =>
      !!document.querySelector('#rio-render') ||
      document.querySelector('#status')?.textContent.startsWith('failed:'),
    null,
    { timeout: 30000, polling: 200 },
  );
  if (errors.length) throw Error(errors.join('\n'));
  if (!(await page.locator('#rio-render').count())) throw Error(await page.locator('#status').textContent());
  process.stdout.write(await page.locator('#rio-render').textContent());
} finally {
  await browser.close();
}
