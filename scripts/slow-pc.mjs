// A judge or a guest can have a slow or busy PC. A fresh browser with a processor six times slower plays one whole
// ranked show, and one picture of it takes 0.6 seconds on purpose. The show must reach the daily board.
// Then one picture takes 1.5 seconds. That is a real break, so the show pauses.
// node scripts/slow-pc.mjs [extracted ZIP, or nothing for dist] [how many times slower]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { freemem } from 'node:os';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright/test';

if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const packaged = resolve(process.argv[2] ?? 'dist', 'serve.mjs');
const rate = Number(process.argv[3] ?? 6);
const port = 4197;
const server = spawn(process.execPath, [existsSync(packaged) ? packaged : resolve('scripts/serve.mjs'), String(port)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Check port ' + port); })]);
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'], channel: process.env.MASK_PARADE_CHROME ?? 'chrome' });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.addInitScript(() => {
    window.slowPictures = [];
    let last = performance.now();
    requestAnimationFrame(function look() {
      const now = performance.now();
      if (now - last > 100) window.slowPictures.push([Math.round(now - last), document.getElementById('game')?.dataset.screen]);
      last = now;
      requestAnimationFrame(look);
    });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate });

  const state = () => page.evaluate(() => ({ screen: document.getElementById('game').dataset.screen,
    phase: document.getElementById('game').dataset.phase, act: document.getElementById('phase-title').textContent,
    dialog: document.querySelector('dialog[open]')?.innerText.replace(/\s+/g, ' ') ?? '' }));
  async function until(what, ready, seconds) {
    const end = Date.now() + seconds * 1000;
    for (;;) {
      const now = await state();
      if (ready(now)) return now;
      if (now.dialog || Date.now() > end) throw new Error(`Waited for ${what}. The game says: ${now.screen}, ${now.phase}. ${now.dialog}`);
      await delay(50);
    }
  }
  // The page stays busy for this long, so the next picture is late.
  const hold = milliseconds => page.evaluate(length => {
    const end = performance.now() + length;
    while (performance.now() < end);
  }, milliseconds);
  async function open() {
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator('#start:enabled').waitFor({ timeout: 60000 });
    await delay(1500);
    await page.evaluate(() => { window.slowPictures.length = 0; });
    await page.locator('#start').click();
  }

  await open();
  for (let act = 0; act < 6; act++) {
    await until('dance ' + (act + 1), now => now.phase === 'track', 15);
    if (act === 2) await hold(600);
    await until('the answer of dance ' + (act + 1), now => now.phase === 'answer', 15);
    for (const mask of ['1', '2', '3']) await page.keyboard.press(mask);
    await page.keyboard.press('Enter');
    await until('the end of dance ' + (act + 1), now => now.phase !== 'answer', 15);
  }
  await until('the playbill', now => now.screen === 'results', 15);
  await page.waitForFunction(() => /^#\d/.test(document.getElementById('result-rank').textContent), null, { timeout: 15000 });
  const words = await page.evaluate(() => ['result-rank', 'result-points', 'result-note'].map(id => document.getElementById(id).textContent.trim()).join(' · '));
  const pictures = (await page.evaluate(() => window.slowPictures.filter(([, screen]) => screen === 'show').map(([time]) => time))).sort((a, b) => b - a);
  assert.ok(pictures[0] >= 600, 'the busy moment did not hold a picture');
  console.log(`With a processor ${rate} times slower, the ranked show reached the board: ${words}`);
  console.log(`Pictures of the show over 100 ms: ${pictures.join(', ')} ms. One of them was held for 600 ms on purpose.`);

  await open();
  await until('the first dance', now => now.phase === 'cue', 15);
  await hold(1500);
  await delay(500);
  assert.match((await state()).dialog, /clock stopped.*unranked/i, 'a break of 1.5 seconds must pause the show');
  assert.deepEqual(errors, []);
  console.log('A break of 1.5 seconds pauses the show.');
} finally {
  await browser?.close();
  server.kill();
}
