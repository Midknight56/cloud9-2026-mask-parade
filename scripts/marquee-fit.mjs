// Fit check for the second screen (index.html?marquee). It measures the card, its footer line and the version line, and the size of
// the page, in two ways:
// (1) measureFit: each size of the browser test, with an empty board and with ten rows;
// (2) measureSweep: a Full HD width at many heights from 1031 to 1200 px, with eight, nine and ten rows. A board of ten
//     rows used to touch the top edge of the screen between 1,031 and 1,060 px.
// scripts/browser.mjs runs both on the packaged site. To look at any other build, serve it and run
// `node scripts/marquee-fit.mjs <address of the build, such as http://127.0.0.1:4179/>`; the table is printed and the exit code is 1 on a problem.
import { pathToFileURL } from 'node:url';

export const SIZES = [[360, 640], [390, 844], [844, 390], [768, 1024], [1000, 800], [1024, 768], [1280, 1024], [1280, 720], [1920, 1080], [2560, 1080]];
export const ROW_COUNTS = [0, 10];
export const SWEEP_WIDTH = 1920;
export const SWEEP_HEIGHTS = [1031, 1040, 1050, 1060, 1070, 1080, 1090, 1100, 1110, 1120, 1130, 1140, 1142, 1143, 1150, 1160, 1200];
export const SWEEP_ROWS = [8, 9, 10];
// A booth screen is a landscape display of at least 1000 by 720 pixels. On those the page must not scroll and everything must sit
// inside the screen. A phone or a small tablet may scroll down, but nothing may be wider than the screen.
export const BOOTH_SCREEN = ([width, height]) => width >= 1000 && height >= 720;
export const EDGE = 16;

async function fillBoard(page, count) {
  await page.evaluate(async total => {
    const { BoothStore, boardKey, localDay, ticketKey } = await import('/booth/store.js');
    const store = await BoothStore.open();
    try {
      const owner = 'marquee-fit-fixture';
      if (!await store.claim(owner)) throw new Error('Unable to claim the disposable fixture seat');
      const day = localDay();
      for (let index = 0; index < total; index++) {
        const entry = { key: ticketKey(day, 'fixture-' + index), board: boardKey(day), day,
          finish: Date.now() + index, alias: 'Golden Plover ' + (800 + index),
          points: 1000 - index * 100, hits: 10 - index, perfect: 0 };
        if (await store.seal(owner, { entry, seed: '0'.repeat(24), log: [] }) !== 'saved') throw new Error('Synthetic board fixture did not save');
      }
      await store.relinquish(owner);
      window.dispatchEvent(new Event('focus'));
    } finally { store.close(); }
  }, count);
  await page.waitForFunction(total => document.querySelectorAll('#full-leaders li').length === total, count);
}

async function openMarquee(browser, origin, width, height, rows) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(origin.replace(/\/?$/, '/') + '?marquee');
  await page.waitForSelector('#marquee:not([hidden])');
  if (rows) await fillBoard(page, rows);
  else await page.waitForFunction(() => /waiting/.test(document.getElementById('marquee-empty')?.textContent ?? ''));
  await page.evaluate(() => document.fonts.ready);
  return { context, page };
}

function measure() {
  const box = selector => {
    const element = document.querySelector(selector);
    if (!element) return null;
    const b = element.getBoundingClientRect();
    return { left: b.left, top: b.top + scrollY, right: b.right, bottom: b.bottom + scrollY };
  };
  const root = document.documentElement;
  return { viewport: [innerWidth, innerHeight], page: [root.scrollWidth, root.scrollHeight],
    card: box('.marquee-board'), footer: box('.marquee-board footer'), version: box('.marquee-version') };
}

/** Measures every size with an empty board and with ten rows. `origin` is the address of a served build. */
export async function measureFit(browser, origin, sizes = SIZES, rowCounts = ROW_COUNTS) {
  const results = [];
  for (const [width, height] of sizes) {
    for (const rows of rowCounts) {
      const { context, page } = await openMarquee(browser, origin, width, height, rows);
      try {
        await page.waitForTimeout(300);
        results.push({ size: `${width}x${height}`, width, height, rows, ...await page.evaluate(measure) });
      } finally { await context.close(); }
    }
  }
  return results;
}

/** Measures one board at many screen heights, by resizing the same page. */
export async function measureSweep(browser, origin, width = SWEEP_WIDTH, heights = SWEEP_HEIGHTS, rowCounts = SWEEP_ROWS) {
  const results = [];
  for (const rows of rowCounts) {
    const { context, page } = await openMarquee(browser, origin, width, heights[0], rows);
    try {
      for (const height of heights) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.waitForTimeout(60);
        results.push({ size: `${width}x${height}`, width, height, rows, ...await page.evaluate(measure) });
      }
    } finally { await context.close(); }
  }
  return results;
}

/** The problems of one measurement: an empty list means it fits. */
export function fitProblems(cell) {
  const problems = [];
  const booth = BOOTH_SCREEN([cell.width, cell.height]);
  const label = `${cell.size} with ${cell.rows} rows`;
  if (cell.page[0] > cell.width + .5) problems.push(`${label}: the page is ${cell.page[0]} px wide in a screen ${cell.width} px wide`);
  if (booth && cell.page[1] > cell.height + .5) problems.push(`${label}: the page is ${cell.page[1]} px high in a screen ${cell.height} px high, ${cell.page[1] - cell.height} px too much`);
  for (const part of ['card', 'footer', 'version']) {
    const b = cell[part];
    if (!b) { problems.push(`${label}: no ${part} on the page`); continue; }
    const gaps = { left: b.left, right: cell.width - b.right };
    if (booth) { gaps.top = b.top; gaps.bottom = cell.height - b.bottom; }
    for (const [edge, gap] of Object.entries(gaps)) {
      if (gap < EDGE - .5) problems.push(`${label}: the ${part} is ${gap.toFixed(1)} px from the ${edge} edge, it needs ${EDGE}`);
    }
  }
  return problems;
}

export function fitTable(results) {
  return results.map(cell => {
    const margin = part => {
      const b = cell[part];
      return b ? Math.min(b.left, cell.width - b.right, b.top, cell.height - b.bottom) : NaN;
    };
    const problems = fitProblems(cell);
    return `${cell.size.padEnd(9)} rows ${String(cell.rows).padStart(2)}  page ${cell.page.join('x').padEnd(9)} of ${cell.viewport.join('x').padEnd(9)} `
      + `least gap card ${margin('card').toFixed(1).padStart(6)} footer ${margin('footer').toFixed(1).padStart(6)} version ${margin('version').toFixed(1).padStart(6)}  `
      + (BOOTH_SCREEN([cell.width, cell.height]) ? 'booth ' : 'phone ') + (problems.length ? `FAIL (${problems.length})` : 'ok');
  }).join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createRequire } = await import('node:module');
  const { chromium } = createRequire(import.meta.url)('playwright');
  const origin = process.argv[2];
  if (!origin) throw new Error('Give the address of a served build.');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  try {
    const sizes = await measureFit(browser, origin);
    console.log(fitTable(sizes));
    const sweep = await measureSweep(browser, origin);
    console.log('--- heights ' + SWEEP_HEIGHTS[0] + ' to ' + SWEEP_HEIGHTS.at(-1) + ' at width ' + SWEEP_WIDTH + ', ' + SWEEP_ROWS.join(', ') + ' rows ---');
    console.log(fitTable(sweep));
    const problems = [...sizes, ...sweep].flatMap(fitProblems);
    problems.forEach(problem => console.log('PROBLEM ' + problem));
    console.log(problems.length ? `${problems.length} problems` : `The second screen fits at every size and height (${sizes.length + sweep.length} measurements).`);
    process.exitCode = problems.length ? 1 : 0;
  } finally { await browser.close(); }
}
