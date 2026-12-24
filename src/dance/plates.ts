import { SILHOUETTE_RADIUS } from './stage.ts';

// Each finished part has one fixed pivot and size. Only local, declared files are eligible.
export const plates = {
  visor: ['MP-01.png', 2048, 512],
  seal: ['MP-01-seal.png', 512, 128],
  open: ['MP-02-open.png', 608, 688],
  ivory: ['MP-02-ivory.png', 608, 688],
  gold: ['MP-02-gold.png', 608, 688],
  drape: ['MP-03.png', 512, 2048],
  stage: ['MP-04.png', 2000, 1200],
} as const;

export const scenery = {
  arena: ['arena-b.jpg', 1920, 1080],
  portrait: ['mask-b.png', 267, 758],
  streaks: ['fx-streaks.jpg', 1920, 1088],
  haze: ['fx-gold-bokeh.jpg', 1920, 1088],
  diamond: ['fx-lantern-diamond.jpg', 1024, 1024],
  striped: ['fx-lantern-hex.jpg', 1024, 1024],
} as const;

type PlateName = keyof typeof plates | keyof typeof scenery;
// Only the framed layout draws a stage front, side drapes and a visor curtain. The full screen layout does not wait for them.
type FramedPlate = 'visor' | 'drape' | 'stage';
const framedPlates: readonly string[] = ['visor', 'drape', 'stage'] satisfies FramedPlate[];
export type Plates = Record<Exclude<PlateName, FramedPlate>, HTMLImageElement> & Partial<Record<FramedPlate, HTMLImageElement>>;

// Inspect the actual cached size, including the outer corner of each opaque pixel.
export function fitsPerformer(ctx: CanvasRenderingContext2D, scale = 1): boolean {
  const width = ctx.canvas.width;
  const height = ctx.canvas.height;
  const pixels = ctx.getImageData(0, 0, width, height).data;
  let area = 0;
  let face = 0;
  let coat = 0;
  let boots = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!pixels[4 * (y * width + x) + 3]) continue;
    const dx = Math.abs(x + .5 - 38 * scale) + .5;
    const dy = Math.abs(y + .5 - 43 * scale) + .5 + 1.25;
    if (Math.hypot(dx, dy) > SILHOUETTE_RADIUS) return false;
    if (pixels[4 * (y * width + x) + 3] < 128) continue;
    area++;
    if (y <= 26 * scale) face++;
    else if (y <= 66 * scale) coat++;
    else boots++;
  }
  // Reject a technically decodable but nearly empty costume before it can hide a bearer.
  const areaScale = scale * scale;
  return area >= 800 * areaScale && face >= 100 * areaScale && coat >= 300 * areaScale && boots >= 40 * areaScale;
}

export async function loadPlates(): Promise<Plates | undefined> {
  if (document.documentElement.dataset.plates !== 'local') return;
  const fullScreen = document.documentElement.dataset.layout === 'bleed';
  const needed = Object.entries({ ...plates, ...scenery }).filter(([key]) => !fullScreen || !framedPlates.includes(key));
  try {
    const decoded = await Promise.all(needed.map(async ([key, [name, width, height]]) => {
      const img = new Image();
      img.src = './' + name;
      await img.decode();
      if (img.naturalWidth !== width || img.naturalHeight !== height) throw new RangeError(name);
      return [key, img];
    }));
    const set = Object.fromEntries(decoded) as Plates;
    const sample = document.createElement('canvas');
    sample.width = 76;
    sample.height = 86;
    const ctx = sample.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    for (const body of [set.open, set.ivory, set.gold]) {
      ctx.clearRect(0, 0, 76, 86);
      ctx.drawImage(body, 0, 0, 76, 86);
      if (!fitsPerformer(ctx)) return;
    }
    return set;
  } catch {
    return undefined;
  }
}
