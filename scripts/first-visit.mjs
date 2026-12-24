// A judge opens the live page for the first time, on a line of 10 Mbit/s, and presses the start button as soon as it works.
// The show must have its real pictures at once, because it keeps one cast from the first dance to the last.
// Then one picture never arrives. After 20 seconds the show opens with the drawn cast, so nobody waits forever.
// node scripts/first-visit.mjs [extracted ZIP, or nothing for dist]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { freemem } from 'node:os';
import { resolve } from 'node:path';
import { chromium } from 'playwright/test';

if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const packaged = resolve(process.argv[2] ?? 'dist', 'serve.mjs');
const port = 4196;
const server = spawn(process.execPath, [existsSync(packaged) ? packaged : resolve('scripts/serve.mjs'), String(port)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Check port ' + port); })]);
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'], channel: process.env.MASK_PARADE_CHROME ?? 'chrome' });

  async function visit(prepare) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 10 * 125_000, uploadThroughput: 1_000_000 });
    const asked = [];
    page.on('request', request => asked.push(new URL(request.url()).pathname));
    await prepare?.(page);
    // The title is looked at in every picture until the button works: a dancer there would be a stand-in.
    await page.addInitScript(() => {
      window.title = { standIns: 0, looks: 0, dancers: 0 };
      function solidPixels(art) {
        const { data } = art.getContext('2d').getImageData(0, 0, art.width, art.height);
        let solid = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] > 200) solid++;
        return solid;
      }
      requestAnimationFrame(function look() {
        const start = document.getElementById('start');
        const art = document.getElementById('art');
        if (start && !start.disabled) {
          window.title.ready ??= Math.round(performance.now());
          window.title.dancers = solidPixels(art);
          if (window.title.dancers) return;
        } else if (art?.width && art.dataset.art === 'drawn') {
          window.title.looks++;
          window.title.standIns = Math.max(window.title.standIns, solidPixels(art));
        }
        requestAnimationFrame(look);
      });
    });
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'commit' });
    await page.locator('#load-state').filter({ hasText: 'Preparing the theatre' }).waitFor({ timeout: 30_000 });
    await page.locator('#start:enabled').waitFor({ timeout: 60_000 });
    await page.waitForFunction(() => window.title.dancers > 0, null, { timeout: 2000 }).catch(() => { throw new Error('the title has a start button but no dancers'); });
    await page.locator('#start').click();
    const cast = await page.locator('#art').getAttribute('data-art');
    assert.equal(await page.locator('#game').getAttribute('data-screen'), 'show');
    const title = await page.evaluate(() => window.title);
    await context.close();
    return { cast, title, asked };
  }

  const first = await visit();
  assert.equal(first.cast, 'local', 'the first show of a new visitor must have the real cast');
  assert.ok(first.title.looks > 0 && first.title.standIns === 0, `the title showed a stand-in cast (${first.title.standIns} solid pixels) before the pictures were there`);
  assert.deepEqual(first.asked.filter(name => /MP-0(1|3|4)\.png$/u.test(name)), [], 'pictures that this layout never draws were loaded');
  assert.ok(first.title.ready < 15_000, `the start button opened after ${first.title.ready} ms`);
  console.log(`On a line of 10 Mbit/s the start button opens after ${(first.title.ready / 1000).toFixed(1)} seconds, and the show has the real cast.`);

  const stuck = await visit(page => page.route('**/MP-02-gold.png', () => undefined));
  assert.equal(stuck.cast, 'drawn', 'a picture that never arrives must not block the show');
  assert.ok(stuck.title.ready >= 19_000 && stuck.title.ready < 40_000, `the start button opened after ${stuck.title.ready} ms`);
  console.log(`With a picture that never arrives, the show opens after ${(stuck.title.ready / 1000).toFixed(1)} seconds with the drawn cast.`);
} finally {
  await browser?.close();
  server.kill();
}
