const {test}=require('node:test');
const assert=require('node:assert/strict');
const melody=require('./melody');
test('humming transcription preserves rests, note changes and silence',()=>{
  const pcm=new Float32Array(32000);
  assert.deepEqual(melody(pcm),[]);
  for(let i=0;i<11000;i++){
    pcm[i]=.6*Math.sin(i*110*Math.PI/8000);
    pcm[i+16000]=.35*Math.sin(i*261.63*Math.PI/8000);
  }
  const notes=melody(pcm);
  assert.deepEqual(notes.map(n=>n.key),[45,60]);
  assert.ok(Math.abs(notes[1].ms-1000)<65);
  assert.ok(Math.abs(notes[0].duration-680)<60);
});
