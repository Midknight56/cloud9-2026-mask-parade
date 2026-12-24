// Makes the evidence pictures for docs/evidence/<version>/ from the built stage (dist), in headless Chrome, muted,
// with every request outside the local server blocked. The random draws are fixed, so a run gives the same pictures.
// Run `npm run build` first, then: node scripts/capture-evidence.mjs
// Set MASK_CAPTURE_DIR to write somewhere else.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir, readFile } from 'node:fs/promises';
import { freemem } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from 'playwright/test';
import { stopClock } from './fake-clock.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const serverRoot = resolve(root, 'dist');
const { version } = JSON.parse(await readFile(join(serverRoot, 'release.json'), 'utf8'));
const output = process.env.MASK_CAPTURE_DIR ?? join(root, 'docs', 'evidence', version);
if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const probe = createServer();
await new Promise((resolveListen, reject) => {
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', resolveListen);
});
const port = probe.address().port;
await new Promise((resolveClose, reject) => probe.close(error => error ? reject(error) : resolveClose()));
const url = `http://127.0.0.1:${port}/`;
let server, browser;
const errors = [];
// The QR code in the pictures opens the live page, so a reader can scan it.
const booth = { ...JSON.parse(await readFile(join(serverRoot, 'booth.json'), 'utf8')), site: 'https://mask-parade.pages.dev' };
// Milliseconds of show time since the visitor pressed Start. The page clock only moves when this script moves it.
let shown = 0;

async function startServer() {
  server = spawn(process.execPath, [join(serverRoot, 'serve.mjs'), String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) throw new Error('The packaged server exited before it could respond.');
    try { if ((await fetch(url)).ok) return; } catch { /* Wait for the loopback server. */ }
    await setTimeout(100);
  }
  throw new Error('The packaged server did not start within five seconds.');
}

// The dance draws and the visitor tokens are fixed, so every run shows the same dancers and the same masks. A tab
// that is opened as the operator gets its own token range: a tab with the same token would own the play seat too.
const fixedDraws = () => {
  const systemDraw = crypto.getRandomValues.bind(crypto);
  let tokenSequence = location.search.includes('operator') ? 1000 : 0;
  crypto.getRandomValues = buffer => {
    if (buffer instanceof Uint32Array && buffer.length === 1) { buffer[0] = 0; return buffer; }
    if (buffer instanceof Uint8Array && buffer.length === 16) {
      const sequence = tokenSequence++;
      buffer.fill(0);
      buffer[0] = sequence % 8;
      buffer[2] = sequence >> 8;
      buffer[3] = sequence & 255;
      return buffer;
    }
    return systemDraw(buffer);
  };
};

async function newContext(options) {
  const context = await browser.newContext(options);
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
    ? route.continue() : route.abort());
  await context.route('**/booth.json', route => route.fulfill({ json: booth }));
  await context.addInitScript(fixedDraws);
  return context;
}

function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
}

async function installClock(page) {
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#settings').click();
  const sound = page.locator('#sound-setting');
  if (await sound.isChecked()) await sound.uncheck();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await stopClock(page);
}

async function advance(page, milliseconds) {
  while (milliseconds > 0) {
    const step = Math.min(milliseconds, 190);
    await page.clock.fastForward(step);
    milliseconds -= step;
    shown += step;
  }
}

const to = async (page, target) => { if (target > shown) await advance(page, target - shown); };

async function waitFor(page, selector, text, limit = 1000) {
  let waited = 0;
  while (waited <= limit && (await page.locator(selector).textContent()).trim() !== text) {
    await page.clock.fastForward(100);
    waited += 100;
    shown += 100;
  }
  assert.equal((await page.locator(selector).textContent()).trim(), text, `The show did not reach ${text}.`);
}
const waitForPhase = (page, phase) => waitFor(page, '#phase-title', phase);
const waitForLength = (page, length) => waitFor(page, '#length-state', length);

async function nextAnswers(page) {
  return page.evaluate(async () => {
    const { makePerformance } = await import('/dance/paths.js');
    const previous = localStorage.getItem('mask-parade-motifs')?.split('/')[1] ?? '';
    return makePerformance(previous, () => 0).dances.map(dance => dance.answer);
  });
}

async function beginRun(page) {
  const answers = await nextAnswers(page);
  await page.locator('#start').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  shown = 0;
  return answers;
}

async function capture(page, name) {
  await page.screenshot({ path: join(output, `${name}.png`), fullPage: false, animations: 'disabled' });
}

async function dialog(page, button, text, name, close) {
  await page.locator(button).click();
  await expect(page.getByRole('dialog')).toContainText(text);
  await capture(page, name);
  await page.getByRole('button', { name: close, exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

try {
  await mkdir(output, { recursive: true });
  await startServer();
  browser = await chromium.launch({ channel: process.env.MASK_PARADE_CHROME ?? 'chrome', headless: true, args: ['--mute-audio'] });

  // One visitor plays all six dances. Dance 5 is answered halfway, so its reveal shows a found and a missed bearer.
  const context = await newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  watch(page);
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await capture(page, '01-title');
  await dialog(page, '#help', 'visual tracking', '02-how-to-play', 'Return');
  await dialog(page, '#settings', 'Reduced decoration', '03-settings', 'Done');
  await dialog(page, '#credits', 'Stage pictures and dancers', '04-credits', 'Return');

  await installClock(page);
  const answers = await beginRun(page);
  await advance(page, 700);
  await capture(page, '05-places-please');
  for (let act = 0; act < 6; act++) {
    const answerAt = 7001 + 9000 * act;
    if (act === 0) {
      await to(page, 2000);
      await waitForLength(page, 'cue');
      await advance(page, 300);
      await capture(page, '06-one-lantern');
      await to(page, 3500);
      await waitForLength(page, 'track');
      await advance(page, 500);
      await capture(page, '07-follow-the-dance');
    }
    await to(page, answerAt);
    await waitForPhase(page, 'Pick their masks');
    if (act === 0) await capture(page, '08-answer');
    // A visitor takes a moment to choose, so the answer time on the playbill is not 0.0 seconds.
    await advance(page, 900);
    const picks = act === 4 ? answers[act].slice(0, 1) : answers[act];
    for (const number of picks) await page.keyboard.press(String(number));
    if (act === 0) await capture(page, '09-answer-chosen');
    if (act === 4) {
      assert.equal(answers[act].length, 2);
      await expect(page.locator('#selection-count')).toHaveText('Choose 2 · 1 chosen');
    } else {
      await page.keyboard.press('Enter');
      await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
    }
    await to(page, answerAt + 3000);
    if (act === 0 || act === 4) {
      await waitForLength(page, 'reveal');
      await advance(page, 600);
      await capture(page, act === 0 ? '08-the-lantern-path' : '16-six-dancer-reveal');
    }
    await to(page, answerAt + 4000);
  }
  await expect(page.locator('#results-panel')).toBeVisible();
  await expect(page.locator('#result-title')).toBeVisible();
  await expect(page.locator('#playbill-qr-wrap')).toBeVisible();
  await expect(page.locator('#initials')).toBeVisible();
  await capture(page, '10-results');
  const link = await page.locator('#playbill-qr').getAttribute('data-link');
  assert.ok(link?.includes('playbill.html#'), 'The results screen has a playbill link.');
  await page.locator('#initials-input').fill('AB');
  await page.locator('#initials-save').click();
  await expect(page.locator('#result-note')).toHaveText('AB');
  await capture(page, '11-results-saved');

  // The second screen shows the board.
  const board = await context.newPage();
  watch(board);
  // This page loads its own mask picture, so the picture waits until the line is quiet.
  await board.goto(url + '?marquee', { waitUntil: 'networkidle' });
  await expect(board.locator('body')).toContainText('AB');
  await capture(board, '12-second-screen-board');
  await board.close();
  await context.close();

  // A phone, at twice the pixel density: the playbill that the QR code opens, and the title.
  const phone = await newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const small = await phone.newPage();
  watch(small);
  await small.goto(url + 'playbill.html#' + new URL(link).hash.slice(1));
  await expect(small.locator('body')).toContainText('A saved performance');
  await small.evaluate(() => window.scrollTo(0, 0));
  await small.waitForTimeout(400);
  await capture(small, '13-phone-playbill');
  await small.goto(url);
  await expect(small.locator('#start')).toBeEnabled();
  await capture(small, '14-title-phone');
  await phone.close();

  // A second visitor, for two pictures that the first run cannot give. A second tab on the same computer is told the
  // play seat is in use, but only while the first tab keeps renewing its lease, so this is taken before the test clock
  // stops that. Pausing turns a run into practice, so the pause box needs a run of its own.
  const second = await newContext({ viewport: { width: 1920, height: 1080 } });
  const paused = await second.newPage();
  watch(paused);
  await paused.goto(url);
  await expect(paused.locator('#start')).toBeEnabled();
  const operator = await second.newPage();
  watch(operator);
  await operator.goto(url + '?operator=1');
  await expect(operator.locator('#spectator-panel')).toBeVisible();
  await capture(operator, '15-operator');
  await operator.close();
  await paused.bringToFront();
  await installClock(paused);
  await beginRun(paused);
  await to(paused, 3500);
  await waitForLength(paused, 'track');
  await advance(paused, 500);
  await paused.locator('#pause').click();
  await expect(paused.getByRole('dialog')).toContainText('Show paused');
  await capture(paused, '07b-pause');
  await second.close();

  assert.deepEqual(errors, [], errors.join('; '));
  console.log(`Captured the evidence pictures at 1920x1080 (phone pictures at 780x1688) in ${output}`);
} finally {
  await browser?.close();
  if (server?.exitCode === null) { const exited = once(server, 'exit'); server.kill(); await exited; }
}
