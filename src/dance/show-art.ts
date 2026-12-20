import type { Plates } from './plates.ts';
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
}

export function paperLamp(ctx: CanvasRenderingContext2D, parts: Plates, kind: number, center: Point) {
  const first = kind === 1;
  ctx.save();
  ctx.translate(center.x + (first ? 48 : -48), center.y + 7);
  ctx.rotate((first ? -4 : 3) * Math.PI / 180);
  ctx.globalCompositeOperation = 'screen';
  const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, 69);
  halo.addColorStop(0, '#ffba4aaa');
  halo.addColorStop(1, '#ffba4a00');
  ctx.fillStyle = halo;
  ctx.fillRect(-69, -69, 138, 138);
  ctx.drawImage(first ? parts.diamond : parts.striped, -42, -42, 84, 84);
  ctx.restore();
}
