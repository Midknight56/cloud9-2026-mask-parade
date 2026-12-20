import { standingSize } from './figure.ts';
import { stops } from './formation.ts';
import type { Point } from './stage.ts';

// Cache the same sixty sparks on each visit, independent of the dance seed.
export function paintSparks(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let seed = 14;
  const sample = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 60; i++) {
    const r = 1.5 + 3 * sample(), alpha = .3 + sample() * .55;
    const x = 150 + sample() * 1630 + r, y = 150 + sample() * 830 + r;
    const light = ctx.createRadialGradient(x, y, 0, x, y, r + sample() * 1.4);
    light.addColorStop(0, 'rgba(255,205,120,' + alpha + ')');
    light.addColorStop(1, 'rgba(255,205,120,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x - 6, y - 6, 12, 12);
  }
  // A small fixed tile avoids filtering the entire backdrop on each pick.
  const grain = document.createElement('canvas');
  grain.width = grain.height = 260;
  const paper = grain.getContext('2d')!;
  const tile = paper.createImageData(260, 260);
  for (let k = 0; k < tile.data.length; k += 4) {
    tile.data[k] = tile.data[k+1] = tile.data[k+2] = 255;
    tile.data[k+3] = sample() * 9;
  }
  paper.putImageData(tile, 0, 0);
  ctx.fillStyle = ctx.createPattern(grain, 'repeat')!;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

// The paper art is photographed on black. Convert its brightness into
// coverage once so black corners stay transparent on a transparent stage.
export function lampCutout(source: HTMLImageElement) {
  const lamp = document.createElement('canvas');
  lamp.width = lamp.height = 256;
  const ctx = lamp.getContext('2d', {willReadFrequently:true})!;
  ctx.drawImage(source, 0, 0, 256, 256);
  const pixels = ctx.getImageData(0, 0, 256, 256);
  const data = pixels.data;
  for (let i=0; i<data.length; i+=4) {
    const value = Math.max(data[i],data[i+1],data[i+2]);
    const alpha = Math.max(0, (value - 22) / 233);
    data[i+3] = 255 * alpha;
    if (alpha) for (let j=i; j<i+3; j++) data[j] *= 1.1 * 255 / value;
  }
  ctx.putImageData(pixels, 0, 0);
  return lamp;
}

interface Lamp extends Point { size: number }

// Two bearers that stand next to each other face away from each other. Two that do not face the middle of the row.
const facing = (count: number, numbers: number[]) => {
  const adjacent = Math.abs(numbers[0]-numbers[1])===1;
  return numbers.map((n,i) => adjacent ? Math.sign(n-numbers[1-i]) : n<=count/2 ? 1 : -1);
};

// Six dancer dances hang each lantern in front of the hip of its bearer: 30% of a body width to the side, 8% of a
// body height below the stop, 80 stage units wide. The paper reaches a few units past its own bearer, stops short of
// every other dancer and stays below every head. It is painted after the standing figures, so it is the one overlap
// the show allows.
const HIP = { reach: .30, drop: .08, size: 80 };

// The tilted paper occupies at most 33% of the image on either side.
// Search both assignments together, preserving the original lantern order.
export function lampPositions(count: number, numbers: number[], fieldWidth: number): Lamp[] {
  const row = stops(count);
  const sides = facing(count,numbers);
  if (count===6) return numbers.map((n,k) => {
    const point = row[n-1], body = standingSize(point,fieldWidth,count);
    return {x: point.x + sides[k]*HIP.reach*body.width, y: point.y + HIP.drop*body.height, size: HIP.size};
  });
  // Five transparent columns on each edge of the 267 px portrait.
  const gap = Math.max(16.6/1.53,4000/Math.max(250,fieldWidth));
  const halves = row.map(p=>standingSize(p,fieldWidth,count).width*(.5-5/267));
  for (let size=90; size>=1; size--) {
    const r = .33*size;
    const result: Lamp[] = [];
    for (const [k,n] of numbers.entries()) {
      const point = row[n-1];
      const y = point.y + .08*standingSize(point,fieldWidth,count).height;
      const options = [sides[k],-sides[k]].map(sign=>point.x+sign*(halves[n-1]+gap+r));
      const x = options.find(x=>x>r && x<1000-r && row.every((p,i)=>
        Math.abs(x-p.x)>=halves[i]+gap+r-1e-6 && (i===n-1 || Math.abs(x-p.x)>Math.abs(x-point.x))) &&
        result.every(lamp=>Math.abs(lamp.x-x)>2*r+gap));
      if (x!==undefined) result.push({x,y,size});
    }
    if (result.length===numbers.length) return result;
  }
  throw Error('No clear lantern aisle');
}

export function paperLamp(ctx: CanvasRenderingContext2D, image: HTMLCanvasElement, kind: number, lamp: Lamp) {
  const {x,y,size} = lamp;
  ctx.save();
  ctx.translate(x,y);
  const radius = size*.88;
  const halo = ctx.createRadialGradient(0,0,0,0,0,radius);
  halo.addColorStop(0,'#ffba4aaa');
  halo.addColorStop(1,'#ffba4a00');
  ctx.fillStyle = halo;
  // Fade at the paper's side edges, keeping the clear aisle dark.
  ctx.scale(.375,1);
  ctx.fillRect(-radius,-radius,2*radius,2*radius);
  ctx.restore();
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate((kind===1 ? -4 : 3)*Math.PI/180);
  ctx.drawImage(image,-size/2,-size/2,size,size);
  ctx.restore();
}
