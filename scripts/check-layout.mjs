import { auditGaps, auditShow, screenSizes, sizes, sweep } from './show-bounds.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { freemem } from 'node:os';
import { once } from 'node:events';
import { chromium, expect } from 'playwright/test';

const port = 4197;
const url = `http://127.0.0.1:${port}/`;
if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let browser;

function overlap(a, b) {
  return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
}

// Runs in the page. A clean title: nothing of the last guest is left on it, no panel lies over another one, and every button
// can be pressed.
function auditTitle() {
  const shown = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const size = `at ${innerWidth} by ${innerHeight}`;
  const faults = ['#results-panel', '#playbill-qr-wrap', '#initials'].filter(name => shown(document.querySelector(name)))
    .map(name => `${name} of the last guest is still on the title ${size}`);
  const panels = ['#title-panel', '#spectator-panel', '#house-board', '.house-footer', '#help', '#settings', '#playbill-qr-wrap']
    .filter(name => shown(document.querySelector(name)))
    .map(name => ({ name, box: document.querySelector(name).getBoundingClientRect() }));
  panels.forEach((a, i) => panels.slice(i + 1).forEach(b => {
    const across = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left);
    const down = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (across > 1 && down > 1) faults.push(`${a.name} and ${b.name} overlap by ${across.toFixed(0)} by ${down.toFixed(0)} px ${size}`);
  }));
  // The main button shows with no scroll. In a phone held upright it may stand anywhere on the first screen.
  const main = [...document.querySelectorAll('#start, #claim')].find(shown);
  const button = main.getBoundingClientRect(), card = main.closest('.panel').getBoundingClientRect();
  if (button.bottom > Math.min(card.bottom, innerHeight) || button.top < Math.max(card.top, 0)) faults.push(`"${main.textContent.trim()}" needs a scroll: it ends at ${button.bottom.toFixed(0)} px ${size}`);
  const seal = document.querySelector('#game .mast .seal').getBoundingClientRect();
  if (Math.abs(seal.width - seal.height) > 1) faults.push(`the round seal is ${seal.width.toFixed(0)} by ${seal.height.toFixed(0)} px ${size}`);
  // The board strip holds all of its words.
  const strip = document.querySelector('#house-board').getBoundingClientRect();
  for (const node of document.querySelectorAll('#house-board h2, #house-board .note, #house-board .eyebrow, #home-leaders li, #home-leaders li > span, #marquee-link')) {
    if (!shown(node) || !node.textContent.trim()) continue;
    const words = document.createRange(); words.selectNodeContents(node);
    const box = words.getBoundingClientRect();
    if (box.left < strip.left - 1 || box.right > strip.right + 1 || box.top < strip.top - 1 || box.bottom > strip.bottom + 1) {
      faults.push(`"${node.textContent.trim()}" sticks out of the board strip ${size}`);
    }
    if (node.matches('h2, .note')) for (const place of document.querySelectorAll('#home-leaders li')) {
      const row = place.getBoundingClientRect();
      if (shown(place) && Math.min(box.right, row.right) - Math.max(box.left, row.left) > 1 && Math.min(box.bottom, row.bottom) - Math.max(box.top, row.top) > 1) {
        faults.push(`"${node.textContent.trim()}" runs into the first places ${size}`);
      }
    }
    if (node.matches('h2, .leader-score') && words.getClientRects().length > 1) faults.push(`"${node.textContent.trim()}" breaks into two lines ${size}`);
  }
  // In each of the first places the rank, the name and the points stand side by side, with nothing printed over anything.
  for (const place of document.querySelectorAll('#home-leaders li')) {
    if (!shown(place)) continue;
    const parts = [...place.children].map(node => { const words = document.createRange(); words.selectNodeContents(node); return { text: node.textContent, box: words.getBoundingClientRect() }; });
    parts.forEach((a, i) => parts.slice(i + 1).forEach(b => {
      if (Math.min(a.box.right, b.box.right) > Math.max(a.box.left, b.box.left) && Math.min(a.box.bottom, b.box.bottom) > Math.max(a.box.top, b.box.top)) {
        faults.push(`"${a.text}" and "${b.text}" are printed over each other ${size}`);
      }
    }));
  }
  for (const button of document.querySelectorAll('#title-panel .button, #spectator-panel .button, #house-board .button, #help, #settings, #credits')) {
    if (!shown(button)) continue;
    button.scrollIntoView({ block: 'nearest' });
    const box = button.getBoundingClientRect();
    const corners = [[.5, .5], [.1, .2], [.9, .2], [.1, .8], [.9, .8]].map(([x, y]) => document.elementFromPoint(box.left + x * box.width, box.top + y * box.height));
    if (!corners.every(hit => hit && button.contains(hit))) faults.push(`"${button.textContent.trim()}" is covered ${size}`);
  }
  scrollTo(0, 0);
  return faults;
}

// Runs in the page. The score screen: the field for the initials holds three wide letters, no words are printed over other
// words, no panel lies over another one, and a number keeps its unit.
function auditScore() {
  const shown = node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden';
  const size = `at ${innerWidth} by ${innerHeight}`, faults = [];
  const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const field = document.querySelector('#initials-input'), typed = field.value;
  field.value = 'WWW';
  if (field.scrollWidth > field.clientWidth) faults.push(`the initials field is ${field.scrollWidth - field.clientWidth} px too narrow for three letters ${size}`);
  field.value = typed;
  const words = node => { const range = document.createRange(); range.selectNodeContents(node); return range.getBoundingClientRect(); };
  const box = [...document.querySelectorAll('#initials label, #initials p')].map(node => ({ name: node.textContent.trim(), box: words(node) }))
    .concat(['#initials-input', '#initials-save'].map(name => ({ name, box: document.querySelector(name).getBoundingClientRect() })));
  const panels = ['#results-panel', '#playbill-qr-wrap', '#initials', '#stage-call'].map(name => ({ name, node: document.querySelector(name) }))
    .filter(({ node }) => shown(node)).map(({ name, node }) => ({ name, node, box: node.getBoundingClientRect() }))
    // On an upright phone the score card stands in place of the stage, and the sign goes with the stage.
    .filter(({ node }) => node.id !== 'stage-call' || document.querySelector('#stage').getBoundingClientRect().height > 100);
  for (const group of [box, panels]) group.forEach((a, i) => group.slice(i + 1).forEach(b => {
    if (!a.node?.contains(b.node) && meet(a.box, b.box)) faults.push(`${a.name} and ${b.name} overlap ${size}`);
  }));
  const speed = document.querySelector('#result-speed').firstChild, unit = document.createRange();
  unit.setStart(speed, speed.length - 3); unit.setEnd(speed, speed.length);
  if (unit.getClientRects().length > 1) faults.push(`"${speed.textContent.slice(-5)}" is broken in two ${size}`);
  return faults;
}

// Runs in the page. On a phone held upright the playbill fills the screen with no scroll. Its letters can be read and its code
// can be scanned at arm's length.
function auditPlaybill() {
  const size = `at ${innerWidth} by ${innerHeight}`, faults = [];
  const card = document.querySelector('#results-panel').getBoundingClientRect();
  if (Math.abs(card.top) > 1 || Math.abs(card.bottom - innerHeight) > 1) faults.push(`the playbill ends at ${card.bottom.toFixed(0)} px ${size}`);
  if (document.documentElement.scrollHeight > innerHeight + 1) faults.push(`the playbill needs a scroll ${size}`);
  const code = document.querySelector('#playbill-qr').getBoundingClientRect();
  if (code.width < 140) faults.push(`the code is ${code.width.toFixed(0)} px wide ${size}`);
  for (const node of document.querySelectorAll('#results-panel :is(p, dt, dd, li, label, button, h2, span)')) {
    const letters = parseFloat(getComputedStyle(node).fontSize);
    if (node.getClientRects().length && node.textContent.trim() && letters < 11.5) faults.push(`"${node.textContent.trim().slice(0, 20)}" has letters of ${letters.toFixed(1)} px ${size}`);
  }
  for (const node of document.querySelectorAll('#initials label, .playbill-qr p')) {
    const words = document.createRange(); words.selectNodeContents(node);
    if (words.getClientRects().length > 1) faults.push(`"${node.textContent.trim()}" breaks into two lines ${size}`);
  }
  return faults;
}
// Runs in the page. A guest at a touch screen presses the dancer. That press counts for the dancer's number, and the place that
// takes it covers no button. The middle of a dancer comes from the number sign: the sign is hung from that point.
async function auditPress() {
  const { standingBounds } = await import('/dance/figure.js'), { stops } = await import('/dance/formation.js');
  const field = document.querySelector('#marks').getBoundingClientRect(), size = `at ${innerWidth} by ${innerHeight}`;
  const faults = [], marks = [...document.querySelectorAll('#marks .mark[data-choose]')];
  marks.forEach((mark, i) => {
    const body = standingBounds(stops(marks.length)[i], field, marks.length), x = (body.left + body.right) / 2;
    for (const part of [.15, .5, .8]) {
      const y = body.top + part * (body.bottom - body.top);
      const place = document.elementFromPoint(x, y)?.closest('[data-body], [data-choose]');
      if ((place?.dataset.body ?? place?.dataset.choose) !== mark.dataset.choose) faults.push(`a press on dancer ${mark.dataset.choose} at ${100 * part} % does nothing ${size}`);
    }
  });
  for (const control of document.querySelectorAll('#pause, #confirm, #pick-bar .pick, #marks .mark')) {
    const box = control.getBoundingClientRect();
    for (const [across, down] of [[.5, .5], [.3, .3], [.7, .3], [.3, .7], [.7, .7]]) {
      if (!control.contains(document.elementFromPoint(box.left + across * box.width, box.top + down * box.height))) faults.push(`${control.id || control.getAttribute('aria-label')} is covered ${size}`);
    }
  }
  return faults;
}
const uprightPhones = [[344,740], [360,620], [360,640], [375,667], [390,664], [393,727], [402,714], [412,780], [412,915], [430,932]];

async function checkScore(page) {
  const faults = [];
  // The initials box closes after 10 seconds. Hold the clock while the sizes are measured.
  await page.evaluate(() => { const now = Date.now(); window.realNow = Date.now; Date.now = () => now; });
  for (const [width, height] of screenSizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
    // The page moves the QR code and the initials box a moment after the window changes.
    await page.waitForFunction(() => matchMedia('(min-width: 900px) and (min-height: 600px)').matches
      === (document.getElementById('results-extras').parentElement.id === 'results-slot'), null, { polling: 10 });
    faults.push(...await page.evaluate(auditScore), ...await page.evaluate(auditGaps, '#results-panel'), ...await page.evaluate(auditGaps, '#results-slot'));
  }
  for (const [width, height] of uprightPhones) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
    await page.waitForFunction(() => document.getElementById('results-extras').parentElement.id !== 'results-slot', null, { polling: 10 });
    faults.push(...await page.evaluate(auditPlaybill), ...await page.evaluate(auditScore), ...await page.evaluate(auditGaps, '#results-panel'));
  }
  await page.evaluate(() => { Date.now = window.realNow; });
  for (const fault of faults) console.log(`The score screen: ${fault}`);
  assert.equal(faults.length, 0, 'The score screen');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
  console.log(`The score screen is clean at ${screenSizes.length} sizes, and the playbill fills ${uprightPhones.length} upright phones.`);
}

async function checkTitle(page, what) {
  const faults = [];
  for (const [width, height] of screenSizes) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
    faults.push(...await page.evaluate(auditTitle), ...await page.evaluate(auditGaps, '#game'));
  }
  for (const fault of faults) console.log(`The title ${what}: ${fault}`);
  assert.equal(faults.length, 0, `The title ${what}`);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
  console.log(`The title ${what} is clean at ${screenSizes.length} sizes.`);
}

try {
  await Promise.race([once(server.stdout, 'data'), once(server, 'exit').then(() => { throw new Error('Check layout server'); })]);
  browser = await chromium.launch({ headless: true, channel: process.env.MASK_PARADE_CHROME ?? 'chrome', args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.addInitScript(() => {
    let time = 0, frameId = 0;
    const callbacks = new Map();
    const nativeRandom = crypto.getRandomValues.bind(crypto);
    Object.defineProperty(crypto, 'getRandomValues', { configurable: true, value: buffer => {
      if (buffer instanceof Uint32Array && buffer.length === 1) { buffer[0] = 0; return buffer; }
      if (buffer instanceof Uint8Array && buffer.length === 16) { buffer.fill(0); return buffer; }
      return nativeRandom(buffer);
    } });
    Object.defineProperty(performance, 'now', { configurable: true, value: () => time });
    window.requestAnimationFrame = callback => {
      const id = ++frameId;
      callbacks.set(id, callback);
      return id;
    };
    window.cancelAnimationFrame = id => callbacks.delete(id);
    window.advanceLayout = duration => {
      const end = time + duration;
      while (time < end) {
        time = Math.min(end, time + 100);
        const pending = [...callbacks.values()];
        callbacks.clear();
        for (const callback of pending) callback(time);
      }
    };
  });
  const advanceToNextAnswer = async () => {
    let leftAnswer = false;
    for (let elapsed = 0; elapsed < 12000; elapsed += 100) {
      const phase = (await page.locator('#phase-title').textContent())?.trim();
      if (leftAnswer && phase === 'Pick their masks') return;
      if (phase !== 'Pick their masks') leftAnswer = true;
      await page.evaluate(() => window.advanceLayout(100));
    }
    assert.fail('The next answer phase did not arrive within 12 seconds.');
  };
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === url.slice(0, -1)
    ? route.continue() : route.abort());
  await page.route('**/booth.json', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ name: 'Mask Parade', accent: '#c9a24a', logo: '', best: 900, site: '', pin: '' }),
  }));
  await page.goto(url);
  await expect(page.locator('#start')).toBeEnabled();
  await expect(page.locator('#act-marker')).toBeHidden();
  await expect(page.locator('#act-name')).toBeHidden();
  assert.equal(await page.locator('#pick-bar .pick').count(), 0, 'The lobby must not show pick buttons.');
  await expect(page.locator('#dance-ticker')).toBeHidden();
  const arena = await page.locator('#game').evaluate(element => getComputedStyle(element).backgroundImage);
  assert.match(arena, /arena-stage\.jpg/u, `The stage must use the arena picture: ${arena}`);

  await page.locator('#settings').click({ force: true });
  await page.locator('#decor-setting').check({ force: true });
  await page.getByRole('button', { name: 'Done', exact: true }).click({ force: true });
  const reduced = await page.evaluate(() => ({
    background: getComputedStyle(document.getElementById('game')).backgroundImage,
    reduced: document.documentElement.classList.contains('reduced-decoration'),
  }));
  assert.equal(reduced.reduced, true);
  assert.doesNotMatch(reduced.background, /arena-stage\.jpg/u);
  await page.locator('#start').click({force:true});
  for (const [delta,phase] of [[2050,'cue'],[4900,'track'],[50,'answer'],[3000,'reveal']]) {
    await page.evaluate(ms=>window.advanceLayout(ms),delta);
    await expect(page.locator('#game')).toHaveAttribute('data-phase',phase);
    await expect(page.locator('#art')).toHaveAttribute('data-art','drawn');
    for (const id of ['scenery','spotlights']) await expect(page.locator('#'+id)).toHaveCSS('display','none');
    await expect(page.locator('#game')).toHaveCSS('background-image','none');
  }
  await page.evaluate(()=>window.advanceLayout(61000));
  await page.locator('#settings').click({ force: true });
  await page.locator('#decor-setting').uncheck({ force: true });
  await page.getByRole('button', { name: 'Done', exact: true }).click({ force: true });
  await page.locator('#start').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await page.evaluate(() => window.advanceLayout(7200));
  await expect(page.locator('#phase-title')).toHaveText('Pick their masks');
  await expect(page.locator('#act-marker')).toBeHidden();
  await expect(page.locator('#act-name')).toHaveText('Dance 01 / 06 · The Opening Bow');
  const faults = await page.evaluate(() => {
    const rect = s => document.querySelector(s)?.getBoundingClientRect();
    const gaps = [...document.querySelectorAll('.pick')].map(p => p.getBoundingClientRect());
    const field = rect('#marks');
    return Object.entries({
      layer: getComputedStyle(document.querySelector('#scenery')).willChange==='auto',
      brand: rect('.mast-logo').width > 390,
      stage: getComputedStyle(document.querySelector('#game')).backgroundImage.includes('arena-b.jpg'),
      field: Math.abs(field.top - 94) < 1,
      strip: rect('#timeline').height === 58 && document.querySelector('#timeline em')?.textContent === '1.5',
      timer: document.querySelector('#timer').textContent === '2.8',
      instruction: document.querySelector('#selection-count').textContent === 'Choose 1 · 0 chosen',
      gap: gaps.every((r,i)=> !i || r.left >= gaps[i-1].right + 12),
      card: gaps[0].height === 78 && rect('.pick-avatar').width === 54,
      mark: rect('.mark').width === 76,
      feedback: !rect('#feedback').height,
      action: rect('#confirm').width === 300 && !!rect('#next-dance'),
    }).filter(([,ok])=>!ok).map(([key])=>key);
  });
  assert.deepEqual(faults, []);
  const answers = await page.evaluate(async () => {
    const { makeDance } = await import('/dance/paths.js');
    return Array.from({ length: 6 }, (_, index) => makeDance(index, { motif: 0, shift: 0, offset: 0, cue: 0 }).answer);
  });
  const liveBest = await page.evaluate(async () => {
    const { parseBoothConfig } = await import('/booth/booth.js');
    const { setBoothBest } = await import('/booth/config.js');
    const config = parseBoothConfig({ best: 900 });
    setBoothBest(config);
    return { best: config.best, hidden: document.getElementById('play-best').hidden,
      value: document.getElementById('play-best-points').textContent, label: document.getElementById('booth-best').textContent };
  });
  assert.deepEqual(liveBest, { best: 900, hidden: false, value: '900', label: 'Score to beat 900' });
  await expect(page.locator('#selection-count')).toHaveText(/Choose \d · \d chosen/u);
  assert.equal(await page.locator('#pick-bar .pick').count(), 4, 'Dance 1 has four numbered pick buttons.');
  assert.equal(await page.locator('#pick-bar .pick[data-choose]').count(), 0, 'Pick buttons must not enter the [data-choose] test selector.');
  await expect(page.locator('#confirm')).toBeDisabled();
  const pickOne = page.locator('#pick-bar .pick[data-pick="1"]');
  const tagOne = page.locator('#marks .mark[data-choose="1"]');
  await pickOne.click({ force: true });
  await expect(pickOne).toHaveAttribute('aria-pressed', 'true');
  await expect(tagOne).toHaveAttribute('aria-pressed', 'true');
  await tagOne.click({ force: true });
  await expect(pickOne).toHaveAttribute('aria-pressed', 'false');
  await expect(tagOne).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#confirm')).toBeDisabled();
  const firstCorrect = page.locator(`#pick-bar .pick[data-pick="${answers[0][0]}"]`);
  await firstCorrect.click({ force: true });
  await expect(page.locator(`#marks .mark[data-choose="${answers[0][0]}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#confirm')).toBeEnabled();

  const firstDance = await page.evaluate(async () => {
    const { makeDance } = await import('/dance/paths.js');
    return makeDance(0, { motif: 3, shift: 1, offset: 2, cue: 1 }).marks;
  });
  for (const [width, height] of [[1920, 1080], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(20);
    const layout = await page.evaluate(() => {
      const box = selector => {
        const { top, right, bottom, left, width, height } = document.querySelector(selector).getBoundingClientRect();
        return { top, right, bottom, left, width, height };
      };
      const game = box('#game'), art = box('#art'), marks = box('#marks');
      const controls = ['#art', '.mast-logo', '#play-mode', '#pause', '#act-marker', '#act-name', '#timeline',
        '.play-score', '#play-best', '#timer', '#length-state', '#phase-title', '#phase-description',
        '#selection-count', '#pick-bar', '#confirm', '#dance-ticker']
        .map(selector => ({ selector, ...box(selector) }));
      return {
        game, art, marks, controls,
        prosceniumBorders: [...document.querySelectorAll('.proscenium')].filter(element => {
          const style = getComputedStyle(element);
          return style.display !== 'none' && ['Top', 'Right', 'Bottom', 'Left']
            .some(side => Number.parseFloat(style[`border${side}Width`]) > 0);
        }).length,
        programmeVisible: [...document.querySelectorAll('.programme')].some(element => {
          const style = getComputedStyle(element);
          return style.display !== 'none' && style.visibility !== 'hidden' && element.getBoundingClientRect().width > 0;
        }),
        background: getComputedStyle(document.querySelector('#game')).backgroundImage,
        pixelAlpha: document.querySelector('#art').getContext('2d').getImageData(4, 4, 1, 1).data[3],
        ring: getComputedStyle(document.querySelector('#timer')).getPropertyValue('--ring').trim(),
      };
    });
    assert.deepEqual([layout.game.left, layout.game.top, layout.game.width, layout.game.height], [0, 0, width, height]);
    assert.ok(Math.abs(layout.art.width / layout.art.height - 5 / 3) < .01, 'The stage field must be 5:3.');
    assert.ok(Math.abs(layout.art.height / height - .85) < .01, 'The stage field must use 85% of the game height.');
    assert.ok(Math.abs(layout.art.top / height - 94/1080) < .01, 'The stage field must start at 94/1080 of the game height.');
    assert.ok(Math.abs(layout.art.left + layout.art.width / 2 - width / 2) < 1, 'The stage field must be centered.');
    assert.deepEqual(layout.marks, layout.art);
    assert.equal(layout.prosceniumBorders, 0);
    assert.equal(layout.programmeVisible, false);
    assert.match(layout.background, /arena-b\.jpg/u);
    assert.equal(layout.pixelAlpha, 0, 'The live stage canvas corner must be transparent.');
    assert.ok(Number(layout.ring) >= 0 && Number(layout.ring) <= 1, `Timer ring value: ${layout.ring}`);
    const control = Object.fromEntries(layout.controls.map(item => [item.selector, item]));
    assert.ok(control['.play-score'].left >= width * .7 && control['.play-score'].top <= height * .15, 'Score must be at the upper right.');
    assert.ok(control['#timeline'].left >= width * .2 && control['#timeline'].right <= width * .8 && control['#timeline'].top <= height * .15,
      'Ability bar must be centered in the top 15%.');
    assert.ok(control['#timer'].left <= width * .25 && control['#timer'].top >= height * .7, 'Timer ring must be at the lower left.');
    assert.ok(control['#length-state'].top >= control['#timer'].top && control['#length-state'].bottom <= control['#timer'].bottom);
    assert.ok(Math.abs(control['#confirm'].left / width - 1290/1920) < .01 && control['#confirm'].bottom <= height - 16);
    assert.ok(control['#selection-count'].top >= height * .83 && control['#selection-count'].bottom <= control['#pick-bar'].top);
    assert.equal(control['#phase-title'].width, 1);
    assert.equal(control['#phase-description'].width, 1);
    const hud = layout.controls.filter(item => item.selector !== '#length-state' && ['.mast-logo', '#play-mode', '#pause', '#act-marker', '#act-name', '#timeline',
      '.play-score', '#play-best', '#timer', '#length-state', '#phase-title', '#phase-description',
      '#selection-count', '#pick-bar', '#confirm', '#dance-ticker']
      .includes(item.selector));
    for (let i = 0; i < hud.length; i++) for (const other of hud.slice(i + 1)) {
      assert.equal(overlap(hud[i], other), false, `HUD overlap: ${JSON.stringify([hud[i], other])}`);
    }
    const footing = firstDance.map(point => 94/1080 + .85 * ((point.y + 46) / 600));
    assert.ok(footing.every(value => value >= .43), `Back row foot line: ${footing.join(', ')}`);
    const feet = await page.locator('.mark').evaluateAll(nodes=>nodes.map(n=>parseFloat(n.style.top)*6));
    assert.deepEqual(feet.map(Math.round),[366,405,366,405]);
    assert.ok(feet.every((y,i)=>(layout.art.top + y*layout.art.height/600 + [352,410,352,410][i]*layout.art.height/1836)/height>=.43));
    const renderedDancerHeight = 95 * 1.06 * layout.art.height / 600;
    if (width === 1920) assert.ok(renderedDancerHeight >= 150, `Dancer height ${renderedDancerHeight}px is below 150px.`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(20);
  const stacked = await page.evaluate(() => {
    const stage = document.querySelector('#stage').getBoundingClientRect();
    const panels = [...document.querySelectorAll('.panel')].filter(element => !element.hidden && getComputedStyle(element).display !== 'none')
      .map(element => {
        const { top, right, bottom, left } = element.getBoundingClientRect();
        return { top, right, bottom, left };
      });
    return {
      overflow: document.documentElement.scrollWidth > innerWidth,
      stage, panels,
      overlap: panels.some(panel => Math.min(stage.right, panel.right) - Math.max(stage.left, panel.left) > 1 &&
        Math.min(stage.bottom, panel.bottom) - Math.max(stage.top, panel.top) > 1),
    };
  });
  assert.equal(stacked.overflow, false);
  assert.equal(stacked.overlap, false);

  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.locator('#confirm').click({ force: true });
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await page.evaluate(() => window.advanceLayout(3000));
  await expect(page.locator('#phase-title')).toHaveText('Bravo!');
  const revealHud = await page.evaluate(() => {
    const bounds = selector => {
      const { top, right, bottom, left } = document.querySelector(selector).getBoundingClientRect();
      return { top, right, bottom, left };
    };
    return { mode: bounds('#play-mode'), pause: bounds('#pause'), ticker: bounds('#dance-ticker'),
      tags: [...document.querySelectorAll('#marks .mark')].map(mark => {
        const { top, right, bottom, left } = mark.getBoundingClientRect();
        return { top, right, bottom, left };
      }) };
  });
  assert.ok(revealHud.pause.top - revealHud.mode.bottom >= 12, `Pause must sit at least 12px below the mode tag: ${JSON.stringify(revealHud)}`);
  assert.ok(revealHud.ticker.top >= 190, `The dance ticker must start at or below 190px: ${JSON.stringify(revealHud)}`);
  for (const tag of revealHud.tags) assert.equal(overlap(revealHud.ticker, tag), false, `The dance ticker overlaps a mask tag: ${JSON.stringify([revealHud.ticker, tag])}`);
  await expect(page.locator('#marks .reveal-chip')).toHaveCount(1);
  await expect(page.locator('#marks .reveal-chip')).toHaveText(/^Found \+\d+/u);
  assert.equal(await page.locator('#marks .reveal-chip:not(.found)').count(), 0, 'A perfect reveal must show only Found chips.');
  assert.equal(await page.locator('#pick-bar .pick.found').count(), 1, 'A correct reveal must show a gold found pick.');
  await expect(page.locator('#dance-ticker li')).toHaveCount(1);
  await expect(page.locator('#dance-ticker li').first()).toContainText('Dance 01');
  await expect(page.locator('#dance-ticker li').first()).toContainText('1 / 1 found');
  await expect(page.locator('#dance-ticker li').first()).toContainText('+100');
  await expect(page.locator('#dance-ticker li').first()).toContainText(/\+\d+ speed/u);
  await page.evaluate(() => window.advanceLayout(800));
  await expect(page.locator('#pick-bar')).toBeHidden();
  await advanceToNextAnswer();
  await expect(page.locator('#phase-title')).toHaveText('Pick their masks');
  for (const number of answers[1]) await page.locator(`#pick-bar .pick[data-pick="${number}"]`).click({ force: true });
  await page.locator('#confirm').click({ force: true });
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await page.evaluate(() => window.advanceLayout(3000));
  await expect(page.locator('#dance-ticker li')).toHaveCount(2);
  await expect(page.locator('#dance-ticker li').first()).toContainText('Dance 02');
  await advanceToNextAnswer();
  await expect(page.locator('#phase-title')).toHaveText('Pick their masks');
  assert.equal(await page.locator('#pick-bar .pick').count(), 5, 'Dance 3 has five numbered pick buttons.');
  const wrong = [1, 2, 3, 4, 5].find(number => !answers[2].includes(number));
  assert.ok(wrong);
  for (const number of [answers[2][0], wrong]) await page.locator(`#pick-bar .pick[data-pick="${number}"]`).click({ force: true });
  await expect(page.locator('#confirm')).toBeEnabled();
  await page.locator('#confirm').click({ force: true });
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await page.evaluate(() => window.advanceLayout(3000));
  await expect(page.locator('#marks .reveal-chip')).toHaveCount(3);
  await expect(page.locator('#next-dance')).toBeVisible();
  await expect(page.locator('#confirm')).toBeHidden();
  const before = await page.locator('#points').textContent();
  await page.keyboard.press('Enter');
  await page.locator('#next-dance').click({force:true});
  await expect(page.locator('#points')).toHaveText(before);
  await expect(page.locator('#act-marker')).toHaveText('03 / 06');
  await expect(page.locator('#next-dance [role=timer]')).toHaveText((await page.locator('#timer').textContent())+' s');
  await expect(page.locator('#next-dance kbd')).toHaveCount(0);
  await expect(page.locator('.pick.missed .pick-status')).toHaveText('BEARER');
  await expect(page.locator('.pick.missed')).toHaveAccessibleName(/Mask [1-5], missed bearer/);
  await expect(page.locator('#marks .reveal-chip.found')).toContainText('Found');
  await expect(page.locator('#marks .reveal-chip.missed')).toHaveText('Missed bearer');
  await expect(page.locator('#marks .reveal-chip.wrong')).toContainText('Wrong pick');
  await expect(page.locator('#marks .mark.wrong .badge')).toHaveText('×');
  assert.equal(await page.locator('#pick-bar .pick.found').count(), 1);
  assert.equal(await page.locator('#pick-bar .pick.missed').count(), 1);
  assert.equal(await page.locator('#pick-bar .pick.wrong .pick-status').textContent(), '×');
  for (let act = 3; act < 6; act++) {
    await advanceToNextAnswer();
    await expect(page.locator('#phase-title')).toHaveText('Pick their masks');
    for (const number of answers[act]) await page.locator(`#pick-bar .pick[data-pick="${number}"]`).click({ force: true });
    await page.locator('#confirm').click({ force: true });
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  }
  await page.evaluate(() => window.advanceLayout(4000));
  await expect(page.locator('#results-panel')).toBeVisible();
  await expect(page.locator('#act-marker')).toBeHidden();
  await expect(page.locator('#act-name')).toBeHidden();
  await expect(page.locator('#dance-ticker')).toBeHidden();
  await expect(page.locator('#pick-bar')).toBeHidden();
  await expect(page.locator('#play-footer')).toBeHidden();
  await expect(page.locator('#timeline span')).toHaveCount(0);
  await expect(page.locator('#initials')).toBeVisible();
  await checkScore(page);
  // The score screen goes back to the title after 15 seconds. The next guest must find a clean title at every size.
  await expect(page.locator('#playbill-qr-wrap')).toBeVisible();
  await page.evaluate(() => window.advanceLayout(15100));
  await expect(page.locator('#title-panel')).toBeVisible();
  await checkTitle(page, 'after a run');
  const paths = Array.from({length:6},(_,act)=>sweep(act));
  const failures = [];
  await page.evaluate(async () => {
    const { Screens } = await import('/screens.js');
    const { Show } = await import('/play/phases.js');
    const { makePerformance } = await import('/dance/paths.js');
    const { setBoothBest } = await import('/booth/config.js');
    const { parseBoothConfig } = await import('/booth/booth.js');
    setBoothBest(parseBoothConfig({}),null);
    if (!document.getElementById('play-best').hidden) throw Error('An empty board has nothing to beat');
    // The live layouts are measured with the box and the widest number that a run can give.
    setBoothBest(parseBoothConfig({}),1300);
    const screens = new Screens();
    let i = 0;
    const run = makePerformance('', limit => {
      let word;
      do { word = (Math.imul(++i,2654435761) ^ 12345) >>> 0; }
      while (word >= Math.floor(2**32 / limit)*limit);
      return word % limit;
    });
    window.renderAct = (act,state,mode='ranked') => {
      const show = new Show(run,mode,0,'fixtures','2026-12-19');
      const time = mode === 'practice' ? 10000 : 7000 + act*9000;
      show.advance(time);
      const right = run.dances[act].answer;
      if (act===2 && right.join(',')!=='2,4') throw Error('Dance three seed changed');
      const play = number => show.toggle(number,show.scene.key,time);
      if (!['normal','timeout'].includes(state)) play(right[0]);
      if (['sealed','over','reveal','wrong5'].includes(state)) {
        if (right.length===2) play(act===2 ? state==='wrong5'?5:1 : right[1]);
        if (state!=='over') show.confirm(show.scene.key,time);
      }
      if (['reveal','wrong5','timeout'].includes(state)) show.advance(time+3000);
      screens.start(show);
      screens.tick(show.scene);
      if (state==='over') screens.alertAnswer('All lanterns assigned. Remove a mask to change your pick.');
      return show.summary().total;
    };
    const { showLeaders } = await import('/screens.js');
    const { applyBooth } = await import('/booth/config.js');
    // A busy day: the longest names on the strip, a score to beat and the longest booth name. Or three guests with wide initials.
    window.renderTitle = (seat, busy, names = Array(3).fill('Golden Plover 888')) => {
      screens.idle(seat,true);
      if (!busy) return;
      applyBooth(parseBoothConfig({ name: 'Cloud9 x JetBrains booth, Los Angeles 27', best: 900 }));
      showLeaders(document.getElementById('home-leaders'), [1286, 1264, 1252].map((points, i) => ({ rank: i + 1, alias: names[i], points })), 3);
      document.getElementById('board-status').textContent = '120 finished shows today';
    };
    await document.fonts.ready;
  });
  await expect(page.locator('#play-best-points')).toHaveText('1,300');
  await page.evaluate(() => window.renderTitle('spectator'));
  await expect(page.locator('#spectator-panel')).toBeVisible();
  await checkTitle(page, 'of a spectator');
  await page.evaluate(() => window.renderTitle('owned', true));
  await expect(page.locator('#title-panel')).toBeVisible();
  await checkTitle(page, 'on a busy day');
  await page.evaluate(() => window.renderTitle('owned', true, ['WWW', 'MWM', 'AB']));
  await checkTitle(page, 'with three guests who gave initials');
  await page.setViewportSize({ width: 1920, height: 1080 });
  const letters = await page.locator('#home-leaders li').evaluateAll(rows => rows.map(row => [...row.children].map(part => Number.parseFloat(getComputedStyle(part).fontSize))));
  for (const row of letters) assert.ok(Math.min(...row) >= 36, `At 1920 by 1080 the rank, the initials and the points of a first place are ${row.join(', ')} px high; each needs 36.`);
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
    for (let act=0;act<6;act++) {
      let score;
      for (const state of ['normal','selected','over','sealed','reveal','timeout',...(act===2?['wrong5']:[])]) {
        const total = await page.evaluate(([a,s])=>window.renderAct(a,s),[act,state]);
        if (state==='normal') score=total;
        if (act===2 && state==='reveal') {
          assert.equal(total-score,100);
          await expect(page.locator('#outcome')).toHaveText('Reveal · 1 of 2 found');
          await expect(page.locator('.pick.wrong')).toHaveAttribute('data-pick','1');
        }
        if (state==='wrong5') await expect(page.locator('.pick.wrong')).toHaveAttribute('data-pick','5');
        const problems = await page.evaluate(auditShow,paths[act]);
        if (state === 'normal') problems.push(...await page.evaluate(auditGaps, '#game'), ...await page.evaluate(auditPress));
        if (problems.length) failures.push({width,height,act:act+1,state,problems});
      }
    }
  }
  for (const failure of failures) console.log(JSON.stringify(failure));
  assert.equal(failures.length,0,'Live show bounds');
  // The browser bar of a phone takes a part of its height, and 100vh does not count that. A Galaxy A05 shows 275 px of a page on
  // its side and 629 upright, and its 100vh is 112 px more. The whole show stands in the part in sight: nobody scrolls to confirm.
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: 112 });
  for (const [width,height] of [[741,275],[411,629],[844,332],[640,304],[360,640]]) {
    await page.setViewportSize({width,height});
    const covered = await page.evaluate(limit => {
      window.dispatchEvent(new Event('resize'));
      const ruler = document.createElement('div');
      ruler.style.cssText = 'position:fixed;height:100vh;width:1px';
      document.body.append(ruler);
      const full = ruler.getBoundingClientRect().height;
      ruler.remove();
      if (Math.round(full) !== limit + 112) return [`this browser does not imitate the bar: 100vh is ${full}`];
      window.renderAct(0,'selected');
      return ['#pause','#scores','#act-name','#timeline','#play-footer','#marks .mark','#selection-count','#pick-bar .pick','#confirm'].flatMap(name => {
        const boxes = [...document.querySelectorAll(name)].map(node => node.getBoundingClientRect()).filter(box => box.height);
        if (!boxes.length) return [`${name} is not shown`];
        const top = Math.min(...boxes.map(box => box.top)), bottom = Math.max(...boxes.map(box => box.bottom));
        return top < 0 || bottom > limit ? [`${name} stands at ${top.toFixed(0)} to ${bottom.toFixed(0)} of ${limit}`] : [];
      });
    },height);
    assert.deepEqual(covered,[],`The show on a phone with ${width} by ${height} px in sight below its browser bar`);
  }
  await phone.send('Emulation.setSmallViewportHeightDifferenceOverride', { difference: 0 });
  await phone.detach();
  // Controls for the audit itself: a six dancer reveal with the lanterns hung in the wrong place must fail it, and the
  // right place must pass. Without these a lantern audit that never fires would look the same as one that works.
  await page.setViewportSize({width:1920,height:1080});
  await page.evaluate(() => { window.dispatchEvent(new Event('resize')); });
  // Nobody was picked at the timeout, so both bearers show a Missed bearer label. A full reveal shows check badges.
  for (const [state,what,lamp] of [
    ['timeout','over a face',{reach:.30,drop:-.42,size:80}],
    ['timeout','over a tag',{reach:0,drop:-.70,size:80}],
    ['timeout','over another dancer',{reach:1.1,drop:.08,size:80}],
    ['timeout','over a verdict label',{reach:.30,drop:-.95,size:300}],
    ['reveal','over a check badge',{reach:.55,drop:-.70,size:80}],
  ]) {
    await page.evaluate(([act,show])=>window.renderAct(act,show),[4,state]);
    assert.deepEqual(await page.evaluate(auditShow,paths[4]),[],`The hip lanterns must pass the audit in the ${state} state`);
    const problems = await page.evaluate(auditShow,{...paths[4],lamp});
    assert.ok(problems.some(problem=>String(problem[0]).endsWith(what)),`The audit must catch a lantern ${what}: ${JSON.stringify(problems)}`);
  }
  console.log('Lantern audit controls: a lantern over a face, a tag, a check badge, a verdict label and another dancer each fail the audit.');
  await page.evaluate(()=>window.renderAct(0,'normal','practice'));
  await expect(page.locator('#play-mode')).toHaveText('Unranked practice');
  assert.deepEqual(await page.locator('#timeline em').allTextContents(),['2.4','5.6','5.2','']);
  await page.evaluate(()=>window.renderAct(0,'normal','temporary'));
  await expect(page.locator('#play-mode')).toHaveText('Temporary results');
  console.log(`${37*sizes.length} live layouts passed including all six acts, ${sizes.length} sizes, both wrong picks and timeout.`);
  assert.deepEqual(errors, []);
  console.log('Bleed layout geometry, synchronized pick controls, reveal states, dance ticker, arena decoration, and stacked phone layout passed.');
} finally {
  await browser?.close();
  if (server.exitCode === null) { const exited = once(server, 'exit'); server.kill(); await exited; }
}