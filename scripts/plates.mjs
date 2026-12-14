// Optional offline art build. Normal builds use the finished pieces in src/plates.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { plates } from '../src/dance/plates.ts';

const root = process.argv[2];
if (!root) throw new Error('Supply the private art directory with run.json');
const { art } = JSON.parse(await readFile(join(root, 'run.json'), 'utf8'));
const selection = {
  28: '6300aa2d65c876224d6825efc7fcf48a42f271b45c67de6a48dc3b801aac5f96',
  32: '3f2571b9bfd9a2cc22177b3df6bc56ca64acce73b64af6ab3ee380f0820af844',
  42: '5d343bc614300c4607e45f18ac4d529a20d742d0b23dd6c0e8e41c2f9f01ee69',
  45: 'd92a2c554f1ec35dae864973e038fc7aebce118b665976828432b1190e9b222f',
};
const paper = {};
for (const [key, digest] of Object.entries(selection)) {
  const source = art.find(x => x.index === Number(key));
  if (!/^output\/mask-parade\/MP-0[1-4]\/[\w-]+\.png$/.test(source.file)) throw new Error('Check art record ' + key);
  const bytes = await readFile(join(root, source.file));
  if (createHash('sha256').update(bytes).digest('hex') !== digest) throw new Error('Check source ' + key);
  paper[key] = 'data:image/png;base64,' + bytes.toString('base64');
}

const browser = await chromium.launch({
  channel: process.env.MASK_PARADE_CHROME ?? 'chrome', headless: true, args: ['--disable-gpu'],
});
try {
  const page = await browser.newPage({ offline: true });
  const outputs = await page.evaluate(async ({ paper, plates }) => {
    const swatch = {};
    await Promise.all(Object.entries(paper).map(async ([k, url]) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      swatch[k] = image;
    }));
    const ink = '#281922', leaf = '#e5af57', light = '#ffebaa';
    const parts = {};
    let g;
    function sheet(part) {
      const [, w, h] = plates[part];
      const canvas = parts[part] = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      g = canvas.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.lineJoin = 'round';
      g.lineCap = 'round';
    }
    function draw(d, color, edge, width = 6) {
      const p = new Path2D(d);
      if (color) { g.fillStyle = color; g.fill(p); }
      if (edge) { g.strokeStyle = edge; g.lineWidth = width; g.stroke(p); }
      return p;
    }
    function texture(d, key, bounds, edge, width) {
      g.save();
      g.clip(new Path2D(d));
      g.drawImage(swatch[key], ...bounds);
      g.restore();
      draw(d, null, edge, width);
    }
    function dot(x, y, radius, color) {
      g.beginPath(); g.arc(x, y, radius, 0, Math.PI * 2);
      g.fillStyle = color; g.fill();
    }
    function star(x, y, size) {
      g.save(); g.translate(x, y); g.scale(size, size);
      draw('M0 -1 L.24 -.25 L.85 0 L.24 .24 L0 1 L-.24 .24 L-.85 0 L-.24 -.25Z', light, '#8a461a', .07);
      draw('M0 -1 L.24 -.25 L.85 0 L0 0 L0 1 L-.24 .24 L-.85 0 L0 0Z', leaf);
      g.restore();
    }
    function sides(mid, fn) {
      for (const dir of [1, -1]) {
        g.save(); g.translate(mid, 0); g.scale(dir, 1); g.translate(-mid, 0);
        fn();
        g.restore();
      }
    }

    // Pair two illuminated wings on the exact cut of the moving visor.
    sheet('visor');
    sides(1024, () => {
      g.scale(1024 / 766, 1.32);
      const wing = 'M769 91 Q751 92 716 75 C593 9 532 36 472 76 Q448 90 424 91 Q396 78 332 64 L337 70 L281 65 L286 73 Q154 77 41 40 Q53 111 110 149 Q132 218 231 244 Q295 339 478 301 Q543 386 707 322 Q744 302 769 304';
      texture(wing, 28, [0, 0], leaf, 5);
      draw('M416 92 Q438 249 480 301', null, light, 4);
      draw('M513 172 Q661 105 707 240 Q572 273 513 172Z', ink, '#e7b749', 6);
      draw('M518 174 Q661 114 702 236 Q581 221 518 174', '#130f20');
      star(453, 151, 18);
    });
    star(1024, 204, 110);
    dot(1024, 204, 17, '#09605f');
    sheet('seal');
    g.drawImage(parts.visor, 0, 0, 512, 128);

    // One silhouette and one eye line. Only the facial overlays change by phase.
    for (const state of ['open', 'ivory', 'gold']) {
      sheet(state);
      sides(304, () => {
        draw('M208 437 L304 437 L303 486 L277 587 L203 588Z', '#124652', ink, 11);
        draw('M202 560 L276 560 L277 625 L159 625 Q145 594 198 586Z', ink, leaf, 7);
        draw('M198 567 H275', null, light, 10);
        draw('M124 369 Q74 409 101 439 Q116 454 132 423 Q156 436 164 395Z', '#f9ba8b', ink, 9);
        draw('M221 244 Q162 241 90 378 L158 410 L241 328Z', '#10797c', ink, 10);
        draw('M106 348 L176 382 L162 408 L89 379Z', leaf, ink, 6);
        draw('M186 259 L304 247 V449 L139 519 L184 374Z', '#135760', ink, 10);
      });
      const coat = 'M176 260 L255 223 H353 L432 260 L398 401 L461 519 L304 433 L147 519 L210 401Z';
      texture(coat, 32, [410, 624, 102, 70, 134, 220, 340, 305], leaf, 8);
      draw('M222 237 L304 216 L386 237 L304 368Z', '#fff3da', ink, 7);
      sides(304, () => {
        draw('M244 223 L181 287 L221 293 L191 313 L304 380 V343Z', leaf, ink, 6);
        draw('M244 223 L182 288 L221 293Z', light);
      });
      dot(304, 401, 15, ink); dot(301, 398, 11, leaf);
      // Cut the curls and ears as one keyed shape. Ink conceals the paper edge.
      g.save(); g.translate(304, 143); g.scale(1.05, .94); g.translate(-461, -177);
      texture('M367 195 Q349 162 370 142 Q351 108 393 104 C426 96 421 71 464 70 Q498 71 509 109 Q547 91 546 133 Q584 154 551 196 Q587 223 540 233 Q463 335 383 233 Q331 226 367 195Z',
        32, [0, 0], ink, 11);
      g.restore();
      if (state !== 'open') {
        const color = state === 'gold' ? '#ffce47' : '#fff4d6';
        draw('M190 115 Q253 98 304 127 Q355 98 418 115 L398 186 L304 224 L210 186Z', color, ink, 10);
        sides(304, () => {
          draw('M196 120 L253 132 L215 153Z', '#087875');
          draw('M220 146 Q273 129 289 172 Q238 193 220 146Z', ink);
        });
        star(304, 134, 24);
      } else {
        sides(304, () => {
          dot(258, 155, 15, ink); dot(254, 150, 4.5, '#fff7dc');
          dot(235, 186, 12, '#de8060');
        });
      }
      draw('M276 199 Q304 226 332 199', null, ink, 9);
      draw('M256 72 L245 40 L283 53 L304 26 L325 53 L363 40 L352 72Z', leaf, ink, 7);
      dot(304, 56, 9, '#0d6a6b');
    }

    // A slim gathered drape, mirrored at runtime. Leave the play area clear.
    sheet('drape');
    g.save(); g.scale(1.89, 1.82); g.translate(-48, -300);
    texture('M46 297 H296 Q242 566 197 675 Q158 784 109 843 Q127 903 135 1030 L168 1430 H46Z',
      42, [0, 0], '#bf8241', 4);
    draw('M46 773 Q87 830 118 845 L115 861 Q55 819 46 804Z', leaf, '#5b311d', 3);
    draw('M110 852 L139 946 L153 936 L118 851 M107 853 L106 966 L123 954 L115 853', leaf, ink, 3);
    dot(112, 846, 24, '#8b4717'); dot(112, 846, 20, leaf); dot(112, 846, 16, '#185558');
    star(112, 846, 15);
    g.restore();

    // Still paper, no focal marks that might identify a route.
    sheet('stage');
    g.drawImage(swatch[45], 0, 0, 1280, 625, 0, 0, 2000, 1200);
    const wash = g.createLinearGradient(0, 0, 0, 1200);
    wash.addColorStop(0, '#210d20ae'); wash.addColorStop(.359, '#4a12277a');
    wash.addColorStop(.378, '#a44b4348'); wash.addColorStop(.67, '#92364344');
    wash.addColorStop(1, '#2e101ee0');
    g.fillStyle = wash; g.fillRect(0, 0, 2000, 1200);
    const shade = g.createRadialGradient(1000, 600, 510, 1000, 600, 1100);
    shade.addColorStop(0, '#240c1d00'); shade.addColorStop(1, '#240c1dbd');
    g.fillStyle = shade; g.fillRect(0, 0, 2000, 1200);
    return Object.entries(parts).map(([key, canvas]) => [plates[key][0], canvas.toDataURL().split(',')[1]]);
  }, { paper, plates });
  await mkdir('src/plates', { recursive: true });
  for (const [name, encoded] of outputs) {
    const png = Buffer.from(encoded, 'base64');
    await writeFile(join('src/plates', name), png);
    console.log(name, png.length);
  }
} finally {
  await browser.close();
}
