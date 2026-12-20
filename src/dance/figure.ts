import type { Point } from './stage.ts';

export const PERFORMER_SCALE = 1.1;
export interface Rect { left: number; top: number; right: number; bottom: number }

const drawnHeight = Math.ceil(86 * PERFORMER_SCALE);
const drawnWidth = Math.ceil(76 * PERFORMER_SCALE);
export const FIGURE = {
  width: drawnWidth * 1.06, height: drawnHeight * 1.06,
  halfWidth: Math.ceil(drawnWidth * .28), halfHeight: Math.ceil(drawnHeight * .49),
  feet: Math.round(drawnHeight * .48), reflection: Math.round(drawnHeight * .44),
  shadow: { y: Math.round(drawnHeight * .43), xRadius: drawnWidth / 4, yRadius: drawnWidth / 21 },
  lamp: { x: 33 * PERFORMER_SCALE, y: -24 * PERFORMER_SCALE },
  bob: drawnHeight / 76, aspect: 267 / 758, bootInset: 5 / 758,
};

export function standingSize(point: {height:number}, fieldWidth: number, count: number) {
  // Leave a paper lantern and two clear gaps in the narrowest aisle.
  const fit = count===6 ? Math.min(1,fieldWidth / 370) : 1;
  const height = point.height * fit / 1.53;
  return {height, width:height*FIGURE.aspect, feet:height*(.5-FIGURE.bootInset)};
}

type Field = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
export function standingBounds(point: Point & {height:number}, field: Field, count = 5): Rect {
  const size = standingSize(point,field.width,count);
  const sx = field.width/1000, sy = field.height/600;
  const x = field.left + point.x*sx, y = field.top + point.y*sy;
  return {left:x-size.width*sx/2,right:x+size.width*sx/2,top:y-size.height*sy/2,bottom:y+size.height*sy/2};
}

// The 43.5 unit circular cutout is displayed at 106%. Include raster rounding.
export function figureBounds(point: Point, field: Field): Rect {
  const sx = field.width / 1000, sy = field.height / 600;
  const x = field.left + point.x * sx, y = field.top + point.y * sy;
  return { left: x - FIGURE.halfWidth * sx, right: x + FIGURE.halfWidth * sx, top: y - FIGURE.halfHeight * sy, bottom: y + FIGURE.halfHeight * sy };
}
