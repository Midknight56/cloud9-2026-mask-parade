import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdir } from 'node:fs/promises';
import { freemem } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from 'playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = process.env.MASK_CAPTURE_DIR ?? join(root, 'docs', 'evidence', 'match-b');
const serverRoot = resolve(root, 'dist');
if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const probe = createServer();
await new Promise((resolveListen, reject) => {
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', resolveListen);
});
const port = probe.address().port;
await new Promise((resolveClose, reject) => probe.close(error => error ? reject(error) : resolveClose()));
const url = `http://127.0.0.1:${port}/`;
let server, browser, context;
const errors = [];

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

async function installClock(page) {
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#settings').click();
  const sound = page.locator('#sound-setting');
  if (await sound.isChecked()) await sound.uncheck();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.clock.install();
  await page.waitForTimeout(120);
  await page.clock.pauseAt(new Date(Date.now() + 250));
}

async function advance(page, milliseconds) {
  while (milliseconds > 0) {
    const step = Math.min(milliseconds, 190);
    await page.clock.fastForward(step);
    milliseconds -= step;
  }
}

async function waitForPhase(page, phase, limit = 1000) {
  let waited = 0;
  while (waited <= limit && (await page.locator('#phase-title').textContent()).trim() !== phase) {
    await page.clock.fastForward(100);
    waited += 100;
  }
  assert.equal((await page.locator('#phase-title').textContent()).trim(), phase, `The show did not reach ${phase}.`);
}

async function waitForLength(page, length, limit = 1000) {
  let waited = 0;
  while (waited <= limit && (await page.locator('#length-state').textContent()).trim() !== length) {
    await page.clock.fastForward(100);
    waited += 100;
  }
  assert.equal((await page.locator('#length-state').textContent()).trim(), length, `The show did not reach ${length}.`);
}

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
  return answers;
}

async function capture(page, name) {
  await page.screenshot({ path: join(output, `${name}.png`), fullPage: false, animations: 'disabled' });
}

try {
  await mkdir(output, { recursive: true });
  await startServer();
  browser = await chromium.launch({ channel: process.env.MASK_PARADE_CHROME ?? 'chrome', headless: true, args: ['--mute-audio'] });
  context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await context.route('**/*', route => new URL(route.request().url()).origin === new URL(url).origin
    ? route.continue() : route.abort());
  await context.addInitScript(() => {
    const systemDraw = crypto.getRandomValues.bind(crypto);
    let tokenSequence = 0;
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
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await capture(page, 'title');

  await installClock(page);
  const answers = await beginRun(page);
  let elapsed = 0;
  for (let act = 0; act < 2; act++) {
    const answerAt = 7001 + 9000 * act;
    await advance(page, answerAt - elapsed);
    elapsed = answerAt;
    await waitForPhase(page, 'Pick their masks');
    for (const number of answers[act]) await page.keyboard.press(String(number));
    await page.keyboard.press('Enter');
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
    await advance(page, 4000);
    elapsed += 4000;
  }

  await waitForLength(page, 'cue');
  await expect(page.locator('#act-name')).toHaveText('Dance 03 / 06 · The Paper Garden');
  await advance(page, 300);
  await capture(page, 'cue');

  await advance(page, 1200);
  await waitForLength(page, 'track');
  await advance(page, 500);
  await capture(page, 'tracking');

  await advance(page, 3000);
  await waitForPhase(page, 'Pick their masks');
  assert.equal(answers[2].length, 2);
  await page.keyboard.press(String(answers[2][0]));
  await expect(page.locator('#selection-count')).toHaveText('Choose 2 · 1 chosen');
  await capture(page, 'answer');
  const wrong = [1, 2, 3, 4, 5].find(number => !answers[2].includes(number));
  assert.ok(wrong);
  await page.keyboard.press(String(wrong));
  await page.keyboard.press('Enter');
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await advance(page, 3000);
  await waitForLength(page, 'reveal');
  await capture(page, 'reveal');
  await advance(page, 1000);
  elapsed = 29001;

  for (let act = 3; act < 6; act++) {
    const answerAt = 7001 + 9000 * act;
    await advance(page, answerAt - elapsed);
    elapsed = answerAt;
    await waitForPhase(page, 'Pick their masks');
    for (const number of answers[act]) await page.keyboard.press(String(number));
    await page.keyboard.press('Enter');
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
    await advance(page, 4000);
    elapsed += 4000;
  }
  await expect(page.locator('#results-panel')).toBeVisible();
  await expect(page.locator('#result-title')).toBeVisible();
  await expect(page.locator('#playbill-qr-wrap')).toBeVisible();
  await expect(page.locator('#initials')).toBeVisible();
  await capture(page, 'results');
  await page.locator('#initials-input').fill('MP');
  await page.locator('#initials-save').click();
  await expect(page.locator('#result-note')).toHaveText('MP');
  assert.deepEqual(errors, [], errors.join('; '));
  console.log(`Captured title, cue, tracking, answer, reveal, and results at 1920×1080 in ${output}`);
} finally {
  await context?.close();
  await browser?.close();
  if (server?.exitCode === null) { const exited = once(server, 'exit'); server.kill(); await exited; }
}