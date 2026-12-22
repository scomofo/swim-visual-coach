import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { preview } from 'vite';
import { DRILLS, DRILL_ORDER } from '../src/data/drills.js';

// Serve the production build on an available port in the browser's process tree.
const output = process.env.SWIM_QA_DIR
  ? resolve(process.env.SWIM_QA_DIR)
  : await mkdtemp(join(tmpdir(), 'swim-visual-coach-qa-'));
await mkdir(output, { recursive: true });
const server = await preview({
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
  logLevel: 'error',
});
let browser, activePage;
const checks = [],
  errors = [],
  failures = [];
const record = (name) => {
  checks.push(name);
  console.log(`PASS ${name}`);
};
const observe = (page) => {
  activePage = page;
  page.on('crash', () => errors.push('Browser page crashed'));
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      failures.push(`${response.status()} ${response.url()}`);
  });
};
const button = (page, name) => page.getByRole('button', { name, exact: true });
const pressed = async (page, name, value = true) =>
  assert.equal(
    await button(page, name).getAttribute('aria-pressed'),
    String(value),
  );
const title = async (page, text) =>
  assert.equal(await page.locator('h1').innerText(), text);
const shot = (page, name) =>
  page.screenshot({
    path: join(output, `${name}.png`),
    fullPage: true,
    timeout: 60000,
  });
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const launchBrowser = () =>
  chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {}),
    args: [
      '--no-sandbox',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  });

async function checkMobileNarration(page, url) {
  // Only this page uses synthetic speech. End a section on demand instead
  // of racing a real voice, whose duration varies across browsers.
  await page.addInitScript(() => {
    const voices = [{
      name: 'Canadian English Extended Natural Voice '.repeat(4).trim(),
      lang: 'en-CA',
      voiceURI: 'test-en-CA',
      default: true,
    }];
    class Utterance extends EventTarget {
      constructor(text) {
        super();
        this.text = text;
      }
    }
    const synth = Object.assign(new EventTarget(), {
      spoken: [],
      active: null,
      getVoices: () => voices,
      speak(utterance) {
        if (this.active) throw new Error('Previous narration still playing');
        this.spoken.push(utterance.text);
        this.active = utterance;
        queueMicrotask(() => {
          if (this.active !== utterance) return;
          const event = new Event('start');
          utterance.dispatchEvent(event);
          utterance.onstart?.(event);
        });
      },
      cancel() {
        this.active = null;
      },
      finish() {
        const utterance = this.active;
        if (!utterance) throw new Error('No active narration to finish');
        this.active = null;
        const event = new Event('end');
        utterance.dispatchEvent(event);
        utterance.onend?.(event);
      },
    });
    Object.defineProperty(synth, 'speaking', { get: () => Boolean(synth.active) });
    Object.defineProperties(window, {
      speechSynthesis: { value: synth },
      SpeechSynthesisUtterance: { value: Utterance },
    });
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await button(page, 'Begin practice').tap();
  const expected = [];
  const spoken = () => page.evaluate(() => window.speechSynthesis.spoken);
  const checkLine = async (action, text) => {
    await page.waitForFunction(
      (n) => window.speechSynthesis.spoken.length > n,
      expected.length,
      { timeout: 5000 },
    );
    const actual = await spoken();
    expected.push(text);
    assert.deepEqual(actual, expected, `one matching utterance for ${action}`);
    await page.locator('.voice-row').getByText(text, { exact: true }).waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= 390),
      `narration overflows at 390px after ${action}`,
    );
  };
  const tapAndCheck = async (action, text) => {
    await button(page, action).tap();
    await checkLine(action, text);
  };
  const first = DRILLS.superman.narration;
  await tapAndCheck('Narrate', first);
  const picker = page.getByRole('combobox', { name: 'Narration voice' });
  await picker.waitFor();
  assert.match(await picker.innerText(), /Canadian English Extended Natural Voice/);
  await button(page, 'Pause narration').tap();
  await page.waitForFunction(() => !window.speechSynthesis.speaking, null, { timeout: 5000 });
  assert.deepEqual(await spoken(), expected, 'pausing cancels the current line without advancing');
  await tapAndCheck('Resume narration', first);
  await button(page, 'Next section').tap();
  await page.waitForFunction(
    (n) => window.speechSynthesis.spoken.length > n,
    expected.length,
    { timeout: 5000 },
  );
  const second = (await spoken()).at(-1);
  assert.ok(second.trim() && second !== first, 'the next section has new coaching');
  await checkLine('Next section', second);
  await tapAndCheck('Previous section', first);
  await page.evaluate(() => window.speechSynthesis.finish());
  await checkLine('automatic advance', second);
  await tapAndCheck('Previous section', first);
  record('mobile speech pauses, restarts the current section and advances manually and on completion');

  const eyesDown = DRILLS.superman.tags.find((tag) => tag.label === 'Eyes down');
  for (const [action, text] of [
    ['Eyes down', eyesDown.tip],
    ['Common error', eyesDown.errorTip],
    ['Efficient', eyesDown.tip],
    ['Next drill', DRILLS.flutter.narration],
    ['Replay narration', DRILLS.flutter.narration],
  ]) {
    await tapAndCheck(action, text);
    if (action === 'Common error') await shot(page, 'mobile-narration');
  }
  assert.ok(await page.evaluate(() => window.speechSynthesis.speaking));
  await button(page, 'Narrate').tap();
  await pressed(page, 'Narrate', false);
  await page.waitForFunction(() => !window.speechSynthesis.speaking, null, { timeout: 5000 });
  await button(page, 'Next drill').tap();
  await page.locator('#practice-title:focus').waitFor();
  await title(page, DRILLS.chestPress.title);
  assert.deepEqual(await spoken(), expected, 'changing lessons stays silent after narration stops');
  record('mocked speech follows captions, cues, form, lesson, replay and mute on mobile');
}

try {
  browser = await launchBrowser();
  const url = `http://127.0.0.1:${server.httpServer.address().port}${server.config.base}`;
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  });
  observe(page);
  await page.goto(url, { waitUntil: 'networkidle' });
  const begin = button(page, 'Begin practice');
  assert.equal(
    await begin.evaluate((el) => el === document.activeElement),
    true,
  );
  for (const key of ['Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    assert.equal(
      await begin.evaluate((el) => el === document.activeElement),
      true,
    );
  }
  assert.equal(await page.locator('.coach-shell').getAttribute('inert'), '');
  await page.locator('canvas').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, 'onboarding');
  await begin.click();
  assert.equal(
    await page.locator('h1').evaluate((el) => el === document.activeElement),
    true,
  );
  await page.locator('canvas').waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(
      () =>
        document.fonts.check('500 16px Fraunces') &&
        document.fonts.check('400 16px Outfit'),
    ),
    true,
  );
  const canvas = await page.locator('canvas').boundingBox();
  assert.ok(canvas.width > 400 && canvas.height > 350);
  record(
    'onboarding keyboard containment, focus handoff, self-hosted fonts, and real WebGL canvas',
  );

  await title(page, 'Superman Glide');
  assert.equal(
    await page
      .getByRole('navigation', { name: 'Curriculum' })
      .getByRole('button')
      .count(),
    14,
  );
  assert.equal(await button(page, 'Previous drill').isDisabled(), true);
  const notes = page.locator('.lesson-notes');
  assert.equal(await notes.getAttribute('open'), null);
  await notes.locator('summary').focus();
  await page.keyboard.press('Space');
  assert.equal(await button(page, 'Pause').isVisible(), true);
  assert.equal(await notes.locator('p').isVisible(), true);
  assert.equal(
    await notes.locator('p').innerText(),
    DRILLS.superman.description,
  );
  await button(page, 'Next drill').click();
  await title(page, 'Lazy Flutter');
  assert.equal(await page.locator('.lesson-notes').getAttribute('open'), null);
  await button(page, 'Previous drill').click();
  await title(page, 'Superman Glide');
  record('visible curriculum, full lesson notes, and previous/next navigation');

  await button(page, 'Pause').click();
  await button(page, 'Restart demonstration').click();
  assert.equal(await button(page, 'Play').isVisible(), true);
  await button(page, '0.5x').click();
  await pressed(page, '0.5x');
  await button(page, 'Heavy head').click();
  await pressed(page, 'Heavy head');
  await button(page, 'Common error').click();
  await pressed(page, 'Common error');
  await pressed(page, 'Heavy head');
  await button(page, 'Ghost').click();
  await pressed(page, 'Ghost');
  assert.match(
    await page.locator('.lane-legend').innerText(),
    /efficient form/,
  );
  await button(page, 'Efficient').click();
  assert.match(await page.locator('.lane-legend').innerText(), /common error/);
  await button(page, 'Ghost').click();
  await button(page, 'Heavy head').click();
  await button(page, '1x').click();
  record(
    'pause, restart, playback speed, form comparison, and persistent cue selection',
  );

  const waitForMotion = async (text) => {
    await page.locator('.motion-controls').getByText(text, { exact: true }).waitFor();
  };
  await button(page, 'Single Switch').click();
  await button(page, 'High elbow').click();
  await waitForMotion('Right catch');
  await pressed(page, 'High elbow');
  await pressed(page, 'Mail slot', false);
  await pressed(page, 'Anchor the hand', false);
  assert.match(await page.locator('.cue-caption').innerText(), /elbow/);
  await button(page, 'Mail slot').click();
  await waitForMotion('Left entry');
  await pressed(page, 'High elbow', false);
  await pressed(page, 'Mail slot');
  await button(page, 'Head Roll Breathing').click();
  await button(page, 'One goggle').click();
  await waitForMotion('Breath');
  await pressed(page, 'Head-on');
  await shot(page, 'one-goggle');
  await button(page, 'Two-Beat Kick').click();
  await button(page, 'Entry timing').click();
  await waitForMotion('Left entry');
  await waitForMotion('1 stroke this length');
  const time = page.locator('.motion-time');
  const stamp = await time.innerText();
  await button(page, 'Next frame').click();
  await page.waitForFunction((original) =>
    document.querySelector('.motion-time').innerText !== original, stamp);
  await button(page, 'Previous frame').click();
  await waitForMotion(stamp);
  await button(page, 'Next entry').click();
  await waitForMotion('Right entry');
  await waitForMotion('2 strokes this length');
  await button(page, 'Next catch').click();
  await waitForMotion('Right catch');
  await button(page, 'Restart demonstration').click();
  await waitForMotion('0 strokes this length');
  await waitForMotion('0.00 s');
  assert.equal(await button(page, 'Play').isVisible(), true);
  await button(page, 'Superman Glide').click();
  record('independent cues, entry counts, breathing, frame stepping and stroke navigation');

  for (const name of ['Side', '3/4', 'Overhead', 'Head-on', 'Under']) {
    await button(page, name).click();
    await pressed(page, name);
    // Let the camera interpolation settle for the screenshots.
    await page.waitForTimeout(500);
    await shot(
      page,
      `camera-${name.replace(/[^a-z0-9]/gi, '-').toLowerCase()}`,
    );
  }
  await button(page, '3/4').click();
  await button(page, 'Restart demonstration').click();
  await page.waitForTimeout(500);
  await shot(page, 'workspace-desktop');
  record('all five camera views render without application or shader errors');

  await button(page, 'Guides').click();
  await pressed(page, 'Guides', false);
  await button(page, 'Guides').click();
  await button(page, 'Narrate').click();
  await pressed(page, 'Narrate');
  await button(page, 'Narrate').click();
  await button(page, 'Focus').click();
  assert.equal(
    await page.getByRole('navigation', { name: 'Curriculum' }).isVisible(),
    false,
  );
  assert.equal(
    await page
      .getByRole('complementary', { name: 'Lesson guidance' })
      .isVisible(),
    false,
  );
  await button(page, 'Exit focus').focus();
  await page.keyboard.press('Escape');
  assert.equal(
    await page.getByRole('navigation', { name: 'Curriculum' }).isVisible(),
    true,
  );
  const shortcuts = page.locator('.shortcut-help');
  await shortcuts.locator('summary').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('.shortcut-popover').isVisible(), true);
  assert.equal(await button(page, 'Play').isVisible(), true);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('.shortcut-popover').isVisible(), false);
  await page.locator('h1').click();
  await page.keyboard.press('Space');
  assert.equal(await button(page, 'Pause').isVisible(), true);
  await page.keyboard.press('Space');
  assert.equal(await button(page, 'Play').isVisible(), true);
  await page.keyboard.press('ArrowRight');
  await title(page, 'Lazy Flutter');
  await page.keyboard.press('ArrowLeft');
  await title(page, 'Superman Glide');
  record(
    'guides, narration controls, focus mode, Escape, and keyboard shortcuts',
  );

  await button(page, 'Mark mastered').click();
  assert.equal(
    await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),
    '1',
  );
  await button(page, 'Next drill').click();
  await page.reload({ waitUntil: 'networkidle' });
  await title(page, 'Lazy Flutter');
  assert.equal(
    await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),
    '1',
  );
  assert.equal(await page.getByRole('dialog').count(), 0);
  await button(page, 'Previous drill').click();
  assert.equal(await button(page, 'Mastered').isDisabled(), true);
  record(
    'explicit mastery, progress persistence, and last-lesson resume after reload',
  );

  for (const id of DRILL_ORDER) {
    await page
      .getByRole('navigation', { name: 'Curriculum' })
      .getByRole('button', { name: new RegExp(escapeRegex(DRILLS[id].title)) })
      .click();
    await title(page, DRILLS[id].title);
    assert.equal(
      await page.locator('[role="progressbar"]').getAttribute('aria-valuenow'),
      '1',
    );
  }
  assert.equal(await button(page, 'Next drill').isDisabled(), true);
  assert.equal(await button(page, 'Ghost').isDisabled(), true);
  await page.locator('h1').click();
  await page.keyboard.press('g');
  assert.equal(
    await button(page, 'Ghost').getAttribute('aria-pressed'),
    'false',
  );
  assert.match(
    await page.locator('.lane-legend').innerText(),
    /Far lane.*efficient/,
  );
  await button(page, 'Overhead').click();
  await page.waitForTimeout(500);
  await shot(page, 'paired-comparison');
  record(
    'all 14 lessons, truthful paired legend, and disabled redundant ghost control',
  );

  for (const size of [
    { width: 1366, height: 900 },
    { width: 1280, height: 800 },
    { width: 1024, height: 768 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await button(page, '3/4').click();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
      `horizontal overflow at ${size.width}`,
    );
    assert.equal(await button(page, 'Focus').isVisible(), true);
    await shortcuts.locator('summary').click();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      true,
      `shortcut help overflow at ${size.width}`,
    );
    await shortcuts.locator('summary').click();
    await shot(page, `workspace-${size.width}`);
  }
  record(
    'desktop, laptop, compact, and narrow fallback layouts without page overflow',
  );
  // Release software WebGL resources before testing independent sessions.
  await browser.close();
  browser = await launchBrowser();

  const mobile = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: true,
    hasTouch: true,
  });
  observe(mobile);
  await mobile.goto(url, { waitUntil: 'networkidle' });
  const start = button(mobile, 'Begin practice');
  const action = await start.boundingBox();
  assert.ok(action.y >= 0 && action.y + action.height <= 390, 'landscape start button fits');
  const instructions = mobile.getByRole('dialog').getByRole('region');
  await mobile.keyboard.press('Tab');
  assert.equal(
    await instructions.evaluate((el) => el === document.activeElement && el.scrollHeight > el.clientHeight),
    true,
    'short screens let the keyboard reach scrollable instructions',
  );
  await mobile.keyboard.press('Tab');
  await start.tap();
  await mobile.locator('canvas').waitFor();
  await title(mobile, 'Superman Glide');
  record('first visit in landscape at 844×390 permits touch entry and keyboard scrolling');

  await mobile.setViewportSize({ width: 390, height: 844 });
  for (const [control, lesson] of [
    ['Next drill', 'Lazy Flutter'],
    ['Previous drill', 'Superman Glide'],
  ]) {
    const nav = button(mobile, control);
    await nav.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await nav.tap();
    await title(mobile, lesson);
    await mobile.locator('#practice-title:focus').waitFor();
    const lane = await mobile.locator('canvas').boundingBox();
    assert.ok(lane.y >= 0 && lane.y + lane.height <= 844, 'new demonstration in view');
  }
  await button(mobile, 'Two-Beat Kick').tap();
  await mobile.locator('.drill-groups').evaluate((el) => { el.scrollLeft = 0; });
  await mobile.reload({ waitUntil: 'networkidle' });
  await title(mobile, 'Two-Beat Kick');
  assert.equal(
    await mobile.locator('.drill-groups').evaluate((el) => {
      const step = el.querySelector('[aria-current="step"]').getBoundingClientRect();
      const rail = el.getBoundingClientRect();
      return step.left >= rail.left - 1 && step.right <= rail.right + 1;
    }),
    true,
    'resumed lesson is visible in the narrow curriculum',
  );
  await button(mobile, 'Stroke Count Efficiency').tap();
  await button(mobile, 'Next entry').tap();
  await mobile.getByText('1 stroke this length', { exact: true }).waitFor();
  await button(mobile, 'Previous frame').tap();
  assert.ok(await button(mobile, 'Play').isVisible());
  record('mobile phase controls and live stroke count');
  await mobile.close();
  record('portrait touch navigation reveals the lesson, focuses its title and restores the active step');
  await browser.close();
  browser = await launchBrowser();

  const narrated = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  observe(narrated);
  await checkMobileNarration(narrated, url);
  await narrated.close();
  await browser.close();
  browser = await launchBrowser();

  const reduced = await browser.newPage({
    viewport: { width: 1366, height: 900 },
    reducedMotion: 'reduce',
  });
  observe(reduced);
  await reduced.goto(url, { waitUntil: 'networkidle' });
  await button(reduced, 'Begin practice').click();
  assert.equal(await button(reduced, 'Play').isVisible(), true);
  await button(reduced, 'Play').click();
  assert.equal(await button(reduced, 'Pause').isVisible(), true);
  await reduced.close();
  record('reduced-motion starts paused and permits deliberate playback');
  await browser.close();
  browser = await launchBrowser();

  const restricted = await browser.newPage({
    viewport: { width: 1366, height: 900 },
  });
  observe(restricted);
  await restricted.addInitScript(() => {
    for (const method of ['getItem', 'setItem'])
      Storage.prototype[method] = () => {
        throw new DOMException(
          'Simulated storage restriction',
          'SecurityError',
        );
      };
  });
  await restricted.goto(url, { waitUntil: 'networkidle' });
  await button(restricted, 'Begin practice').click();
  await button(restricted, 'Next drill').click();
  await title(restricted, 'Lazy Flutter');
  await button(restricted, 'Mark mastered').click();
  assert.match(await restricted.getByRole('alert').innerText(), /couldn’t save one drill/);
  await button(restricted, 'Try saving again').click();
  assert.equal(await restricted.getByRole('alert').isVisible(), true);
  assert.equal(
    await restricted
      .locator('[role="progressbar"]')
      .getAttribute('aria-valuenow'),
    '1',
  );
  await restricted.close();
  record(
    'simulated storage denial preserves onboarding, navigation, and in-memory progress',
  );
  assert.deepEqual(errors, [], 'browser application or console errors');
  assert.deepEqual(failures, [], 'failed asset responses');
  await writeFile(
    join(output, 'verdict.json'),
    JSON.stringify(
      {
        passed: true,
        node: process.version,
        platform: process.platform,
        browser: await browser.version(),
        base: server.config.base,
        checks,
        errors,
        failures,
      },
      null,
      2,
    ),
  );
  console.log(`Browser acceptance passed. Evidence: ${output}`);
} catch (error) {
  if (activePage && !activePage.isClosed()) {
    await shot(activePage, 'failure').catch(() => {});
  }
  await writeFile(
    join(output, 'verdict.json'),
    JSON.stringify(
      { passed: false, checks, errors, failures, error: String(error) },
      null,
      2,
    ),
  );
  throw error;
} finally {
  await browser?.close();
  await new Promise((resolveClose, reject) =>
    server.httpServer.close((error) =>
      error ? reject(error) : resolveClose(),
    ),
  );
}
