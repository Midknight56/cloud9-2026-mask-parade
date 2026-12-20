import test from 'node:test';
import assert from 'node:assert/strict';
import { figureBounds, PERFORMER_SCALE } from '../src/dance/figure.ts';

test('project the mask and boots from the field, independent of the stage', () => {
  assert.equal(PERFORMER_SCALE, 1.1);
  const bounds = figureBounds({x:500,y:300}, {left:195,top:94,width:1530,height:918});
  assert.deepEqual(Object.values(bounds).map(n => +n.toFixed(2)), [923.28,996.72,481.09,624.91]);
});
