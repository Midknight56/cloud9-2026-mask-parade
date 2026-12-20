import assert from 'node:assert/strict';
import { standingSize } from '../dist/dance/figure.js';
import { stops } from '../dist/dance/formation.js';

// Runs in the page. Draws the reveal of every dance with the real stage art and spies on the canvas, so it reports
// the centre and size of each lantern picture and whether it was drawn before or after the standing portraits.
export async function drawnLamps() {
  const { StageArt, stageFrame } = await import('/dance/art.js');
  const { makeDance } = await import('/dance/paths.js');
  const surface = document.createElement('canvas');
  surface.style.cssText = 'position:absolute;width:1000px;height:600px;left:-1500px';
  document.body.append(surface);
  const original = CanvasRenderingContext2D.prototype.drawImage;
  const rows = [];
  try {
    const art = new StageArt(surface);
    for (let i = 0; i < 300 && art.lamps.length !== 2; i++) await new Promise(requestAnimationFrame);
    if (art.lamps.length !== 2 || !art.parts) throw Error('The local stage art did not load');
    art.setQuiet(false);
    const calls = [];
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...rest) {
      const lamp = art.lamps.indexOf(image);
      if (lamp >= 0 || image === art.parts.portrait) {
        const {e, f} = this.getTransform(), scale = surface.width / 1000;
        calls.push({lamp, x: e / scale, y: f / scale, size: rest[2]});
      }
      return original.call(this, image, ...rest);
    };
    for (let act = 0; act < 6; act++) {
      const dance = makeDance(act, {motif: 0, shift: 0, offset: 0, cue: 0});
      const frame = stageFrame(dance, 'reveal', 1);
      calls.length = 0;
      art.draw(frame, 0);
      const bearers = frame.dancers.filter(p => p.lantern).sort((a, b) => a.lantern - b.lantern).map(p => p.number);
      rows.push({act, count: frame.dancers.length, bearers, calls: calls.map(call => ({...call}))});
    }
  } finally {
    CanvasRenderingContext2D.prototype.drawImage = original;
    surface.remove();
  }
  return rows;
}

// Runs in node. Six dancer dances hang each lantern in front of the hip of its bearer, drawn after every standing
// portrait. Four and five dancer dances keep their lanterns in the aisle, drawn before the portraits.
export function checkDrawnLamps(rows) {
  assert.deepEqual(rows.map(row => row.count), [4, 4, 5, 5, 6, 6]);
  for (const {act, count, bearers, calls} of rows) {
    const label = 'dance ' + (act + 1);
    const lamps = calls.map((call, index) => ({...call, index})).filter(call => call.lamp >= 0);
    const portraits = calls.map((call, index) => ({...call, index})).filter(call => call.lamp < 0);
    assert.equal(portraits.length, count, label + ': one portrait for each dancer');
    assert.deepEqual(lamps.map(lamp => lamp.lamp), bearers.map((_, k) => k), label + ': one lantern for each bearer, in order');
    if (count < 6) {
      assert.ok(lamps.every(lamp => lamp.index < portraits[0].index), label + ': lanterns stay behind the dancers');
      continue;
    }
    assert.ok(lamps.every(lamp => lamp.index > portraits.at(-1).index), label + ': lanterns are drawn over every dancer');
    const row = stops(count);
    lamps.forEach((lamp, k) => {
      const number = bearers[k], point = row[number - 1], body = standingSize(point, 1000, count);
      const near = Math.abs(bearers[0] - bearers[1]) === 1;
      const side = near ? Math.sign(number - bearers[1 - k]) : number <= count / 2 ? 1 : -1;
      const text = label + ' lantern ' + (k + 1) + ' ' + JSON.stringify(lamp);
      assert.equal(lamp.size, 80, text);
      assert.ok(Math.abs(lamp.x - (point.x + side * .30 * body.width)) < .01, text);
      assert.ok(Math.abs(lamp.y - (point.y + .08 * body.height)) < .01, text);
    });
  }
}
