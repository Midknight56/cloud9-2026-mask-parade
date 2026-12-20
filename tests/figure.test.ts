import test from 'node:test';
import assert from 'node:assert/strict';
import { stops } from '../src/dance/formation.ts';
import { lampPositions } from '../src/dance/show-art.ts';
import { figureBounds, PERFORMER_SCALE, standingBounds } from '../src/dance/figure.ts';

test('project the mask and boots from the field, independent of the stage', () => {
  assert.equal(PERFORMER_SCALE, 1.1);
  const bounds = figureBounds({x:500,y:300}, {left:195,top:94,width:1530,height:918});
  assert.deepEqual(Object.values(bounds).map(n => +n.toFixed(2)), [923.28,996.72,481.09,624.91]);
});

test('paper clears every standing silhouette in either lantern order', () => {
  for (const width of [250,352,552,850,1530]) for (const count of [4,5,6]) {
    const field = {left:0,top:0,width,height:width*.6};
    const bodies = stops(count).map(p=>standingBounds(p,field,count));
    if (count===5 && width===1530) assert.deepEqual(bodies.map(b=>Math.round(b.bottom-b.top)),[410,352,436,352,410]);
    const gap = Math.max(4,16*width/1530);
    for (let i=1;i<=count;i++) for (let j=1;j<=count;j++) {
      if (i===j) continue;
      const numbers = count===4 ? [i] : [i,j];
      const lamps = lampPositions(count,numbers,width);
      assert.equal(lamps.length,numbers.length);
      if (count===5 && i===2 && j===4 && width===1530) assert.ok(lamps[0].size*1.53>=135);
      lamps.forEach(({x,y,size},k)=>{
        const px=x*width/1000, r=size*.33*width/1000;
        assert.ok(size>0 && y>0 && y<600 && px>=r && px+r<=width);
        assert.equal(numbers[k],bodies.map((b,n)=>({n,d:Math.abs((b.left+b.right)/2-px)})).sort((a,b)=>a.d-b.d)[0].n+1);
        // The first five and last five columns of the 267 px portrait are transparent.
        for (const b of bodies) assert.ok(Math.max(b.left-px,px-b.right)+(b.right-b.left)*5/267-r>=gap-.01, JSON.stringify({width,count,i,j,k,x,r,b}));
        if (k) assert.ok(Math.abs(lamps[0].x-x)*width/1000 >= 2*r+gap);
      });
    }
  }
});
