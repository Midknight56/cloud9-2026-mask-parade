import test from 'node:test';
import assert from 'node:assert/strict';
import { stops } from '../src/dance/formation.ts';
import { lampPositions } from '../src/dance/show-art.ts';
import { figureBounds, PERFORMER_SCALE, standingBounds, standingSize, type Rect } from '../src/dance/figure.ts';

const WIDTHS = [250,352,552,850,1530];
const pairs = (count: number) => Array.from({length:count},(_,i)=>i+1).flatMap(i=>
  Array.from({length:count},(_,j)=>j+1).filter(j=>j!==i).map(j=>[i,j]));
const fieldOf = (width: number) => ({left:0,top:0,width,height:width*.6});

// The paper fills about 62% of the lantern picture. This is the footprint the verdict labels keep clear: a little
// wider than the paper (34% on each side) and as tall as the picture.
const paper = ({x,y,size}: {x:number;y:number;size:number}, width: number): Rect => {
  const scale = width/1000;
  return {left:(x-.34*size)*scale,right:(x+.34*size)*scale,top:(y-size/2)*scale,bottom:(y+size/2)*scale};
};
const overlap = (a: Rect, b: Rect) => a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom;

// The one contact the show allows between a lantern and a dancer: the lantern hangs in front of the hip of its own
// bearer. A lantern over any other dancer is a fault. This list is the only place the overlap is excused.
const ALLOWED_CONTACTS = [{what:'lantern', over:'the body of its own bearer'}];
function faults(lamps: {x:number;y:number;size:number}[], numbers: number[], bodies: Rect[], width: number, allowed = ALLOWED_CONTACTS) {
  const found: {lamp:number; body:number}[] = [];
  lamps.forEach((lamp,k)=>bodies.forEach((body,n)=>{
    if (!overlap(paper(lamp,width),body)) return;
    const excused = numbers[k]===n+1 && allowed.some(contact=>contact.over==='the body of its own bearer');
    if (!excused) found.push({lamp:k,body:n+1});
  }));
  return found;
}

test('project the mask and boots from the field, independent of the stage', () => {
  assert.equal(PERFORMER_SCALE, 1.1);
  const bounds = figureBounds({x:500,y:300}, {left:195,top:94,width:1530,height:918});
  assert.deepEqual(Object.values(bounds).map(n => +n.toFixed(2)), [923.28,996.72,481.09,624.91]);
});

test('four and five dancer dances: paper clears every standing silhouette in either lantern order', () => {
  for (const width of WIDTHS) for (const count of [4,5]) {
    const field = fieldOf(width);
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

// Where the four and five dancer lanterns hung before the six dancer hip rule (count, bearers, field width, then
// x, y and size of each lantern in stage units). Those dances keep their aisle lanterns exactly as they were.
const BEFORE: [number, number[], number, [number, number, number][]][] = [
  [4,[1],352,[[280.065482,384.405229,90]]],
  [4,[2],352,[[477.491922,426.437908,90]]],
  [4,[3],352,[[528.934518,384.405229,90]]],
  [4,[4],352,[[713.508078,426.437908,90]]],
  [5,[1,2],352,[[108.838078,416.437908,89],[410.735482,389.405229,89]]],
  [5,[2,4],352,[[410.735482,389.405229,89],[589.264518,390.405229,89]]],
  [5,[3,5],352,[[415.57726,442.797386,75],[886.541922,421.437908,75]]],
  [5,[4,1],352,[[589.264518,390.405229,89],[108.838078,416.437908,89]]],
  [5,[5,3],352,[[886.541922,421.437908,75],[415.57726,442.797386,75]]],
  [5,[2,3],352,[[406.115482,389.405229,75],[584.42274,442.797386,75]]],
  [4,[1],850,[[279.551518,384.405229,90]]],
  [4,[2],850,[[476.977959,426.437908,90]]],
  [4,[3],850,[[529.448482,384.405229,90]]],
  [4,[4],850,[[714.022041,426.437908,90]]],
  [5,[1,2],850,[[109.022041,416.437908,90],[410.551518,389.405229,90]]],
  [5,[2,4],850,[[410.551518,389.405229,90],[589.448482,390.405229,90]]],
  [5,[3,5],850,[[415.761223,442.797386,76],[886.357959,421.437908,76]]],
  [5,[4,1],850,[[589.448482,390.405229,90],[109.022041,416.437908,90]]],
  [5,[5,3],850,[[886.357959,421.437908,76],[415.761223,442.797386,76]]],
  [5,[2,3],850,[[405.931518,389.405229,76],[584.238777,442.797386,76]]],
  [4,[1],1530,[[279.551518,384.405229,90]]],
  [4,[2],1530,[[476.977959,426.437908,90]]],
  [4,[3],1530,[[529.448482,384.405229,90]]],
  [4,[4],1530,[[714.022041,426.437908,90]]],
  [5,[1,2],1530,[[109.022041,416.437908,90],[410.551518,389.405229,90]]],
  [5,[2,4],1530,[[410.551518,389.405229,90],[589.448482,390.405229,90]]],
  [5,[3,5],1530,[[415.761223,442.797386,76],[886.357959,421.437908,76]]],
  [5,[4,1],1530,[[589.448482,390.405229,90],[109.022041,416.437908,90]]],
  [5,[5,3],1530,[[886.357959,421.437908,76],[415.761223,442.797386,76]]],
  [5,[2,3],1530,[[405.931518,389.405229,76],[584.238777,442.797386,76]]],
];

test('four and five dancer lanterns stay exactly where they were, in the aisle', () => {
  assert.equal(BEFORE.length,30);
  for (const [count,numbers,width,expected] of BEFORE) {
    const lamps = lampPositions(count,numbers,width);
    assert.equal(lamps.length,expected.length);
    lamps.forEach(({x,y,size},k)=>{
      const label = JSON.stringify({count,numbers,width,k,x,y,size});
      assert.ok(Math.abs(x-expected[k][0])<1e-5 && Math.abs(y-expected[k][1])<1e-5 && size===expected[k][2],label);
    });
  }
});

test('six dancers: each lantern hangs in front of its bearer\'s hip at size 80', () => {
  const row = stops(6);
  for (const width of WIDTHS) {
    const field = fieldOf(width);
    const bodies = row.map(p=>standingBounds(p,field,6));
    if (width===1530) assert.deepEqual(bodies.map(b=>Math.round(b.bottom-b.top)),[352,396,352,422,352,410]);
    for (const [i,j] of pairs(6)) {
      const numbers = [i,j];
      const lamps = lampPositions(6,numbers,width);
      assert.equal(lamps.length,2);
      lamps.forEach(({x,y,size},k)=>{
        const n = numbers[k], point = row[n-1], body = standingSize(point,width,6);
        // Neighbours face away from each other. Two bearers that are not neighbours face the middle of the row.
        const side = Math.abs(i-j)===1 ? Math.sign(n-numbers[1-k]) : n<=3 ? 1 : -1;
        const label = JSON.stringify({width,i,j,k,x,y,size});
        assert.equal(size,80,label);
        assert.ok(Math.abs(x-(point.x+side*.30*body.width))<1e-9,label);
        assert.ok(Math.abs(y-(point.y+.08*body.height))<1e-9,label);
        // The lantern is nearer to its own bearer than to any other dancer, and stays inside the field.
        const centre = x*width/1000;
        assert.equal(n,bodies.map((b,m)=>({m,d:Math.abs((b.left+b.right)/2-centre)})).sort((a,b)=>a.d-b.d)[0].m+1,label);
        const edges = paper(lamps[k],width);
        assert.ok(edges.left>=0 && edges.right<=width,label);
      });
    }
  }
  assert.deepEqual(lampPositions(6,[],1530),[]);
  assert.equal(lampPositions(6,[3],1530).length,1);
});

test('six dancers: a lantern overlaps only the body of its own bearer, and never reaches a head', () => {
  const row = stops(6);
  for (const width of WIDTHS) {
    const field = fieldOf(width);
    const bodies = row.map(p=>standingBounds(p,field,6));
    for (const [i,j] of pairs(6)) {
      const numbers = [i,j];
      const lamps = lampPositions(6,numbers,width);
      assert.deepEqual(faults(lamps,numbers,bodies,width),[],JSON.stringify({width,i,j}));
      lamps.forEach((lamp,k)=>{
        const label = JSON.stringify({width,i,j,k});
        // The hip contact is real: every lantern does overlap its own bearer.
        assert.ok(overlap(paper(lamp,width),bodies[numbers[k]-1]),label);
        // The head and the mask fill the top 15% of the portrait (rows 0 to 115 of 758). Keep clear of the top 18%.
        for (const body of bodies) {
          const head = {...body,bottom:body.top+.18*(body.bottom-body.top)};
          assert.ok(!overlap(paper(lamp,width),head),label);
        }
      });
    }
  }
});

test('the allowed contact is named, so a lantern over any other dancer still fails', () => {
  const row = stops(6);
  const width = 1530;
  const bodies = row.map(p=>standingBounds(p,fieldOf(width),6));
  const numbers = [3,6];
  const lamps = lampPositions(6,numbers,width);
  assert.deepEqual(faults(lamps,numbers,bodies,width),[]);
  // Slide the first lantern onto the hip of dancer 4, the next one along.
  const slid = [{...lamps[0],x:lamps[0].x+(row[3].x-row[2].x)},lamps[1]];
  assert.deepEqual(faults(slid,numbers,bodies,width).map(({lamp,body})=>[lamp,body]),[[0,4]]);
  // Hang the second lantern over the hip of dancer 5.
  const over = [lamps[0],{...lamps[1],x:row[4].x}];
  assert.deepEqual(faults(over,numbers,bodies,width).map(({lamp,body})=>[lamp,body]),[[1,5]]);
  // Take the named contact away and the hip overlap itself is a fault. Nothing is skipped by default.
  assert.deepEqual(faults(lamps,numbers,bodies,width,[]).map(({lamp,body})=>[lamp,body]),[[0,3],[1,6]]);
});
