// The screens beside the live show, at every window size: each dialog, the staff panel, and the second screen on a busy day.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { freemem } from 'node:os';
import { once } from 'node:events';
import { chromium, expect } from 'playwright/test';
import { auditGaps, screenSizes } from './show-bounds.mjs';

const port = 4199;
const url = `http://127.0.0.1:${port}/`;
if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
// The second screen also stands on laptops and televisions between the sizes of the show.
const boardSizes = [...screenSizes, [1280,620], [1280,640], [1280,660], [1280,680], [1280,740], [1280,768], [1280,800],
  [1360,768], [1536,864], [1600,900], [1680,1050], [1920,1030], [1920,1040], [1920,1070], [1024,600], [1180,820], [1366,1024]];
let browser;
let faultCount = 0;

// Runs in the page. An open dialog stands inside the window, and each of its controls can be reached and pressed.
function auditDialog() {
  const size = `at ${innerWidth} by ${innerHeight}`, faults = [];
  const dialog = document.querySelector('dialog[open]'), frame = dialog.getBoundingClientRect();
  if (frame.left < 0 || frame.right > innerWidth || frame.top < 0 || frame.bottom > innerHeight) faults.push(`the dialog leaves the window ${size}`);
  for (const node of dialog.querySelectorAll('button, input')) {
    if (!node.getClientRects().length) continue;
    node.scrollIntoView({ block: 'nearest' });
    const box = node.getBoundingClientRect();
    if (box.left < frame.left + 8 || box.right > frame.right - 8) faults.push(`${node.id || node.textContent.trim()} touches the side of the dialog ${size}`);
    const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (hit !== node && !node.contains(hit)) faults.push(`${node.id || node.textContent.trim()} is covered ${size}`);
  }
  dialog.scrollTo(0, 0);
  return faults;
}

// Runs in the page. The header stands above the board or inside it: the frame of the board never runs through its words, and
// neither words of the board nor its mask ornament stand under it. From 691 by 600 the whole board is in sight: every place and the last line.
function auditBoard() {
  const size = `at ${innerWidth} by ${innerHeight}`, faults = [];
  const shown = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  // The letters fill about two thirds of the height of their line, so a sixth comes off above and below.
  const words = node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const { left, right, top, bottom, height } = range.getBoundingClientRect();
    return { left, right, top: top + height / 6, bottom: bottom - height / 6 };
  };
  const meet = (a, b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
  const board = document.querySelector('.marquee-board').getBoundingClientRect();
  const header = [
    { name: 'the seal', box: document.querySelector('.marquee .mast .seal').getBoundingClientRect() },
    { name: 'the name in the header', box: words(document.querySelector('.marquee .mast-logo')) },
    { name: 'the full screen button', box: document.querySelector('#marquee-full').getBoundingClientRect() },
  ];
  const text = ['#marquee-mark', '#marquee-booth', '#marquee-title', '#marquee-day', '#marquee-cue', '#marquee-empty', '.marquee-board > .eyebrow']
    .flatMap(name => [...document.querySelectorAll(name)]).filter(node => shown(node) && node.textContent.trim())
    .map(node => ({ name: node.id || node.textContent.trim(), box: node.id === 'marquee-cue' ? node.getBoundingClientRect() : words(node) }));
  const ornament = [...document.querySelectorAll('.marquee-board > .display-mark > *')].filter(shown)
    .map(node => ({ name: `the ${node.tagName === 'CANVAS' ? 'mask' : 'line'} of the ornament`, box: node.getBoundingClientRect() }));
  for (const item of header) {
    const beside = item.box.right < board.left || item.box.left > board.right;
    if (!beside && item.box.top < board.top + 2 && item.box.bottom > board.top - 2) faults.push(`the frame of the board runs through ${item.name} ${size}`);
    for (const other of [...text, ...ornament]) if (meet(item.box, other.box)) faults.push(`${item.name} and ${other.name} overlap ${size}`);
  }
  text.forEach((a, i) => text.slice(i + 1).forEach(b => { if (meet(a.box, b.box)) faults.push(`${a.name} and ${b.name} overlap ${size}`); }));
  const rows = [...document.querySelectorAll('#full-leaders li')].map(node => node.getBoundingClientRect());
  if (innerWidth >= 691 && innerHeight >= 600) {
    const last = document.querySelector('.marquee-board footer').getBoundingClientRect();
    const hidden = rows.filter(box => box.top < 0 || box.bottom > innerHeight).length;
    if (hidden) faults.push(`${hidden} of ${rows.length} places are out of sight ${size}`);
    if (last.bottom > innerHeight) faults.push(`the last line of the board ends ${(last.bottom - innerHeight).toFixed(0)} px below the window ${size}`);
  }
  return faults;
}

async function sweepSizes(page, what, list, audit, ...rest) {
  const faults = [];
  for (const [width, height] of list) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
    faults.push(...await page.evaluate(audit), ...rest.length ? await page.evaluate(auditGaps, rest[0]) : []);
  }
  for (const fault of faults) console.log(`${what}: ${fault}`);
  if (!faults.length) console.log(`${what} is clean at ${list.length} sizes.`);
  faultCount += faults.length;
  await page.setViewportSize({ width: 1280, height: 720 });
}

try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Check screens server'); })]);
  browser = await chromium.launch({ headless: true, channel: process.env.MASK_PARADE_CHROME ?? 'chrome', args: ['--mute-audio'] });
  const errors = [];
  const open = async (path, config) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    if (config) await page.route('**/booth.json', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(config) }));
    await page.goto(url + path);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };

  // An iPhone zooms in on a box with small letters and stays zoomed. The page stops that there, and only there. The letters keep their size when a phone lies on its side.
  for (const [name, userAgent] of [['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'], ['other', undefined]]) {
    const pocket = await browser.newContext({ viewport: { width: 390, height: 664 }, ...(userAgent ? { userAgent } : {}) });
    const hand = await pocket.newPage();
    await hand.goto(url);
    await expect(hand.locator('#start')).toBeEnabled();
    const seen = await hand.evaluate(() => ({ view: document.querySelector('meta[name="viewport"]').content, letters: getComputedStyle(document.documentElement).textSizeAdjust }));
    assert.equal(seen.view.includes('maximum-scale=1'), name === 'iPhone', `${name}: ${seen.view}`);
    assert.equal(seen.letters, '100%', `${name}: the browser may change the size of the letters`);
    await pocket.close();
  }

  // The browser keeps a page that the guest leaves, for the Back button. That page sleeps. Safari lets every other page wait behind
  // a store job of a sleeping page, so the page stops its open jobs, starts no new one, and goes on when it wakes.
  for (const address of ['', '?marquee']) {
    const page = await open('blank.txt');
    await page.addInitScript(() => {
      const begin = IDBDatabase.prototype.transaction;
      window.boothJobs = [];
      IDBDatabase.prototype.transaction = function (...names) {
        const work = begin.apply(this, names);
        const job = { asleep: window.boothAsleep === true, end: '' };
        window.boothJobs.push(job);
        for (const end of ['complete', 'abort']) work.addEventListener(end, () => { job.end ||= end; });
        // The page goes to sleep while this job is open
        if (window.boothSleepNext) {
          window.boothSleepNext = false;
          queueMicrotask(() => {
            window.boothAsleep = true;
            window.boothStopped = job;
            window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
          });
        }
        return work;
      };
    });
    await page.goto(url + address);
    const ready = () => address ? expect(page.locator('#marquee-empty')).toHaveText('The board is waiting for its first playbill.') : expect(page.locator('#start')).toBeEnabled();
    await ready();
    await page.evaluate(() => { window.boothSleepNext = true; });
    await page.waitForFunction(() => window.boothStopped);
    await page.waitForTimeout(1600);
    const slept = await page.evaluate(() => ({ open: window.boothStopped.end, started: window.boothJobs.filter(job => job.asleep).length }));
    assert.deepEqual(slept, { open: 'abort', started: 0 }, `${address || 'the stage'} keeps store jobs while the page sleeps`);
    await page.evaluate(() => {
      window.boothAsleep = false;
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await page.waitForFunction(() => window.boothJobs.some((job, index) => index > window.boothJobs.indexOf(window.boothStopped) && job.end === 'complete'));
    await ready();
    // The guest leaves in the moment of the save. The score is on the board after the page wakes.
    if (address) {
      const kept = await page.evaluate(async () => {
        const { BoothStore, boardKey, localDay, ticketKey } = await import('/booth/store.js');
        const store = await BoothStore.open(), owner = 'sleeper', day = localDay();
        try {
          if (!await store.claim(owner)) throw new Error('No seat for the sleeper');
          const first = window.boothJobs.length;
          const saving = store.seal(owner, { entry: { key: ticketKey(day, 'sleeper'), board: boardKey(day), day,
            finish: Date.now(), alias: 'Golden Plover 888', points: 1286, hits: 10, perfect: 6 }, seed: '0'.repeat(24), log: [] }).catch(error => error.message);
          while (window.boothJobs.length === first) await Promise.resolve();
          store.sleep();
          await new Promise(resolve => setTimeout(resolve, 400));
          const open = window.boothJobs[first].end;
          store.wake();
          return { open, saved: await saving, places: (await store.standings(day)).length };
        } finally { store.close(); }
      });
      assert.deepEqual(kept, { open: 'abort', saved: 'saved', places: 1 }, 'the sleep lost a score');
    }
    await page.context().close();
  }

  const guest = await open('');
  // An iPhone draws a bare arrow sign as a blue picture. The mark U+FE0E behind the sign asks for the plain one.
  assert.deepEqual(await guest.evaluate(() => document.body.textContent.match(/[\p{Emoji}--[0-9#*\u00a9\u00ae\u2122]](?!\ufe0e)/gv) ?? []), [], 'an iPhone draws a picture for these signs');
  await expect(guest.locator('#start')).toBeEnabled();
  for (const [what, button] of [['The rules', '#help'], ['The guest settings', '#settings'], ['The credits', '#credits']]) {
    await guest.locator(button).click();
    await expect(guest.locator('dialog[open]')).toBeVisible();
    await sweepSizes(guest, what, screenSizes, auditDialog, 'dialog[open]');
    await guest.locator('#dialog-close').click();
    await expect(guest.locator('dialog[open]')).toHaveCount(0);
  }
  await guest.locator('#start').click();
  await expect(guest.locator('#pause')).toBeVisible();
  await guest.locator('#pause').click();
  await expect(guest.locator('dialog[open]')).toBeVisible();
  await guest.clock.install();
  await sweepSizes(guest, 'The pause question', screenSizes, auditDialog, 'dialog[open]');
  await guest.context().close();

  const staff = await open('?operator=1', { name: 'Cloud9 x JetBrains booth, Los Angeles 27', accent: '#c9a24a', logo: '', best: null, site: '', pin: '4821' });
  await expect(staff.locator('#start')).toBeEnabled();
  await staff.locator('#settings').click();
  await expect(staff.locator('#staff-pin')).toBeVisible();
  await sweepSizes(staff, 'The staff PIN', screenSizes, auditDialog, 'dialog[open]');
  await staff.locator('#staff-pin').fill('4821');
  await staff.locator('#check-pin').click();
  await expect(staff.locator('#clear-board')).toBeVisible();
  await sweepSizes(staff, 'The staff settings', screenSizes, auditDialog, 'dialog[open]');
  await staff.locator('#clear-board').click();
  await expect(staff.locator('#dialog-title')).toContainText('Clear');
  await sweepSizes(staff, 'The clear question', screenSizes, auditDialog, 'dialog[open]');
  await staff.context().close();

  const board = await open('?marquee', { name: 'Cloud9 x JetBrains booth, Los Angeles 27', accent: '#c9a24a', logo: '', best: 1250, site: '', pin: '4821' });
  await expect(board.locator('#marquee-empty')).toContainText('waiting');
  // The sign for the next show stands on the board all the time while the sizes are measured.
  await board.evaluate(() => {
    const channel = new BroadcastChannel('mask-parade-marquee');
    const ring = () => channel.postMessage({ type: 'curtain', until: Date.now() + 3900 });
    ring();
    window.setInterval(ring, 300);
  });
  await expect(board.locator('#marquee-cue')).toBeVisible();
  let saved = 0;
  for (const places of [0, 3, 4, 5, 10]) {
    await board.evaluate(async ([from, to]) => {
      const { BoothStore, boardKey, localDay, ticketKey } = await import('/booth/store.js');
      const store = await BoothStore.open(), owner = 'screens', day = localDay();
      try {
        if (!await store.claim(owner)) throw new Error('No seat for the made up places');
        for (let i = from; i < to; i++) await store.seal(owner, { entry: { key: ticketKey(day, 'place-' + i), board: boardKey(day), day,
          finish: Date.now() + i, alias: 'Golden Plover 888', points: 1286 - i, hits: 10, perfect: 6 }, seed: '0'.repeat(24), log: [] });
        await store.relinquish(owner);
      } finally { store.close(); }
      window.dispatchEvent(new Event('focus'));
    }, [saved, places]);
    saved = places;
    await expect(board.locator('#full-leaders li')).toHaveCount(places);
    await sweepSizes(board, `The second screen with ${places} places`, boardSizes, auditBoard);
  }
  await board.context().close();
  assert.deepEqual(errors, []);
  assert.equal(faultCount, 0, 'The screens beside the live show');
} finally {
  await browser?.close();
  if (server.exitCode === null) { const exited = once(server, 'exit'); server.kill(); await exited; }
}
