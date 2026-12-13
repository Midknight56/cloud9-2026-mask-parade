import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';

const port = 4189;
const url = `http://127.0.0.1:${port}/`;
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
const evidence = 'private/browser';
const reports = [];
let browser;
await mkdir(evidence, { recursive: true });

async function reachServer() {
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error('The packaged server exited before it could respond');
    try {
      if ((await fetch(url)).ok) return;
    } catch { /* server still loading */ }
    await setTimeout(100);
  }
  throw new Error('The packaged server did not open within four seconds.');
}

async function go(page, ms) {
  while (ms > 0) {
    const segment = Math.min(ms, 190);
    await page.clock.fastForward(segment);
    ms -= segment;
  }
}

function monitor(page, issues) {
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('favicon.ico')) issues.push(message.location().url + ': ' + message.text());
  });
}

async function capture(page, file) {
  if (process.argv.includes('--no-screens')) return;
  await page.screenshot({ path: `${evidence}/${file}.png`, animations: 'disabled' });
}

async function getStandings(page) {
  return page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try { return await store.standings(); }
    finally { store.close(); }
  });
}

async function stableChoreography(context) {
  await context.addInitScript(() => {
    const systemDraw = crypto.getRandomValues.bind(crypto);
    crypto.getRandomValues = buffer => {
      if (buffer instanceof Uint32Array && buffer.length === 1) { buffer[0] = 0; return buffer; }
      return systemDraw(buffer);
    };
  });
}

async function padButton(page, index, step) {
  await page.evaluate(index => { window.testPad.buttons[index].pressed = true; }, index);
  await step(37);
  await page.evaluate(index => { window.testPad.buttons[index].pressed = false; }, index);
  await step(37);
}

async function controlledShow(page, input = 'keyboard', expected = [1000, 0], screenshots = false) {
  let elapsed = 0;
  const step = async ms => { await go(page, ms); elapsed += ms; };
  if (screenshots) {
    await step(2400);
    await capture(page, '09-lantern-cue');
    await step(2250);
    await capture(page, '10-masked-dance');
  }
  for (let act = 0; act < 6; act++) {
    const answerStart = 7000 + 9000 * act + 100;
    await step(answerStart - elapsed);
    const size = act < 2 ? 4 : act < 4 ? 5 : 6;
    await expect(page.locator('[data-choose]')).toHaveCount(size);
    const choices = act < 2 ? 1 : 2;
    const ranking = await page.locator('[data-choose]').evaluateAll(nodes => nodes.map(node => [node.textContent.trim(), node.getAttribute('aria-label')]));
    assert.deepEqual(ranking, Array.from({ length: size }, (_, i) => [String(i + 1), `Mask ${i + 1}`]));
    const choose = async number => {
      if (input === 'keyboard') await page.keyboard.press(String(number));
      else if (input === 'controller') {
        await padButton(page, 15, step);
        await padButton(page, 0, step);
      } else {
        const mark = page.getByRole('button', { name: `Mask ${number}`, exact: true });
        if (input === 'touch') await mark.tap({ force: true });
        else await mark.click({ force: true });
      }
    };
    if (screenshots && act === 0) {
      await capture(page, '03-answer-desktop');
      await choose(1);
      await choose(2);
      await expect(page.locator('#feedback')).toContainText('All lanterns assigned');
      await choose(1);
      await expect(page.locator('#selection-count')).toHaveText('0 of 1 chosen');
    }
    if (screenshots && act >= 4) {
      for (let i = 1; i <= size; i++) {
        await choose(i);
        await expect(page.getByRole('button', { name: `Mask ${i}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await choose(i);
      }
    }
    for (let i = 1; i <= choices; i++) await choose(i);
    if (screenshots && act === 5) await capture(page, '04-answer-six-mobile');
    if (act !== 3) {
      if (input === 'keyboard') await page.keyboard.press('Enter');
      else if (input === 'controller') await padButton(page, 2, step);
      else if (input === 'touch') await page.locator('#confirm').tap({ force: true });
      else await page.locator('#confirm').click({ force: true });
      await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
    }
    await step(3010 + answerStart - elapsed);
    await expect(page.locator('[data-choose]')).toHaveCount(0);
    if (screenshots && act === 0) await capture(page, '05-reveal');
    if (screenshots && act === 4) {
      await page.setViewportSize({ width: 390, height: 844 });
      await expect(page.locator('#stage')).toBeVisible();
    }
  }
  await go(page, 56100 - elapsed);
  await expect(page.locator('#results-panel')).toBeVisible();
  const points = Number((await page.locator('#result-points').innerText()).replace(/[^0-9]/g, ''));
  assert.ok(points >= expected[1] && points <= expected[0], `Score ${points} outside expected bounds`);
  if (screenshots) await capture(page, '06-playbill');
  return points;
}
async function inspectPixels(page) {
  return page.evaluate(async () => {
    const { StageArt, stageFrame } = await import('/dance/art.js');
    const { makeDance } = await import('/dance/paths.js');
    const { maskLabels } = await import('/screens.js');
    const canvas = document.createElement('canvas');
    Object.assign(canvas.style, { width: '360px', height: '216px', position: 'fixed', left: '-999px' });
    document.body.append(canvas);
    const context = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    const art = new StageArt(canvas);
    function render(dance, phase) {
      art.draw(stageFrame(dance, phase, .51), 2.7);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    function difference(a, b) {
      let bytes = 0;
      for (let i = 0; i < a.length; i++) bytes += Number(a[i] !== b[i]);
      return bytes;
    }
    const comparisons = [];
    for (let i = 0; i < 6; i++) {
      const options = { motif: 1, shift: 1, offset: 0 };
      const a = makeDance(i, { ...options, cue: 0 });
      const b = makeDance(i, { ...options, cue: 1 });
      comparisons.push({
        cue: difference(render(a, 'cue'), render(b, 'cue')),
        track: difference(render(a, 'track'), render(b, 'track')),
        repeatedTrack: difference(render(a, 'track'), render(a, 'track')),
        answer: difference(render(a, 'answer'), render(b, 'answer')),
        labels: JSON.stringify(maskLabels(a)) === JSON.stringify(maskLabels(b)),
      });
    }
    canvas.remove();
    return comparisons;
  });
}

async function probeStore(page) {
  return await page.evaluate(async () => {
    const { BoothStore, alias, boardKey, ticketKey, localDay, DB_NAME } = await import('/booth/store.js');
    const first = await BoothStore.open();
    const second = await BoothStore.open();
    const day = localDay();
    const checks = [];
    const make = (id, points = 800) => ({
      entry: { key: ticketKey(day, id), day, board: boardKey(day), finish: Date.now(), alias: alias(id),
        points, perfect: 3, hits: points / 100 },
      seed: '000000000000000000000000',
      log: [],
    });
    try {
      if (!await first.claim('first', Date.now() - 10000)) checks.push('expired seat setup');
      if (await first.seal('first', make('deadbeef')) !== 'saved') checks.push('expired owner could not seal safely');
      if (await second.claim('second')) checks.push('second tab stole the active play seat');
      const cut = await Promise.all([first.seal('first', make('cafecafe')), first.seal('first', make('cafecafe', 1000))]);
      if (cut.join(',') !== 'saved,duplicate') checks.push('one of two commits should be a duplicate');
      const board = await first.standings(day);
      if (board.length !== 2 || board.some(entry => entry.rank !== 1 || entry.points !== 800)) checks.push('tied places or duplicate protection');
      const save = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function(...args) {
        if (this.name === 'staff') throw new DOMException('Synthetic quota fault', 'QuotaExceededError');
        return save.apply(this, args);
      };
      try {
        await first.seal('first', make('feed1234'));
        checks.push('quota should reject the transaction');
      } catch (error) {
        if (error.name !== 'QuotaExceededError') checks.push(error.name);
      } finally {
        IDBObjectStore.prototype.add = save;
      }
      if ((await first.standings(day)).length !== 2) checks.push('partial score after quota');
      await first.relinquish('first');
      if (!await second.claim('second')) checks.push('new owner could not acquire the seat');
      if (await first.seal('first', make('beefdead')) !== 'lost-seat') checks.push('expired owner saved after seat transferred');
      const tomorrow = localDay(new Date(Date.now() + 86400000));
      await first.purge(tomorrow, day);
      const historical = await first.standings(day);
      if (historical.length !== 2 || (await first.standings(tomorrow)).length) checks.push('local midnight board partition');
      const auditCount = await new Promise((resolve, reject) => {
        const open = indexedDB.open(DB_NAME, 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const read = db.transaction('staff').objectStore('staff').count();
          read.onsuccess = () => { resolve(read.result); db.close(); };
          read.onerror = () => { reject(read.error); db.close(); };
        };
      });
      if (auditCount !== 0) checks.push('private run logs were not cleared at local day rollover');
    } finally {
      await second.relinquish('second');
      first.close();
      second.close();
    }
    return checks;
  });
}

try {
  await Promise.all([reachServer(), (async () => {
    browser = await chromium.launch({ headless: true, channel: process.env.MASK_PARADE_CHROME ?? 'chrome' });
  })()]);
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const issues = [];
  const outbound = [];
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url)) return route.continue();
    outbound.push(route.request().url());
    return route.abort();
  });
  await stableChoreography(context);
  const page = await context.newPage();
  monitor(page, issues);
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await capture(page, '01-title-1280');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await capture(page, '02-title-1920');
  await page.setViewportSize({ width: 1440, height: 960 });
  await capture(page, '11-title-3x2');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('#help').click();
  await expect(page.getByRole('dialog')).toContainText('visual tracking');
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  await page.locator('#settings').click();
  await page.locator('#sound-setting').uncheck();
  await page.locator('#decor-setting').check();
  await page.locator('#contrast-setting').check();
  await expect(page.locator('html')).toHaveClass(/high-contrast/);
  await capture(page, '07-settings');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('#credits').click();
  await expect(page.getByRole('dialog')).toContainText('original game');
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  const board = await context.newPage();
  monitor(board, issues);
  await board.goto(url + '?marquee');
  await expect(board.locator('#marquee-empty')).toContainText('waiting');
  const other = await context.newPage();
  monitor(other, issues);
  await other.goto(url);
  await expect(other.locator('#spectator-panel')).toBeVisible();
  await other.close();
  await page.bringToFront();
  await page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const seal = BoothStore.prototype.seal;
    BoothStore.prototype.seal = async function (...args) {
      try {
        const result = await seal.apply(this, args);
        window.lastSeal = result;
        return result;
      } catch (error) {
        window.lastSeal = error.name + ': ' + error.message;
        throw error;
      }
    };
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 250));
  await page.locator('#start').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await expect(board.locator('#marquee-cue')).toContainText('Curtain');
  await page.keyboard.down('1');
  await go(page, 7100);
  await expect(page.locator('#selection-count')).toHaveText('0 of 1 chosen');
  await page.keyboard.up('1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toContainText('unranked');
  await page.getByRole('button', { name: 'Resume as practice', exact: true }).click({ force: true });
  await expect(page.locator('#play-mode')).toHaveText('Unranked practice');
  await page.keyboard.press('Escape');
  await go(page, 10033);
  await expect(page.locator('#start')).toBeEnabled();

  await page.locator('#start').click({ force: true });
  const first = await controlledShow(page, 'keyboard', [1000, 0], true);
  await expect(page.locator('#result-note')).not.toContainText('Sealing');
  assert.equal(await page.evaluate(() => window.lastSeal), 'saved');
  await expect(board.locator('#full-leaders li')).toHaveCount(1);
  await capture(board, '08-marquee');
  await go(page, 8010);
  await expect(page.locator('#title-panel')).toBeVisible();
  await expect(page.locator('#marks')).toBeHidden();
  await expect(page.locator('#results-panel')).toBeHidden();
  await page.locator('#start').click({ force: true });
  await page.evaluate(() => { window.lastSeal = null; });
  const second = await controlledShow(page, 'pointer');
  await expect(page.locator('#result-note')).not.toContainText('Sealing');
  assert.equal(await page.evaluate(() => window.lastSeal), 'saved');
  await expect(board.locator('#full-leaders li')).toHaveCount(2);
  await board.reload();
  await expect(board.locator('#full-leaders li')).toHaveCount(2);
  const results = await getStandings(page);
  assert.equal(results.length, 2);
  assert.equal(results[0].board, results[1].board);
  await expect(page.locator('#again')).toBeVisible();
  await page.locator('#again').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await go(page, 56100);
  await expect(page.locator('#result-note')).toContainText('No masks chosen');
  assert.equal((await getStandings(page)).length, 2);
  await go(page, 8000);
  await page.locator('#settings').click({ force: true });
  await page.locator('#clear-board').click({ force: true });
  await expect(page.getByRole('dialog')).toContainText('Clear the daily board?');
  await page.getByRole('button', { name: 'Keep scores', exact: true }).click({ force: true });
  assert.equal((await getStandings(page)).length, 2);
  await page.locator('#clear-board').click({ force: true });
  await page.getByRole('button', { name: 'Clear today’s scores', exact: true }).click({ force: true });
  await expect(board.locator('#full-leaders li')).toHaveCount(0);

  const faults = await context.newPage();
  monitor(faults, issues);
  await faults.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Blocked by operator', 'SecurityError'); } });
    Object.defineProperty(window, 'BroadcastChannel', { value: class { constructor() { throw new Error('Channel unavailable'); } } });
  });
  await faults.goto(url);
  await expect(faults.locator('#load-state')).toContainText('Local scores are unavailable');
  await faults.locator('#practice').click();
  await expect(faults.locator('#play-mode')).toHaveText('Unranked practice');
  await expect(faults.locator('#phase-title')).toHaveText('Places, please');
  const pixelChecks = await inspectPixels(page);
  assert.ok(pixelChecks.every(check => check.cue > 0 && check.track === 0 && check.answer === 0 && check.labels), JSON.stringify(pixelChecks));
  await context.close();

  const testContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await stableChoreography(testContext);
  const testPage = await testContext.newPage();
  monitor(testPage, issues);
  await testPage.goto(url + '?marquee');
  assert.deepEqual(await probeStore(testPage), []);
  await testPage.goto(url);
  await expect(testPage.locator('#start')).toBeEnabled();
  await testPage.clock.install();
  await testPage.clock.pauseAt(new Date(Date.now() + 180));
  await testPage.locator('#start').tap({ force: true });
  const touch = await controlledShow(testPage, 'touch');
  await expect(testPage.locator('#result-note')).not.toContainText('Sealing');
  await expect(testPage.locator('#result-rank')).not.toHaveText('—');
  await go(testPage, 8010);
  await expect(testPage.locator('#title-panel')).toBeVisible();
  await testPage.evaluate(() => {
    window.testPad = { index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] });
    window.testPad.buttons[0].pressed = true;
  });
  await go(testPage, 90);
  await expect(testPage.locator('#title-panel')).toBeVisible();
  await testPage.evaluate(() => { window.testPad.buttons[0].pressed = false; });
  await go(testPage, 55);
  await testPage.evaluate(() => { window.testPad.buttons[0].pressed = true; });
  await go(testPage, 32);
  await testPage.evaluate(() => { window.testPad.buttons[0].pressed = false; });
  await expect(testPage.locator('#phase-title')).toHaveText('Places, please');
  const controller = await controlledShow(testPage, 'controller');
  await expect(testPage.locator('#result-rank')).not.toHaveText('—');
  await go(testPage, 8010);
  await padButton(testPage, 0, ms => go(testPage, ms));
  await expect(testPage.locator('#phase-title')).toHaveText('Places, please');
  await testPage.evaluate(() => { window.testPad.connected = false; });
  await go(testPage, 90);
  await expect(testPage.getByRole('dialog')).toContainText('controller was disconnected');
  await testContext.close();
  assert.deepEqual([first, second, touch, controller], [300, 300, 300, 300]);
  assert.deepEqual(issues, []);
  assert.deepEqual(outbound, []);
  reports.push({ browser: browser.version(), first, second, touch, simulatedGamepad: controller, sealed: 2, maskedPixelComparisons: pixelChecks, viewport: '1280×720, 1920×1080 and 390×844', externalRequests: outbound.length, issues });
  await context.close();
  console.log(JSON.stringify(reports, null, 2));
  await writeFile(`${evidence}/functional.json`, JSON.stringify(reports, null, 2) + '\n');
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const finished = once(server, 'exit');
    server.kill();
    await finished;
  }
}
