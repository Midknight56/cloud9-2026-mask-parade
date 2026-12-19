import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { freemem } from 'node:os';
import { once } from 'node:events';
import { setTimeout } from 'node:timers/promises';
import { chromium, expect } from 'playwright/test';

const port = 4195;
const url = `http://127.0.0.1:${port}/`;
const viewports = [[390, 844], [500, 320], [540, 360], [640, 360], [844, 390], [1280, 600], [1280, 720], [1366, 768], [1920, 1080]];
const errors = [];
const failed = [];
const external = [];
if (freemem() < 8 * 1024 ** 3) throw new Error('At least 8 GiB of free memory is required before starting the browser.');
const server = spawn(process.execPath, ['dist/serve.mjs', String(port)], {
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let browser;

async function reachServer() {
  for (let attempt = 0; attempt < 40; attempt++) {
    if (server.exitCode !== null) throw new Error('The packaged server exited before it could respond.');
    try { if ((await fetch(url)).ok) return; } catch { /* Wait for the loopback server. */ }
    await setTimeout(100);
  }
  throw new Error('The packaged server did not start within four seconds.');
}

function watch(page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.location().url + ': ' + message.text());
  });
  page.on('requestfailed', request => failed.push(`${request.url()}: ${request.failure()?.errorText ?? 'failed'}`));
  page.on('response', response => {
    if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`);
  });
}

async function setViewport(page, [width, height]) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => getComputedStyle(document.body).width);
}

async function checkFontsAndFit(page, titleSelector, label) {
  const result = await page.evaluate(async titleSelector => {
    await document.fonts.load('600 24px "Teko"');
    await document.fonts.load('600 18px "Rajdhani"');
    const title = getComputedStyle(document.querySelector(titleSelector)).fontFamily;
    const visible = [...document.querySelectorAll('body *')].filter(element => {
      const style = getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden' && element.getBoundingClientRect().width > 0;
    });
    const outliers = visible.filter(element => {
      const box = element.getBoundingClientRect();
      return box.width > innerWidth + 1 || box.left < -1 || box.right > innerWidth + 1;
    }).map(element => `${element.tagName.toLowerCase()}${element.id ? '#' + element.id : ''}.${String(element.className?.baseVal ?? element.className ?? '').trim().replace(/\s+/gu, '.')}`);
    return {
      teko: document.fonts.check('600 24px "Teko"'),
      rajdhani: document.fonts.check('600 18px "Rajdhani"'),
      title,
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
      outliers,
      cssRules: document.styleSheets[0]?.cssRules.length ?? 0,
      width: innerWidth,
    };
  }, titleSelector);
  assert.equal(result.teko, true, `${label} ${result.width}px: Teko did not load`);
  assert.equal(result.rajdhani, true, `${label} ${result.width}px: Rajdhani did not load`);
  assert.match(result.title, /^Teko\b/u, `${label} ${result.width}px title font: ${result.title}`);
  assert.equal(result.pageOverflow, false, `${label} ${result.width}px: horizontal page scroll`);
  assert.deepEqual(result.outliers, [], `${label} ${result.width}px: elements outside viewport`);
  assert.ok(result.cssRules > 0, `${label} ${result.width}px: stylesheet did not parse`);
}

async function checkContrast(page, selector, label, minRatio) {
  const ratio = await page.locator(selector).evaluate(element => {
    const rgb = value => {
      const match = value.match(/[\d.]+/gu)?.map(Number) ?? [];
      return match.length >= 3 ? [match[0], match[1], match[2], match[3] ?? 1] : [0, 0, 0, 0];
    };
    const composite = (front, back) => {
      const alpha = front[3];
      return [0, 1, 2].map(index => front[index] * alpha + back[index] * (1 - alpha)).concat(1);
    };
    let background = [7, 11, 26, 1];
    let opacity = 1;
    const ancestors = [];
    for (let node = element; node && node !== document.documentElement; node = node.parentElement) ancestors.push(node);
    for (const node of ancestors.reverse()) {
      const style = getComputedStyle(node);
      const color = rgb(style.backgroundColor);
      if (color[3] > 0) background = composite(color, background);
      opacity *= Number(style.opacity);
    }
    const foreground = rgb(getComputedStyle(element).color);
    foreground[3] *= opacity;
    const text = composite(foreground, background);
    const luminance = color => color.slice(0, 3).map(channel => {
      const normalized = channel / 255;
      return normalized <= .04045 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
    }).reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
    const values = [luminance(text), luminance(background)].sort((a, b) => b - a);
    return {
      ratio: (values[0] + .05) / (values[1] + .05),
      foreground: getComputedStyle(element).color,
      background: getComputedStyle(element).backgroundColor,
      opacity,
    };
  });
  assert.ok(ratio.ratio >= minRatio,
    `${label} contrast ${ratio.ratio.toFixed(2)}:1 is below ${minRatio}:1 (text ${ratio.foreground}, background ${ratio.background}, opacity ${ratio.opacity})`);
}

async function assertMarkAndTimeline(page, width) {
  const result = await page.evaluate(() => {
    const stage = document.querySelector('#stage').getBoundingClientRect();
    const stageSide = document.querySelector('.stage-side').getBoundingClientRect();
    const marks = [...document.querySelectorAll('.mark')].map(mark => {
      const rect = mark.getBoundingClientRect();
      const centerX = stage.left + Number.parseFloat(mark.style.left) / 100 * stage.width;
      const centerY = stage.top + Number.parseFloat(mark.style.top) / 100 * stage.height;
      const face = {
        left: centerX - 22 * stage.width / 1000,
        right: centerX + 22 * stage.width / 1000,
        top: centerY - 47 * stage.height / 600,
        bottom: centerY - 13 * stage.height / 600,
      };
      return {
        width: rect.width,
        height: rect.height,
        insideScene: rect.left >= stageSide.left - 1 && rect.top >= stageSide.top - 1 && rect.right <= stageSide.right + 1 && rect.bottom <= stageSide.bottom + 1,
        insideViewport: rect.left >= -1 && rect.top >= -1 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1,
        touchesFace: rect.left <= face.right && rect.right >= face.left && rect.top <= face.bottom && rect.bottom >= face.top,
        clipPath: getComputedStyle(mark).clipPath,
      };
    });
    const ticks = [...document.querySelectorAll('#timeline span')];
    const timer = document.querySelector('#timer').getBoundingClientRect();
    return {
      marks,
      timer: { top: timer.top, bottom: timer.bottom, height: timer.height, viewport: innerHeight },
      backgrounds: ticks.map(tick => getComputedStyle(tick).backgroundColor),
      labels: ticks.map(tick => getComputedStyle(tick, '::after').content.replaceAll('"', '')),
      labelTransforms: ticks.map(tick => getComputedStyle(tick, '::after').textTransform),
      grows: ticks.map(tick => getComputedStyle(tick).flexGrow),
    };
  });
  assert.ok(result.marks.length > 0, `${width}px answer: mask marks missing`);
  assert.ok(result.timer.height > 0 && result.timer.top >= 0 && result.timer.bottom <= result.timer.viewport,
    `${width}px timer is outside the viewport: ${JSON.stringify(result.timer)}`);
  for (const mark of result.marks) {
    assert.ok(mark.width >= 44 && mark.height >= 44, `${width}px mark is under 44 by 44: ${JSON.stringify(mark)}`);
    assert.ok(mark.insideScene, `${width}px mark is outside the clipped stage area: ${JSON.stringify(mark)}`);
    assert.ok(mark.insideViewport, `${width}px mark is outside viewport: ${JSON.stringify(mark)}`);
    assert.notEqual(mark.clipPath, 'none', `${width}px mark has no clip path`);
  }
  if (width === 1280 || width === 1920) {
    for (const mark of result.marks) assert.equal(mark.touchesFace, false, `${width}px mark touches the dancer face: ${JSON.stringify(mark)}`);
  }
  assert.deepEqual(result.labels, ['cue', 'track', 'answer', 'reveal'], `${width}px timeline labels`);
  assert.deepEqual(result.labelTransforms, ['uppercase', 'uppercase', 'uppercase', 'uppercase'], `${width}px timeline label case`);
  assert.deepEqual(result.grows, ['1.5', '3.5', '3', '1'], `${width}px timeline proportions`);
  assert.equal(new Set(result.backgrounds).size, 3, `${width}px phase backgrounds do not distinguish past, current and future`);
}

async function advance(page, milliseconds) {
  while (milliseconds > 0) {
    const segment = Math.min(milliseconds, 190);
    await page.clock.fastForward(segment);
    milliseconds -= segment;
  }
}

async function answerPhase(page, milliseconds = 7210) {
  await advance(page, milliseconds);
  const actual = (await page.locator('#phase-title').textContent()).trim();
  if (actual !== 'Pick their masks') {
    const state = await page.evaluate(() => ({
      screen: document.querySelector('#game').dataset.screen,
      phase: document.querySelector('#phase-title').textContent,
      length: document.querySelector('#length-state').textContent,
      timer: document.querySelector('#timer').textContent,
      now: performance.now(),
      hidden: document.hidden,
      focused: document.hasFocus(),
    }));
    assert.equal(actual, 'Pick their masks', `No answer phase after advancing ${milliseconds} ms; state=${JSON.stringify(state)}`);
  }
}

async function nextAnswer(page) {
  await advance(page, 9000);
  await expect(page.locator('#phase-title')).toHaveText('Pick their masks');
}

async function completeRun(page) {
  for (let act = 1; act < 6; act++) {
    await nextAnswer(page);
    const count = act < 2 ? 1 : 2;
    for (let choice = 1; choice <= count; choice++) await page.keyboard.press(String(choice));
    await page.keyboard.press('Enter');
    await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  }
  await advance(page, 5000);
  await expect(page.locator('#results-panel')).toBeVisible();
}

try {
  await reachServer();
  browser = await chromium.launch({
    headless: true,
    channel: process.env.MASK_PARADE_CHROME ?? 'chrome',
    args: ['--mute-audio'],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === url.slice(0, -1)) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  watch(page);
  await page.goto(url, { waitUntil: 'networkidle' });
  await expect(page.locator('#start')).toBeEnabled();
  // loadPlates marks the canvas local only after all three performer states decode and pass validation.
  await expect(page.locator('#art')).toHaveAttribute('data-art', 'local');
  await checkFontsAndFit(page, '#main-title', 'lobby');
  await checkContrast(page, '#main-title', 'title', 4.5);
  for (const viewport of viewports) {
    await setViewport(page, viewport);
    await checkFontsAndFit(page, '#main-title', 'lobby');
    await checkContrast(page, '#main-title', 'title', 4.5);
  }
  await setViewport(page, viewports.find(([width]) => width === 1280));
  await page.locator('#settings').click();
  const sound = page.locator('#sound-setting');
  if (await sound.isChecked()) await sound.uncheck();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.clock.install();
  await page.waitForTimeout(120);
  await page.clock.pauseAt(new Date(Date.now() + 250));
  await page.locator('#start').click({ force: true });
  await expect(page.locator('#phase-title')).toHaveText('Places, please');
  await answerPhase(page);
  await setViewport(page, [1920, 1080]);
  await page.clock.runFor(32);
  const { sharpness, reference, stageSize, referenceSize } = await page.locator('#art').evaluate(async canvas => {
    const plate = new Image();
    plate.src = '/MP-04.png';
    await plate.decode();
    const bounds = canvas.getBoundingClientRect();
    const density = Math.min(1.65, window.devicePixelRatio || 1);
    const referenceCanvas = document.createElement('canvas');
    referenceCanvas.width = Math.max(1, Math.round(bounds.width * density));
    referenceCanvas.height = Math.max(1, Math.round(bounds.height * density));
    referenceCanvas.getContext('2d').drawImage(plate, 0, 0, referenceCanvas.width, referenceCanvas.height);
    const measure = surface => {
      const { width, height } = surface;
      const pixels = surface.getContext('2d', { willReadFrequently: true }).getImageData(width - 600 >> 1, height - 300, 600, 300).data;
      const gray = (x, y) => {
        const offset = (y * 600 + x) * 4;
        return .2126 * pixels[offset] + .7152 * pixels[offset + 1] + .0722 * pixels[offset + 2];
      };
      let sum = 0;
      let square = 0;
      let count = 0;
      for (let y = 1; y < 299; y++) for (let x = 1; x < 599; x++) {
        const laplacian = 4 * gray(x, y) - gray(x - 1, y) - gray(x + 1, y) - gray(x, y - 1) - gray(x, y + 1);
        sum += laplacian;
        square += laplacian * laplacian;
        count++;
      }
      return Math.sqrt(square / count - (sum / count) ** 2);
    };
    return {
      sharpness: measure(canvas),
      reference: measure(referenceCanvas),
      stageSize: [canvas.width, canvas.height],
      referenceSize: [referenceCanvas.width, referenceCanvas.height],
    };
  });
  assert.deepEqual(stageSize, referenceSize, 'Stage canvas was not rendered at its 1920x1080 CSS size');
  const sharpnessRatio = sharpness / reference;
  console.log(`1920x1080 stage floor Laplacian standard deviation: ${sharpness.toFixed(2)}; plate reference: ${reference.toFixed(2)}; ratio: ${sharpnessRatio.toFixed(3)}`);
  assert.ok(sharpness >= .8 * reference,
    `1920x1080 stage floor is unexpectedly soft: ${sharpness.toFixed(2)} is ${(sharpnessRatio * 100).toFixed(1)}% of plate reference ${reference.toFixed(2)}`);
  for (const viewport of viewports) {
    await setViewport(page, viewport);
    await assertMarkAndTimeline(page, viewport[0]);
    await checkFontsAndFit(page, '#main-title', 'answer');
  }
  await setViewport(page, viewports[1]);
  await checkContrast(page, '#phase-title', 'phase title', 4.5);
  await page.keyboard.press('1');
  await expect(page.locator('#confirm')).toBeEnabled();
  await checkContrast(page, '#confirm', 'confirm button', 4.5);
  await checkContrast(page, '#marks .mark[aria-pressed="true"] span', 'mask mark', 4.5);
  assert.equal(await page.locator('#marks .mark').first().getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#marks .mark span').first().evaluate(element => getComputedStyle(element, '::before').content), '"✓"');
  await page.keyboard.press('Enter');
  await expect(page.locator('#selection-count')).toHaveText('Answer sealed');
  await completeRun(page);
  const playbillLink = await page.locator('#playbill-qr').getAttribute('data-link');
  assert.ok(playbillLink, 'Ranked result did not create its playbill link');
  for (const viewport of viewports) {
    await setViewport(page, viewport);
    await checkFontsAndFit(page, '#main-title', 'results');
    await checkContrast(page, '#result-points', 'points number', 3);
  }
  await checkContrast(page, '#result-title', 'results title', 4.5);
  await page.close();

  const lobby = await context.newPage();
  watch(lobby);
  await lobby.goto(url, { waitUntil: 'networkidle' });
  await expect(lobby.locator('#home-leaders li')).toHaveCount(1);
  for (const viewport of viewports) {
    await setViewport(lobby, viewport);
    await checkFontsAndFit(lobby, '#main-title', 'lobby standings');
    await checkContrast(lobby, '#home-leaders li', 'leader row', 4.5);
    await checkContrast(lobby, '#home-leaders .place', 'leader rank', 4.5);
    await checkContrast(lobby, '#home-leaders .leader-score', 'leader points', 4.5);
  }

  const marquee = await context.newPage();
  watch(marquee);
  await marquee.goto(url + '?marquee', { waitUntil: 'networkidle' });
  await expect(marquee.locator('#full-leaders li')).toHaveCount(1);
  for (const viewport of viewports) {
    await setViewport(marquee, viewport);
    await checkFontsAndFit(marquee, '#marquee-title', 'marquee');
    if (viewport[0] === 1920) {
      const size = await marquee.locator('#full-leaders li').evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
      assert.ok(size >= 36, `1920px marquee rows are only ${size}px`);
    }
  }

  const operator = await context.newPage();
  watch(operator);
  await operator.goto(url + '?operator=1', { waitUntil: 'networkidle' });
  await expect(operator.locator('#settings')).toHaveText('Operator settings');
  await expect(operator.locator('#home-leaders li')).toHaveCount(1);
  for (const viewport of viewports) {
    await setViewport(operator, viewport);
    await checkFontsAndFit(operator, '#main-title', 'operator');
    if (viewport[0] === 1920) {
      const size = await operator.locator('#home-leaders li').evaluate(element => Number.parseFloat(getComputedStyle(element).fontSize));
      assert.ok(size >= 36, `1920px operator leader rows are only ${size}px`);
    }
  }

  const bill = await context.newPage();
  watch(bill);
  const hash = new URL(playbillLink).hash;
  await bill.goto(url + 'playbill.html' + hash, { waitUntil: 'networkidle' });
  await expect(bill.locator('#playbill-content')).toBeVisible();
  for (const viewport of viewports) {
    await setViewport(bill, viewport);
    await checkFontsAndFit(bill, '#playbill-title', 'playbill');
    await checkContrast(bill, '#playbill-points', 'playbill points', 3);
  }

  assert.deepEqual(external, [], `Unexpected external requests: ${external.join(', ')}`);
  assert.deepEqual(failed, [], `Failed requests: ${failed.join(', ')}`);
  assert.deepEqual(errors, [], `Browser errors: ${errors.join('; ')}`);
  await context.close();
  console.log('Midnight Arena layout, font, phase, contrast, and local request checks passed.');
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill();
    await Promise.race([once(server, 'exit'), setTimeout(2000)]);
  }
}