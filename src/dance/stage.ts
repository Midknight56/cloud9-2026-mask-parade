export const WIDTH = 1000;
export const HEIGHT = 600;
export const CENTER = { x: WIDTH / 2, y: 305 };
// Covers the boots, stroke, shadow and maximum animated vertical shift.
export const SILHOUETTE_RADIUS = 46;
export const TOUCH_GAP = 7;
export const MIN_SEPARATION = SILHOUETTE_RADIUS * 2 + TOUCH_GAP;
export const CAST_LIMITS = { left: 145, right: 855, top: 27, bottom: 579 };

export interface Point {
  x: number;
  y: number;
}
export const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
export const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k });
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

export function rotate(point: Point, theta: number): Point {
  const [sine, cosine] = [Math.sin(theta), Math.cos(theta)];
  return { x: point.x * cosine - point.y * sine, y: point.x * sine + point.y * cosine };
}

export function mod(integer: number, modulus: number): number {
  return (integer % modulus + modulus) % modulus;
}
