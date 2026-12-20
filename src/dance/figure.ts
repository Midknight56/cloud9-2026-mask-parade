import type { Point } from './stage.ts';

export const PERFORMER_SCALE = 1.1;
export interface Rect { left: number; top: number; right: number; bottom: number }

// The 43.5 unit circular cutout is displayed at 106%. Include raster rounding.
export function figureBounds(point: Point, field: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>): Rect {
  const sx = field.width / 1000, sy = field.height / 600;
  const x = field.left + point.x * sx, y = field.top + point.y * sy;
  return { left: x - 24 * sx, right: x + 24 * sx, top: y - 47 * sy, bottom: y + 47 * sy };
}
