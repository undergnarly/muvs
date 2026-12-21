import test from 'node:test';
import assert from 'node:assert/strict';
import {crossfade,referenceCue} from './mix.js';

test('Mix isolates the two ends and keeps constant power through the center',()=>{
  assert.deepEqual(crossfade(0),[1,0]);
  assert.deepEqual(crossfade(100),[0,1]);
  const [a,b]=crossfade(50);
  assert.ok(Math.abs(a-b)<1e-9);
  for(let x=0;x<=100;x++){
    const [beat,source]=crossfade(x);
    assert.ok(Math.abs(beat**2+source**2-1)<1e-9);
  }
});

test('source follows start offset, bar jumps and tempo, with silence after the voice ends',()=>{
  const p={origin:.125,bpm:120,sourceBpm:120};
  assert.deepEqual(referenceCue(p,16,16,8),{offset:2.125,rate:1,length:2});
  assert.deepEqual(referenceCue({...p,bpm:150},16,16,8),{offset:2.125,rate:1.25,length:1.6});
  assert.deepEqual(referenceCue(p,0,32,3.125),{offset:.125,rate:1,length:3});
  assert.equal(referenceCue(p,32,16,3),null);
});
