const test = require('node:test');
const assert = require('node:assert/strict');
const { detect, arrange, match } = require('./beatmaker/analysis');

function groove() {
  const pcm = new Float32Array(16000 * 4);
  for (let n = 0; n < 16; n++) {
    for (let i = 0; i < 2000; i++) {
      const note = n%2 ? 6500 : n%4 ? 1400 : 105;
      pcm[800 + n * 4000 + i] = Math.sin(i * Math.PI * note / 8000) * Math.exp(-i / (n%2 ? 160 : 400)) * (n%2 ? .25 : .8);
    }
  }
  return pcm;
}
test('quiet offbeats survive, silence produces no invented notes', () => {
  assert.deepEqual(detect(new Float32Array(32000)), []);
  const hits = detect(groove());
  assert.equal(hits.length, 16);
  hits.forEach((hit,i)=>assert.ok(Math.abs(hit.time - (.05+i*.25)) < .02));
  assert.ok(hits[0].velocity > hits[1].velocity);
});
test('estimate tempo, retain raw offsets and preserve double time and pickup rests', () => {
  const hits = Array.from({length:16},(_,i)=>({time: .4+i*.25+(i%2)*.011, lane:'hat',velocity:90}));
  const auto = arrange(hits, 0);
  assert.ok(Math.abs(auto.bpm-120)<=1);
  assert.equal(auto.bars,2);
  assert.equal(auto.notes[1].step,2);
  assert.ok(auto.notes[1].offset>0);
  const click = arrange(hits, 120, 0.15);
  assert.equal(click.notes[0].step,2);
  assert.equal(click.bars,3);
  assert.equal(arrange(hits, 60).notes[1].step,1);
});
test('matching considers timbre within the correct instrument',()=>{
  const bank=[{id:'other',lane:'hat',tone:[0,0]}, {id:'long',lane:'kick',tone:[1,.3]}, {id:'short',lane:'kick',tone:[.12,.08]}];
  assert.equal(match([{lane:'kick',tone:[.08,.1]}],bank).kick,'short');
});

test('personal lanes prefer recurring sources without losing the sound of the take',()=>{
  const bank=[
    {id:'old',lane:'kick',tone:[0,0]},
    {id:'browse',lane:'kick',group:'library',uses:1,tone:[0,0]},
    {id:'sharp',lane:'kick',group:'frequent',uses:3,tone:[0,.05]},
    {id:'soft',lane:'kick',group:'frequent',uses:16,tone:[0,.1]},
    {id:'sub',lane:'bass',tone:[1,0]},
    {id:'pluck',lane:'bass',tone:[0,1]},
  ];
  const tap={lane:'kick',tone:[0,0]};
  assert.deepEqual(match([],bank),{kick:'soft',bass:'sub'});
  for(const n of [1,16])assert.equal(match(Array(n).fill(tap),bank).kick,'soft');
  bank[3].tone=[.9,.5];
  assert.deepEqual(match([tap,{lane:'bass',tone:[0,1]}],bank),{kick:'sharp',bass:'pluck'});
});
