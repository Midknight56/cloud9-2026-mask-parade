// What the film and the gallery pictures share: the packaged game, the drawn scenes, a hidden Chrome, and guests who really play.
// Needs private/mask-parade-<version>.zip from `npm run package`.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const repo = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(repo, 'package.json'));
const { chromium } = require('playwright');
const { version } = require('./package.json');
// The live address of the game. In the film and in the gallery pictures the QR code opens it, as on the live page itself,
// so a viewer can scan the picture.
export const LIVE = 'https://mask-parade.pages.dev';
export const ORIGIN = 'http://127.0.0.1:4296';
export const SCENES = 'http://127.0.0.1:8791';
export const PIN = '4821';
export const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.md': 'text/plain; charset=utf-8', '.json': 'application/json' };

const HELPERS = () => {
  // Shows each press as a touch dot. The dot never takes the press itself.
  addEventListener('pointerdown', (e) => {
    const dot = document.createElement('i');
    dot.style.cssText = `position:fixed;left:${e.clientX - 44}px;top:${e.clientY - 44}px;width:88px;height:88px;border-radius:50%;background:rgba(255,255,255,.5);border:6px solid #070B1A;box-shadow:0 0 0 6px #F2C14E;pointer-events:none;z-index:2147483647`;
    (document.querySelector('dialog[open]') || document.body).append(dot);
    dot.animate([{ transform: 'scale(.55)', opacity: 1 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(1.5)', opacity: 0 }], { duration: 620, easing: 'ease-out' }).onfinish = () => dot.remove();
  }, true);
  // The random source is fixed for one start call, so the film script knows the right masks, like a guest who tracks well.
  const word = (seed, i) => (Math.imul(i + 1, 2654435761) ^ seed) >>> 0;
  window.__fixRandom = (seed) => {
    const real = crypto.getRandomValues.bind(crypto); let i = 0;
    crypto.getRandomValues = (array) => { if (array instanceof Uint32Array && array.length === 1) { array[0] = word(seed, i++); return array; } return real(array); };
    window.__restoreRandom = () => { crypto.getRandomValues = real; };
  };
  window.__answersFor = async (seed, previous) => {
    const { makePerformance } = await import('/dance/paths.js');
    let i = 0;
    const draw = (limit) => { const ceiling = Math.floor(0x1_0000_0000 / limit) * limit; let w; do { w = word(seed, i++); } while (w >= ceiling); return w % limit; };
    return makePerformance(previous, draw).dances.map((d) => ({ answer: d.answer, count: d.act.count }));
  };
};

export async function openStage(take, { width = 1920, height = 1080, deviceScaleFactor = 1, init = [] } = {}) {
  const pkg = path.join(take, 'pkg');
  if (!fs.existsSync(pkg)) execFileSync('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${path.join(repo, 'private', `mask-parade-${version}.zip`)}' -DestinationPath '${pkg}'`], { windowsHide: true });
  const scenes = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, SCENES).pathname);
    const file = name === '/scene.html' ? path.join(import.meta.dirname, 'scene.html') : name.startsWith('/take/') ? path.join(take, name.slice(6)) : name.startsWith('/docs/') ? path.join(repo, name) : path.join(pkg, name);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  }).listen(8791, '127.0.0.1');
  const booth = spawn(process.execPath, [path.join(pkg, 'serve.mjs'), '4296'], { cwd: pkg, stdio: 'ignore', windowsHide: true });
  await sleep(1500);
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--mute-audio'] });
  const stage = { browser, outside: [], errors: [] };
  stage.context = async (size) => {
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor || 1, serviceWorkers: 'block' });
    for (const hook of [HELPERS, ...init]) await context.addInitScript(hook);
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(ORIGIN + '/') || url.startsWith(SCENES + '/')) return route.continue();
      stage.outside.push(url); return route.abort('internetdisconnected');
    });
    // The booth file holds the live address and a staff PIN, as a booth would set them. Nothing else in the package is changed.
    await context.route(ORIGIN + '/booth.json', (route) => route.fulfill({ json: { ...JSON.parse(fs.readFileSync(path.join(pkg, 'booth.json'), 'utf8')), site: LIVE, pin: PIN } }));
    return context;
  };
  stage.main = await stage.context({ width, height, deviceScaleFactor });
  stage.open = async (url, context = stage.main) => { const page = await context.newPage(); page.on('pageerror', (e) => stage.errors.push(e.message)); await page.goto(url); return page; };
  stage.game = async (context) => {
    const game = await stage.open(ORIGIN + '/', context);
    await game.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 30000 });
    return game;
  };
  stage.close = async () => { await browser.close(); booth.kill(); scenes.close(); };
  return stage;
}

/** A real press in the middle of an element, so that the touch dot shows the place. */
export async function press(page, selector) {
  const box = await page.locator(selector).filter({ visible: true }).first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

/** One guest: a press on the start button, then the masks of each dance. `wrong` is the one dance (0 to 5) with a wrong pick.
 *  `at(name, dance)` runs at "start", "marks", "pick" (each mask), "picked" (all of them) and "reveal". */
export async function play(game, { seed, wrong = -1, dances = 6, at = async () => {} }) {
  const previous = await game.evaluate(() => (localStorage.getItem('mask-parade-motifs') ?? '').split('/')[1] ?? '');
  await game.evaluate((s) => window.__fixRandom(s), seed);
  await press(game, '#start, #again');
  await game.evaluate(() => window.__restoreRandom());
  await at('start', 0);
  const answers = await game.evaluate(([s, p]) => window.__answersFor(s, p), [seed, previous]);
  for (let dance = 0; dance < dances; dance++) {
    await game.waitForFunction((n) => document.getElementById('act-marker').textContent.startsWith(`0${n}`) && !document.getElementById('marks').hidden && document.querySelector('#marks [data-choose]'), dance + 1, { timeout: 25000 });
    await at('marks', dance);
    const { answer, count } = answers[dance];
    const picks = dance === wrong ? [Array.from({ length: count }, (_, i) => i + 1).find((n) => !answer.includes(n)), ...answer.slice(1)] : answer;
    await sleep(460 + (dance % 2) * 160);
    // The film shows both ways to answer: the number in dances 1 and 2, then the dancer and the number in dance 3, then the dancer.
    for (const [i, number] of picks.entries()) { await press(game, `#marks [data-${dance < 2 || (dance === 2 && i === 1) ? 'choose' : 'body'}="${number}"]`); await at('pick', dance); await sleep(260); }
    await press(game, '#confirm');
    await at('picked', dance);
    await game.locator('.reveal-chip').first().waitFor({ state: 'attached', timeout: 12000 });
    await at('reveal', dance);
  }
  if (dances === 6) await game.locator('#results-panel').waitFor({ state: 'visible', timeout: 15000 });
}
export const ranked = (game) => game.waitForFunction(() => /#\d/.test(document.getElementById('result-rank').textContent), null, { timeout: 12000 });
/** The link inside the QR code on the screen. */
export const linkOf = (game) => game.evaluate(() => document.getElementById('playbill-qr').dataset.link);
/** The address of one drawn scene. */
export const scene = (name, more = {}) => SCENES + '/scene.html?' + new URLSearchParams({ s: name, ...more });
