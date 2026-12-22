import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
  logLevel: 'error',
});
const url = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;
const button = (page, name) => page.getByRole('button', { name, exact: true });
const chunk = '**/assets/PoolCanvas-*.js';

async function checkLane(disableWebGL) {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: [
      '--no-sandbox',
      ...(disableWebGL
        ? ['--disable-webgl']
        : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    ],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (!disableWebGL) await page.route(chunk, (route) => route.abort());

    await page.goto(url);
    await button(page, 'Begin practice').click();
    const alert = page.getByTestId('visualization').getByRole('alert');
    assert.match(await alert.innerText(), disableWebGL ? /WebGL 2/ : /connection/);
    assert.equal(await page.locator('canvas').count(), 0);
    await button(page, 'Next drill').click();
    assert.equal(await page.locator('h1').innerText(), 'Lazy Flutter');
    await page.locator('.lesson-notes summary').click();
    assert.ok(await page.locator('.lesson-notes p').isVisible());

    if (disableWebGL) {
      await button(page, 'Retry 3D view').click();
      await page.waitForLoadState('networkidle');
      assert.match(await alert.innerText(), /WebGL 2/);
      assert.equal(await page.locator('h1').innerText(), 'Lazy Flutter');
      console.log('PASS disabled WebGL leaves the lessons usable');
    } else {
      await page.unroute(chunk);
      await Promise.all([page.waitForEvent('load'), button(page, 'Reload page').click()]);
      const canvas = page.locator('canvas[data-engine]');
      await canvas.waitFor();
      assert.equal(await page.locator('h1').innerText(), 'Lazy Flutter');
      assert.equal(await alert.count(), 0);
      console.log('PASS failed 3D download recovers on reload and resumes the lesson');

      await canvas.evaluate((el) => {
        el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
      });
      await button(page, 'Retry 3D view').click();
      await canvas.waitFor();
      assert.equal(await alert.count(), 0);
      assert.equal(await page.locator('h1').innerText(), 'Lazy Flutter');
      console.log('PASS retry after a lost graphics context restores the 3D view');
    }
    assert.deepEqual(errors, [], 'uncaught errors during renderer recovery');
  } finally {
    await browser.close();
  }
}

try {
  await checkLane(true);
  await checkLane(false);
} finally {
  await server.close();
}
