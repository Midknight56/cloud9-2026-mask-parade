import { exchange, SPREAD, spread, stops } from './formation.ts';
import { add, CENTER, distance, mod, rotate, scale, subtract, type Point } from './stage.ts';

export const COURSE = 'parade-01';
export const MOTIF_COUNT = 8;
export const TRACK_MS = 3500;

type Pair = readonly [number, number];
interface Act {
  name: string;
  count: number;
  lightCount: number;
  radius: number;
  angle: number;
  first: Pair[];
  last: Pair[];
  firstCut: number;
  lastCut: number;
  close: number;
}
export const ACTS: readonly Act[] = [
  { name: 'The Opening Bow', count: 4, lightCount: 1, radius: 147, angle: Math.PI * .25, first: [[0, 1], [2, 3]], last: [[1, 2], [3, 0]], firstCut: .31, lastCut: .68, close: 52 },
  { name: 'The Velvet Waltz', count: 4, lightCount: 1, radius: 157, angle: Math.PI * .36, first: [[1, 2], [3, 0]], last: [[0, 1], [2, 3]], firstCut: .30, lastCut: .68, close: 51 },
  { name: 'The Paper Garden', count: 5, lightCount: 2, radius: 175, angle: Math.PI * .1, first: [[0, 1], [2, 3]], last: [[1, 2], [3, 4]], firstCut: .30, lastCut: .70, close: 52 },
  { name: 'The Lantern Knot', count: 5, lightCount: 2, radius: 177, angle: Math.PI * .30, first: [[4, 0], [1, 2]], last: [[0, 1], [2, 3]], firstCut: .31, lastCut: .69, close: 52 },
  { name: 'The Ribbon Reel', count: 6, lightCount: 2, radius: 185, angle: Math.PI / 6, first: [[0, 1], [2, 3], [4, 5]], last: [[1, 2], [3, 4], [5, 0]], firstCut: .30, lastCut: .70, close: 52 },
  { name: 'The Grand Masquerade', count: 6, lightCount: 2, radius: 190, angle: Math.PI / 2, first: [[1, 2], [3, 4], [5, 0]], last: [[0, 1], [2, 3], [4, 5]], firstCut: .29, lastCut: .70, close: 52 },
];

export interface DanceSeed {
  motif: number;
  shift: number;
  offset: number;
  cue: number;
}
export interface Dance {
  act: Act;
  seed: DanceSeed;
  marks: readonly Point[];
  floorNumbers: readonly number[];
  destinations: readonly number[];
  targets: readonly number[];
  answer: readonly number[];
  position: (index: number, progress: number) => Point;
}
export interface Performance {
  seed: string;
  dances: Dance[];
  motifs: string;
}

const shufflePairs = (pairs: readonly Pair[], offset: number, count: number): Pair[] =>
  pairs.map(([a, b]) => [mod(a + offset, count), mod(b + offset, count)]);

export const ease = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

function partner(pairs: readonly Pair[], index: number): number {
  const pair = pairs.find(partners => partners.includes(index));
  return pair ? pair[0] === index ? pair[1] : pair[0] : index;
}

function swap(marks: readonly Point[], a: number, b: number, t: number, sign: number, narrow: number, eased = false): Point {
  if (a === b) {
    const direction = subtract(marks[a], CENTER);
    const lift = -12 * Math.sin(Math.PI * t) ** 2;
    return add(marks[a], scale(direction, lift / distance(marks[a], CENTER)));
  }
  const midpoint = scale(add(marks[a], marks[b]), .5);
  const delta = subtract(marks[a], midpoint);
  const progress = eased ? t : ease(t);
  const contraction = 1 - (1 - narrow / distance(marks[a], midpoint)) * Math.sin(Math.PI * progress) ** 2;
  return add(midpoint, scale(rotate(delta, sign * Math.PI * progress), contraction));
}

export function cueSets(act: Act): number[][] {
  if (act.lightCount === 1) return Array.from({ length: act.count }, (_, i) => [i]);
  // All circular neighbors and all pairs with a single intervening dancer have equal
  // individual frequencies. Leave diametrically opposed pairs out of the six-person cue.
  return [1, 2].flatMap(gap => Array.from({ length: act.count }, (_, i) => [i, (i + gap) % act.count]));
}

export function makeDance(index: number, seed: DanceSeed): Dance {
  return choreograph(index, seed, false);
}

function choreograph(index: number, seed: DanceSeed, rehearsal: boolean): Dance {
  const act = ACTS[index];
  const { count, radius, angle, firstCut, lastCut } = act;
  const mirror = seed.motif % 2 ? -1 : 1;
  const signs = seed.motif & 2 ? -1 : 1;
  const reverse = seed.motif & 4 ? -1 : 1;
  const marks = Array.from({ length: count }, (_, slot) => {
    const theta = angle + slot * 2 * Math.PI / count;
    return { x: CENTER.x + mirror * radius * Math.cos(theta), y: CENTER.y + radius * Math.sin(theta) };
  });
  // Equal columns can differ in the last bit of cos(theta). Keep top before
  // bottom in both orientations without rounding the paths themselves.
  const columns = marks.map(mark => Math.round(mark.x * 1e6));
  const numbers = [...marks.keys()].sort((a, b) => columns[a] - columns[b] || marks[a].y - marks[b].y);
  const floorNumbers = marks.map((_, slot) => numbers.indexOf(slot) + 1);
  const incoming = shufflePairs(act.first, seed.offset, count);
  const outgoing = shufflePairs(act.last, seed.offset + (reverse < 0 ? 1 : 0), count);
  const afterFirst = marks.map((_, slot) => partner(incoming, slot));
  const afterTurn = afterFirst.map(slot => mod(slot + seed.shift, count));
  const destinations = afterTurn.map(slot => partner(outgoing, slot));
  const finish = destinations.map(index => {
    const {x,y} = rehearsal ? marks[index] : stops(count)[floorNumbers[index]-1];
    return {x,y};
  });
  const targets = cueSets(act)[seed.cue];
  const answer = targets.map(target => floorNumbers[destinations[target]]).sort((a, b) => a - b);
  const step = seed.shift > count / 2 ? seed.shift - count : seed.shift === count / 2 ? reverse * seed.shift : seed.shift;
  const radians = mirror * step * 2 * Math.PI / count;

  return {
    act, seed, marks, floorNumbers, destinations, targets, answer,
    position(slot, progress) {
      if (progress <= 0) return marks[slot];
      if (progress >= 1) return finish[slot];
      if (progress < firstCut) {
        return swap(marks, slot, afterFirst[slot], progress / firstCut, signs * mirror, act.close);
      }
      if (progress < lastCut) {
        const t = (progress - firstCut) / (lastCut - firstCut);
        const p = ease(t);
        const pulse = Math.sin(Math.PI * p) ** 2;
        const flourish = (step === 0 ? .50 : .14) * reverse * pulse;
        const vector = rotate(subtract(marks[afterFirst[slot]], CENTER), radians * p + flourish);
        return add(CENTER, scale(vector, 1 + .045 * pulse));
      }
      const from = afterTurn[slot], to = destinations[slot];
      if (rehearsal) return swap(marks, from, to, (progress-lastCut)/(1-lastCut), -signs*mirror, act.close);
      if (progress >= SPREAD) return spread(marks[to],finish[slot],progress);
      return swap(marks, from, to, exchange(progress,lastCut,from===to,ease), -signs*mirror, act.close, true);
    },
  };
}

/** Keep the four decisions separate. Each production draw is uniform by rejection. */
export function secureDraw(limit: number): number {
  const word = new Uint32Array(1);
  const ceiling = Math.floor(0x1_0000_0000 / limit) * limit;
  do crypto.getRandomValues(word); while (word[0] >= ceiling);
  return word[0] % limit;
}

export function makePerformance(previousMotifs = '', draw = secureDraw): Performance {
  const seeds = ACTS.map(act => ({
    motif: draw(MOTIF_COUNT),
    shift: draw(act.count),
    offset: draw(act.count),
    cue: draw(cueSets(act).length),
  }));
  const motifs = seeds.map(seed => seed.motif).join('');
  if (motifs === previousMotifs) {
    seeds[seeds.length - 1].motif ^= 2; // Reverse the crossover arcs while preserving the selected endpoints.
  }
  return replayPerformance(seeds.map(({ motif, shift, offset, cue }) => [motif, shift, offset, cue].map(n => n.toString(16)).join('')).join(''));
}

export function replayPerformance(seed: string): Performance {
  if (!/^[0-9a-f]{24}$/u.test(seed)) throw new Error('Unknown performance seed');
  const dances = ACTS.map((act, index) => {
    const [motif, shift, offset, cue] = Array.from(seed.slice(index * 4, index * 4 + 4), value => Number.parseInt(value, 16));
    if (motif >= MOTIF_COUNT || shift >= act.count || offset >= act.count || cue >= cueSets(act).length) {
      throw new Error('Performance seed outside the repertoire');
    }
    return makeDance(index, { motif, shift, offset, cue });
  });
  return { seed, dances, motifs: dances.map(dance => dance.seed.motif).join('') };
}

export const PREVIEW = choreograph(0, { motif: 3, shift: 1, offset: 2, cue: 1 }, true);
