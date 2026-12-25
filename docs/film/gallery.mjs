// Takes the 13 gallery pictures: the packaged game, the second screen and the drawn scenes of scene.html. Two guests really play.
// Run: node docs/film/gallery.mjs <output folder>
import fs from 'node:fs';
import path from 'node:path';
import { ORIGIN, linkOf, openStage, play, press, ranked, scene, sleep } from './stage.mjs';

if (!process.argv[2]) throw new Error('Usage: node docs/film/gallery.mjs <output folder>');
const out = path.resolve(process.argv[2]), work = path.join(out, 'work');
fs.mkdirSync(work, { recursive: true });
const stage = await openStage(work);
const save = async (page, number) => { await page.screenshot({ path: path.join(out, String(number).padStart(2, '0') + '.png') }); console.log('saved', number); };
const phase = (page, name) => page.waitForFunction((n) => document.getElementById('game').dataset.phase === n, name, { timeout: 12000 });

try {
  const board = await stage.open(ORIGIN + '/?marquee');
  const game = await stage.game();
  await sleep(1200); await save(game, 5);

  // The first guest finds every lantern. Dance 5 gives three pictures: the lanterns, the dance and the answer.
  let picked = false;
  await play(game, { seed: 0x51a3, at: async (name, dance) => {
    if (name === 'reveal' && dance === 3) {
      await phase(game, 'cue'); await sleep(650); await save(game, 2);
      await phase(game, 'track'); await sleep(1500); await save(game, 3);
    }
    if (name === 'pick' && dance === 4 && !picked) { picked = true; await sleep(640); await save(game, 4); }
  } });
  await ranked(game);
  const old = await game.evaluate(() => ({ old: new URLSearchParams(document.getElementById('playbill-qr').dataset.link.split('#')[1]).get('who'), points: document.getElementById('result-points').textContent.replace(/[^\d,]/g, '') }));
  await game.locator('#initials-input').waitFor({ state: 'visible', timeout: 4000 });
  await sleep(700); await save(game, 6);
  await press(game, '#initials-input'); await game.keyboard.type('AB', { delay: 120 }); await game.keyboard.press('Enter');
  await sleep(1200);
  const link = await linkOf(game);

  // The next guest picks one wrong mask in dance 4: the picture of the reveal shows a found, a missed and a wrong one.
  await play(game, { seed: 0x9c11, wrong: 3, at: async (name, dance) => { if (name === 'reveal' && dance === 3) { await sleep(320); await save(game, 1); } } });
  await ranked(game); await sleep(1500);
  await save(board, 7);
  await game.screenshot({ path: path.join(work, 'shot-game.jpg'), type: 'jpeg', quality: 90 });
  await board.screenshot({ path: path.join(work, 'shot-board.jpg'), type: 'jpeg', quality: 90 });

  const requests = stage.outside.length, page = await stage.main.newPage();
  page.on('pageerror', (e) => stage.errors.push(e.message));
  for (const [number, url] of [[8, scene('phone', { still: 1, link })], [9, scene('fair', { still: 1 })], [10, scene('offline', { still: 1, requests })],
    [11, scene('outside', { still: 1 })], [12, scene('tools', { still: 1 })], [13, scene('fault', { still: 1, fixed: 1, ...old })]]) {
    await page.goto(url);
    await page.waitForFunction(() => window.__ready === true, null, { timeout: 40000 });
    await sleep(900); await save(page, number);
  }
  if (stage.errors.length) throw new Error(stage.errors.join('\n'));
  console.log(JSON.stringify({ requests, ...old }));
} finally {
  await stage.close();
}
fs.rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
