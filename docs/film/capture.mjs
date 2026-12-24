// Records the film takes for Mask Parade from the packaged build (private/mask-parade-<version>.zip).
// Real headless Chrome at 1920x1080, every page recorded frame by frame (Chrome screencast, 30 per second) plus the
// game's own sound taken from the page's audio graph. Two visitors really play. The only help: before each start the
// random source is fixed for one call, so the film script knows the right masks, like a guest who tracks well.
// Run: node docs/film/capture.mjs <output folder> <version>
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const repo = path.resolve(import.meta.dirname, '..', '..');
const require = createRequire(path.join(repo, 'package.json'));
const { chromium } = require('playwright');
if (!process.argv[2]) throw new Error('Usage: node docs/film/capture.mjs <output folder>');
const out = path.resolve(process.argv[2]);
const version = process.argv[3] || '0.5.0';
const ORIGIN = 'http://127.0.0.1:4296';
const VIEWER = 'http://127.0.0.1:8791';
const LIVE = 'https://mask-parade.pages.dev'; // the QR code opens the live page, so a viewer can scan it from the film
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// empty the output folder (not the folder itself: Windows refuses to delete a folder that a shell stands in)
fs.mkdirSync(out, { recursive: true });
for (const entry of fs.readdirSync(out)) fs.rmSync(path.join(out, entry), { recursive: true, force: true });
const pkg = path.join(out, 'pkg');
execFileSync('powershell.exe', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${path.join(repo, 'private', `mask-parade-${version}.zip`)}' -DestinationPath '${pkg}'`], { windowsHide: true });

const viewerServer = http.createServer((req, res) => {
  const url = new URL(req.url, VIEWER);
  if (url.pathname === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(import.meta.dirname, 'viewer.html'))); }
  const file = path.resolve(repo, url.pathname.slice(1));
  if (!file.startsWith(repo) || !fs.existsSync(file)) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(fs.readFileSync(file));
}).listen(8791, '127.0.0.1');
const server = spawn(process.execPath, [path.join(pkg, 'serve.mjs'), '4296'], { cwd: pkg, stdio: 'ignore', windowsHide: true });
await sleep(1800);

const INIT = () => {
  window.__ev = [];
  for (const type of ['blur', 'focus', 'pagehide']) window.addEventListener(type, () => window.__ev.push([type, Math.round(performance.now())]));
  document.addEventListener('visibilitychange', () => window.__ev.push(['vis:' + document.visibilityState, Math.round(performance.now())]));
  const origConnect = AudioNode.prototype.connect;
  window.__streams = [];
  AudioNode.prototype.connect = function (dest, ...rest) {
    const result = origConnect.call(this, dest, ...rest);
    try {
      if (dest instanceof AudioDestinationNode) {
        const ctx = this.context;
        if (!ctx.__tap) {
          ctx.__tap = ctx.createMediaStreamDestination(); window.__streams.push(ctx.__tap.stream);
          if (window.__mix) window.__mix.createMediaStreamSource(ctx.__tap.stream).connect(window.__mixDst);
        }
        origConnect.call(this, ctx.__tap);
      }
    } catch { /* the game keeps its own sound path */ }
    return result;
  };
  window.__startRec = () => {
    const chunks = (window.__chunks = []);
    const mix = (window.__mix = new AudioContext()); const dst = (window.__mixDst = mix.createMediaStreamDestination());
    for (const s of window.__streams) mix.createMediaStreamSource(s).connect(dst);
    window.__rec = new MediaRecorder(dst.stream, { mimeType: 'audio/webm;codecs=opus' });
    window.__rec.ondataavailable = (e) => chunks.push(e.data);
    window.__rec.start(250);
  };
  window.__stopRec = () => new Promise((resolve) => {
    window.__rec.onstop = async () => {
      const bytes = new Uint8Array(await new Blob(window.__chunks).arrayBuffer());
      let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
      resolve(btoa(s));
    };
    window.__rec.stop();
  });
  // A fixed random source for one start call, so the film script can work out the right masks.
  const word = (seed, i) => (Math.imul(i + 1, 2654435761) ^ seed) >>> 0;
  window.__fixRandom = (seed) => {
    const orig = crypto.getRandomValues.bind(crypto); let i = 0;
    crypto.getRandomValues = (array) => { if (array instanceof Uint32Array && array.length === 1) { array[0] = word(seed, i++); return array; } return orig(array); };
    window.__restoreRandom = () => { crypto.getRandomValues = orig; };
  };
  window.__answersFor = async (seed, previous) => {
    const { makePerformance } = await import('/dance/paths.js');
    let i = 0;
    const draw = (limit) => { const ceiling = Math.floor(0x1_0000_0000 / limit) * limit; let w; do { w = word(seed, i++); } while (w >= ceiling); return w % limit; };
    return makePerformance(previous, draw).dances.map((d) => ({ answer: d.answer, count: d.act.count }));
  };
};

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
await context.addInitScript(INIT);
const outside = [];
await context.route('**/*', (route) => {
  const u = route.request().url();
  // the booth file names the live address, as on the live page; nothing else in the package is changed
  if (u === ORIGIN + '/booth.json') return route.fulfill({ json: { ...JSON.parse(fs.readFileSync(path.join(pkg, 'booth.json'), 'utf8')), site: LIVE } });
  if (u.startsWith(ORIGIN + '/') || u.startsWith(VIEWER + '/')) return route.continue();
  outside.push(u); return route.abort('internetdisconnected');
});

const clock0 = Date.now();
const now = () => (Date.now() - clock0) / 1000;
const takes = {};
async function recorder(name, page) {
  const dir = path.join(out, 'frames', name); fs.mkdirSync(dir, { recursive: true });
  const cdp = await context.newCDPSession(page); const list = []; let last = -1; let n = 0;
  // Each picture keeps the time Chrome made it, not the time it came in. On a busy PC an older picture can come in late: it is left out.
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const t = metadata.timestamp - clock0 / 1000;
    if (t - last >= 1 / 30 - 0.002) { last = t; const file = path.join(dir, String(n++).padStart(6, '0') + '.jpg'); fs.writeFileSync(file, Buffer.from(data, 'base64')); list.push([+t.toFixed(3), path.basename(file)]); }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 2 });
  // Chrome sends screencast frames only when the picture changes, so a still page needs one frame of its own.
  const first = await page.screenshot({ type: 'jpeg', quality: 80 });
  const firstName = String(n++).padStart(6, '0') + '.jpg';
  fs.writeFileSync(path.join(dir, firstName), first); list.push([+now().toFixed(3), firstName]);
  takes[name] = { list, cdp };
}
async function stopRecorder(name) {
  await takes[name].cdp.send('Page.stopScreencast').catch(() => {});
  fs.writeFileSync(path.join(out, name + '.frames.json'), JSON.stringify({ frames: takes[name].list.sort((a, b) => a[0] - b[0]) }));
}

const marquee = await context.newPage();
await marquee.goto(ORIGIN + '/?marquee');
const game = await context.newPage();
await game.goto(ORIGIN + '/');
await game.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 30000 });
await game.mouse.move(1500, 900);
await sleep(1500);
const pageErrors = [];
for (const p of [game, marquee]) p.on('pageerror', (e) => pageErrors.push(e.message));

const t0 = now();
await game.evaluate(() => { window.__trace = []; setInterval(() => window.__trace.push([Math.round(performance.now() / 1000), document.getElementById('phase-title')?.textContent, document.getElementById('play-mode')?.textContent, document.getElementById('points')?.textContent]), 2000); });
await recorder('game', game);
await game.evaluate(() => window.__startRec());
const mark = {};
const at = async (seconds) => { const wait = seconds - (now() - t0); if (wait > 0) await sleep(wait * 1000); };

async function visitor(label, startAt, seed, wrongAct, initials) {
  await at(startAt);
  const previous = await game.evaluate(() => (localStorage.getItem('mask-parade-motifs') ?? '').split('/')[1] ?? '');
  await game.evaluate((s) => window.__fixRandom(s), seed);
  const button = game.locator('#start, #again').filter({ visible: true }).first();
  await button.click({ force: true });
  await game.evaluate(() => window.__restoreRandom());
  const runStart = now() - t0;
  mark[label + '-start'] = runStart;
  const dances = await game.evaluate(([s, p]) => window.__answersFor(s, p), [seed, previous]);
  for (let act = 0; act < 6; act++) {
    await at(runStart + 7.0 + 9 * act + 1.0 + (act % 2) * 0.6);
    let picks = dances[act].answer;
    if (act === wrongAct) {
      const wrong = Array.from({ length: dances[act].count }, (_, i) => i + 1).filter((n) => !picks.includes(n));
      picks = [wrong[0], ...picks.slice(1)];
    }
    for (const n of picks) { await game.keyboard.press(String(n)); await sleep(260); }
    await game.keyboard.press('Enter');
  }
  await at(runStart + 56.3);
  await game.locator('#results-panel').waitFor({ state: 'visible', timeout: 5000 }).catch(async (e) => {
    console.log('STATE', JSON.stringify(await game.evaluate(() => ({ phase: document.getElementById('phase-title').textContent, mode: document.getElementById('play-mode').textContent, points: document.getElementById('points').textContent, focus: document.hasFocus(), hidden: document.hidden, trace: window.__trace.slice(-3).join(' | '), screen: document.getElementById('game').dataset.screen, dialog: document.getElementById('dialog').open ? document.getElementById('dialog-body').innerText.slice(0, 200) : '' }))));
    console.log('PAGEERRORS', JSON.stringify(pageErrors));
    throw e;
  });
  mark[label + '-results'] = now() - t0;
  await game.waitForFunction(() => /#\d/.test(document.getElementById('result-rank').textContent), null, { timeout: 6000 });
  if (initials) {
    await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
    await sleep(900);
    await game.locator('#initials-input').pressSequentially(initials, { delay: 260 });
    await sleep(600);
    await game.locator('#initials-save').click();
    mark[label + '-initials'] = now() - t0;
  }
}

await visitor('v1', 1.0, 0x51a3, -1, 'AB');
await recorder('board1', marquee);
const { link, matrix } = await game.evaluate(() => ({ ...document.getElementById('playbill-qr').dataset }));
await at(mark['v1-results'] + 9.0);                 // the score screen resets by itself after 8 seconds
await stopRecorder('board1');
const card = await context.newPage();
await card.goto(link.replace(LIVE, ORIGIN));   // the same page and the same link text, from this PC
mark['card-open'] = now() - t0;
// record only once the page shows its text, so the take starts on the finished playbill
await card.waitForSelector('#playbill-content:not([hidden])', { timeout: 8000 });
await card.evaluate(() => document.fonts.ready);
await sleep(600);
await recorder('card', card);
await at(mark['card-open'] + 5.2);
await stopRecorder('card');
await card.screenshot({ path: path.join(out, 'still-card.png') });   // a sharp still of the same page, for the gallery
await card.close();
await game.bringToFront();
await sleep(500);
await visitor('v2', mark['card-open'] + 6.0, 0x9c11, 1, null);
await recorder('board2', marquee);
await at(mark['v2-results'] + 8.4);
await stopRecorder('board2');
await marquee.screenshot({ path: path.join(out, 'still-board2.png') });   // both guests ranked, a sharp still for the gallery
mark['v2-reset'] = now() - t0;
await game.locator('#practice').click({ force: true });
mark['practice'] = now() - t0;
await at(mark['practice'] + 10);
mark['end-game'] = now() - t0;
const audio = await game.evaluate(() => window.__stopRec());
fs.writeFileSync(path.join(out, 'game.webm'), Buffer.from(audio, 'base64'));
await stopRecorder('game');
fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify({ t0, mark, outside, pageErrors, link }, null, 2));
// the code of visitor 1 once more, large, for the scene with the page it opens
const codePage = await context.newPage();
await codePage.setContent('<style>body{margin:0;background:transparent}canvas{display:block;padding:10px;background:#fff;border:2px solid #BFE9FF}</style><canvas></canvas>');
await codePage.evaluate((list) => {
  const dot = 7, quiet = 4, canvas = document.querySelector('canvas');
  canvas.width = canvas.height = (list.length + quiet * 2) * dot;
  const pen = canvas.getContext('2d');
  list.forEach((row, y) => [...row].forEach((dark, x) => { if (dark === '1') pen.fillRect((x + quiet) * dot, (y + quiet) * dot, dot, dot); }));
}, matrix.trim().split('\n'));
await codePage.locator('canvas').screenshot({ path: path.join(out, 'code.png'), omitBackground: true });
await codePage.close();

const viewer = await context.newPage();
async function show(name, file, seconds, range = {}) {
  await viewer.goto(`${VIEWER}/?file=${encodeURIComponent(file)}&from=${range.from || 0}&to=${range.to || 0}&ms=${seconds * 1000}`);
  await viewer.waitForFunction(() => window.__ready === true, null, { timeout: 5000 });
  await viewer.screenshot({ path: path.join(out, 'still-' + name + '.png') });   // the top of the file, a sharp still for the gallery
  await recorder(name, viewer);
  const start = now();
  await viewer.evaluate(() => window.__scroll());
  await sleep(Math.max(0, seconds * 1000 - (now() - start) * 1000));
  await stopRecorder(name);
}
await show('v-e2e', 'docs/E2E.md', 10);
await show('v-outside', 'docs/OUTSIDE-CHECK.md', 6);
await show('v-task', 'docs/tasks/03-booth-wire.md', 5.5);
await show('v-log', 'docs/JETBRAINS-LOG.md', 5);
await show('v-guidelines', '.junie/guidelines.md', 4);
const hunt = fs.readFileSync(path.join(repo, 'docs/AIR-FAULT-HUNT.md'), 'utf8').split('\n').findIndex((l) => l.startsWith('## The fault it fixed'));   // the fault and the failing test, not the wide table above them
await show('v-air', 'docs/AIR-FAULT-HUNT.md', 6.5, { from: hunt, to: hunt + 21 });
await show('v-webstorm', 'docs/WEBSTORM.md', 5.5, { from: 0, to: 17 });   // the 0.5.0 run only: the older runs below it name older counts

await browser.close(); server.kill(); viewerServer.close();
console.log(JSON.stringify({ marks: mark, outside: outside.length, pageErrors: pageErrors.length }));
