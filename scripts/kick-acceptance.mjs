import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';

const output = process.env.SWIM_QA_DIR;
if (output) await mkdir(output, { recursive: true });
const server = await preview({
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
  logLevel: 'error',
});
const url = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;

// Track real, possibly detached Audio elements. Chromium still downloads,
// decodes and plays the production files on its own media clock.
function observeAudio() {
  window.clips = [];
  window.starts = [];
  window.Audio = new Proxy(window.Audio, {
    construct(target, args) {
      const clip = Reflect.construct(target, args);
      window.clips.push(clip);
      const record = () => {
        window.starts.push({ src: clip.currentSrc, time: clip.currentTime });
      };
      clip.addEventListener('playing', record);
      clip.addEventListener('seeked', record);
      return clip;
    },
  });
}

async function checkAudio(page, press) {
  await page.waitForFunction(() =>
    window.clips.some((clip) => !clip.paused && clip.currentTime > 0.4),
  );
  await press('Pause lesson');
  await page.waitForFunction(() => window.clips.every((clip) => clip.paused));
  const paused = await page.evaluate(() => {
    const clip = window.clips.find((item) => item.currentTime > 0);
    return { src: clip.currentSrc, time: clip.currentTime, duration: clip.duration };
  });
  assert.equal(paused.src, url + 'audio/two-beat/intro.mp3');
  assert.ok(Number.isFinite(paused.duration) && paused.duration > paused.time);
  await page.waitForTimeout(250);
  assert.equal(
    await page.evaluate(
      (src) => window.clips.find((c) => c.currentSrc === src).currentTime,
      paused.src,
    ),
    paused.time,
  );

  await press('Resume lesson');
  await page.waitForFunction(
    ({ src, time }) =>
      window.clips.some((c) => c.currentSrc === src && !c.paused && c.currentTime > time + 0.15),
    paused,
  );
  const beforeReplay = await page.evaluate(() => window.starts.length);
  await press('Replay step');
  // Observe the seek as it happens, even if drawing the next frame is slow.
  await page.waitForFunction(
    ({ count, src, time }) =>
      window.starts.slice(count).some((event) => event.src === src && event.time < time) &&
      window.clips.some((c) => !c.paused && c.currentSrc === src),
    { ...paused, count: beforeReplay },
  );
  console.log('PASS recorded lesson audio decodes, advances, pauses, resumes and replays');
}

async function checkGuide(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 900 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.addInitScript(observeAudio);
  const guide = page.getByTestId('kick-guide');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const press = (name) => (mobile ? button(name).tap() : button(name).click());
  const scene = async (name) => {
    await page.locator(`main[data-testid="kick-guide"][data-scene="${name}"]`).waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      `overflow in ${name}`,
    );
  };
  const expectClip = async (name) => {
    await page.waitForFunction(
      (src) => window.clips.some((c) => c.currentSrc === src && c.currentTime > 0),
      url + 'audio/two-beat/' + name + '.mp3',
    );
  };
  const predict = async (side) => {
    await scene('predict' + side);
    await expectClip('predict' + side);
    assert.equal(await guide.getAttribute('data-highlight'), '');
    for (const name of ['Left foot', 'Right foot']) {
      assert.ok(await button(name).isEnabled());
      assert.notEqual(await button(name).getAttribute('aria-pressed'), 'true');
    }
    assert.doesNotMatch(await guide.innerText(), /opposite foot|foot down|entry timing/i);
    assert.equal(await button('Mark mastered').count(), 0);
  };

  await page.goto(url);
  await press('Begin practice');
  await press('Two-Beat Kick');
  await press('Common error');
  await press('Start guided lesson');
  await scene('intro');
  await guide.locator('canvas[data-engine]').waitFor();
  if (!mobile) {
    await checkAudio(page, press);
    await press('Next step');
    await scene('hand');
    await expectClip('hand');
    assert.equal(await guide.getAttribute('data-view'), 'hand');
    assert.equal(await guide.getAttribute('data-highlight'), 'rightHand');
    await press('Previous step');
    await scene('intro');
  }
  await press('Compare');
  await scene('compare');
  await expectClip('compare');
  assert.equal(await guide.getAttribute('data-view'), 'overhead');
  for (const name of ['Efficient', 'Common error']) {
    await guide.getByText(name, { exact: true }).waitFor();
  }
  if (output) {
    const device = mobile ? 'mobile' : 'desktop';
    await page.screenshot({ path: join(output, `kick-compare-${device}.png`), fullPage: true });
  }

  await press('Challenge');
  await predict('Right');
  await press('Right foot');
  await scene('revealRight');
  await expectClip('revealRight');
  assert.equal(await guide.getAttribute('data-highlight'), 'rightTiming');
  await press('Try again');
  await predict('Right');
  await press('Left foot');
  await scene('revealRight');
  await press('Next question');
  await predict('Left');
  await press('Right foot');
  await scene('revealLeft');
  await expectClip('revealLeft');
  assert.equal(await guide.getAttribute('data-highlight'), 'leftTiming');
  await press('Finish lesson');
  await scene('complete');
  await press('Exit lesson');
  await guide.waitFor({ state: 'detached' });
  await page.waitForFunction(() => window.clips.every((clip) => clip.paused));
  assert.equal(await page.locator('#practice-title').innerText(), 'Two-Beat Kick');
  assert.ok(await button('Mark mastered').isEnabled());
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    `PASS ${mobile ? 'touch' : 'desktop'} comparison, two-sided challenge, retry and exit without mastery`,
  );
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  });
  await checkGuide(browser, false);
  await checkGuide(browser, true);
} finally {
  await browser?.close();
  await server.close();
}
