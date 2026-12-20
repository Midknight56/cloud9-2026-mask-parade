import test from 'node:test';
import assert from 'node:assert/strict';
import { placeTags } from '../src/dance/mark-layout.ts';
import { makeDance } from '../src/dance/paths.ts';
import { figureBounds } from '../src/dance/figure.ts';

test('reserve selected size above each head or beside it, including pinned columns', () => {
  for (const [width,height] of [[360,640],[390,844],[500,320],[540,360],[640,360],[844,390],[1280,720],[1920,1080]]) {
    const w = Math.min(width, height * 5/3);
    const field = {left:(width-w)/2,top:(height-w*.6)/2,width:w,height:w*.6};
    for (let act=0;act<6;act++) for (const motif of [0,1]) {
      const bodies = makeDance(act,{motif,shift:0,offset:0,cue:0}).marks.map(p=>figureBounds(p,field));
      const tags = placeTags(bodies, [], {left:16,right:width-16,top:16,bottom:height-16},
        Math.max(44.125,92*w/1920),Math.max(44.125,102*w/1920),4);
      assert.equal(tags.length,bodies.length);
      // Every legal subset uses this same arrangement. Normal numbers
      // shrink about the bottom middle, so their hit area must stay inside.
      for (let subset=0; subset < 2**tags.length; subset++) {
        if (subset.toString(2).replaceAll('0','').length > (act<2 ? 1 : 2)) continue;
        tags.forEach((tag,i) => {
          const picked = (subset & (1<<i)) !== 0;
          assert.ok(tag.right-tag.left+.001 >= Math.max(44.125,(picked ? 92 : 76)*w/1920));
          assert.ok(tag.bottom-tag.top+.001 >= Math.max(44.125,(picked ? 102 : 84)*w/1920));
        });
      }
      for (const [i,r] of tags.entries()) {
        assert.ok(r.left>=16 && r.right<=width-16 && r.top>=16 && r.bottom<=height-16);
        for (const b of [...tags.slice(0,i),...bodies]) {
          const distance = Math.max(r.left-b.right,b.left-r.right,r.top-b.bottom,b.top-r.bottom);
          assert.ok(distance >= (bodies.includes(b) ? 1 : 11.99), JSON.stringify({width,act,r,b}));
        }
      }
    }
  }
});

test('an impossible field defers to the numbered cards instead of stacking targets', () => {
  const blocked = {left:0,right:48,top:0,bottom:48};
  assert.deepEqual(placeTags([blocked],[],blocked,44,44,4),[]);
});
