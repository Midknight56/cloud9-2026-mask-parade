import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, makeDance } from '../src/dance/paths.ts';
import { distance } from '../src/dance/stage.ts';
import { speedBound } from '../src/dance/validate.ts';

// Independent timing and distance checks. A moved, shortened or skipped
// crossing breaks the old separation curve even if the endpoints still fit.
test('last partners pass at the original rate and spread without a new pass', () => {
  const added = [155.94,169.55,156.86,178.95,143.21,143.26];
  for (const [act,{count,radius,lastCut,close}] of ACTS.entries()) {
    let sum=0, people=0;
    for (let motif=0; motif<8; motif++) for (let offset=0; offset<count; offset++)
      for (let shift=0; shift<count; shift++) {
        const d = makeDance(act,{motif,offset,shift,cue:0});
        const time = (u:number) => lastCut+u*(1-lastCut)-.0625;
        const bound = speedBound(d);
        const arc = radius*Math.sin(Math.PI/count);
        let passes=0;
        for (let i=0;i<count;i++) {
          const from=d.position(i,.875), to=d.position(i,1);
          sum+=distance(from,to);
          people++;
          assert.ok(distance(from,to)*9.6<=bound+1e-8);
          for (let j=0;j<i;j++) {
            const gap=(u:number)=>distance(d.position(i,time(u)),d.position(j,time(u)));
            if (Math.abs(gap(.5)-2*close)<1e-8) {
              passes++;
              for (let k=40;k<=60;k++) {
                const u=k/100, q=10*u**3-15*u**4+6*u**5;
                assert.ok(Math.abs(gap(u)-2*(arc-(arc-close)*Math.sin(Math.PI*q)**2))<1e-8,JSON.stringify({act,motif,offset,shift,i,j,u,gap:gap(u),q,arc,close}));
              }
            }
            const start=d.position(j,.875), end=d.position(j,1);
            const x=from.x-start.x, y=from.y-start.y;
            const dx=to.x-end.x-x, dy=to.y-end.y-y;
            const f=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy)||0));
            assert.ok(Math.hypot(x+f*dx,y+f*dy)>118);
          }
        }
        assert.equal(passes,Math.floor(count/2));
      }
    assert.ok(Math.abs(sum/people-added[act])<.1);
  }
});
