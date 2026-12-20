import type { Rect } from './figure.ts';

const apart = (a: Rect, b: Rect) =>
  a.left >= b.right - .001 || b.left >= a.right - .001 || a.top >= b.bottom - .001 || b.top >= a.bottom - .001;
const expand = (r: Rect, n: number) => ({ left: r.left - n, right: r.right + n, top: r.top - n, bottom: r.bottom + n });

// Try the hairline first, then the nearest clear edges and safe area limits.
function candidates(anchor: Rect, limits: Rect, width: number, height: number, gap: number, blocked: Rect[]) {
  const x = (anchor.left + anchor.right - width) / 2, y = anchor.top - gap - height;
  const xs = new Set([x, limits.left, limits.right - width]);
  const ys = new Set([y, limits.top, limits.bottom - height]);
  for (const box of blocked) {
    xs.add(box.right).add(box.left - width);
    ys.add(box.bottom).add(box.top - height);
  }
  const options: { box: Rect; distance: number }[] = [];
  for (const left of xs) for (const top of ys) {
    const box = { left, top, right: left + width, bottom: top + height };
    if (left < limits.left || top < limits.top || box.right > limits.right || box.bottom > limits.bottom) continue;
    if (blocked.every(rect => apart(box, rect))) options.push({box, distance: (left - x) ** 2 + (top - y) ** 2});
  }
  return options.sort((a, b) => a.distance - b.distance);
}

// Reserve the larger footprint so no neighbours move when a number is pressed.
export function placeTags(bodies: Rect[], controls: Rect[], limits: Rect, w: number, h: number, gap: number) {
  const blocked = [...bodies.map(r => expand(r, 2)), ...controls.map(r => expand(r, 12.1))];
  const order = bodies.map((body, i) => ({body, i})).sort((a,b) => a.body.top - b.body.top);
  const result: Rect[] = [];
  let budget = 120;
  function place(index: number): boolean {
    if (index === order.length) return true;
    if (--budget < 0) return false;
    const {body, i} = order[index];
    for (const {box} of candidates(body, limits, w, h, gap, blocked)) {
      result[i] = box;
      blocked.push(expand(box, 12.1));
      if (place(index + 1)) return true;
      blocked.pop();
      if (budget < 0) break;
    }
    return false;
  }
  return place(0) ? result : [];
}

export function placeVerdict(tag: Rect, limits: Rect, width: number, height: number, obstacles: Rect[]) {
  return candidates(tag, limits, width, height, 9, obstacles.map(r => expand(r, 4)))[0]?.box;
}
