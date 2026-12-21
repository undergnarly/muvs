import test from 'node:test';
import assert from 'node:assert/strict';
import {midi,layerNotes,position} from './pattern.js';

test('MIDI writes separate pitched and audible drum tracks at original offsets',()=>{
  const hat={lane:'hat',velocity:94,offset:.2,step:3};
  const p={bpm:120,quantize:0,bars:2,notes:[hat,{...hat,lane:'kick'}],mute:['kick'],
    layers:[{kind:'bass',bpm:120,shift:-50,notes:[{ms:250,duration:100,key:69}]}]};
  assert.equal(position(hat,p),3.2);
  assert.equal(position(hat,{...p,quantize:100}),3);
  const [tone]=layerNotes(p.layers[0],p.bpm);
  assert.equal(tone.key,45);
  assert.equal(tone.start,.2);
  assert.ok(Math.abs(tone.end-.3)<1e-9);
  const data=Buffer.from(midi(p));
  assert.equal(data.readUInt16BE(10),3);
  assert.equal(data.readUInt16BE(12),480);
  assert.ok(data.includes(Buffer.from([0x83,0,153,42,94])));
  assert.equal(data.includes(Buffer.from('Kick')),false);
  assert.ok(data.includes(Buffer.from('bass')));
  assert.ok(data.includes(Buffer.from([0x81,64,145,45,92])));
  assert.ok(data.includes(Buffer.from([255,81,3,7,161,32])));
});
test('MIDI pitch rescaling and shift retain the loop window',()=>{
  const layer={notes:[{ms:20,duration:100,key:63}],bpm:110,shift:-30,kind:'synth'};
  const [n]=layerNotes(layer,55);
  assert.equal(n.key,63);
  assert.equal(n.start,-.02);
  assert.ok(Math.abs(n.end-.18)<1e-6);
});
