import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { waitOutMidnight } from './midnight-guard.mjs';
import { stopClock } from './fake-clock.mjs';
import { fitProblems, measureFit, measureSweep } from './marquee-fit.mjs';

await waitOutMidnight();
globalThis.setTimeout(() => { console.error('timed out'); process.exit(2); }, 600000).unref();

const port = 4189;
const url = `http://127.0.0.1:${port}/`;
const operatorUrl = url + '?operator=1';
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
const evidence = 'private/browser/' + JSON.parse(await readFile('dist/release.json', 'utf8')).version;
const reports = [];
const manifest = await readFile('dist/release.json');
const trace = process.argv.includes('--trace');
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
  const duration = ms;
  if (trace && duration >= 1000) console.log(`[clock] start ${duration}ms ${page.url()}`);
  while (ms > 0) {
    const segment = Math.min(ms, 100);
    await page.clock.fastForward(segment);
    ms -= segment;
  }
  if (trace && duration >= 1000) console.log(`[clock] end ${duration}ms ${page.url()}`);
}

function monitor(page, issues) {
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !message.text().includes('favicon.ico')) issues.push(message.location().url + ': ' + message.text());
  });
}

async function capture(page, file, fullPage = false) {
  if (process.argv.includes('--no-screens')) return;
  await page.screenshot({ path: `${evidence}/${file}.png`, animations: 'disabled', fullPage });
}

// The biggest dot of the QR code on the screen, compared with the smallest. Unequal dots are hard to read for a phone.
// The timing line of a QR code (dark, light, dark) shows every dot size once.
async function qrDotRatio(page) {
  const picture = (await page.locator('#playbill-qr').screenshot({ animations: 'disabled' })).toString('base64');
  return page.evaluate(async source => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
    context.drawImage(image, 0, 0);
    const quiet = 4, timing = 6;
    const modules = document.getElementById('playbill-qr').dataset.matrix.trim().split('\n').length;
    const dot = image.width / (modules + quiet * 2);
    const line = context.getImageData(0, Math.floor((quiet + timing + .5) * dot), image.width, 1).data;
    const ink = [];
    for (let module = 8; module < modules - 8; module += 2) {
      const from = (quiet + module - .5) * dot;
      let dark = 0;
      for (let x = Math.floor(from); x < from + 2 * dot; x++) dark += (255 - line[x * 4]) / 255;
      ink.push(dark);
    }
    return Math.max(...ink) / Math.min(...ink);
  }, picture);
}

async function measureCast(page) {
  const baselineWidths = new Map([[1920, 1057], [1280, 857], [1024, 664]]);
  const thresholds = new Map([[1920, 1.5], [1280, 1.2], [1024, 1.0]]);
  const scale = await page.evaluate(async () => (await import('/dance/art.js')).PERFORMER_SCALE ?? 1);
  const measurements = [];
  for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [844, 390], [360, 640]]) {
    await page.setViewportSize({ width, height });
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('#title-panel');
      const elements = ['h1', '.lede', '#start', '#practice'].map(selector => document.querySelector(selector));
      const boxes = elements.filter(element => element && !element.hidden).map(element => {
        const { top, right, bottom, left } = element.getBoundingClientRect();
        return { top, right, bottom, left };
      });
      const overlaps = boxes.flatMap((box, index) => boxes.slice(index + 1).filter(other =>
        Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1 &&
        Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1));
      return {
        pageOverflow: document.documentElement.scrollWidth > innerWidth,
        panelOverflow: panel.scrollWidth > panel.clientWidth,
        panelVerticalOverflow: panel.scrollHeight > panel.clientHeight,
        missingControl: elements.some(element => !element || element.hidden),
        overlaps: overlaps.length,
      };
    });
    assert.deepEqual(layout, { pageOverflow: false, panelOverflow: false, panelVerticalOverflow: false, missingControl: false, overlaps: 0 }, `title layout at ${width}×${height}`);
    if (baselineWidths.has(width)) {
      const stageCanvasCssWidth = await page.locator('#art').evaluate(canvas => canvas.getBoundingClientRect().width);
      const dancerHeightPx = 86 * scale * stageCanvasCssWidth / 1000;
      const baselineDancerHeightPx = 86 * baselineWidths.get(width) / 1000;
      measurements.push({ width, height, stageCanvasCssWidth, dancerHeightPx, baselineDancerHeightPx,
        ratio: dancerHeightPx / baselineDancerHeightPx, minimumRatio: thresholds.get(width) });
    }
  }
  console.log('Cast size measurements: ' + JSON.stringify(measurements));
  for (const measurement of measurements) {
    assert.ok(measurement.ratio >= measurement.minimumRatio,
      `${measurement.width}×${measurement.height} dancer ratio ${measurement.ratio.toFixed(3)} is below ${measurement.minimumRatio}`);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  return measurements;
}

async function checkPlaybillFit(page) {
  for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768], [844, 390], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await page.clock.runFor(32);
    const layout = await page.evaluate(() => {
      const panel = document.querySelector('#results-panel');
      const elements = ['#result-title', '#result-points', '#playbill-qr-wrap', '#initials', '#again']
        .map(selector => document.querySelector(selector));
      const boxes = elements.map(element => {
        const { top, right, bottom, left } = element.getBoundingClientRect();
        return { top, right, bottom, left };
      });
      const overlaps = boxes.flatMap((box, index) => boxes.slice(index + 1).filter(other =>
        Math.min(box.right, other.right) - Math.max(box.left, other.left) > 1 &&
        Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 1));
      return {
        pageOverflow: document.documentElement.scrollWidth > innerWidth,
        panelOverflow: panel.scrollWidth > panel.clientWidth,
        panelVerticalOverflow: panel.scrollHeight > panel.clientHeight,
        hiddenContent: elements.some(element => element.hidden || getComputedStyle(element).display === 'none'),
        overlaps: overlaps.length,
        panelSize: { height: panel.getBoundingClientRect().height, scrollHeight: panel.scrollHeight,
          clientHeight: panel.clientHeight, width: panel.getBoundingClientRect().width },
      };
    });
    const { panelSize, ...checks } = layout;
    assert.deepEqual(checks, { pageOverflow: false, panelOverflow: false, panelVerticalOverflow: false, hiddenContent: false, overlaps: 0 },
      `playbill layout at ${width}×${height}: ${JSON.stringify(panelSize)}`);
  }
}

async function getStandings(page) {
  return page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try { return await store.standings(); }
    finally { store.close(); }
  });
}

async function openStage(page, target) {
  await page.goto(target);
  await expect(page.locator('#start')).toBeEnabled();
  // The same tab keeps its play seat over a navigation, although the browser cancels the outgoing release.
  await expect(page.locator('#spectator-panel')).toBeHidden();
  await expect(page.locator('#start')).toBeVisible();
}

async function routeStaffPin(page) {
  await page.route('**/booth.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'Cloud9 x JetBrains booth', accent: '#c9a24a', logo: '', best: null, site: '', pin: '4821' }),
  }));
}

async function authorizeClear(page) {
  await page.locator('#staff-pin').fill('4821');
  await page.locator('#check-pin').click({ force: true });
  await expect(page.locator('#clear-board')).toBeVisible();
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

async function controlledShow(page, input = 'keyboard', expected = [1000, 0], screenshots = false, from = 0, firstAnswer = 7100, actLength = 9000, finishAt = 56100, answerLength = 3000) {
  if (trace) console.log(`[show] start ${input} ${page.url()}`);
  let elapsed = from;
  const step = async ms => { await go(page, ms); elapsed += ms; };
  if (screenshots) {
    await step(2400);
    await capture(page, '09-lantern-cue');
    await step(2250);
    await capture(page, '10-masked-dance');
  }
  for (let act = 0; act < 6; act++) {
    if (trace) console.log(`[show] ${input} act ${act + 1} ${page.url()}`);
    const answerStart = firstAnswer + actLength * act;
    await step(Math.max(0, answerStart - elapsed));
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
        if (input === 'touch') {
          const clickInfo = trace ? page.evaluate(() => new Promise(resolve => {
            document.addEventListener('click', event => {
              const target = event.target instanceof Element ? event.target.closest('[data-choose]') : null;
              resolve({ detail: event.detail, pointerType: event.pointerType, target: target?.getAttribute('data-choose') });
            }, { once: true, capture: true });
          })) : undefined;
          if (trace) console.log(`[touch] act ${act + 1} mask boxes ${JSON.stringify(await page.locator('[data-choose]').evaluateAll(nodes => nodes.map(node => {
            const { x, y, width, height } = node.getBoundingClientRect(); return { number: node.getAttribute('data-choose'), x, y, width, height };
          })))} `);
          await mark.tap({ force: true });
          if (clickInfo) console.log(`[touch] requested ${number}: ${JSON.stringify(await clickInfo)}`);
        }
        else if (input === 'pointer') {
          await mark.dispatchEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 });
          await mark.dispatchEvent('click', { bubbles: true, detail: 1, button: 0 });
        } else await mark.click({ force: true });
      }
    };
    if (input === 'touch' && act === 0) {
      await page.evaluate(() => {
        window.touchClicks = [];
        addEventListener('click', event => {
          if (event.pointerType === 'touch') window.touchClicks.push(event.detail);
        }, { passive: true });
      });
      const firstMask = await page.getByRole('button', { name: 'Mask 1', exact: true }).boundingBox();
      assert.ok(firstMask);
      const x = firstMask.x + firstMask.width / 2;
      const y = firstMask.y + firstMask.height / 2;
      await page.touchscreen.tap(x, y);
      await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 1 chosen');
      await page.touchscreen.tap(x, y);
      await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 0 chosen');
      assert.deepEqual(await page.evaluate(() => window.touchClicks), [1, 2]);
    }
    if (act === 0) {
      const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
      await page.setViewportSize({ width: 1280, height: 720 });
      await step(32);
      if (screenshots) await capture(page, 'ev-play-1280x720');
      await page.setViewportSize({ width: 1920, height: 1080 });
      await step(32);
      if (screenshots) {
        await capture(page, 'ev-play-1920x1080');
        await capture(page, '03-answer-1920', true);
      }
      await page.setViewportSize(viewport);
      await step(32);
      if (screenshots) {
        await choose(1);
        await choose(2);
        await expect(page.locator('#feedback')).toContainText('All lanterns assigned');
        await choose(1);
        await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 0 chosen');
      }
    }
    if (screenshots && act >= 4) {
      for (let i = 1; i <= size; i++) {
        await choose(i);
        await expect(page.getByRole('button', { name: `Mask ${i}`, exact: true })).toHaveAttribute('aria-pressed', 'true');
        await choose(i);
      }
    }
    if (act === 5) {
      if (screenshots) await capture(page, '04-answer-six-mobile');
      for (const [width, height] of [[844, 390], [640, 360], [540, 360], [500, 320], [1280, 600], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await step(32);
        const layout = await page.evaluate(() => {
          const box = node => {
            const { top, right, bottom, left } = node.getBoundingClientRect();
            return { top, right, bottom, left };
          };
          const inside = node => {
            const bounds = box(node);
            return bounds.top >= 0 && bounds.left >= 0 && bounds.bottom <= innerHeight && bounds.right <= innerWidth;
          };
          const masks = [...document.querySelectorAll('[data-choose]')];
          const maskBoxes = masks.map(node => ({ number: node.dataset.choose, ...box(node) }));
          const maskOverlaps = maskBoxes.flatMap((mask, index) => maskBoxes.slice(index + 1).filter(other =>
            Math.min(mask.right, other.right) - Math.max(mask.left, other.left) > 1 &&
            Math.min(mask.bottom, other.bottom) - Math.max(mask.top, other.top) > 1)
            .map(other => [mask.number, other.number]));
          return { masks: masks.filter(inside).length,
            outsideMasks: masks.filter(node => !inside(node)).map(node => ({ number: node.dataset.choose, bounds: box(node) })),
            maskOverlaps,
            confirm: inside(document.getElementById('confirm')), timer: inside(document.getElementById('timer')),
            count: inside(document.getElementById('selection-count')) };
        });
        if (trace && width === 390) console.log(`[fit] ${input} ` + JSON.stringify(await page.evaluate(() => {
          const stage = document.querySelector('#stage').getBoundingClientRect();
          const mark = document.querySelector('#marks [data-choose="3"]');
          const bounds = mark.getBoundingClientRect();
          const style = getComputedStyle(mark);
          return { stage: { top: stage.top, bottom: stage.bottom, height: stage.height }, bounds: { top: bounds.top, bottom: bounds.bottom },
            inline: mark.getAttribute('style'), lift: style.getPropertyValue('--tag-lift'), extra: style.getPropertyValue('--tag-lift-extra'),
            drop: style.getPropertyValue('--tag-drop-extra'), marginTop: style.marginTop, transform: style.transform, scrollY };
        })));
        assert.deepEqual(layout, { masks: 6, outsideMasks: [], maskOverlaps: [], confirm: true, timer: true, count: true }, width + '×' + height);
        if (screenshots) await capture(page, '16-answer-' + width + 'x' + height);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await step(32);
    }
    for (let choice = 1; choice <= choices; choice++) {
      await choose(choice);
      if (trace) console.log(`[show] ${input} act ${act + 1} mask ${choice}: ${await page.locator('#selection-count').textContent()}`);
      await expect(page.locator('#selection-count')).toHaveText(`Choose ${choices} · ${choice} chosen`);
    }
    if (act !== 3) {
      if (input === 'keyboard' && screenshots && act === 5) await page.keyboard.down('Enter');
      else if (input === 'keyboard') await page.keyboard.press('Enter');
      else if (input === 'controller') await padButton(page, 2, step);
      else if (input === 'touch') await page.locator('#confirm').tap({ force: true });
      else await page.locator('#confirm').click({ force: true });
      await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
    }
    await step(answerLength + 10 + answerStart - elapsed);
    await expect(page.locator('[data-choose]')).toHaveCount(0);
    if (screenshots && act === 0) await capture(page, '05-reveal');
    if (act === 4) {
      await page.setViewportSize({ width: 390, height: 844 });
      await step(32);
      await expect(page.locator('#stage')).toBeVisible();
    }
  }
  if (trace) console.log(`[show] end ${input} ${page.url()}`);
  await go(page, finishAt - elapsed);
  await expect(page.locator('#results-panel')).toBeVisible();
  const points = Number((await page.locator('#result-points').innerText()).replace(/[^0-9]/g, ''));
  assert.ok(points >= expected[1] && points <= expected[0], `Score ${points} outside expected bounds`);
  if (screenshots) {
    await expect(page.locator('#playbill-qr-wrap')).toBeVisible();
    await expect(page.locator('#initials')).toBeVisible();
    await page.setViewportSize({ width: 1920, height: 1080 });
    await capture(page, '06-playbill-1920', true);
    await checkPlaybillFit(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const ticket = await page.evaluate(() => {
      const elements = ['result-title', 'result-points', 'result-rank', 'again'].map(id => {
        const { top, bottom } = document.getElementById(id).getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
      });
      const stage = document.querySelector('#stage').getBoundingClientRect();
      const panel = document.querySelector('#results-panel').getBoundingClientRect();
      return { elements, stacked: stage.bottom <= panel.top + 1, overflow: document.documentElement.scrollWidth > innerWidth };
    });
    assert.deepEqual(ticket, { elements: [true, true, true, true], stacked: true, overflow: false });
    await capture(page, '17-playbill-390x844');
    await page.setViewportSize({ width: 390, height: 844 });
  }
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
    const expected = document.documentElement.dataset.plates === 'local' ? 'local' : 'drawn';
    if (expected === 'local') {
      for (let n = 0; n < 200 && canvas.dataset.art !== expected; n++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
      }
      if (canvas.dataset.art !== expected) throw new Error('Check the decoded stage set');
    }
    function render(dance, phase, time=.51) {
      art.draw(stageFrame(dance, phase, time), 2.7);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    function difference(a, b) {
      let bytes = 0;
      for (let i = 0; i < a.length; i++) bytes += Number(a[i] !== b[i]);
      return bytes;
    }
    const comparisons = [];
    for (const quiet of [false, true]) {
      art.setQuiet(quiet);
      for (let i = 0; i < 6; i++) {
        const options = { motif: 1, shift: 1, offset: 0 };
        const a = makeDance(i, { ...options, cue: 0 });
        const b = makeDance(i, { ...options, cue: 1 });
        const cut = a.act.lastCut, w = .4*(1-cut)-.0625;
        for (const time of [...Array.from({length:17},(_,n)=>n/16),cut,cut+w,.875-w,.99999]) {
          const frame = render(a,'track',time);
          if (difference(frame,render(b,'track',time)) || difference(frame,render(a,'track',time)))
            throw Error('Tracking changed with cue or replay at '+i+' / '+time);
        }
        comparisons.push({
          quiet, art: canvas.dataset.art,
          cue: difference(render(a, 'cue'), render(b, 'cue')),
          track: difference(render(a, 'track'), render(b, 'track')),
          repeatedTrack: difference(render(a, 'track'), render(a, 'track')),
          answer: difference(render(a, 'answer'), render(b, 'answer')),
          labels: JSON.stringify(maskLabels(a)) === JSON.stringify(maskLabels(b)),
        });
      }
    }
    canvas.remove();
    return comparisons;
  });
}

async function probeMarquee(board) {
  await board.goto(url + '?marquee');
  await board.evaluate(async () => {
    const { BoothStore, boardKey, localDay, ticketKey } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try {
      const owner = 'marquee-fixture';
      if (!await store.claim(owner)) throw new Error('Unable to claim the disposable fixture seat');
      const day = localDay();
      for (let index = 0; index < 10; index++) {
        const entry = { key: ticketKey(day, 'fixture-' + index), board: boardKey(day), day,
          finish: Date.now() + index, alias: 'Golden Plover ' + (800 + index),
          points: 1000 - index * 100, hits: 10 - index, perfect: 0 };
        if (await store.seal(owner, { entry, seed: '0'.repeat(24), log: [] }) !== 'saved') {
          throw new Error('Synthetic board fixture did not save');
        }
      }
      await store.relinquish(owner);
      window.dispatchEvent(new Event('focus'));
    } finally { store.close(); }
  });
  await expect(board.locator('#full-leaders li')).toHaveCount(10);
  const extents = async () => board.evaluate(() => {
    const rows = [...document.querySelectorAll('#full-leaders li')].map(row => row.getBoundingClientRect());
    const footer = document.querySelector('.marquee-board footer').getBoundingClientRect();
    return { visible: rows.filter(row => row.top >= 0 && row.bottom <= innerHeight).length,
      firstTop: rows.at(0).top, lastBottom: rows.at(-1).bottom, footerBottom: footer.bottom, height: innerHeight };
  });
  const compact = await extents();
  assert.equal(compact.visible, 10, JSON.stringify(compact));
  assert.ok(compact.footerBottom <= compact.height, JSON.stringify(compact));
  await capture(board, '12-marquee-ten-720');
  await board.evaluate(() => {
    const channel = new BroadcastChannel('mask-parade-marquee');
    channel.postMessage({ type: 'curtain', until: Date.now() + 1950 });
    channel.close();
  });
  await expect(board.locator('#marquee-cue')).toBeVisible();
  const cue = await extents();
  assert.equal(cue.visible, 10, JSON.stringify(cue));
  assert.ok(cue.footerBottom <= cue.height, JSON.stringify(cue));
  assert.ok(Math.abs(cue.firstTop - compact.firstTop) < .25, JSON.stringify({ compact, cue }));
  await capture(board, '13-marquee-cue-720');
  await board.setViewportSize({ width: 1280, height: 600 });
  const short = await extents();
  assert.equal(short.visible, 10, JSON.stringify(short));
  assert.ok(short.footerBottom <= short.height, JSON.stringify(short));
  await board.setViewportSize({ width: 1920, height: 1080 });
  const large = await extents();
  assert.equal(large.visible, 10, JSON.stringify(large));
  assert.ok(large.footerBottom <= large.height, JSON.stringify(large));
  await board.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    window.restoreStandings = BoothStore.prototype.standings;
    BoothStore.prototype.standings = async () => { throw new Error('Induced board read failure'); };
    window.dispatchEvent(new Event('focus'));
  });
  await expect(board.locator('#marquee-empty')).toContainText('unavailable');
  await expect(board.locator('#full-leaders li')).toHaveCount(0);
  assert.ok(!await board.locator('#marquee-total').isVisible() ||
    !/\d/.test(await board.locator('#marquee-total').textContent()));
  await board.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    BoothStore.prototype.standings = window.restoreStandings;
    window.dispatchEvent(new Event('focus'));
  });
  await expect(board.locator('#full-leaders li')).toHaveCount(10);
  return { compact, cue, short, large };
}

async function probeInputDeadline(page) {
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await stopClock(page, 190);
  await page.locator('#start').click({ force: true });
  await go(page, 7210);
  await page.evaluate(() => {
    window.testPad = { index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] });
  });
  await go(page, 40);
  await padButton(page, 15, ms => go(page, ms));
  const focus = await page.evaluate(() => {
    const element = document.activeElement;
    return { floor: element.dataset.choose, outline: getComputedStyle(element).outlineStyle };
  });
  const focusState = await page.evaluate(() => ({ phase: document.getElementById('phase-title').textContent,
    choices: document.querySelectorAll('[data-choose]').length, screen: document.getElementById('game').dataset.screen }));
  assert.deepEqual(focus, { floor: '1', outline: 'solid' }, JSON.stringify(focusState));
  await capture(page, '14-pad-focus-after-mouse');
  await go(page, 9900 - (7210 + 40 + 2 * 37));
  await page.evaluate(() => {
    const base = performance.now();
    const prior = Object.getOwnPropertyDescriptor(performance, 'now');
    window.deadlineReads = [];
    Object.defineProperty(performance, 'now', { configurable: true, value: () => {
      const delta = window.deadlineReads.length < 2 ? 99.9 : 100.1;
      window.deadlineReads.push(delta);
      return base + delta;
    } });
    window.restoreClock = () => {
      if (prior) Object.defineProperty(performance, 'now', prior);
      else delete performance.now;
    };
  });
  await page.keyboard.press('1');
  const samples = await page.evaluate(() => { window.restoreClock(); return window.deadlineReads; });
  await go(page, 140);
  await expect(page.locator('#length-state')).toHaveText('reveal');
  await expect(page.locator('#phase-title')).toHaveText('Bravo!');
  await expect(page.locator('[data-choose]')).toHaveCount(0);
  await expect(page.locator('#points')).toHaveText('100');
  assert.deepEqual(samples, [99.9, 99.9]);
  await capture(page, '15-deadline-reveal');
  await go(page, 46060);
  await expect(page.locator('#result-rank')).toHaveText('#1');
  const saved = await page.evaluate(async () => {
    const { DB_NAME } = await import('/booth/store.js');
    const { replayPerformance } = await import('/dance/paths.js');
    const { Show } = await import('/play/phases.js');
    const audit = await new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const read = db.transaction('staff').objectStore('staff').getAll();
        read.onerror = () => { db.close(); reject(read.error); };
        read.onsuccess = () => { db.close(); resolve(read.result); };
      };
    });
    if (audit.length !== 1) throw new Error('Expected exactly one sealed staff log');
    const [{ seed, day, log }] = audit;
    const replay = new Show(replayPerformance(seed), 'ranked', 0, 'replay', day);
    const pick = log.find(event => event.action === 'pick');
    const move = replay.toggle(pick.floor, pick.act + '-answer', pick.ms);
    replay.advance(56000);
    return { loggedPickMs: pick.ms, replayMove: move, replayPoints: replay.summary().points };
  });
  assert.deepEqual(saved, { loggedPickMs: 9999, replayMove: 'picked', replayPoints: 100 });
  await page.evaluate(async () => {
    const { TheatreSound } = await import('/play/sound.js');
    const { stop, phase } = TheatreSound.prototype;
    window.restartCues = [];
    TheatreSound.prototype.stop = function () {
      window.restartCues.push('stop');
      return stop.call(this);
    };
    TheatreSound.prototype.phase = function (name, hits) {
      window.restartCues.push(name);
      return phase.call(this, name, hits);
    };
  });
  await page.locator('#again').click({ force: true });
  await expect.poll(() => page.evaluate(() => window.restartCues)).toEqual(['stop', 'curtain']);
  await page.evaluate(async () => {
    const { BoothStore, LEASE_MS } = await import('/booth/store.js');
    const probe = await BoothStore.open();
    try {
      if (!await probe.claim('replacement-active-seat', Date.now() + LEASE_MS + 500)) {
        throw new Error('Could not simulate a replacement tab taking the play seat');
      }
    } finally { probe.close(); }
  });
  await go(page, 1550);
  await expect(page.locator('#spectator-panel')).toBeVisible();
  await expect(page.locator('#announcer')).toContainText('The play seat moved to another tab');
  return { focus, samples, points: 100, saved };
}

async function probePlaybill(page, scenario) {
  const late = scenario === 'rollover' || scenario === 'renewal';
  const before = new Date(late ? '2026-12-13T23:59:01-05:00' : '2026-12-13T23:59:30-05:00');
  await page.clock.install({ time: before });
  await page.clock.pauseAt(new Date(+before + 250));
  await openStage(page, url);
  if (scenario === 'lookup') {
    await page.evaluate(async () => {
      const { BoothStore } = await import('/booth/store.js');
      const standings = BoothStore.prototype.standings;
      BoothStore.prototype.standings = function(day) {
        if (day === '2026-12-13') return Promise.reject(new Error('Injected prior-day lookup'));
        return standings.apply(this, arguments);
      };
    });
  }
  await page.locator('#start').click({ force: true });
  await go(page, 2400);
  if (scenario === 'focus') {
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(page.getByRole('dialog')).toContainText('lost focus');
    await go(page, 400);
    await page.getByRole('button', { name: 'Resume as practice' }).click({ force: true });
    await expect(page.locator('#play-mode')).toContainText('Unranked');
  }
  await go(page, 4800);
  await expect(page.locator('[data-choose]')).toHaveCount(4);
  await page.keyboard.press('1');
  await go(page, 48900);
  await expect(page.locator('#results-panel')).toBeVisible();
  const day = page.locator('#result-day');
  const note = page.locator('#result-note');
  if (scenario === 'focus') {
    await expect(note).toHaveText('Unranked. The play window lost focus.');
    await expect(day).toHaveText('Daily place');
  } else {
    if (scenario === 'lookup') await expect(note).toContainText('Score saved locally');
    else await expect(page.locator('#result-rank')).toHaveText('#1');
    if (late) {
      await expect(day).toHaveText('Daily place');
      if (scenario === 'renewal') {
        await page.evaluate(async () => {
          const { BoothStore } = await import('/booth/store.js');
          const claim = BoothStore.prototype.claim;
          BoothStore.prototype.claim = function () {
            BoothStore.prototype.claim = claim;
            window.lostOnDay = new Date().getDate();
            throw new Error('Injected renewal outage after seal');
          };
        });
      }
      await go(page, 4800);
      if (scenario === 'renewal') {
        assert.equal(await page.evaluate(() => window.lostOnDay), 13);
        await expect(page.locator('#result-rank')).toHaveText('#1');
      }
    }
    await expect(day).toHaveText('Place on 2026-12-13');
  }
  assert.equal((await getStandings(page)).length, 0);
  const count = await page.evaluate(async () => {
    const { DB_NAME } = await import('/booth/store.js');
    return await new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME);
      open.onsuccess = () => {
        const db = open.result;
        const req = db.transaction('results').objectStore('results').getAll();
        req.onsuccess = () => resolve(req.result.filter(row => row.day === '2026-12-13').length);
        req.onerror = () => reject(req.error);
        db.close();
      };
      open.onerror = () => reject(open.error);
    });
  });
  assert.equal(count, scenario === 'focus' ? 0 : 1);
  await capture(page, 'playbill-' + scenario);
  await go(page, late ? 10300 : 15100);
  await expect(page.locator('#title-panel')).toBeVisible();
}

async function probeClearAcrossMidnight(page) {
  const before = new Date('2026-12-13T23:57:00-05:00');
  await routeStaffPin(page);
  await page.clock.install({ time: before });
  await page.clock.pauseAt(new Date(+before + 250));
  await openStage(page, operatorUrl);
  await page.locator('#settings').click({ force: true });
  await authorizeClear(page);
  await page.locator('#clear-board').click({ force: true });
  await page.clock.setSystemTime(new Date('2026-12-14T00:01:00-05:00'));
  await go(page, 1550);
  await page.evaluate(async () => {
    const { DB_NAME, boardKey, localDay, ticketKey } = await import('/booth/store.js');
    const day = localDay();
    await new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('results', 'readwrite');
        tx.objectStore('results').add({ key: ticketKey(day, 'after-midnight'), board: boardKey(day), day,
          finish: Date.now(), alias: 'Ivory Lark 700', points: 700, hits: 7, perfect: 4 });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  });
  await page.getByRole('button', { name: 'Clear today’s scores', exact: true }).click({ force: true });
  await expect(page.getByRole('dialog')).toContainText('The booth day changed');
  assert.deepEqual((await getStandings(page)).map(place => place.points), [700]);
  await page.getByRole('button', { name: 'Close', exact: true }).click({ force: true });
  await page.locator('#settings').click({ force: true });
  await authorizeClear(page);
  await page.locator('#clear-board').click({ force: true });
  await page.getByRole('button', { name: 'Clear today’s scores', exact: true }).click({ force: true });
  await expect(page.getByRole('dialog')).toBeHidden();
  assert.equal((await getStandings(page)).length, 0);
}

async function probePurgeRecovery(page) {
  // Continue the paused Bogotá clock from the clear-dialog test on December 14.
  await openStage(page, url);
  const staff = (seed = false) => page.evaluate(async seed => {
    const { DB_NAME, ticketKey } = await import('/booth/store.js');
    return new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('staff', seed ? 'readwrite' : 'readonly');
        const store = tx.objectStore('staff');
        const day = '2026-12-14';
        const key = ticketKey(day, 'retention-probe');
        if (seed) store.add({ key, day, seed: '0'.repeat(24), log: [] });
        const read = store.count(key);
        tx.oncomplete = () => { db.close(); resolve(read.result); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }, seed);
  assert.equal(await staff(true), 1);
  await page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const purge = BoothStore.prototype.purge;
    window.purgeAttempts = 0;
    BoothStore.prototype.purge = async function (...args) {
      if (++window.purgeAttempts === 1) throw new Error('Induced midnight cleanup failure');
      return purge.apply(this, args);
    };
  });
  await page.clock.setSystemTime(new Date('2026-12-15T00:01:00-05:00'));
  await go(page, 1250);
  await expect.poll(() => page.evaluate(() => window.purgeAttempts)).toBe(1);
  assert.equal(await staff(), 1);
  await go(page, 1250);
  await expect.poll(() => staff()).toBe(0);
  await go(page, 1250);
  assert.equal(await page.evaluate(() => window.purgeAttempts), 2);

  // A temporarily blocked database at startup must recover without another rollover.
  assert.equal(await staff(true), 1);
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    window.blockOpening = true;
    IDBFactory.prototype.open = function (...args) {
      if (window.blockOpening) throw new DOMException('Induced startup block', 'SecurityError');
      return open.apply(this, args);
    };
  });
  await page.reload();
  await expect(page.locator('#load-state')).toContainText('Local scores are unavailable');
  await page.evaluate(() => { window.blockOpening = false; });
  assert.equal(await staff(), 1);
  await go(page, 1550);
  await expect.poll(() => staff()).toBe(0);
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
      // A marquee must refuse even an otherwise valid lease and date.
      try {
        await first.clearDay(day, 'first');
        checks.push('marquee cleared the board');
      } catch (reason) {
        if (reason.name !== 'NotAllowedError') throw reason;
      }
      if ((await first.standings(day)).length !== 2) checks.push('marquee changed the board');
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
      await first.purge(tomorrow);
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

async function perfectWiredShow(page, start = '#start') {
  const answers = await page.evaluate(async () => {
    const { makePerformance } = await import('/dance/paths.js');
    const previous = localStorage.getItem('mask-parade-motifs')?.split('/')[1] ?? '';
    return makePerformance(previous, () => 0).dances.map(dance => dance.answer);
  });
  await page.locator(start).click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  let elapsed = 0;
  for (let act = 0; act < 6; act++) {
    const answerStart = 7001 + 9000 * act;
    await go(page, answerStart - elapsed);
    elapsed = answerStart;
    await expect(page.locator('[data-choose]')).toHaveCount(act < 2 ? 4 : act < 4 ? 5 : 6);
    for (const number of answers[act]) await page.keyboard.press(String(number));
    await page.keyboard.press('Enter');
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  }
  await go(page, 56000 + 100 - elapsed);
  await expect(page.locator('#results-panel')).toBeVisible();
  await expect(page.locator('#result-perfect')).toHaveText('6 / 6');
  return Number((await page.locator('#result-points').innerText()).replace(/[^0-9]/g, ''));
}

// A guest or a judge can reload the page, also in the middle of a show. The same tab keeps the play seat.
// A copy of the tab gets no seat while the first tab lives. When the first tab is closed, the copy takes the seat by itself.
async function probeSeat(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  const issues = [];
  monitor(page, issues);
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#start').click();
  await expect(page.locator('#game')).toHaveAttribute('data-screen', 'show');
  await page.reload();
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#spectator-panel'), 'a reload keeps the play seat').toBeHidden({ timeout: 1000 });
  await expect(page.locator('#start')).toBeVisible();
  const [copy] = await Promise.all([context.waitForEvent('page'), page.evaluate(() => { window.open(location.href); })]);
  monitor(copy, issues);
  await expect(copy.locator('#spectator-panel'), 'a copy of the tab gets no seat').toBeVisible();
  await page.close();
  await expect(copy.locator('#start'), 'the copy takes the free seat by itself').toBeVisible({ timeout: 12000 });
  assert.deepEqual(issues, []);
  await context.close();
}

function readQr(matrixPath, link) {
  const said = execFileSync('python', ['-I', 'tests/qr_decode_check.py', matrixPath, link], { encoding: 'utf8' }).trim();
  if (said === 'SKIP no cv2') console.log('SKIP: reading the QR code needs OpenCV for Python (python -m pip install opencv-python).');
  else assert.equal(said, 'OK');
}

async function probeBoothWiring(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const outbound = [];
  await context.route('**/*', route => {
    if (route.request().url().startsWith(url)) return route.continue();
    outbound.push(route.request().url());
    return route.abort();
  });
  await stableChoreography(context);
  const page = await context.newPage();
  const issues = [];
  monitor(page, issues);
  await page.goto(url);
  assert.ok(await page.evaluate(() => document.styleSheets[0].cssRules.length > 0 && getComputedStyle(document.getElementById("start")).display !== "inline"), "stylesheet parsed and applied");
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#booth-name')).toHaveText('Cloud9 x JetBrains booth');
  await page.setViewportSize({ width: 360, height: 800 });
  assert.ok(await page.locator('#title-panel').evaluate(panel => panel.scrollWidth <= panel.clientWidth));
  await capture(page, 'booth-title-360');
  await page.setViewportSize({ width: 1280, height: 720 });
  assert.ok(await page.locator('#title-panel').evaluate(panel => panel.scrollWidth <= panel.clientWidth));
  await stopClock(page);
  const points = await perfectWiredShow(page);
  await expect(page.locator('#result-hits')).toHaveText('10 / 10');
  await expect(page.locator('#playbill-qr')).toBeVisible();
  await expect(page.locator('#initials')).toBeVisible();
  // Everything a guest needs on the score screen is on screen with no scrolling, at four common booth sizes.
  for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const seen = await page.evaluate(() => {
      const ids = ['initials', 'playbill-qr', 'again', 'reset-seconds'];
      const pts = document.getElementById('result-points'); const panel = document.getElementById('results-panel');
      return { scrolled: scrollY, pointsInside: pts.scrollWidth <= panel.clientWidth && pts.getBoundingClientRect().right <= panel.getBoundingClientRect().right, hits: Object.fromEntries(ids.map(id => {
        const box = document.getElementById(id).getBoundingClientRect();
        return [id, box.width > 0 && box.top >= 0 && box.left >= 0 && box.bottom <= innerHeight && box.right <= innerWidth];
      })) };
    });
    assert.deepEqual(seen, { scrolled: 0, pointsInside: true, hits: { initials: true, 'playbill-qr': true, again: true, 'reset-seconds': true } }, `score screen fit at ${width}x${height}`);
    await capture(page, `score-fit-${width}x${height}`);
    const ratio = await qrDotRatio(page);
    assert.ok(ratio <= 1.2, `the dots of the QR code differ by ${ratio.toFixed(2)} times at ${width}x${height}`);
  }
  await page.setViewportSize({ width: 360, height: 844 });
  const resultFit = await page.evaluate(() => {
    const panel = document.getElementById('results-panel');
    const bounds = panel.getBoundingClientRect();
    const contained = ['playbill-qr-wrap', 'initials', 'playbill-best'].every(id => {
      const element = document.getElementById(id);
      if (getComputedStyle(element).display === 'none') return true;
      const box = element.getBoundingClientRect();
      return box.left >= bounds.left && box.right <= bounds.right;
    });
    return { noOverflow: panel.scrollWidth <= panel.clientWidth, contained };
  });
  assert.deepEqual(resultFit, { noOverflow: true, contained: true });
  await capture(page, 'booth-results-360');
  await page.setViewportSize({ width: 640, height: 360 });
  const compactResult = await page.evaluate(() => ({
    elements: ['result-title', 'result-points', 'result-rank', 'again'].map(id => {
      const { top, bottom } = document.getElementById(id).getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight;
    }),
    stage: getComputedStyle(document.querySelector('.stage-side')).display,
  }));
  assert.deepEqual(compactResult, { elements: [true, true, true, true], stage: 'none' });
  await capture(page, 'booth-results-640x360');
  await page.setViewportSize({ width: 1280, height: 720 });
  const qr = page.locator('#playbill-qr');
  const qrState = await qr.evaluate(canvas => {
    const bounds = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let nonWhite = 0;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index] < 245 || pixels[index + 1] < 245 || pixels[index + 2] < 245) nonWhite++;
    }
    return { width: bounds.width, height: bounds.height, nonWhite,
      link: canvas.dataset.link, matrix: canvas.dataset.matrix };
  });
  assert.ok(qrState.width >= 120 && qrState.height >= 120, JSON.stringify(qrState));
  assert.ok(qrState.nonWhite > 0, 'QR canvas must contain dark modules');
  assert.ok(qrState.link && qrState.matrix, 'QR canvas must expose the link and module matrix');
  const matrixPath = `${evidence}/playbill-matrix.txt`;
  await writeFile(matrixPath, qrState.matrix + '\n');
  readQr(matrixPath, qrState.link);
  const original = await getStandings(page);
  assert.equal(original.length, 1);
  const randomAlias = original[0].alias;
  const savedKey = original[0].key;
  const input = page.locator('#initials-input');
  await expect(input).toBeVisible();
  await input.fill('a1b2c');
  await expect(input).toHaveValue('ABC');
  await page.keyboard.press('1');
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(page.locator('#results-panel')).toBeVisible();
  assert.equal(Number((await page.locator('#result-points').innerText()).replace(/[^0-9]/g, '')), points);
  // Enter saved the initials and did not start a new show.
  await expect(page.locator('#result-note')).toHaveText('ABC');
  await expect(page.locator('#playbill-qr')).toHaveAttribute('data-link', /who=ABC/u);
  const updatedQr = await qr.evaluate(canvas => ({ link: canvas.dataset.link, matrix: canvas.dataset.matrix }));
  assert.ok(updatedQr.link && updatedQr.matrix);
  await writeFile(matrixPath, updatedQr.matrix + '\n');
  readQr(matrixPath, updatedQr.link);
  const updated = await getStandings(page);
  assert.equal(updated[0].key, savedKey, 'changing initials must preserve the ticket key');
  assert.equal(updated[0].alias, 'ABC');

  const fileContext = await browser.newContext();
  const fileBill = await fileContext.newPage();
  const fileUrl = new URL('../dist/playbill.html', import.meta.url).href;
  await fileBill.goto(fileUrl + updatedQr.link.slice(updatedQr.link.indexOf('#')));
  await expect(fileBill.locator('#playbill-content')).toBeVisible();
  await expect(fileBill.locator('#playbill-alias')).toHaveText('ABC');
  assert.equal(Number((await fileBill.locator('#playbill-points').innerText()).replace(/[^0-9]/g, '')), points);
  await fileContext.close();

  const board = await context.newPage();
  monitor(board, issues);
  await board.goto(url + '?marquee');
  await expect(board.locator('#full-leaders')).toContainText('ABC');
  await expect(board.locator('#marquee-booth')).toHaveText('Cloud9 x JetBrains booth');
  await board.setViewportSize({ width: 360, height: 844 });
  assert.ok(await board.locator('#marquee-booth').evaluate(element => {
    const box = element.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth;
  }));

  const configured = await context.newPage();
  await configured.route('**/booth.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'Configured booth', accent: '#123456', logo: 'missing-logo.png', best: 725, site: '', pin: '' }),
  }));
  await configured.goto(url);
  await expect(configured.locator('#booth-name')).toHaveText('Configured booth');
  await expect(configured.locator('#booth-best')).toHaveText('Score to beat 725');
  await expect(configured.locator('#playbill-best')).toHaveText('Score to beat 725');
  await expect(configured.locator('#booth-mark')).toHaveAttribute('data-logo-failed', 'missing-logo.png');
  await expect(configured.locator('#booth-mark img')).toHaveCount(0);
  assert.equal(await configured.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--booth-accent').trim()), '#123456');

  const billRequests = [];
  const localAssets = [
    '/playbill.html', '/playbill.js', '/style.css', '/booth.json', '/arena-bg.jpg',
    '/fonts/Teko-500.woff2', '/fonts/Teko-600.woff2', '/fonts/Teko-700.woff2',
    '/fonts/Rajdhani-500.woff2', '/fonts/Rajdhani-600.woff2', '/fonts/Rajdhani-700.woff2',
  ];
  // The test tool tells every tab that it is in front. A second stage in front would ask for the seat of the stage below.
  await configured.close();
  const bill = await context.newPage();
  monitor(bill, issues);
  await bill.route('**/*', async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin === new URL(url).origin && localAssets.includes(requestUrl.pathname)) {
      await route.continue();
      return;
    }
    await setTimeout(350);
    await route.abort('internetdisconnected');
  });
  bill.on('request', request => billRequests.push(new URL(request.url()).pathname));
  await bill.route('**/booth.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'Configured playbill booth', accent: '#c9a24a', logo: '', best: 1250, site: '', pin: '' }),
  }));
  await bill.goto(updatedQr.link);
  await expect(bill.locator('#playbill-content')).toBeVisible();
  await expect(bill.locator('#playbill-title')).toHaveText('Mask Parade playbill');
  assert.equal(Number((await bill.locator('#playbill-points').innerText()).replace(/[^0-9]/g, '')), points);
  await expect(bill.locator('#playbill-alias')).toHaveText('ABC');
  await expect(bill.locator('#playbill-booth')).toHaveText('Configured playbill booth');
  await expect(bill.locator('#playbill-best')).toHaveText('Score to beat 1,250');
  // Guests open this page on a phone from the QR code. It keeps the layout it had before the stage layout was added: the
  // boxes of the page, the header and the sheet (left, top, width, height) sit where they sit on main, commit 2138992,
  // within 1 px, with the same fixed card and the same booth. The header never covers the heading of the sheet and is as
  // wide as the sheet. The stage layout is for the pages that ask for it with data-layout="bleed", this page does not.
  const mainBoxes = {
    '360x640': {main: [0,0,360,1029.7], header: [16,0,328,104], sheet: [16,126.4,328,871.3]},
    '390x844': {main: [0,0,390,1029.7], header: [16,0,358,104], sheet: [16,126.4,358,871.3]},
    '844x390': {main: [0,0,844,933.5], header: [21.9,0,800.1,104], sheet: [21.9,137.8,800.1,763.8]},
    '768x1024': {main: [0,0,768,914.1], header: [20,0,728.1,104], sheet: [20,134.7,728.1,747.4]},
    '1000x800': {main: [70,0,860,973.5], header: [96,0,808,104], sheet: [96,144,808,797.5]},
    '1280x720': {main: [210,0,860,1061.9], header: [243.3,0,793.5,104], sheet: [243.3,148.8,793.5,881.1]},
    '1920x1080': {main: [530,0,860,1067.3], header: [573,0,774,104], sheet: [573,148.8,774,886.5]},
    '2560x1080': {main: [850,0,860,1067.3], header: [893,0,774,104], sheet: [893,148.8,774,886.5]},
  };
  const billSize = bill.viewportSize();
  for (const [size, expected] of Object.entries(mainBoxes)) {
    const [width, height] = size.split('x').map(Number);
    await bill.setViewportSize({ width, height });
    await bill.goto(url + 'playbill.html#ver=1&day=2026-12-20&who=ABC&pts=1070&bon=170&hit=9&prf=5&ms=5400&fnd=1,1,2,2,1,2');
    await expect(bill.locator('#playbill-content')).toBeVisible();
    await bill.evaluate(() => document.fonts.ready);
    await setTimeout(300);
    const { boxes, covered, left, right } = await bill.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const rect = selector => { const b = box(selector); return [b.left, b.top + scrollY, b.width, b.height]; };
      const header = box('.mast'), sheet = box('.playbill-sheet');
      return {
        boxes: { main: rect('main'), header: rect('.mast'), sheet: rect('.playbill-sheet') },
        covered: ['.playbill-sheet .eyebrow', '#playbill-title'].filter(selector => {
          const text = box(selector);
          return Math.min(header.bottom, text.bottom) - Math.max(header.top, text.top) > 1 &&
            Math.min(header.right, text.right) - Math.max(header.left, text.left) > 1;
        }),
        left: header.left - sheet.left, right: header.right - sheet.right,
      };
    });
    for (const part of ['main', 'header', 'sheet']) {
      boxes[part].forEach((value, index) => assert.ok(Math.abs(value - expected[part][index]) <= 1,
        `The playbill ${part} at ${size} is not where it is on main: ${boxes[part].map(n => n.toFixed(1))} against ${expected[part]}`));
    }
    assert.deepEqual(covered, [], `The header covers the playbill heading at ${size}`);
    assert.ok(Math.abs(left) <= 1 && Math.abs(right) <= 1,
      `The header is not as wide as the sheet at ${size}: its edges are ${left.toFixed(1)} and ${right.toFixed(1)} px off`);
  }
  await bill.setViewportSize(billSize);
  await bill.goto(url + 'playbill.html#ver=9');
  await bill.reload();
  await expect(bill.locator('#playbill-invalid')).toBeVisible();
  await expect(bill.locator('#playbill-content')).toBeHidden();
  await setTimeout(400);
  assert.ok(billRequests.includes('/booth.json'));
  assert.ok(billRequests.includes('/style.css'));
  assert.ok(billRequests.includes('/playbill.js'));
  assert.ok(billRequests.includes('/playbill.html'));
  assert.ok(billRequests.every(path => localAssets.includes(path)), billRequests.join(', '));

  const secondPoints = await perfectWiredShow(page, '#again');
  assert.equal(secondPoints, points);
  await expect(page.locator('#initials')).toBeVisible();
  const secondRandomAlias = await page.locator('#result-note').textContent();
  assert.ok(secondRandomAlias && secondRandomAlias !== 'ABC');
  await go(page, 10001);
  await expect(page.locator('#initials')).toBeHidden();
  await expect(page.locator('#result-note')).toHaveText(secondRandomAlias);
  const secondEntry = (await getStandings(page)).find(entry => entry.key !== savedKey);
  assert.ok(secondEntry);
  assert.notEqual(secondEntry.alias, 'ABC');
  assert.deepEqual(issues, []);
  assert.deepEqual(outbound, []);
  await context.close();

  const pinContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await pinContext.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  await stableChoreography(pinContext);
  const operator = await pinContext.newPage();
  const pinIssues = [];
  monitor(operator, pinIssues);
  let staffPin = '';
  await operator.route('**/booth.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'Cloud9 x JetBrains booth', accent: '#c9a24a', logo: '', best: null, site: '', pin: staffPin }),
  }));
  await operator.goto(operatorUrl);
  await expect(operator.locator('#start')).toBeEnabled();
  await stopClock(operator);
  await operator.locator('#settings').click();
  await expect(operator.locator('#clear-board')).toBeHidden();
  const pin = operator.locator('#staff-pin');
  await operator.evaluate(async () => {
    const { BoothStore, boardKey, localDay, ticketKey } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try {
      const day = localDay();
      const tx = store.db.transaction('results', 'readwrite');
      tx.objectStore('results').add({ key: ticketKey(day, 'pin-guard'), board: boardKey(day), day,
        finish: Date.now(), alias: 'Ivory Lark 700', points: 100, answerMs: 500, bonus: 0, hits: 1, perfect: 0 });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
    } finally { store.close(); }
  });
  await operator.locator('#check-pin').click();
  await expect(operator.locator('#pin-message')).toHaveText('Set a staff PIN in booth.json to clear the board.');
  assert.equal((await getStandings(operator)).length, 1);
  staffPin = '4821';
  await operator.reload();
  await expect(operator.locator('#start')).toBeEnabled();
  await operator.bringToFront();
  await expect(operator.locator('#spectator-panel'), 'a reload keeps the play seat').toBeHidden();
  await operator.locator('#settings').click();
  for (let attempt = 0; attempt < 2; attempt++) {
    await pin.fill('0000');
    await operator.locator('#check-pin').click();
    await expect(operator.locator('#pin-message')).toHaveText('That PIN is not right.');
  }
  await pin.fill('0000');
  await operator.locator('#check-pin').click();
  await expect(operator.locator('#pin-message')).toHaveText('Too many tries. Wait 45 seconds.');
  assert.equal((await getStandings(operator)).length, 1);
  await go(operator, 45001);
  await pin.fill('4821');
  await pin.press('Enter');
  await expect(operator.getByRole('dialog')).toBeVisible();
  await expect(operator.locator('#clear-board')).toBeVisible();
  await expect(operator.locator('#clear-board')).toBeEnabled();
  assert.equal((await getStandings(operator)).length, 1);
  await operator.locator('#clear-board').click();
  await expect(operator.getByRole('dialog')).toContainText('Clear the daily board?');
  await operator.getByRole('button', { name: 'Clear today’s scores', exact: true }).click();
  await expect(operator.getByRole('dialog')).toBeHidden();
  await expect(operator.locator('#home-leaders li')).toHaveCount(0);
  assert.equal((await getStandings(operator)).length, 0);
  await expect(operator.locator('#settings')).toHaveText('Operator settings');
  await pinContext.close();
  assert.deepEqual(pinIssues, []);
  const practiceContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await practiceContext.route('**/*', route => route.request().url().startsWith(url) ? route.continue() : route.abort());
  await stableChoreography(practiceContext);
  const practice = await practiceContext.newPage();
  const practiceIssues = [];
  monitor(practice, practiceIssues);
  await practice.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked by operator', 'SecurityError'); } });
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Blocked by operator', 'SecurityError'); } });
    Object.defineProperty(window, 'BroadcastChannel', { value: class { constructor() { throw new Error('Channel unavailable'); } } });
  });
  await practice.goto(url);
  await expect(practice.locator('#load-state')).toContainText('Local scores are unavailable');
  await stopClock(practice);
  await practice.locator('#practice').click({ force: true });
  await expect(practice.locator('#phase-title')).toHaveText('Places, please');
  const practicePoints = await controlledShow(practice, 'keyboard', [1000, 0], false, 0, 10100, 14800, 90800, 5200);
  await expect(practice.locator('#playbill-qr-wrap')).toBeHidden();
  await expect(practice.locator('#initials')).toBeHidden();
  await go(practice, 15010);
  await practice.locator('#start').click({ force: true });
  await expect(practice.locator('#play-mode')).toHaveText('Temporary results');
  const temporaryPoints = await controlledShow(practice);
  await expect(practice.locator('#playbill-qr-wrap')).toBeVisible();
  await expect(practice.locator('#initials')).toBeHidden();
  await practiceContext.close();
  assert.deepEqual(practiceIssues, []);
  return { points, qrPixels: qrState.nonWhite, qrSize: qrState.width, requests: billRequests, initials: 'ABC', pin: '4821', practicePoints, temporaryPoints };
}

try {
  await Promise.all([reachServer(), (async () => {
    browser = await chromium.launch({ headless: true, channel: process.env.MASK_PARADE_CHROME ?? 'chrome', args: ['--mute-audio'] });
  })()]);
  if (process.argv.includes('--wire-only')) {
    await probeSeat(browser);
    const wired = await probeBoothWiring(browser);
    console.log(JSON.stringify({ boothWiring: wired }, null, 2));
  } else {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const issues = [];
  const outbound = [];
  const monitorTraffic = current => current.route('**/*', route => {
    if (route.request().url().startsWith(url)) return route.continue();
    outbound.push(route.request().url());
    return route.abort();
  });
  await monitorTraffic(context);
  await stableChoreography(context);
  const page = await context.newPage();
  monitor(page, issues);
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  const castMeasurements = await measureCast(page);
  const set = await page.locator('html').getAttribute('data-plates') === 'local' ? 'local' : 'drawn';
  await expect(page.locator('#art')).toHaveAttribute('data-art', set);
  // The decoder settles across animation frames. Inspect on the real
  // clock, before installing the paused game clock used for timed inputs.
  console.log('Checking the two stage sets and six dances.');
  const pixelChecks = await inspectPixels(page);
  assert.ok(pixelChecks.every(check => check.cue > 0 && check.track === 0 && check.repeatedTrack === 0 && check.answer === 0 && check.labels), JSON.stringify(pixelChecks));
  assert.ok(pixelChecks.every(check => check.art === (check.quiet ? 'drawn' : set)));
  console.log('Verified masked frames. Starting input and recovery tests.');
  await capture(page, '01-title-1280');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await capture(page, 'ev-title-1920x1080');
  await capture(page, '02-title-1920', true);
  await page.setViewportSize({ width: 1440, height: 960 });
  await capture(page, '11-title-3x2');
  await page.setViewportSize({ width: 1280, height: 720 });
  if (trace) console.log('[flow] settings and initial input checks');
  await page.locator('#help').click();
  await expect(page.getByRole('dialog')).toContainText('visual tracking');
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  await page.locator('#settings').click();
  await expect(page.locator('#clear-board')).toHaveCount(0);
  await page.locator('#music-setting').uncheck();
  await expect(page.locator('#sound-setting')).toBeChecked();
  await page.locator('#sound-setting').uncheck();
  await expect(page.locator('#music-setting')).toBeDisabled();
  await page.locator('#sound-setting').check();
  await expect(page.locator('#music-setting')).not.toBeChecked();
  await page.locator('#sound-setting').uncheck();
  await page.locator('#decor-setting').check();
  await page.locator('#contrast-setting').check();
  await expect(page.locator('html')).toHaveClass(/high-contrast/);
  await capture(page, '07-settings');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.locator('#credits').click();
  await expect(page.getByRole('dialog')).toContainText('Stage pictures and dancers: made for this project. Fonts:');
  await page.getByRole('button', { name: 'Return', exact: true }).click();
  const board = await context.newPage();
  monitor(board, issues);
  await board.goto(url + '?marquee');
  await expect(board.locator('#marquee-empty')).toContainText('waiting');
  const other = await context.newPage();
  monitor(other, issues);
  await other.goto(url);
  await expect(other.locator('#spectator-panel')).toBeVisible();
  await other.goto(operatorUrl);
  await expect(other.locator('#spectator-panel')).toBeVisible();
  await other.locator('#settings').click();
  await expect(other.locator('#clear-board')).toBeDisabled();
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
  await stopClock(page);
  await page.locator('#start').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await expect(board.locator('#marquee-cue')).toContainText('Curtain');
  await page.keyboard.down('1');
  await go(page, 7100);
  await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 0 chosen');
  await page.keyboard.up('1');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toContainText('unranked');
  await page.getByRole('button', { name: 'Resume as practice', exact: true }).click({ force: true });
  await expect(page.locator('#play-mode')).toHaveText('Unranked practice');
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Resume as practice', exact: true }).click({ force: true });
  await expect(page.locator('#announcer')).toHaveText('Answer sealed. Wait for the bell.');
  await page.keyboard.press('Escape');
  const paused = page.getByRole('dialog');
  await expect(paused).toContainText('Show paused');
  // Deliver an earlier queued close while the next pause owns the element.
  await paused.evaluate(dialog => dialog.dispatchEvent(new Event('close')));
  await expect(paused).toBeVisible();
  await go(page, 10033);
  await expect(page.locator('#title-panel')).toBeVisible();
  await expect(paused).toHaveCount(0);
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#announcer')).toHaveText('');

  if (trace) console.log('[flow] first ranked show');
  await page.locator('#start').click({ force: true });
  const first = await controlledShow(page, 'keyboard', [1000, 0], true, 0, 7110);
  if (trace) console.log('[flow] first ranked show complete');
  await expect(page.locator('#result-note')).not.toContainText('Sealing');
  assert.equal(await page.evaluate(() => window.lastSeal), 'saved');
  await expect(board.locator('#full-leaders li')).toHaveCount(1);
  await capture(board, '08-marquee');
  await board.setViewportSize({ width: 1920, height: 1080 });
  await capture(board, 'ev-second-1920x1080');
  await board.setViewportSize({ width: 1280, height: 720 });
  await capture(board, 'ev-second-1280x720');
  await go(page, 15010);
  await expect(page.locator('#title-panel')).toBeVisible();
  await expect(page.locator('#marks')).toBeHidden();
  await expect(page.locator('#results-panel')).toBeHidden();
  await page.keyboard.down('Enter');
  await expect(page.locator('#title-panel')).toBeVisible();
  await page.keyboard.up('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  assert.equal(await page.locator('#length-state').textContent(), 'Opening');
  await page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const save = BoothStore.prototype.seal;
    BoothStore.prototype.seal = async function (...args) {
      const result = await save.apply(this, args);
      BoothStore.prototype.seal = save;
      this.standings = async () => {
        delete this.standings;
        throw new Error('Induced rank lookup failure after commit');
      };
      return result;
    };
    window.lastSeal = null;
  });
  if (trace) console.log('[flow] second ranked show setup');
  await go(page, 7110);
  // A press on the dancer counts as a press on the number, and a double press counts once.
  const dancer = await page.evaluate(() => {
    const mark = document.querySelector('#marks [data-choose="1"]'), field = document.querySelector('#marks').getBoundingClientRect();
    return { x: field.left + Number.parseFloat(mark.style.left) * field.width / 100, y: field.top + Number.parseFloat(mark.style.top) * field.height / 100 };
  });
  await page.mouse.click(dancer.x, dancer.y);
  await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 1 chosen');
  await expect(page.locator('#marks [data-choose="1"]')).toHaveAttribute('aria-pressed', 'true');
  await page.mouse.dblclick(dancer.x, dancer.y, { delay: 25 });
  await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 0 chosen');
  const firstMask = page.getByRole('button', { name: 'Mask 1', exact: true });
  await firstMask.dblclick({ force: true, delay: 25 });
  await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 1 chosen');
  await firstMask.click({ force: true });
  await expect(page.locator('#selection-count')).toHaveText('Choose 1 · 0 chosen');
  const second = await controlledShow(page, 'pointer', [1000, 0], false, 7110, 7111);
  if (trace) console.log('[flow] second ranked show complete');
  await expect(page.locator('#result-note')).toContainText('Score saved locally');
  assert.equal(await page.evaluate(() => window.lastSeal), 'saved');
  await expect(board.locator('#full-leaders li')).toHaveCount(2);
  await board.reload();
  await expect(board.locator('#full-leaders li')).toHaveCount(2);
  const results = await getStandings(page);
  assert.equal(results.length, 2);
  assert.equal(results[0].board, results[1].board);
  assert.equal(results[0].points, results[1].points);
  assert.ok(results[0].answerMs < results[1].answerMs);
  assert.deepEqual(results.map(place => place.rank), [1, 2]);
  assert.ok(results[0].finish <= results[1].finish);

  await expect(page.locator('#again')).toBeVisible();
  if (trace) console.log('[flow] empty show');
  await page.locator('#again').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await go(page, 56100);
  await expect(page.locator('#result-note')).toContainText('No masks chosen');
  assert.equal((await getStandings(page)).length, 2);
  await go(page, 15000);
  await expect(page.locator('#home-leaders li')).toHaveCount(2);
  await page.locator('#settings').click({ force: true });
  await expect(page.locator('#clear-board')).toHaveCount(0);
  await page.getByRole('button', { name: 'Done', exact: true }).click({ force: true });
  assert.deepEqual(await getStandings(page), results);
  if (trace) console.log('[flow] board clearing and seat transfer');
  await routeStaffPin(page);
  await openStage(page, operatorUrl);
  await expect(page.locator('#settings')).toHaveText('Operator settings');
  await page.locator('#settings').click({ force: true });
  await authorizeClear(page);
  await expect(page.locator('#clear-board')).toBeEnabled();
  await page.locator('#clear-board').click({ force: true });
  await expect(page.getByRole('dialog')).toContainText('Clear the daily board?');
  await page.getByRole('button', { name: 'Keep scores', exact: true }).click({ force: true });
  assert.equal((await getStandings(page)).length, 2);
  await page.locator('#settings').click({ force: true });
  await authorizeClear(page);
  await page.locator('#clear-board').click({ force: true });
  await page.evaluate(async () => {
    const { BoothStore, LEASE_MS } = await import('/booth/store.js');
    const probe = await BoothStore.open();
    try {
      if (!await probe.claim('replacement-booth', Date.now() + LEASE_MS + 500)) {
        throw new Error('Unable to set up the synthetic transfer of the play seat');
      }
    } finally { probe.close(); }
  });
  await page.getByRole('button', { name: 'Clear today’s scores', exact: true }).click({ force: true });
  await expect(page.getByRole('dialog')).toContainText(/seat/i);
  assert.equal((await getStandings(page)).length, 2);
  await page.evaluate(async () => {
    const { BoothStore } = await import('/booth/store.js');
    const probe = await BoothStore.open();
    try { await probe.relinquish('replacement-booth'); } finally { probe.close(); }
  });
  await page.getByRole('button', { name: 'Close', exact: true }).click({ force: true });
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await go(page, 1450);
  await expect(page.locator('#start')).toBeEnabled();
  await page.locator('#settings').click({ force: true });
  await authorizeClear(page);
  await page.locator('#clear-board').click({ force: true });
  await page.getByRole('button', { name: 'Clear today’s scores', exact: true }).click({ force: true });
  await expect(board.locator('#full-leaders li')).toHaveCount(0);
  assert.deepEqual(await getStandings(page), []);
  await openStage(page, url);
  await expect(page.locator('#settings')).toHaveText('Settings');
  await page.locator('#settings').click({ force: true });
  await expect(page.locator('#clear-board')).toHaveCount(0);
  await expect(page.locator('#contrast-setting')).toBeChecked();
  await page.getByRole('button', { name: 'Done', exact: true }).click({ force: true });

  if (trace) console.log('[flow] storage fault path');
  const faults = await context.newPage();
  monitor(faults, issues);
  await faults.emulateMedia({ contrast: 'more' });
  await faults.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked by operator', 'SecurityError'); } });
    Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Blocked by operator', 'SecurityError'); } });
    Object.defineProperty(window, 'BroadcastChannel', { value: class { constructor() { throw new Error('Channel unavailable'); } } });
  });
  await faults.goto(url);
  await expect(faults.locator('#load-state')).toContainText('Local scores are unavailable');
  await expect(faults.locator('html')).toHaveClass(/high-contrast/);
  await faults.locator('#practice').click();
  await expect(faults.locator('#play-mode')).toHaveText('Unranked practice');
  await expect(faults.locator('#phase-title')).toHaveText('Places, please');
  await context.close();

  if (trace) console.log('[flow] marquee and deadline probes');
  const boardContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await monitorTraffic(boardContext);
  const boardProbe = await boardContext.newPage();
  monitor(boardProbe, issues);
  const measuredMarquee = await probeMarquee(boardProbe);
  await boardContext.close();
  const [fitCells, sweepCells] = await Promise.all([measureFit(browser, url), measureSweep(browser, url)]);
  const fitFaults = [...fitCells, ...sweepCells].flatMap(fitProblems);
  assert.equal(fitFaults.length, 0, `The second screen does not fit:\n${fitFaults.join('\n')}`);
  reports.push({ secondScreenFit: { measurements: fitCells.length + sweepCells.length, problems: 0 } });

  const edgeContext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await monitorTraffic(edgeContext);
  await stableChoreography(edgeContext);
  const edgePage = await edgeContext.newPage();
  monitor(edgePage, issues);
  const measuredDeadline = await probeInputDeadline(edgePage);
  await edgeContext.close();

  for (const scenario of ['focus', 'midnight', 'lookup', 'rollover', 'renewal']) {
    if (trace) console.log(`[flow] playbill ${scenario}`);
    const playbillContext = await browser.newContext({
      timezoneId: 'America/Bogota', viewport: { width: 640, height: 360 },
    });
    await monitorTraffic(playbillContext);
    await stableChoreography(playbillContext);
    const resultPage = await playbillContext.newPage();
    monitor(resultPage, issues);
    await probePlaybill(resultPage, scenario);
    await playbillContext.close();
  }

  if (trace) console.log('[flow] date and purge recovery');
  const dateContext = await browser.newContext({ timezoneId: 'America/Bogota' });
  await monitorTraffic(dateContext);
  const dateProbe = await dateContext.newPage();
  monitor(dateProbe, issues);
  await probeClearAcrossMidnight(dateProbe);
  await probePurgeRecovery(dateProbe);
  await dateContext.close();

  if (trace) console.log('[flow] touch and controller input');
  const testContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await monitorTraffic(testContext);
  await stableChoreography(testContext);
  const testPage = await testContext.newPage();
  monitor(testPage, issues);
  await testPage.goto(url + '?marquee&operator=1');
  await expect(testPage.locator('#marquee')).toBeVisible();
  assert.deepEqual(await probeStore(testPage), []);
  await testPage.goto(url);
  await expect(testPage.locator('#start')).toBeEnabled();
  await stopClock(testPage, 180);
  await testPage.locator('#start').tap({ force: true });
  const touch = await controlledShow(testPage, 'touch');
  await expect(testPage.locator('#result-note')).not.toContainText('Sealing');
  await expect(testPage.locator('#result-rank')).not.toHaveText('—');
  await go(testPage, 15010);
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
  await go(testPage, 15010);
  await padButton(testPage, 0, ms => go(testPage, ms));
  await expect(testPage.locator('#phase-title')).toHaveText('Places, please');
  await testPage.evaluate(() => { window.testPad.connected = false; });
  await go(testPage, 90);
  await expect(testPage.getByRole('dialog')).toContainText('controller was disconnected');
  const finalEntries = await getStandings(testPage);
  assert.equal(finalEntries.length, 4);
  const inputEntries = finalEntries.filter(entry => entry.hits === 3);
  assert.equal(inputEntries.length, 2);
  assert.deepEqual([touch, controller].sort((a, b) => a - b), inputEntries.map(entry => entry.points).sort((a, b) => a - b));
  for (const entry of [...results, ...inputEntries]) assert.equal(entry.points - entry.bonus, entry.hits * 100);
  await testContext.close();
  assert.deepEqual([first, second].sort((a, b) => a - b), results.map(entry => entry.points).sort((a, b) => a - b));
  assert.deepEqual(issues, []);
  assert.deepEqual(outbound, []);
  reports.push({ version: JSON.parse(manifest).version,
    manifestSha256: createHash('sha256').update(manifest).digest('hex'), measuredMarquee, measuredDeadline, castMeasurements,
    regressionChecks: ['held Enter across reset', 'fresh key after reset', 'mouse double click', 'rapid touch undo', 'saved score with rank read failure',
      'guest settings preserve scores', 'operator seat required', 'read-only marquee', 'operator clear and guest handoff',
      'stale clear confirmation', 'clear across midnight', 'midnight cleanup retry', 'cleanup after blocked startup', 'stop fanfare before replay',
      'input straddling the reveal', 'stored staff replay', 'gamepad focus after mouse start',
      'full marquee before and during a cue', 'marquee after failed read and recovery', 'short-screen answer and playbill',
      'focus loss on playbill', 'rank for start day', 'prior-day lookup unavailable', 'day changes during playbill', 'lease outage on sealed playbill at midnight',
      'sealed pause announcements', 'queued close during a new pause', 'active seat transfer announcement', 'system contrast with storage denied'],
    browser: browser.version(), first, second, touch, simulatedGamepad: controller, sealed: 2, maskedPixelComparisons: pixelChecks, viewport: '1280×720, 1920×1080, 1440×960, 390×844, 844×390, 640×360, 540×360, 500×320 and 1280×600', externalRequests: outbound.length, issues });
  await context.close();
  await probeSeat(browser);
  const boothWiring = await probeBoothWiring(browser);
  reports.push({ boothWiring });
  console.log(JSON.stringify(reports, null, 2));
  await writeFile(`${evidence}/functional.json`, JSON.stringify(reports, null, 2) + '\n');
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const finished = once(server, 'exit');
    server.kill();
    await finished;
  }
}
