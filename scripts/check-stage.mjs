// Exercise the shipped browser code. No network outside loopback, microphone or system-audio changes.
import { chromium, expect } from 'playwright/test';
import assert from 'node:assert/strict';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { checkDrawnLamps, drawnLamps } from './lamp-probe.mjs';

const root = resolve(process.argv[2] ?? 'dist');
const file = await readFile(resolve(root, 'release.json'));
const { version, files } = JSON.parse(file);
const sha256 = data => createHash('sha256').update(data).digest('hex');
for (const [name, hash] of Object.entries(files)) assert.equal(sha256(await readFile(resolve(root, name))), hash, name);
const evidence = 'private/browser/' + version;
await mkdir(evidence, { recursive: true });
const port = 4194;
const url = 'http://127.0.0.1:' + port;
const server = spawn(process.execPath, [resolve(root, 'serve.mjs'), String(port)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
const report = { manifest: sha256(file), version, external: [], exceptions: [] };
let browser;
try {
  await Promise.race([once(server.stdout, 'data'), once(server,'exit').then(() => { throw new Error('Check stage port'); })]);
  browser = await chromium.launch({ headless: true, args: ['--mute-audio'], channel: process.env.MASK_PARADE_CHROME ?? 'chrome' });
  report.browser = browser.version();
  async function open(mode) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', issue => report.exceptions.push(issue.message));
    await page.route('**/*', route => {
      if (mode === 'lamp' && route.request().url() === url + '/fx-lantern-diamond.jpg') return route.abort();
      if (mode === 'broken' && route.request().url() === url + '/MP-03.png') {
        report.brokenDrape = true;
        return route.abort();
      }
      if (new URL(route.request().url()).origin === url) return route.continue();
      report.external.push(route.request().url());
      return route.abort();
    });
    await page.addInitScript(mode => {
      if (mode === 'canvas') HTMLCanvasElement.prototype.getContext = () => null;
      if (mode === 'audio') window.AudioContext = class { constructor() { throw new DOMException('Blocked'); } };
      if (mode === 'storage') {
        for (const key of ['indexedDB','localStorage']) {
          Object.defineProperty(window,key,{get(){throw new DOMException('Blocked','SecurityError');}});
        }
      }
    }, mode);
    if (mode === 'first' || mode === 'lamp') {
      await page.clock.install({ time: new Date(2026, 11, 19, 12) });
      await page.clock.pauseAt(new Date(2026, 11, 19, 12, 0, 1));
    }
    await page.goto(url);
    return page;
  }
  for (const mode of ['canvas','storage','audio']) {
    const page = await open(mode);
    if (mode === 'canvas') {
      await expect(page.locator('#art-fallback')).toBeVisible();
      await expect(page.locator('#start')).toBeDisabled();
      await expect(page.getByRole('button',{name:'Try loading the stage again'})).toBeVisible();
    } else {
      await expect(page.locator('#start')).toBeEnabled();
      if (mode === 'storage') await expect(page.locator('#load-state')).toContainText('Local scores are unavailable');
      await page.locator('#start').click();
      await expect(page.locator('#live-panel')).toBeVisible();
    }
    await page.close();
  }
  const source = files['MP-03.png'] ? 'local' : 'drawn';
  if (source === 'local') {
    const broken = await open('broken');
    await expect.poll(() => report.brokenDrape).toBe(true);
    await broken.locator('#start').click();
    await expect(broken.locator('#live-panel')).toBeVisible();
    await expect(broken.locator('#art')).toHaveAttribute('data-art', 'drawn');
    await broken.close();
    const missing = await open('lamp');
    await missing.locator('#start').click();
    await expect(missing.locator('#art')).toHaveAttribute('data-art','drawn');
    for (const [target,phase] of [[6984,'track'],[7000,'answer'],[10000,'reveal']]) {
      const previous = phase==='track'?0:phase==='answer'?6984:7000;
      for (let left=target-previous; left>0; left-=160) await missing.clock.fastForward(Math.min(left,160));
      assert.equal(await missing.locator('#game').getAttribute('data-phase'),phase);
      await expect(missing.locator('#art')).toHaveAttribute('data-art','drawn');
      await expect(missing.locator('.mark')).toHaveCount(phase==='track'?0:4);
    }
    await expect(missing.locator('.pick.missed')).toHaveCount(1);
    await missing.close();
  }
  const page = await open('normal');
  await expect(page.locator('#art')).toHaveAttribute('data-art', source);
  await expect(page.locator('#start')).toBeEnabled();
  report.art = await page.evaluate(async () => {
    const { PERFORMER_SCALE, StageArt, stageFrame } = await import('/dance/art.js');
    const { fitsPerformer, plates, scenery } = await import('/dance/plates.js');
    const { PREVIEW } = await import('/dance/paths.js');
    const surface = document.createElement('canvas');
    surface.style.cssText = 'position:absolute;width:1000px;height:600px;left:-1500px';
    document.body.append(surface);
    const real = window.Image;
    const initial = document.documentElement.dataset.plates;
    const initialLayout = document.documentElement.dataset.layout;
    delete document.documentElement.dataset.layout;
    const frame = stageFrame(PREVIEW,'curtain',0);
    const ink = surface.getContext('2d', { alpha:false,willReadFrequently:true });
    const drawing = new StageArt(surface);
    drawing.setQuiet(true);
    const bodyFits = Object.values(drawing.sprites).map(s => {
      const ctx = s.getContext('2d');
      const { width, height } = s;
      const pixels = ctx.getImageData(0, 0, width, height).data;
      let maxRadius = 0, area = 0, face = 0, coat = 0, boots = 0;
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const index = 4 * (y * width + x);
        if (!pixels[index + 3]) continue;
        maxRadius = Math.max(maxRadius, Math.hypot(Math.abs(x + .5 - 38 * PERFORMER_SCALE) + .5,
          Math.abs(y + .5 - 43 * PERFORMER_SCALE) + .5 + 1.25));
        if (pixels[index + 3] < 128) continue;
        area++;
        if (y <= 26 * PERFORMER_SCALE) face++;
        else if (y <= 66 * PERFORMER_SCALE) coat++;
        else boots++;
      }
      return { fits: fitsPerformer(ctx, PERFORMER_SCALE), width, height, maxRadius, area, face, coat, boots };
    });
    const source = document.querySelector('#art').dataset.art;
    await document.fonts.ready;
    drawing.setQuiet(false);
    if (source === 'local') {
      for (let i=0; i<200 && drawing.lamps.length!==2; i++) await new Promise(requestAnimationFrame);
      if (drawing.lamps.length !== 2) throw Error('Missing reveal lamps');
      const centers = drawing.lamps.map(lamp => {
        const g = lamp.getContext('2d');
        if (g.getImageData(0,0,1,1).data[3] > 10) throw Error('Dark lantern tile');
        return g.getImageData(128,128,1,1).data[3];
      });
      if (centers.some(alpha => alpha < 150)) throw Error('Missing paper light');
      for (const sprite of Object.values(drawing.sprites)) {
        const {data} = sprite.getContext('2d').getImageData(0,0,sprite.width,sprite.height);
        for (let p=0; p<data.length; p+=4) if (data[p+3]>=128) {
          const x = (p/4 % sprite.width + .5 - sprite.width/2)*1.06;
          const y = (Math.floor(p/4 / sprite.width) + .5 - sprite.height/2)*1.06;
          if (Math.abs(x)>24 || Math.abs(y)>47) throw Error('Mask or boots outside tag exclusion');
        }
      }
    }
    const complete = initial === 'local' ? 'local' : 'drawn';
    // A synthetic decoder controls arrival time. These rectangles are test doubles, never production assets.
    document.documentElement.dataset.plates = 'local';
    let resolveImages;
    const gate = new Promise(resolve => {resolveImages=resolve;});
    let broken = false, outside = false, tiny = false;
    let counter = 0;
    window.Image = class {
      constructor() {
        const sheet = document.createElement('canvas');
        sheet.decode = async () => {
          await gate;
          const [name, w, h] = Object.values({...plates,...scenery}).find(([file]) => sheet.src === './'+file);
          if (broken && name === 'MP-03.png') throw new RangeError('fixture');
          sheet.width = sheet.naturalWidth = w;
          sheet.height = sheet.naturalHeight = h;
          const g = sheet.getContext('2d');
          g.fillStyle = '#15659c';
          if (name.startsWith('MP-02') && tiny) g.fillRect(w/2, h/2, 8, 8);
          else if (name.startsWith('MP-02') && !outside) g.fillRect(w/2-112,h/2-240,224,480);
          else g.fillRect(0,0,w,h);
          counter++;
        };
        return sheet;
      }
    };
    const next = () => new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const results = {};
    try {
      const pending = new StageArt(surface);
      pending.freezeForTurn();
      pending.draw(frame,0);
      results.early = surface.dataset.art;
      resolveImages();
      await next();
      pending.draw(frame,0);
      results.afterDecode = surface.dataset.art;
      pending.enterLobby();
      pending.draw(frame,0);
      results.lobby = surface.dataset.art;
      results.pixels = [...ink.getImageData(500,120,1,1).data];
      pending.setQuiet(true);
      results.reduced = surface.dataset.art;
      broken = true;
      const damaged = new StageArt(surface);
      await next();
      damaged.draw(frame,0);
      results.damaged = surface.dataset.art;
      broken = false;
      outside = true;
      const clipped = new StageArt(surface);
      await next();
      clipped.draw(frame,0);
      results.outside = surface.dataset.art;
      outside = false;
      tiny = true;
      const speck = new StageArt(surface);
      await next();
      speck.draw(frame,0);
      results.speck = surface.dataset.art;
    } finally {
      if (initial) document.documentElement.dataset.plates = initial;
      else delete document.documentElement.dataset.plates;
      if (initialLayout) document.documentElement.dataset.layout = initialLayout;
      else delete document.documentElement.dataset.layout;
      window.Image = real;
      surface.remove();
    }
    document.documentElement.dataset.layout = 'bleed';
    const bleedSurface = document.createElement('canvas');
    bleedSurface.style.cssText = 'position:absolute;width:1000px;height:600px;left:-1500px';
    document.body.append(bleedSurface);
    const bleedContext = bleedSurface.getContext('2d', {alpha:true,willReadFrequently:true});
    if (!bleedContext) throw new Error('Bleed canvas unavailable');
    const bleedArt = new StageArt(bleedSurface);
    bleedArt.draw(frame,0);
    const transparent = bleedContext.getImageData(4,4,1,1).data[3];
    bleedArt.setQuiet(true);
    bleedArt.draw(frame,0);
    const reducedOpaque = bleedContext.getImageData(4,4,1,1).data[3];
    bleedSurface.remove();
    if (initialLayout) document.documentElement.dataset.layout = initialLayout;
    else delete document.documentElement.dataset.layout;
    return {source, complete, bodyFits, counter, bleed:{transparent,reducedOpaque}, ...results};
  });
  assert.equal(report.art.source,report.art.complete);
  console.log('Performer silhouette checks: ' + JSON.stringify(report.art.bodyFits));
  assert.deepEqual(report.art.bodyFits.map(body => body.fits),[true,true,true]);
  for (const key of ['early','afterDecode','reduced','damaged','outside','speck']) assert.equal(report.art[key],'drawn',key);
  assert.equal(report.art.lobby,'local');
  assert.deepEqual(report.art.pixels,[30,108,161,255]);
  assert.deepEqual(report.art.bleed,{transparent:0,reducedOpaque:255});
  if (source === 'local') {
    report.lamps = await page.evaluate(drawnLamps);
    checkDrawnLamps(report.lamps);
    console.log('Lantern draw: dances 5 and 6 hang each lantern at its bearer\'s hip, over the dancers; dances 1 to 4 keep the aisle, behind them');
  }
  report.sound = await page.evaluate(async () => {
    const { TheatreSound } = await import('/play/sound.js');
    const original = window.AudioContext;
    const measurements = {};
    try {
      for (const mode of ['music','same','onlyBells','silent','stop','confirm','results']) {
        const ctx = new OfflineAudioContext(1, 44100 * 4, 44100);
        Object.defineProperty(ctx, 'state', {get:()=> 'running'});
        window.AudioContext = class {constructor(){return ctx;}};
        const sound = new TheatreSound();
        sound.setEnabled(true, mode !== 'onlyBells');
        if (!await sound.unlock()) throw new Error('Offline audio did not start');
        const phase = mode === 'results' ? 'results' : mode === 'confirm' ? 'answer' : 'track';
        sound.phase(phase,mode === 'same' ? 2 : 0,{phase,act:0,elapsed:0,duration:3500});
        if (mode === 'stop') sound.stop();
        if (mode === 'silent') sound.setEnabled(false);
        if (mode === 'confirm') {sound.select();sound.select(true);sound.lock();}
        const pcm = (await ctx.startRendering()).getChannelData(0);
        let peak=0,tail=0;
        for (const v of pcm) peak=Math.max(peak,Math.abs(v));
        for (const v of pcm.subarray(160000)) tail=Math.max(tail,Math.abs(v));
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256',pcm));
        measurements[mode]={peak,tail,digest:[...bytes].map(n=>n.toString(16).padStart(2,'0')).join('')};
        sound.stop();
        if (sound.active.size) throw new Error('Leaked sound voices');
      }
    } finally { window.AudioContext=original; }
    return measurements;
  });
  assert.deepEqual(report.sound.music,report.sound.same);
  for (const [key, {peak,tail}] of Object.entries(report.sound)){
    if (['onlyBells','silent','stop'].includes(key)) assert.equal(peak,0,key);
    else assert(peak > .002 && peak < 1,key);
    assert.equal(tail,0);
  }
  await page.close();
  async function goldCount(page, snap) {
    return page.evaluate(async image=>{
      const blob=Uint8Array.from(atob(image),c=>c.charCodeAt(0));
      const bitmap=await createImageBitmap(new Blob([blob],{type:'image/png'}));
      const ctx=new OffscreenCanvas(bitmap.width,bitmap.height).getContext('2d');
      ctx.drawImage(bitmap,0,0);
      const data=ctx.getImageData(0,0,bitmap.width,bitmap.height).data;
      bitmap.close();
      let n=0;
      for (let i=0;i<data.length;i+=4) if(data[i]===255&&data[i+1]===224&&data[i+2]===138)n++;
      return n;
    },snap.data);
  }
  report.firstPress = [];
  async function firstKey(count) {
    const fresh = await open('first');
    await expect(fresh.locator('#art')).toHaveAttribute('data-art', source);
    await expect(fresh.locator('#start')).toBeEnabled();
    await fresh.locator('#start').click({force:true});
    let remaining = 6984 + (count-4)*18000;
    while (remaining > 0) {
      const step = Math.min(160, remaining);
      await fresh.clock.fastForward(step);
      remaining -= step;
    }
    const session = await fresh.context().newCDPSession(fresh);
    assert.equal(await fresh.locator('#game').getAttribute('data-phase'), 'track');
    await fresh.clock.fastForward(16);
    const start = performance.now();
    await fresh.keyboard.press('1');
    const clip = await fresh.evaluate(() => {
      const box = document.querySelector('[data-choose="1"] span').getBoundingClientRect();
      return {x:Math.floor(box.x), y:Math.floor(box.y), width:Math.ceil(box.width), height:Math.ceil(box.height), scale:1};
    });
    const snap = await session.send('Page.captureScreenshot',{clip,format:'png',fromSurface:true});
    const ms = performance.now()-start;
    const gold = await goldCount(fresh, snap);
    assert.equal(await fresh.locator('[data-choose]').count(), count);
    assert.ok(gold>100, 'First key did not light the tag');
    await fresh.close();
    return {count,ms,gold};
  }
  // The first page of a browser run spends about 45 ms more on its first frame than any later page, although the
  // page's own work at the key (script, style, layout) takes 10 to 14 ms in every run. The paused clock also leaves
  // the browser colder than a booth that has drawn hundreds of frames. One unmeasured page warms that path first.
  await firstKey(4);
  for (const count of [4,5,6]) report.firstPress.push(await firstKey(count));
  console.log('First key to visible change', report.firstPress);
  assert.ok(report.firstPress.every(sample => sample.ms <= 100), 'First key took over 100 ms');
  const probe = await open('timing');
  await expect(probe.locator('#start')).toBeEnabled();
  await expect(probe.locator('#art')).toHaveAttribute('data-art', source);
  await probe.clock.install();
  await probe.clock.pauseAt(new Date(Date.now()+300));
  async function advance(ms) {
    while(ms>0){const step=Math.min(160,ms);await probe.clock.fastForward(step);ms-=step;}
  }
  await advance(9390);
  await probe.screenshot({path:evidence+'/curtain.png'});
  await probe.locator('#start').click({force:true});
  await advance(400);
  await probe.screenshot({path:evidence+'/visor.png'});
  await advance(1640);
  await probe.screenshot({path:evidence+'/cue.png'});
  await advance(2730);
  await probe.screenshot({path:evidence+'/track.png'});
  await advance(2430);
  const badge=probe.locator('[data-choose="1"] span');
  await expect(badge).toBeVisible();
  const devtools=await probe.context().newCDPSession(probe);
  // Start with a visible answer frame. A paused clock can otherwise leave
  // tracking frames queued for paint when the first physical key arrives.
  await probe.evaluate(() => document.fonts.ready);
  await probe.screenshot({path:evidence+'/answer-before-input.png'});
  const box=await badge.boundingBox();
  // The bottom stays pinned. Include the larger selected hexagon in the crop.
  const clip={x:Math.floor(box.x)-9,y:Math.floor(box.y)-16,
    width:Math.ceil(box.width)+18,height:Math.ceil(box.height)+20,scale:1};
  const times=[];
  // End when a screenshot with the changed glyph has arrived. Includes capture and transport overhead.
  for (let i=0;i<20;i++){
    const start=performance.now();
    await probe.keyboard.press('1');
    const snap=await devtools.send('Page.captureScreenshot',{clip,format:'png',fromSurface:true,optimizeForSpeed:true});
    const elapsed=performance.now()-start;
    const gold = await goldCount(probe, snap);
    assert.equal(gold>100,i%2===0,'Visible choice '+i+' gold '+gold);
    times.push(elapsed);
  }
  report.visibleFeedback={samples:times, p95Ms:times.slice().sort((a,b)=>a-b)[18], timebase:'Host wall time, game clock paused in answer, includes PNG capture'};
  assert.ok(report.visibleFeedback.p95Ms <= 100, 'Review input-to-render latency, including screenshot overhead');
  // At 52.2 seconds all six targets are numbered. Exercise the default
  // costume on short and upright phones, separately from the reduced set.
  await advance(45000);
  await expect(probe.locator('[data-choose]')).toHaveCount(6);
  await probe.keyboard.press('1');
  await probe.keyboard.press('2');
  await expect(probe.locator('#confirm')).toBeEnabled();
  report.sizes = [];
  for (const [width, height] of [[500,320],[540,360],[390,844]]) {
    await probe.setViewportSize({width,height});
    await advance(40);
    const ink = await probe.evaluate(() => {
      const art=document.querySelector('#art'), field=art.getBoundingClientRect();
      const ctx=art.getContext('2d');
      const bodies=[...document.querySelectorAll('.mark')].map(mark=>{
        const x=parseFloat(mark.style.left)*art.width/100, y=parseFloat(mark.style.top)*art.height/100;
        const data=ctx.getImageData(x-2,y-4,4,8).data;
        return data.filter((value,i)=>i%4===3 && value>128).length;
      });
      return {width:art.width,height:art.height,expected:Math.round(field.width*Math.min(1.65,devicePixelRatio)),bodies};
    });
    console.log('Standing figures',width,ink);
    assert.equal(ink.width,ink.expected);
    assert.ok(ink.bodies.length===6 && ink.bodies.every(n=>n>12),'Missing standing costume at '+width);
    await expect(probe.locator('#art')).toHaveAttribute('data-art', source);
    const visible = await probe.evaluate(() => {
      const controls = [...document.querySelectorAll('[data-choose], #timer, #confirm')].map(node=>{
        const r=node.getBoundingClientRect();
        return {name:node.id || node.getAttribute('data-choose'), visible:r.width>0 && r.height>0 && r.top>=0 && r.left>=0 && r.bottom<=innerHeight && r.right<=innerWidth,
          top:r.top,right:r.right,bottom:r.bottom,left:r.left};
      });
      return controls;
    });
    assert.equal(visible.filter(control=>control.visible).length,8,JSON.stringify(visible));
    report.sizes.push({width,height,visible,ink});
    await probe.screenshot({path:evidence+'/stage-'+width+'.png'});
  }
  assert.deepEqual(report.exceptions,[]);
  assert.deepEqual(report.external,[]);
  await probe.close();
  console.log('Startup controls, seven-part stage switches, sound waveform, 20 visible feedback checks',report.visibleFeedback.p95Ms);
} finally {
  await browser?.close();
  if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit;}
  await writeFile(evidence+'/stage.json',JSON.stringify(report,null,2)+'\n');
}
