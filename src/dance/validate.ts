import { exchangeRate, stops } from './formation.ts';
import { ACTS, cueSets, makeDance, MOTIF_COUNT, type Dance } from './paths.ts';
import { CAST_LIMITS, CENTER, distance, MIN_SEPARATION, SILHOUETTE_RADIUS } from './stage.ts';

// Upper bound in stage units per normalized interval, independent of sample data.
export function speedBound(dance: Dance): number {
  const { count, radius, close, firstCut, lastCut } = dance.act;
  const arc = radius * Math.sin(Math.PI / count);
  const swap = Math.PI * (2 * arc - close) * 1.875 / Math.min(firstCut, 1 - lastCut);
  const angularRange = Math.PI + .14 * Math.PI;
  const rotation = radius * (1.045 * angularRange + .045 * Math.PI) * 1.875 / (lastCut - firstCut);
  const last = Math.PI*Math.hypot(arc,arc-close)*exchangeRate(lastCut,false);
  const dip = 12*Math.PI*exchangeRate(lastCut,true);
  const spread = Math.max(...dance.marks.map((mark,i) =>
    9.6*distance(mark,stops(count)[dance.floorNumbers[i]-1])));
  return Math.max(swap, rotation, last, dip, spread);
}

export function validateGeometry(steps = 1560) {
  let variants = 0;
  let minimumGap = Infinity;
  let minimumClearance = Infinity;
  let maximumSpeed = 0;
  let nearPasses = 0;
  const perAct = ACTS.map(act => ({ name: act.name, shortest: Infinity, longest: 0, meanCueTravelSpread: 0 }));
  for (const [index, act] of ACTS.entries()) {
    const totalTravel = Array.from({ length: act.count }, () => 0);
    for (let motif = 0; motif < MOTIF_COUNT; motif++) {
      for (let offset = 0; offset < act.count; offset++) {
        for (let shift = 0; shift < act.count; shift++) {
          const dance = makeDance(index, { motif, offset, shift, cue: 0 });
          const speed = speedBound(dance);
          maximumSpeed = Math.max(maximumSpeed, speed);
          const hitWidth = 66;
          if (new Set(dance.destinations).size !== act.count) throw new Error('Nonunique stage marks');
          for (const [slot, mark] of dance.marks.entries()) {
            if (distance(dance.position(slot, 0), mark) > 1e-8 ||
                distance(dance.position(slot, 1), stops(act.count)[dance.floorNumbers[dance.destinations[slot]]-1]) > 1e-8) {
              throw new Error('Stage endpoint mismatch');
            }
            for (const other of dance.marks.slice(slot + 1)) {
              if (Math.max(Math.abs(mark.x - other.x), Math.abs(mark.y - other.y)) < hitWidth) {
                throw new Error('Unsafe numbered hit area');
              }
            }
          }
          const traveled = dance.marks.map(() => 0);
          let last = dance.marks;
          let near = false;
          for (let tick = 0; tick <= steps; tick++) {
            const points = dance.marks.map((_, slot) => dance.position(slot, tick / steps));
            for (const [slot, p] of points.entries()) {
              const clearance = Math.min(p.x - CAST_LIMITS.left, CAST_LIMITS.right - p.x, p.y - CAST_LIMITS.top, CAST_LIMITS.bottom - p.y)
                - SILHOUETTE_RADIUS - speed / (2 * steps);
              minimumClearance = Math.min(minimumClearance, clearance);
              if (clearance < 0) throw new Error(`Clipping in act ${index + 1}, motif ${motif}, offset ${offset}, shift ${shift}`);
              const travel = distance(p, last[slot]);
              if (travel * steps > speed + 1e-8) throw new Error('Sample exceeds analytic speed bound');
              traveled[slot] += travel;
              for (const other of points.slice(slot + 1)) {
                const gap = distance(p, other) - speed / steps;
                minimumGap = Math.min(minimumGap, gap);
                if (gap < MIN_SEPARATION) throw new Error(`Unsafe gap ${gap.toFixed(2)} in act ${index + 1}, motif ${motif}, offset ${offset}, shift ${shift}`);
                if (gap < 118) near = true;
              }
            }
            last = points;
          }
          if (!near) throw new Error('Missing simultaneous close pass');
          nearPasses++;
          variants++;
          perAct[index].shortest = Math.min(perAct[index].shortest, ...traveled);
          perAct[index].longest = Math.max(perAct[index].longest, ...traveled);
          traveled.forEach((length, performer) => totalTravel[performer] += length);
        }
      }
    }
    const meanTravel = totalTravel.map(total => total / (MOTIF_COUNT * act.count ** 2));
    perAct[index].meanCueTravelSpread = Math.max(...meanTravel) - Math.min(...meanTravel);
    if (perAct[index].meanCueTravelSpread > 1e-7) throw new Error('Unbalanced mean travel at starting marks');
  }
  return { variants, minimumGap, minimumClearance, maximumSpeed, nearPasses, perAct };
}

export function validateCueIndependence() {
  let combinations = 0;
  let blindPoints = 0;
  for (const [index, act] of ACTS.entries()) {
    let total = 0;
    let paths = 0;
    for (const [cue, selection] of cueSets(act).entries()) {
      if (selection.length !== act.lightCount) throw new Error('Incorrect lantern count');
      for (let motif = 0; motif < MOTIF_COUNT; motif++) {
        for (let offset = 0; offset < act.count; offset++) {
          const counts = Array.from({ length: act.count }, () => 0);
          for (let shift = 0; shift < act.count; shift++) {
            const dance = makeDance(index, { motif, offset, shift, cue });
            dance.answer.forEach(mark => counts[mark - 1]++);
            paths++;
          }
          if (counts.some(count => count !== act.lightCount)) throw new Error('Cue-only destination advantage');
          // A chooser that knows the cue, offset and art may pick any k marks.
          total += counts.slice(0, act.lightCount).reduce((a, b) => a + b, 0);
          combinations++;
        }
      }
    }
    blindPoints += total * 100 / paths;
  }
  return { combinations, blindPoints, baseline: ACTS.reduce((sum, act) => sum + 100 * act.lightCount ** 2 / act.count, 0) };
}

export function minimumViewportWidth(): number {
  const halfHit = 22;
  const marks = ACTS.flatMap((_, index) => [makeDance(index, { motif: 0, offset: 0, shift: 0, cue: 0 }).marks]);
  let maximum = 0;
  for (const group of marks) {
    for (const [index, point] of group.entries()) {
      const fromEdge = Math.min(point.x, 1000 - point.x, point.y, 600 - point.y);
      const centerOffset = distance(point, CENTER);
      if (centerOffset < 1) throw new Error('Marks missing ring positioning');
      maximum = Math.max(maximum, (halfHit + 16) * 1000 / fromEdge);
      for (const other of group.slice(index + 1)) {
        maximum = Math.max(maximum, (halfHit * 2 + 12) * 1000 / Math.max(Math.abs(point.x - other.x), Math.abs(point.y - other.y)));
      }
    }
  }
  return maximum;
}
