import type { Point } from './stage.ts';

// Indexed by the number at the original destination, never by draw order.
const formations: Record<number, {x:number; y:number; height:number}[]> = {};
for (const row of [
  [[200,366,352],[391,405,410],[609,366,352],[800,405,410]],
  [[195,395,410],[331,371,352],[500,420,436],[669,372,352],[805,400,410]],
  [[195,357,352],[322,403,396],[436,357,352],[564,413,422],[678,357,352],[805,403,410]],
]) formations[row.length] = row.map(([x,y,height]) => ({x,y,height}));

export const stops = (count: number) => formations[count];
export const SPREAD = .875;

// Integrate a smooth speed ramp over the first and final sixths.
export function spread(from: Point, to: Point, progress: number): Point {
  const r = (progress - SPREAD) * 8;
  const z = 6 * Math.min(r, 1-r);
  const ramp = .2 * z**3 * (1-z/2);
  const f = z>=1 ? 1.2*r-.1 : r<.5 ? ramp : 1-ramp;
  return {x:from.x+f*(to.x-from.x), y:from.y+f*(to.y-from.y)};
}

// Preserve the middle fifth of the exchange at its original speed.
// The two cubic shoulders meet its value and derivative on either side.
export function exchange(progress: number, cut: number, solo: boolean, ease: (t:number)=>number) {
  const length = 1-cut, width = .4*length-.0625;
  const time = Math.min(progress-cut, SPREAD-progress);
  if (time >= width) {
    const u = (progress-cut+.0625)/length;
    return solo ? u : ease(u);
  }
  const t = time/width;
  const b = solo ? .4 : .31744, m = (solo ? 1 : 1.728)/length;
  const q = t*t*(b*(3-2*t)+width*m*(t-1));
  return progress-cut < width ? q : 1-q;
}

export function exchangeRate(cut: number, solo: boolean) {
  const length = 1-cut, width = .4*length-.0625;
  const b = solo ? .4 : .31744, m = (solo ? 1 : 1.728)/length;
  const linear = 6*b/width-2*m, quadratic = 3*m-6*b/width;
  const peak = Math.min(1,Math.max(0,-linear/(2*quadratic)));
  return Math.max((solo ? 1 : 1.875)/length, m, peak*(linear+quadratic*peak));
}
