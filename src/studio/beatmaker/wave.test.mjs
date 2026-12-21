import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wave24} from './wave.js';

async function wav(left,right){
  const blob=wave24({length:left.length,sampleRate:44100,getChannelData:i=>[left,right][i]});
  return Buffer.from(await blob.arrayBuffer());
}
test('stereo 24-bit PCM preserves individual samples including the low bits',async()=>{
  const raw=await wav([-.25,0,1/8388608],[.25,-1/8388608,.5]);
  assert.equal(raw.readUInt16LE(22),2);
  assert.equal(raw.readUInt32LE(24),44100);
  assert.equal(raw.readUInt32LE(28),44100*6);
  assert.equal(raw.readUInt16LE(34),24);
  assert.equal(raw.readUInt32LE(40),18);
  const pcm=Array.from({length:6},(_,i)=>raw.readIntLE(44+i*3,3));
  assert.deepEqual(pcm,[-2097152,2097152,0,-1,1,4194304]);
});
test('overlapping peaks get a linked static trim without changing transient ratios',async()=>{
  const raw=await wav([2,.2],[-1,.1]);
  const a=raw.readIntLE(44,3), b=raw.readIntLE(47,3), c=raw.readIntLE(50,3);
  assert.ok(Math.abs(20*Math.log10(a/8388608)+1)<.00001);
  assert.ok(Math.abs(a+2*b)<=1);
  assert.ok(Math.abs(a-10*c)<=5);
});
