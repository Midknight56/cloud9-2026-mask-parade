import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, makeDance, PREVIEW, replayPerformance } from '../src/dance/paths.ts';
import { distance } from '../src/dance/stage.ts';
import { stageFrame } from '../src/dance/art.ts';
import { scoreDance } from '../src/play/score.ts';

const finish: Record<number, number[][]> = {
  4: [[200,366],[391,405],[609,366],[800,405]],
  5: [[195,395],[331,371],[500,420],[669,372],[805,400]],
  6: [[195,357],[322,403],[436,357],[564,413],[678,357],[805,403]],
};
test('the original destination number owns one standing figure, through both joins and reveal', () => {
  let variants = 0;
  for (const [act,{count,lastCut}] of ACTS.entries()) for (let motif=0; motif<8; motif++)
    for (let shift=0; shift<count; shift++) for (let offset=0; offset<count; offset++) {
      const d = makeDance(act,{motif,shift,offset,cue:0});
      const w = .4*(1-lastCut)-.0625;
      const expected = d.destinations.map(index => {
        const [x,y] = finish[count][d.floorNumbers[index]-1];
        return {x,y};
      });
      assert.equal(new Set(expected.map(p=>p.x)).size,count);
      for (const [i,a] of expected.entries()) for (const b of expected.slice(i+1))
        assert.ok(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))>=66,'two pick targets overlap at the end');
      for (const [slot,end] of expected.entries()) {
        const at = (t:number) => d.position(slot,t);
        assert.deepEqual(at(0),d.marks[slot]);
        assert.deepEqual(at(1),end,JSON.stringify({act,motif,shift,offset,slot}));
        const via = d.marks[d.destinations[slot]];
        assert.ok(distance(at(.875),via)<1e-8);
        assert.ok(distance(at(.9375),{x:(via.x+end.x)/2,y:(via.y+end.y)/2})<1e-8);
        for (const t of [lastCut,lastCut+w,.875-w,.875,1]) {
          const h = 1e-7, a = at(t-h), b = at(t), c = at(t+h);
          assert.ok(distance(a,c) < .00071);
          assert.ok(Math.hypot(a.x+c.x-2*b.x,a.y+c.y-2*b.y)/h < .1);
        }
        assert.ok(distance(at(1-1/3500),end)<.001);
      }
      for (const phase of ['answer','reveal'] as const) {
        const frame = stageFrame(d,phase,0,scoreDance([],d.answer));
        for (const person of frame.dancers) {
          const [x,y] = finish[count][person.number-1];
          assert.deepEqual(person.center,{x,y});
        }
      }
      variants++;
    }
  assert.equal(variants,1232);
});

test('rehearsal keeps its ring and the paper garden keeps its two bearers in order', () => {
  PREVIEW.destinations.forEach((to,slot)=>assert.deepEqual(PREVIEW.position(slot,1),PREVIEW.marks[to]));
  const d = replayPerformance('032143210443422301294329').dances[2];
  assert.deepEqual(d.targets.map(slot=>d.floorNumbers[d.destinations[slot]]),[2,4]);
  for (const wrong of [1,5]) {
    const result = scoreDance([2,wrong],d.answer);
    assert.equal(result.hits,1);
    assert.equal(result.bonus,0);
    const frame = stageFrame(d,'reveal',1,result);
    assert.equal(frame.dancers.find(p=>p.number===wrong)?.verdict,'wrong');
  }
});
