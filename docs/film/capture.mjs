// Records the film takes for Mask Parade from the packaged build (private/mask-parade-<version>.zip), and the drawn scenes of scene.html.
// Real hidden Chrome, 1920 x 1080, every page recorded picture by picture (Chrome screencast, at most 30 a second), and the
// game's own sound, taken from the page. Two guests really play. Nothing on the game, the board or the phone page is staged.
// The only help: the random source is fixed for each start, so the script knows the right masks, like a guest who tracks well.
// Run: node docs/film/capture.mjs <output folder>
// Only some drawn scenes again, the rest of the take stays: node docs/film/capture.mjs <output folder> offline fault
import fs from 'node:fs';
import path from 'node:path';
import { ORIGIN, PIN, linkOf, openStage, play, press, ranked, scene, sleep } from './stage.mjs';

if (!process.argv[2]) throw new Error('Usage: node docs/film/capture.mjs <output folder>');
const out = path.resolve(process.argv[2]), again = process.argv.slice(3);
// empty the output folder (not the folder itself: Windows refuses to delete a folder that a shell stands in)
fs.mkdirSync(out, { recursive: true });
if (!again.length) for (const entry of fs.readdirSync(out)) fs.rmSync(path.join(out, entry), { recursive: true, force: true });

const SOUND = () => {
  const connect = AudioNode.prototype.connect;
  window.__streams = [];
  AudioNode.prototype.connect = function (dest, ...rest) {
    const result = connect.call(this, dest, ...rest);
    try {
      if (dest instanceof AudioDestinationNode) {
        const ctx = this.context;
        if (!ctx.__tap) {
          ctx.__tap = ctx.createMediaStreamDestination(); window.__streams.push(ctx.__tap.stream);
          if (window.__mix) window.__mix.createMediaStreamSource(ctx.__tap.stream).connect(window.__mixDst);
        }
        connect.call(this, ctx.__tap);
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
};
// An unseen dot that changes ten times a second: a page that stands still still sends pictures, so a gap means that the recorder stopped.
const BEAT = () => addEventListener('DOMContentLoaded', () => {
  const dot = document.createElement('i'); let on = false;
  dot.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;background:#888;opacity:.01;pointer-events:none;z-index:2147483646';
  document.body.append(dot); setInterval(() => { on = !on; dot.style.opacity = on ? '.02' : '.01'; }, 100);
});

const stage = await openStage(out, { init: [SOUND, BEAT] });
const clock0 = Date.now(), now = () => (Date.now() - clock0) / 1000;
const takes = {}, mark = {}, gaps = {};
let restarts = 0;

async function record(name, page) {
  const dir = path.join(out, 'frames', name), cdp = await page.context().newCDPSession(page), list = [];
  fs.mkdirSync(dir, { recursive: true });
  let last = -1, came = Date.now();
  // Each picture keeps the time Chrome made it, not the time it came in. On a busy PC an older picture can come in late: it is left out.
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const t = metadata.timestamp - clock0 / 1000; came = Date.now();
    if (t - last >= 1 / 30 - 0.002) {
      if (last > 0) gaps[name] = Math.max(gaps[name] || 0, +(t - last).toFixed(2));
      last = t; const file = String(list.length).padStart(6, '0') + '.jpg';
      fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64')); list.push([+t.toFixed(3), file]);
    }
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const cast = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
  await cast();
  // No picture for 0.7 seconds means that the recorder stands still. Then it starts again.
  const watch = setInterval(async () => {
    if (Date.now() - came < 700) return;
    came = Date.now(); restarts++; await cdp.send('Page.stopScreencast').catch(() => {}); await cast().catch(() => {});
  }, 200);
  takes[name] = { dir, list, stop: async () => { clearInterval(watch); await cdp.send('Page.stopScreencast').catch(() => {}); fs.writeFileSync(path.join(out, name + '.frames.json'), JSON.stringify({ frames: list })); } };
}
const picture = (name, at, file) => { const f = takes[name].list.filter(([t]) => t <= at).at(-1) || takes[name].list[0]; fs.copyFileSync(path.join(takes[name].dir, f[1]), path.join(out, file)); };

async function booth() {
  const board = await stage.open(ORIGIN + '/?marquee');
  const game = await stage.game();
  await sleep(1500);
  const until = (t) => sleep((t - now()) * 1000);
  const note = (who) => async (name, dance) => { mark[name === 'start' ? who : `${who}-${name}${dance + 1}`] = now(); };

  // ---- the booth: two guests, the board, a practice turn (about 170 s) ----
  await record('game', game);
  await record('board', board);
  await game.evaluate(() => window.__startRec());
  mark.sound = mark.title = now();
  await until(mark.title + 9);
  await play(game, { seed: 0x51a3, at: note('v1') });
  mark.r1 = now();
  await ranked(game);
  const old = await game.evaluate(() => ({ name: new URLSearchParams(document.getElementById('playbill-qr').dataset.link.split('#')[1]).get('who'), points: document.getElementById('result-points').textContent.replace(/[^\d,]/g, '') }));   // what the board shows before the guest adds initials
  await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
  await until(mark.r1 + 4.4);
  await press(game, '#initials-input');
  await game.keyboard.type('AB', { delay: 330 });
  await until(mark.r1 + 6.4);
  await game.keyboard.press('Enter');
  mark.saved = now();
  await until(mark.saved + 2.5);
  const link = await linkOf(game);
  await until(mark.r1 + 12);
  await play(game, { seed: 0x9c11, wrong: 1, at: note('v2') });
  mark.r2 = now();
  await game.locator('#title-panel').waitFor({ state: 'visible', timeout: 40000 });   // the title comes back by itself
  mark.reset = now();
  await until(mark.reset + 4.5);
  await press(game, '#practice');
  mark.practice = now();
  await game.waitForFunction(() => document.querySelector('.reveal-chip') || (!document.getElementById('marks').hidden && document.querySelector('#marks [data-choose]')), null, { timeout: 40000 });
  mark['practice-marks'] = now();
  await until(mark['practice-marks'] + 4);
  fs.writeFileSync(path.join(out, 'game.webm'), Buffer.from(await game.evaluate(() => window.__stopRec()), 'base64'));
  await takes.game.stop();
  const requests = stage.outside.length;

  // ---- the end of the day: the operator page clears the board with the PIN ----
  await game.goto(ORIGIN + '/?operator=1');
  await game.waitForFunction(() => !document.getElementById('start').disabled, null, { timeout: 30000 });
  await sleep(1200);
  await record('staff', game);
  await sleep(300); mark.staff = now();
  await sleep(700); await press(game, '#settings');
  await game.locator('#staff-pin').waitFor({ state: 'visible' }); await sleep(500);
  await press(game, '#staff-pin'); await game.keyboard.type(PIN, { delay: 210 });
  await sleep(300); await press(game, '#check-pin');
  await game.locator('#clear-board').waitFor({ state: 'visible' }); await sleep(600);
  await press(game, '#clear-board');
  await sleep(1000); mark.sure = now();
  await press(game, '#dialog-body .button.gold');
  mark.cleared = now();
  await board.waitForFunction(() => document.querySelectorAll('#full-leaders li').length === 0, null, { timeout: 12000 });
  await sleep(2600);
  await takes.staff.stop(); await takes.board.stop();
  picture('game', mark.r2 + 2.5, 'shot-game.jpg'); picture('board', mark.r2 + 4, 'shot-board.jpg');
  return { old, link, requests };
}

try {
  const kept = again.length ? JSON.parse(fs.readFileSync(path.join(out, 'marks.json'), 'utf8')) : null;
  if (kept) { Object.assign(mark, kept.mark); Object.assign(gaps, kept.gaps); for (const name of again) fs.rmSync(path.join(out, 'frames', name), { recursive: true, force: true }); }
  const { old, link, requests } = kept || await booth();

  // ---- the drawn scenes ----
  const page = await stage.main.newPage(); page.on('pageerror', (e) => stage.errors.push(e.message));
  const was = { old: old.name, points: old.points };
  const scenes = { story: [scene('story', { hold: 1 }), 10], phone: [scene('phone', { hold: 1, link }), 7], fair: [scene('fair', { hold: 1 }), 11], offline: [scene('offline', { hold: 1, requests }), 12],
    outside: [scene('outside', { hold: 1 }), 7.5], tools: [scene('tools', { hold: 1 }), 12], fault: [scene('fault', { hold: 1, ...was }), 7.5], fixed: [scene('fault', { hold: 1, fixed: 1, ...was }), 7] };
  for (const [name, [url, seconds]] of Object.entries(scenes)) {
    if (kept && !again.includes(name)) continue;
    await page.goto(url);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
    await record(name, page);
    await sleep(350); await page.evaluate(() => document.documentElement.classList.add('go')); mark[name] = now();
    await sleep(seconds * 1000); await takes[name].stop();
  }
  fs.writeFileSync(path.join(out, 'marks.json'), JSON.stringify({ mark, link, old, requests, errors: stage.errors, gaps, restarts }, null, 2));
  console.log(JSON.stringify({ requests, errors: stage.errors.length, restarts, gaps, old }));
} finally {
  await stage.close();
}
