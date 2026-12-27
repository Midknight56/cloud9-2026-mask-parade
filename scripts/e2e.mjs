import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { freemem, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium, expect } from 'playwright/test';
import { heapByKind } from './heap-by-kind.mjs';
import { waitOutMidnight } from './midnight-guard.mjs';
import { stopClock } from './fake-clock.mjs';

// The whole run takes about 12 minutes and every row starts its clock at the real time: keep 30 minutes clear of midnight.
await waitOutMidnight(30);
const root = fileURLToPath(new URL('../', import.meta.url));
const packageVersion = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version;
const archive = join(root, 'private', `mask-parade-${packageVersion}.zip`);
const requested = process.argv.slice(2).filter(argument => !argument.startsWith('--only='));
const onlyRow = process.argv.find(argument => argument.startsWith('--only='))?.slice('--only='.length);
const viewports = requested.length ? requested : ['1280x720', '1920x1080'];
for (const viewport of viewports) {
  if (!['1280x720', '1920x1080'].includes(viewport)) throw new Error(`Unsupported viewport: ${viewport}`);
}
const availableMemory = freemem();
console.log(`Available memory: ${(availableMemory / 1024 ** 3).toFixed(2)} GiB`);
if (availableMemory < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');

const temporary = await mkdtemp(join(tmpdir(), 'mask-parade-e2e-'));
const packageRoot = join(temporary, 'dist');
const serverFolder = join(temporary, 'scripts');
let port;
let url;
const results = [];
let outboundRequests = 0;
let browser;
let server;

function parseViewport(value) {
  const [width, height] = value.split('x').map(Number);
  return { width, height };
}

async function startServer() {
  await mkdir(packageRoot, { recursive: true });
  await mkdir(serverFolder, { recursive: true });
  const escapedArchive = archive.replaceAll("'", "''");
  const escapedDestination = packageRoot.replaceAll("'", "''");
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Expand-Archive -LiteralPath '${escapedArchive}' -DestinationPath '${escapedDestination}' -Force`], { stdio: 'pipe' });
  await cp(join(root, 'scripts', 'serve.mjs'), join(serverFolder, 'serve.mjs'));
  const release = JSON.parse(await readFile(join(packageRoot, 'release.json'), 'utf8'));
  assert.equal(release.version, packageVersion, `Expected packaged version ${packageVersion}, got ${release.version}`);
  port = await availablePort();
  url = `http://127.0.0.1:${port}/`;
  server = spawn(process.execPath, [join(serverFolder, 'serve.mjs'), String(port)], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) throw new Error('The packaged server exited before it could respond.');
    try { if ((await fetch(url)).ok) return; } catch { /* Wait for the loopback server. */ }
    await setTimeout(100);
  }
  throw new Error('The packaged server did not start within five seconds.');
}

async function availablePort() {
  const probe = createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const { port: freePort } = probe.address();
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
  return freePort;
}

function monitor(page, errors) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text());
  });
}

async function newBoothPage(viewport, options = {}) {
  const context = await browser.newContext({ ...options, viewport: parseViewport(viewport) });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue();
    outboundRequests++;
    return route.abort();
  });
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
  const errors = [];
  monitor(page, errors);
  return { context, page, errors };
}

async function installClock(page, time) {
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#settings').click();
  const sound = page.locator('#sound-setting');
  if (await sound.isChecked()) await sound.uncheck();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  const viewport = page.viewportSize();
  if (viewport) {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.setViewportSize(viewport);
  }
  await stopClock(page, 250, time);
}

async function advance(page, ms, segment = 190) {
  while (ms > 0) {
    const next = Math.min(ms, segment);
    await page.clock.fastForward(next);
    ms -= next;
  }
}

async function nextAnswers(page) {
  return page.evaluate(async () => {
    const { makePerformance } = await import('/dance/paths.js');
    const previous = localStorage.getItem('mask-parade-motifs')?.split('/')[1] ?? '';
    return makePerformance(previous, () => 0).dances.map(dance => dance.answer);
  });
}

async function beginRun(page, selector = '#start') {
  const answers = await nextAnswers(page);
  await page.locator(selector).click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  return answers;
}

async function waitForPhase(page, phase, maximumWait = 1000, errors = []) {
  let waited = 0;
  const title = page.locator('#phase-title');
  // The words are the contract; capitals are only style.
  while (waited <= maximumWait && (await title.textContent()).trim() !== phase) {
    await page.clock.fastForward(100);
    waited += 100;
  }
  const actual = (await title.textContent()).trim();
  if (actual !== phase) {
    const state = await page.evaluate(() => ({ screen: document.getElementById('game').dataset.screen,
      phase: document.getElementById('phase-title').textContent, timer: document.getElementById('timer').textContent,
      length: document.getElementById('length-state').textContent, now: performance.now(),
      hidden: document.hidden, focused: document.hasFocus(), dialog: document.querySelector('dialog[open]')?.innerText ?? '' }));
    assert.equal(actual, phase, `Expected phase "${phase}" after advancing ${waited} ms; state=${JSON.stringify(state)}; errors=${errors.join('; ')}`);
  }
  return waited;
}

async function finishCurrentRun(page, answers, {
  elapsed = 0, firstAnswer = 7001, actLength = 9000, finishAt = 56100, responseDelay = 0, errors = [],
} = {}) {
  for (let act = 0; act < 6; act++) {
    const answerAt = firstAnswer + actLength * act;
    if (answerAt > elapsed) await advance(page, answerAt - elapsed);
    elapsed = Math.max(elapsed, answerAt);
    elapsed += await waitForPhase(page, 'Pick their masks', 1000, errors);
    for (const number of answers[act]) await page.keyboard.press(String(number));
    if (responseDelay) {
      await advance(page, responseDelay);
      elapsed += responseDelay;
    }
    await page.keyboard.press('Enter');
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  }
  if (finishAt > elapsed) await advance(page, finishAt - elapsed);
  await expect(page.locator('#results-panel')).toBeVisible();
  return Number((await page.locator('#result-points').innerText()).replace(/[^0-9]/g, ''));
}

async function perfectRun(page, selector = '#start', options = {}) {
  const answers = await beginRun(page, selector);
  return finishCurrentRun(page, answers, options);
}

async function getStandings(page, day) {
  return page.evaluate(async day => {
    const { BoothStore, localDay } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try { return await store.standings(day ?? localDay()); } finally { store.close(); }
  }, day);
}

async function getAllStored(page) {
  return page.evaluate(async () => {
    const { DB_NAME } = await import('/booth/store.js');
    return await new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const read = db.transaction('results', 'readonly').objectStore('results').getAll();
        read.onerror = () => { reject(read.error); db.close(); };
        read.onsuccess = () => { resolve(read.result); db.close(); };
      };
    });
  });
}

async function clearTestBoard(page) {
  await page.evaluate(async () => {
    const { DB_NAME } = await import('/booth/store.js');
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    });
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(['results', 'staff'], 'readwrite');
      transaction.objectStore('results').clear();
      transaction.objectStore('staff').clear();
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
  });
}

function assertNoErrors(errors) {
  assert.deepEqual(errors, [], errors.join('; '));
}

async function recordRow(name, viewport, verify) {
  if (onlyRow && Number(name.split('.')[0]) !== Number(onlyRow)) return;
  let measurement;
  try { measurement = await verify(); }
  catch (error) {
    results.push({ name, viewport, status: 'FAIL', measurement: error instanceof Error ? error.message : String(error) });
    return;
  }
  results.push({ name, viewport, status: 'PASS', measurement });
}

try {
  await startServer();
  browser = await chromium.launch({ channel: process.env.MASK_PARADE_CHROME ?? 'chrome', headless: true, args: ['--mute-audio'] });
  for (const viewport of viewports) {
    await recordRow('1. Title and seat', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await page.bringToFront();
        await expect(page.locator('#start')).toBeEnabled();
        await expect(page.locator('#spectator-panel')).toBeHidden();
        await expect(page.locator('#title-panel')).toBeVisible();
        await expect(page.getByText('Like tracking the carry in a team fight.', { exact: true })).toBeVisible();
        assertNoErrors(errors);
        return { seat: 'owned', skill: 'Like tracking the carry in a team fight.', pageErrors: 0, consoleErrors: 0 };
      } finally { await context.close(); }
    });

    await recordRow('2. Ranked perfect run score', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await expect(page.locator('#start')).toBeEnabled();
        await expect(page.locator('#booth-name')).toHaveText('Cloud9 x JetBrains booth');
        assert.ok(await page.evaluate(() => document.styleSheets[0].cssRules.length > 0), 'The booth stylesheet did not parse.');
        await installClock(page);
        const points = await perfectRun(page, '#start', { errors });
        await expect(page.locator('#result-hits')).toHaveText('10 / 10');
        await expect(page.locator('#result-perfect')).toHaveText('6 / 6');
        await expect(page.locator('#result-rank')).toHaveText('#1');
        const [row] = await getStandings(page);
        assert.ok(row, 'The ranked run did not create a board row.');
        assert.equal(points, row.points, 'The result screen differs from the saved board row.');
        assert.equal(row.points, row.hits * 100 + row.bonus, 'Points must equal hits times 100 plus the speed bonus.');
        assertNoErrors(errors);
        return { points, hits: row.hits, speedBonus: row.bonus, boardPoints: row.points };
      } finally { await context.close(); }
    });

    await recordRow('3. Score screen fits viewport', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        await perfectRun(page);
        const layout = await page.evaluate(() => {
          const selectors = ['#playbill-qr', '#initials', '#again', '#reset-seconds'];
          const elements = Object.fromEntries(selectors.map(selector => {
            const node = document.querySelector(selector);
            const box = node.getBoundingClientRect();
            return [selector, { visible: !!node && getComputedStyle(node).visibility !== 'hidden' && box.width > 0,
              inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
              box: { left: box.left, top: box.top, right: box.right, bottom: box.bottom } }];
          }));
          return { scrollX, scrollY, documentWidth: document.documentElement.scrollWidth,
            documentHeight: document.documentElement.scrollHeight, width: innerWidth, height: innerHeight, elements };
        });
        assert.equal(layout.scrollX, 0, JSON.stringify(layout));
        assert.equal(layout.scrollY, 0, JSON.stringify(layout));
        assert.ok(layout.documentWidth <= layout.width && layout.documentHeight <= layout.height, JSON.stringify(layout));
        for (const element of Object.values(layout.elements)) assert.ok(element.visible && element.inside, JSON.stringify(layout));
        assertNoErrors(errors);
        return layout;
      } finally { await context.close(); }
    });

    await recordRow('4. Save initials and open playbill', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        const points = await perfectRun(page);
        await page.locator('#initials-input').fill('a1b');
        await expect(page.locator('#initials-input')).toHaveValue('AB');
        await page.locator('#initials-save').click();
        await expect(page.locator('#result-note')).toHaveText('AB');
        const link = await page.locator('#playbill-qr').getAttribute('data-link');
        assert.ok(link?.includes('who=AB'), `The QR link does not carry AB: ${link}`);
        const [row] = await getStandings(page);
        assert.equal(row.alias, 'AB');
        assert.equal(row.points, points);
        const board = await context.newPage();
        const boardErrors = [];
        monitor(board, boardErrors);
        await board.goto(url + '?marquee');
        await expect(board.locator('#full-leaders')).toContainText('AB');
        const playbill = await context.newPage();
        const playbillErrors = [];
        monitor(playbill, playbillErrors);
        await playbill.goto(link);
        await expect(playbill.locator('#playbill-content')).toBeVisible();
        await expect(playbill.locator('#playbill-alias')).toHaveText('AB');
        const playbillPoints = Number((await playbill.locator('#playbill-points').innerText()).replace(/[^0-9]/g, ''));
        assert.equal(playbillPoints, points);
        assertNoErrors([...errors, ...boardErrors, ...playbillErrors]);
        return { initials: row.alias, board: 'AB', playbill: row.alias, points, playbillPoints };
      } finally { await context.close(); }
    });

    await recordRow('5. Initials timeout', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        await perfectRun(page);
        const randomName = (await page.locator('#result-note').innerText()).trim();
        assert.ok(randomName.length > 0 && randomName !== 'AB', `Expected a generated alias, got ${randomName}`);
        await advance(page, 10001);
        await expect(page.locator('#initials')).toBeHidden();
        await expect(page.locator('#result-note')).toHaveText(randomName);
        const [row] = await getStandings(page);
        assert.equal(row.alias, randomName);
        assertNoErrors(errors);
        return { initialsVisibleAfterMs: 10001, alias: row.alias };
      } finally { await context.close(); }
    });

    await recordRow('6. QR decodes to playbill link', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        const points = await perfectRun(page);
        const qr = await page.locator('#playbill-qr').evaluate(canvas => ({ link: canvas.dataset.link, matrix: canvas.dataset.matrix }));
        assert.ok(qr.link && qr.matrix, 'QR data link or matrix is missing.');
        const matrixPath = join(temporary, `qr-${viewport}.txt`);
        await writeFile(matrixPath, qr.matrix + '\n');
        const decoded = execFileSync('python', ['-I', join(root, 'tests', 'qr_decode_check.py'), matrixPath, qr.link], {
          cwd: root, encoding: 'utf8', windowsHide: true,
        }).trim();
        assert.equal(decoded, 'OK');
        const playbill = await context.newPage();
        const playbillErrors = [];
        monitor(playbill, playbillErrors);
        await playbill.goto(qr.link);
        await expect(playbill.locator('#playbill-content')).toBeVisible();
        assert.equal(Number((await playbill.locator('#playbill-points').innerText()).replace(/[^0-9]/g, '')), points);
        assertNoErrors([...errors, ...playbillErrors]);
        return { decoder: decoded, points, link: qr.link };
      } finally { await context.close(); }
    });

    await recordRow('7. Live marquee and tie-break', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await expect(page.locator('#start')).toBeEnabled();
        await installClock(page);
        const board = await context.newPage();
        const boardErrors = [];
        monitor(board, boardErrors);
        await board.goto(url + '?marquee');
        await expect(board.locator('#marquee-empty')).toBeVisible();
        await perfectRun(page, '#start', { responseDelay: 1 });
        await expect(board.locator('#full-leaders li')).toHaveCount(1);
        await expect(board.locator('#marquee-total')).toHaveText('1 finished show');
        await advance(page, 15001);
        await expect(page.locator('#title-panel')).toBeVisible();
        await perfectRun(page, '#start', { responseDelay: 2 });
        await expect(board.locator('#full-leaders li')).toHaveCount(2);
        await expect(board.locator('#marquee-total')).toHaveText('2 finished shows');
        const standings = await getStandings(page);
        assert.equal(standings.length, 2);
        assert.equal(standings[0].points, standings[1].points, 'The two runs must tie on points.');
        assert.ok(standings[0].answerMs < standings[1].answerMs, 'The first run must have the faster total answer time.');
        assert.deepEqual(standings.map(row => row.rank), [1, 2]);
        assertNoErrors([...errors, ...boardErrors]);
        return { rows: standings.length, points: standings[0].points, answerMs: standings.map(row => row.answerMs), ranks: standings.map(row => row.rank) };
      } finally { await context.close(); }
    });

    await recordRow('8. Back to back visitor isolation', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        const firstStart = await page.evaluate(() => performance.now());
        await perfectRun(page);
        const oldAlias = (await getStandings(page))[0].alias;
        await page.locator('#initials-input').fill('a1b');
        await page.locator('#initials-save').click();
        await expect(page.locator('#result-note')).toHaveText('AB');
        const answers = await nextAnswers(page);
        await page.locator('#again').click({ force: true });
        await expect(page.locator('#phase-title')).toHaveText('Places, please');
        const secondStart = await page.evaluate(() => performance.now());
        const cleared = await page.evaluate(() => ({
          qrLink: document.getElementById('playbill-qr').dataset.link ?? '',
          qrMatrix: document.getElementById('playbill-qr').dataset.matrix ?? '',
          qrWidth: document.getElementById('playbill-qr').width,
          points: document.getElementById('result-points').textContent,
          note: document.getElementById('result-note').textContent,
          initialsHidden: document.getElementById('initials').hidden,
        }));
        assert.equal(cleared.qrLink, '', `Old visitor QR link remains: ${cleared.qrLink}`);
        assert.equal(cleared.qrMatrix, '', 'The previous visitor QR matrix remains.');
        assert.equal(cleared.qrWidth, 0, 'The previous visitor QR canvas remains drawn.');
        assert.equal(cleared.points, '', `Old visitor score remains: ${cleared.points}`);
        assert.equal(cleared.note, '', `Old visitor alias remains: ${cleared.note}`);
        assert.equal(cleared.initialsHidden, true, 'The prior visitor initials form is still open.');
        const startGapMs = secondStart - firstStart;
        assert.ok(startGapMs < 90000, `Visitor start gap was ${startGapMs} ms.`);
        await finishCurrentRun(page, answers);
        const latest = (await getStandings(page)).sort((a, b) => b.finish - a.finish)[0];
        const currentAlias = latest.alias;
        assert.notEqual(currentAlias, oldAlias, 'The next visitor reused the prior generated alias.');
        assert.notEqual(currentAlias, 'AB', 'The next visitor inherited the prior initials.');
        assertNoErrors(errors);
        return { startGapMs, firstAlias: oldAlias, secondAlias: currentAlias, ...cleared };
      } finally { await context.close(); }
    });

    await recordRow('9. Fifteen second auto reset', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        await perfectRun(page);
        await expect(page.locator('#playbill-qr-wrap')).toBeVisible();
        await advance(page, 15000);
        await expect(page.locator('#title-panel')).toBeVisible();
        await expect(page.locator('#results-panel')).toBeHidden();
        // The QR code stands on the stage, outside the score panel. The next guest must not find the last guest's code.
        await expect(page.locator('#playbill-qr-wrap')).toBeHidden();
        const left = await page.evaluate(() => ({ qrLink: document.getElementById('playbill-qr').dataset.link ?? '',
          qrWidth: document.getElementById('playbill-qr').width, initialsHidden: document.getElementById('initials').hidden,
          note: document.getElementById('result-note').textContent }));
        assert.deepEqual(left, { qrLink: '', qrWidth: 0, initialsHidden: true, note: '' });
        assertNoErrors(errors);
        return { resetAfterShowMs: 15000, screen: await page.locator('#game').getAttribute('data-screen'), leftOnTitle: left };
      } finally { await context.close(); }
    });

    await recordRow('10. Slow practice is unranked', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await expect(page.locator('#practice')).toBeEnabled();
        await installClock(page);
        const answers = await beginRun(page, '#practice');
        await expect(page.locator('#play-mode')).toHaveText('Unranked practice');
        const points = await finishCurrentRun(page, answers, { firstAnswer: 10000, actLength: 14800, finishAt: 90800 });
        await expect(page.locator('#playbill-qr-wrap')).toBeHidden();
        await expect(page.locator('#initials')).toBeHidden();
        assert.equal((await getAllStored(page)).length, 0, 'Practice created a ranked board row.');
        assertNoErrors(errors);
        return { points, boardRows: 0, qrVisible: false, initialsVisible: false };
      } finally { await context.close(); }
    });

    await recordRow('11. Settings persist after reload', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await expect(page.locator('#start')).toBeEnabled();
        await page.locator('#settings').click();
        await page.locator('#music-setting').uncheck();
        await page.locator('#sound-setting').uncheck();
        await page.locator('#decor-setting').check();
        await page.locator('#contrast-setting').check();
        const changed = await page.evaluate(() => ['sound-setting', 'music-setting', 'decor-setting', 'contrast-setting']
          .map(id => document.getElementById(id).checked));
        assert.deepEqual(changed, [false, false, true, true]);
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await page.reload();
        await expect(page.locator('#start')).toBeEnabled();
        await page.locator('#settings').click();
        const persisted = await page.evaluate(() => ['sound-setting', 'music-setting', 'decor-setting', 'contrast-setting']
          .map(id => document.getElementById(id).checked));
        assert.deepEqual(persisted, changed);
        await expect(page.locator('html')).toHaveClass(/high-contrast/);
        assertNoErrors(errors);
        return { options: ['Sound', 'Music', 'Reduced decoration', 'High contrast'], changed, persisted };
      } finally { await context.close(); }
    });

    await recordRow('12. Pause, resume, lobby and fresh ranked run', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await expect(page.locator('#start')).toBeEnabled();
        await installClock(page);
        const practiceAnswers = await beginRun(page);
        await advance(page, 1000);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toContainText('Show paused');
        await page.getByRole('button', { name: 'Resume as practice', exact: true }).click({ force: true });
        await expect(page.locator('#play-mode')).toHaveText('Unranked practice');
        const practicePoints = await finishCurrentRun(page, practiceAnswers, { elapsed: 1000 });
        await expect(page.locator('#result-note')).toContainText('Unranked.');
        assert.equal((await getAllStored(page)).length, 0, 'The interrupted run was ranked after practice resume.');
        await advance(page, 15001);
        await expect(page.locator('#title-panel')).toBeVisible();
        await page.locator('#start').click({ force: true });
        await expect(page.locator('#phase-title')).toHaveText('Places, please');
        await advance(page, 1000);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.getByRole('button', { name: 'Return to the lobby', exact: true }).click({ force: true });
        await expect(page.locator('#title-panel')).toBeVisible();
        const rankedAnswers = await nextAnswers(page);
        await page.locator('#start').click({ force: true });
        await expect(page.locator('#phase-title')).toHaveText('Places, please');
        const rankedPoints = await finishCurrentRun(page, rankedAnswers);
        assert.equal((await getAllStored(page)).length, 1, 'The fresh ranked run was not saved.');
        assertNoErrors(errors);
        return { resumedPracticePoints: practicePoints, lobbyReturned: true, freshRankedPoints: rankedPoints, boardRows: 1 };
      } finally { await context.close(); }
    });

    await recordRow('13. Focus loss pauses without saving', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        await beginRun(page);
        await advance(page, 1000);
        await page.evaluate(() => {
          window.dispatchEvent(new Event('blur'));
          Object.defineProperty(document, 'hidden', { configurable: true, value: true });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await expect(page.getByRole('dialog')).toContainText('Show paused');
        await expect(page.getByRole('dialog')).toContainText('unranked');
        assert.equal((await getAllStored(page)).length, 0, 'The interrupted ranked run created a board row.');
        assertNoErrors(errors);
        return { paused: true, hidden: await page.evaluate(() => document.hidden), boardRows: 0 };
      } finally { await context.close(); }
    });

    await recordRow('14. Staff PIN lock and clear', viewport, async () => {
      const { context, page: guest, errors } = await newBoothPage(viewport);
      try {
        await guest.goto(url);
        await expect(guest.locator('#start')).toBeEnabled();
        await guest.locator('#settings').click();
        await expect(guest.locator('#clear-board')).toHaveCount(0);
        await expect(guest.locator('#staff-pin')).toHaveCount(0);
        await guest.getByRole('button', { name: 'Done', exact: true }).click();
        await installClock(guest);
        await perfectRun(guest);
        assert.equal((await getAllStored(guest)).length, 1, 'Could not seed a board row for the clear test.');
        await guest.close();
        const operator = await context.newPage();
        monitor(operator, errors);
        await operator.route('**/booth.json', route => route.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ name: 'E2E booth', accent: '#c9a24a', logo: '', best: null, site: '', pin: '4821' }) }));
        await operator.goto(url + '?operator=1');
        await expect(operator.locator('#start')).toBeEnabled();
        await installClock(operator);
        await operator.locator('#settings').click();
        const pin = operator.locator('#staff-pin');
        for (let attempt = 0; attempt < 2; attempt++) {
          await pin.fill('0000');
          await operator.locator('#check-pin').click();
          await expect(operator.locator('#pin-message')).toHaveText('That PIN is not right.');
        }
        await pin.fill('0000');
        await operator.locator('#check-pin').click();
        await expect(operator.locator('#pin-message')).toHaveText('Too many tries. Wait 45 seconds.');
        await advance(operator, 45001);
        await pin.fill('4821');
        await operator.locator('#check-pin').click();
        await expect(operator.locator('#clear-board')).toBeVisible();
        assert.equal((await getAllStored(operator)).length, 1);
        await operator.locator('#clear-board').click();
        await operator.getByRole('button', { name: 'Clear today’s scores', exact: true }).click();
        await expect(operator.locator('#home-leaders li')).toHaveCount(0);
        assert.equal((await getAllStored(operator)).length, 0, 'Staff clear left today’s board row behind.');
        assertNoErrors(errors);
        return { wrongPins: 3, lockMs: 45000, correctPin: 'accepted after lock', rowsAfterClear: 0,
          guestClearControls: 0, guestPinInputs: 0 };
      } finally { await context.close(); }
    });

    await recordRow('15. Midnight board rollover', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport, { timezoneId: 'America/Toronto' });
      try {
        await page.goto(url);
        await installClock(page, new Date('2026-12-18T23:57:30-05:00'));
        const oldDay = await page.evaluate(async () => (await import('/booth/store.js')).localDay());
        await perfectRun(page);
        assert.equal((await getStandings(page, oldDay)).length, 1, 'The pre-midnight run was not saved to the old day.');
        await page.clock.setSystemTime(new Date('2026-12-19T00:00:05-05:00'));
        await advance(page, 1400);
        const newDay = await page.evaluate(async () => (await import('/booth/store.js')).localDay());
        assert.notEqual(newDay, oldDay);
        assert.equal((await getStandings(page, newDay)).length, 0, 'The new day board shows the prior day row.');
        await expect(page.locator('#home-leaders li')).toHaveCount(0);
        await expect(page.locator('#title-panel')).toBeHidden(); // the score screen stays 15 seconds
        await advance(page, 13700);
        await expect(page.locator('#title-panel')).toBeVisible();
        await perfectRun(page);
        const current = await getStandings(page, newDay);
        assert.equal(current.length, 1, 'The new run did not save to the new day.');
        const stored = await getAllStored(page);
        assert.ok(stored.some(row => row.day === oldDay) && stored.some(row => row.day === newDay), JSON.stringify(stored.map(row => row.day)));
        assertNoErrors(errors);
        return { oldDay, newDay, newDayRows: current.length, retainedOldDayRows: stored.filter(row => row.day === oldDay).length };
      } finally { await context.close(); }
    });

    await recordRow('17. 100 visitor endurance and heap', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      let devtools;
      try {
        await page.goto(url);
        await expect(page.locator('#start')).toBeEnabled();
        await page.locator('#settings').click();
        await page.locator('#sound-setting').uncheck();
        await page.getByRole('button', { name: 'Done', exact: true }).click();
        await installClock(page, new Date('2026-12-18T12:00:00-05:00'));
        const warmupVisitors = 100;
        for (let visitor = 1; visitor <= warmupVisitors; visitor++) {
          const answers = await nextAnswers(page);
          await page.locator('#start').click({ force: true });
          await expect(page.locator('#phase-title')).toHaveText('Places, please');
          await finishCurrentRun(page, answers, { responseDelay: visitor % 2 ? 20 : 40 });
          await expect(page.locator('#result-rank')).not.toHaveText('—');
          await advance(page, 15001);
        }
        await expect(page.locator('#title-panel')).toBeVisible();
        await clearTestBoard(page);
        await page.evaluate(() => performance.clearResourceTimings());
        assert.equal((await getAllStored(page)).length, 0, 'Warm-up scores were not cleared before the measured run.');
        const board = await context.newPage();
        const boardErrors = [];
        monitor(board, boardErrors);
        await board.goto(url + '?marquee');
        devtools = await context.newCDPSession(page);
        await devtools.send('HeapProfiler.enable');
        const checkpoints = {};
        const kinds = {};
        const domCounts = {};
        for (let visitor = 1; visitor <= 100; visitor++) {
          const answers = await nextAnswers(page);
          await page.locator('#start').click({ force: true });
          await expect(page.locator('#phase-title')).toHaveText('Places, please');
          await finishCurrentRun(page, answers, { responseDelay: visitor % 2 ? 20 : 40 });
          if (visitor === 10 || visitor === 100) {
            await expect(page.locator('#result-rank')).not.toHaveText('—');
            const checkpointRows = await getAllStored(page);
            assert.equal(checkpointRows.length, visitor, `Checkpoint ${visitor} has ${checkpointRows.length} saved rows.`);
            for (let collection = 0; collection < 3; collection++) await devtools.send('HeapProfiler.collectGarbage');
            checkpoints[visitor] = (await devtools.send('Runtime.getHeapUsage')).usedSize;
            kinds[visitor] = await heapByKind(devtools);
            domCounts[visitor] = await page.evaluate(() => document.querySelectorAll('*').length);
          }
          if (visitor < 100) {
            await advance(page, 15001);
            await expect(page.locator('#title-panel')).toBeVisible();
          }
        }
        const stored = await getAllStored(page);
        const visible = await board.locator('#full-leaders li').count();
        assert.equal(stored.length, 100, `Expected 100 saved runs, found ${stored.length}.`);
        assert.equal(visible, 10, `Expected top 10 visible, found ${visible}.`);
        await expect(board.locator('#marquee-total')).toHaveText('100 finished shows');
        const percent = (from, to) => (to - from) / from * 100;
        const heapDeltaPercent = percent(checkpoints[10], checkpoints[100]);
        const gameDataDeltaPercent = percent(kinds[10].gameData, kinds[100].gameData);
        const sizes = JSON.stringify({ checkpoints, kinds, domCounts });
        assert.ok(gameDataDeltaPercent <= 1, `The game's own data grew ${gameDataDeltaPercent.toFixed(2)}% from guest 10 to guest 100: ${sizes}`);
        assert.ok(heapDeltaPercent <= 10, `The whole page memory grew ${heapDeltaPercent.toFixed(2)}% from guest 10 to guest 100: ${sizes}`);
        assert.equal(domCounts[100], domCounts[10], `Page elements changed: ${sizes}`);
        assertNoErrors([...errors, ...boardErrors]);
        return { warmupVisitors, visitors: stored.length, topRows: visible, gameDataAt10: kinds[10].gameData, gameDataAt100: kinds[100].gameData, gameDataDeltaPercent,
          compiledCodeAt10: kinds[10].compiledCode, compiledCodeAt100: kinds[100].compiledCode, heapAt10: checkpoints[10], heapAt100: checkpoints[100],
          heapDeltaPercent, domNodesAt10: domCounts[10], domNodesAt100: domCounts[100] };
      } finally {
        await devtools?.detach();
        await context.close();
      }
    });

    await recordRow('18. QR still is monochrome and over 100 px', viewport, async () => {
      const { context, page, errors } = await newBoothPage(viewport);
      try {
        await page.goto(url);
        await installClock(page);
        await perfectRun(page);
        const still = join(temporary, `qr-still-${viewport}.png`);
        await page.screenshot({ path: still, animations: 'disabled' });
        const qr = await page.locator('#playbill-qr').evaluate(canvas => {
          const { width, height } = canvas.getBoundingClientRect();
          const pixels = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;
          let colored = 0;
          const colors = new Set();
          for (let index = 0; index < pixels.length; index += 4) {
            if (pixels[index] !== pixels[index + 1] || pixels[index + 1] !== pixels[index + 2]) colored++;
            colors.add(`${pixels[index]},${pixels[index + 1]},${pixels[index + 2]}`);
          }
          return { width, height, colored, colors: [...colors] };
        });
        assert.ok(qr.width > 100 && qr.height > 100, JSON.stringify(qr));
        assert.equal(qr.colored, 0, `${qr.colored} QR pixels were not black, white or neutral.`);
        assert.ok(qr.colors.every(color => color === '0,0,0' || color === '255,255,255'), JSON.stringify(qr.colors));
        assertNoErrors(errors);
        return { stillCaptured: true, widthCssPx: qr.width, heightCssPx: qr.height, colors: qr.colors };
      } finally { await context.close(); }
    });
  }

  if (!onlyRow || Number(onlyRow) === 16) {
    for (const viewport of viewports) {
      results.push({ name: '16. Offline external requests', viewport, status: outboundRequests === 0 ? 'PASS' : 'FAIL',
        measurement: { outsideBoothRequests: outboundRequests } });
    }
  }
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const finished = once(server, 'exit');
    server.kill();
    await finished;
  }
  const resolvedTemporary = resolve(temporary);
  if (resolvedTemporary.startsWith(resolve(tmpdir()) + '\\') && resolvedTemporary.includes('mask-parade-e2e-')) {
    await rm(resolvedTemporary, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });   // Windows can hold the folder for a moment
  }
  results.sort((a, b) => Number(a.name.split('.')[0]) - Number(b.name.split('.')[0]) ||
    viewports.indexOf(a.viewport) - viewports.indexOf(b.viewport));
  await mkdir(join(root, 'docs'), { recursive: true });
  await writeFile(join(root, 'docs', 'e2e-results.json'), JSON.stringify(results, null, 2) + '\n');
  console.table(results.map(({ name, viewport, status, measurement }) => ({ name, viewport, status,
    measured: typeof measurement === 'string' ? measurement : JSON.stringify(measurement) })));
}

if (results.some(result => result.status === 'FAIL') || outboundRequests !== 0) process.exitCode = 1;