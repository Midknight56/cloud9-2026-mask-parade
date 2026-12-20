import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { cpus, totalmem } from 'node:os';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';

const turns = Number(process.argv[2] ?? 100);
const accelerated = process.argv.includes('--accelerated');
const record = process.argv.includes('--record');
const takes = 'private/submission/takes';
if (!Number.isSafeInteger(turns) || turns <= 0 || turns > 100) throw new Error('Provide a turn count from 1 to 100.');
const port = 4191;
const url = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
const manifest = await readFile('dist/release.json');
const { version } = JSON.parse(manifest);
const withSound = process.argv.includes('--sound');
const evidence = `private/browser/${version}`;
const reportPath = `${evidence}/sustain-${turns}-${accelerated ? 'accelerated' : 'real'}${withSound ? '-sound' : ''}.json`;
let browser;
const report = {
  version, manifestSha256: createHash('sha256').update(manifest).digest('hex'), browser: '', node: process.version, hardware: cpus()[0]?.model, memoryBytes: totalmem(),
  dimensions: '1280×720',
  clock: accelerated ? 'Virtual clock; functional endurance only' : 'Real time; active requestAnimationFrame sampling',
  offline: true,
  recordingActive: record,
  withSound,
  take: null,
  blockedOutboundRequests: 0,
  errors: [],
  completed: [],
  checkpoints: [],
};
await mkdir(evidence, { recursive: true });

function percentile(samples, fraction) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * fraction) - 1];
}

async function advance(page, ms) {
  if (!accelerated) return setTimeout(ms);
  while (ms > 0) {
    const chunk = Math.min(ms, 190);
    await page.clock.fastForward(chunk);
    ms -= chunk;
  }
}

async function packagedServer() {
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error('Loopback server exited early');
    try { if ((await fetch(url)).ok) return; } catch { /* still starting */ }
    await setTimeout(100);
  }
  throw new Error('Loopback server did not start');
}

async function tallyStored(page) {
  return await page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('mask-parade-booth', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const ask = db.transaction('results', 'readonly').objectStore('results').getAll();
      ask.onerror = () => { reject(ask.error); db.close(); };
      ask.onsuccess = () => {
        const rows = ask.result;
        resolve({ total: rows.length, distinct: new Set(rows.map(row => row.key)).size });
        db.close();
      };
    };
  }));
}

try {
  await packagedServer();
  browser = await chromium.launch({ channel: process.env.MASK_PARADE_CHROME ?? 'chrome', headless: true, args: ['--mute-audio'] });
  report.browser = browser.version();
  if (record) await mkdir(takes, { recursive: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ...(accelerated ? { timezoneId: 'America/Bogota' } : {}),
    recordVideo: record ? { dir: takes + '/raw', size: { width: 1280, height: 720 } } : undefined,
  });
  // A disconnected adapter still allows loopback. Serve a malformed local
  // refresh once the browser also blocks its local server.
  await context.addInitScript(() => Object.defineProperty(navigator, 'onLine', {value:false}));
  let cold = true;
  report.refreshes = 0;
  await context.route('**/*', route => {
    if (route.request().url() === url + 'booth.json') {
      if (cold) return route.fulfill({json:{name:'Balcony',best:812}});
      report.refreshes++;
      return route.fulfill({contentType:'application/json',body:'{'});
    }
    if (route.request().url().startsWith(url)) return route.continue();
    report.blockedOutboundRequests++;
    return route.abort();
  });
  const stageClock = performance.now();
  const stage = await context.newPage();
  const boardClock = performance.now();
  const board = await context.newPage();
  const devtools = await context.newCDPSession(stage);
  if (record) report.take = { starts: [], boardOffsetMs: boardClock - stageClock };
  await board.addInitScript(() => {
    window.boardMeasures = {};
    window.addEventListener('DOMContentLoaded', () => {
      const total = document.getElementById('marquee-total');
      new MutationObserver(() => {
        const count = total.textContent.match(/^(\d+) sealed /)?.[1];
        if (count && !window.boardMeasures[count]) {
          window.boardMeasures[count] = performance.timeOrigin + performance.now();
        }
      }).observe(total, { childList: true });
    });
  });
  for (const window of [stage, board]) {
    window.on('pageerror', error => report.errors.push(error.message));
    window.on('console', message => {
      if (message.type() === 'error') report.errors.push(message.location().url + ': ' + message.text());
    });
  }
  await stage.addInitScript(() => {
    window.boothMeasure = { turnMs: 0, resetMs: 0, previous: 0, started: 0, results: 0, keyAt: 0, frameMs: [], feedbackMs: [] };
    window.addEventListener('keydown', event => {
      if (event.code === 'Digit1') window.boothMeasure.keyAt = performance.now();
    }, true);
    window.addEventListener('DOMContentLoaded', () => {
      const game = document.getElementById('game');
      const picks = document.getElementById('selection-count');
      const sample = window.boothMeasure;
      new MutationObserver(() => {
        if (game.dataset.screen === 'show') {
          sample.started = performance.now();
          sample.ended = 0;
          sample.resetMs = 0;
          sample.frameMs = [];
          sample.feedbackMs = [];
          sample.previous = 0;
        }
        if (game.dataset.screen === 'results') {
          sample.results = performance.now();
          sample.resultEpochMs = performance.timeOrigin + sample.results;
          sample.turnMs = sample.results - sample.started;
        }
        if (game.dataset.screen === 'title' && sample.results > 0) {
          sample.resetMs = performance.now() - sample.results;
        }
      }).observe(game, { attributes: true, attributeFilter: ['data-screen'] });
      new MutationObserver(() => {
        if (sample.keyAt && !document.getElementById('selection-row').hidden) {
          sample.feedbackMs.push(performance.now() - sample.keyAt);
          sample.keyAt = 0;
        }
      }).observe(picks, { childList: true });
      const frame = now => {
        if (game.dataset.screen === 'show' && sample.previous) sample.frameMs.push(now - sample.previous);
        sample.previous = game.dataset.screen === 'show' ? now : 0;
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  });
  await stage.goto(url);
  report.art = await stage.locator('html').getAttribute('data-plates') === 'local' ? 'local' : 'drawn';
  await expect(stage.locator('#art')).toHaveAttribute('data-art', report.art);
  await board.goto(url + '?marquee');
  await expect(board.locator('#marquee-total')).toHaveText('0 sealed performances');
  await stage.bringToFront();
  await expect(stage.locator('#start')).toBeEnabled();
  await stage.locator('#settings').click();
  await stage.locator('#sound-setting').setChecked(withSound);
  if (withSound) await stage.locator('#music-setting').check();
  await stage.getByRole('button', { name: 'Done', exact: true }).click();
  if (accelerated) {
    // One daily board is the contract here. A start late at night would
    // cross midnight in the 107 simulated minutes. Rollover has its own suite.
    const noon = new Date('2026-12-13T12:00:00-05:00');
    await stage.clock.install({ time: noon });
    await stage.clock.pauseAt(new Date(+noon + 500));
    report.virtualStart = noon.toISOString();
  }
  for (const [page, selector] of [[stage,'#booth-name'], [board,'#marquee-booth']])
    await expect(page.locator(selector)).toHaveText('Balcony');
  report.missingFonts = await Promise.all([stage, board].map(page => page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter(face => face.status !== 'loaded').map(face => face.family + ' ' + face.weight);
  })));
  assert.deepEqual(report.missingFonts, [[], []], 'Stage and marquee need local fonts before disconnect');
  cold = false;
  await context.setOffline(true);
  if (!accelerated) {
    // The offline test measures turns on an open booth. Count time to settle
    // separately, with a deadline. A stall after Start still fails the run.
    await stage.bringToFront();
    report.readyMs = await stage.evaluate(async () => {
      const start = performance.now();
      await document.fonts.ready;
      let ready = 0, last = start;
      while (ready < 30) {
        const frame = await new Promise(resolve => requestAnimationFrame(resolve));
        if (frame - start > 15000) throw new Error('Stage never settled before Start');
        ready = document.hasFocus() && !document.hidden && !document.querySelector('dialog[open]') &&
          frame - last <= 50 ? ready + 1 : 0;
        last = frame;
      }
      return last - start;
    });
    stage.on('console', message => {
      if (message.text().startsWith('Booth interruption')) console.log(message.text());
    });
    await stage.evaluate(() => {
      const dialog = document.querySelector('dialog');
      new MutationObserver(() => {
        if (dialog.open) console.log('Booth interruption', dialog.innerText.slice(0, 145),
          'largest frame interval', Math.max(0, ...window.boothMeasure.frameMs));
      }).observe(dialog, { attributes: true, attributeFilter: ['open'] });
    });
  }
  for (let turn = 1; turn <= turns; turn++) {
    let elapsed = 0;
    await stage.locator('#start').click({ force: accelerated });
    await expect(stage.locator('#art')).toHaveAttribute('data-art', report.art);
    report.take?.starts.push(performance.now() - stageClock);
    for (let act = 0; act < 6; act++) {
      if (accelerated) {
        const target = 7150 + act * 9000;
        await advance(stage, target - elapsed);
        elapsed = target;
      }
      await expect(stage.locator('#phase-title')).toHaveText('Pick their masks', { timeout: 11500 });
      await expect(stage.locator('#act-marker')).toHaveText(`0${act + 1} / 06`);
      await stage.keyboard.press('1');
      await expect(stage.locator('#selection-count')).toHaveText(act < 2 ? 'Choose 1 · 1 chosen' : 'Choose 2 · 1 chosen');
      if (!accelerated && act < 5) await expect(stage.locator('#phase-title')).not.toHaveText('Pick their masks', { timeout: 3800 });
    }
    if (accelerated) await advance(stage, 56100 - elapsed);
    await expect(stage.locator('#results-panel')).toBeVisible({ timeout: 5500 });
    const observed = performance.now();
    await expect(board.locator('#marquee-total')).toHaveText(`${turn} sealed ${turn === 1 ? 'performance' : 'performances'}`, { timeout: 2000 });
    const boardDelayEstimate = performance.now() - observed;
    const marqueeEpochMs = await board.evaluate(turn => window.boardMeasures[turn], turn);
    assert.ok(Number.isFinite(marqueeEpochMs), 'Missing marquee mutation timestamp');
    if (accelerated) await advance(stage, 8001);
    // Measure the transition in the page. A retry late in a long locator wait can
    // be half a second apart, the entire margin above the eight-second hold.
    if (!accelerated) {
      try {
        await stage.waitForFunction(() => window.boothMeasure.resetMs > 0, undefined,
          { polling: 25, timeout: 10000 });
      } catch (cause) {
        console.log('Reset observation', await stage.evaluate(() => ({
          screen: document.getElementById('game').dataset.screen,
          visibility: document.visibilityState, focused: document.hasFocus(),
          seconds: document.getElementById('reset-seconds').textContent,
          elapsed: performance.now() - window.boothMeasure.results,
          reset: window.boothMeasure.resetMs
        })));
        throw cause;
      }
    }
    await expect(stage.locator('#title-panel')).toBeVisible({ timeout: 8500 });
    await expect(stage.locator('#marks')).toBeHidden();
    await expect(stage.locator('#results-panel')).toBeHidden();
    const sample = await stage.evaluate(() => window.boothMeasure);
    if (!accelerated) assert.ok(sample.resetMs >= 7500 && sample.resetMs <= 8500,
      'Title transition outside the eight-second hold tolerance: ' + sample.resetMs);
    assert.equal(sample.feedbackMs.length, 6, 'Missing input feedback event');
    const marqueeUpdateMs = accelerated ? null : marqueeEpochMs - sample.resultEpochMs;
    report.completed.push({ run: turn, elapsedMs: sample.turnMs, resetMs: sample.resetMs, boardDelayEstimate, marqueeUpdateMs,
      feedbackP95Ms: percentile(sample.feedbackMs, .95), framesP95Ms: accelerated ? null : percentile(sample.frameMs, .95),
      maxFrameMs: accelerated ? null : Math.max(...sample.frameMs),
      feedback: sample.feedbackMs.length, frames: sample.frameMs.length });
    if (turn === 1 || turn % 10 === 0 || turn === turns) {
      const storage = await tallyStored(stage);
      assert.deepEqual(storage, { total: turn, distinct: turn });
      const snapshot = await stage.evaluate(() => ({ documentElements: document.querySelectorAll('*').length }));
      const heap = await devtools.send('Runtime.getHeapUsage');
      assert.ok(heap.usedSize > 0 && heap.totalSize >= heap.usedSize);
      report.checkpoints.push({ turn, ...storage, ...snapshot, jsHeapUsedBytes: heap.usedSize, jsHeapTotalBytes: heap.totalSize });
      console.log(`Mask Parade: ${turn}/${turns} sealed turns. ${accelerated ? 'Virtual clock.' : 'Real time.'}`);
    }
    await expect(stage.locator('#booth-name')).toHaveText('Balcony');
    assert.ok(report.refreshes >= turn);
    assert.deepEqual(report.errors, []);
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  }
  assert.equal(report.blockedOutboundRequests, 0);
  const stageVideo = stage.video();
  const boardVideo = board.video();
  await context.setOffline(false);
  assert.ok(await fetch(url + 'release.json').then(response => response.ok));
  await context.close();
  if (record) {
    await stageVideo.saveAs(takes + '/stage.webm');
    await boardVideo.saveAs(takes + '/marquee.webm');
  }
  console.log(`Evidence: ${reportPath}`);
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const finished = once(server, 'exit');
    server.kill();
    await finished;
  }
}
