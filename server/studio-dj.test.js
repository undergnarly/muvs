const test=require('node:test');
const assert=require('node:assert/strict');

test('Timings follow the running order, full lengths scale with pitch and cue is only for listening',async()=>{
  const {position,timeline,move,tracklist}=await import('../src/studio/dj/model.js');
  const first=position({id:'a',artist:'Guest',title:'Track',duration:125,bpm:140,seek:16});
  const end=position({id:'b',artist:'Guest',title:'Closer',duration:140,bpm:135,seek:65});
  end.bars=0;
  const set={name:'Show',bpm:140,slots:[first,end]};
  const result=timeline(set);
  assert.equal(result.time,64*240/140+135);
  assert.equal(result.rows[1].duplicate,true);
  assert.match(tracklist(set),/01:50  Guest — Closer/);
  const next=move(set.slots,0,1);
  assert.equal(timeline({...set,slots:next}).rows[1].time,135);
  assert.equal(set.slots[0],first);
  end.choices[0].duration=0;
  assert.equal(timeline(set).unknown,true);
});
test('Alternative ranking ignores uncertain key and missing energy',async()=>{
  const {matches}=await import('../src/studio/dj/model.js');
  const a={artist:'Guest',key:'10m · Cm',bpm:135,energy:3};
  const b={...a,key:'10m',bpm:140};
  assert.deepEqual(matches(b,a,140).labels,['артист','тональность','энергия','темп']);
  const other={artist:'Other',key:'10m ?',bpm:90,energy:0};
  assert.equal(matches(other,a,140).score,0);
});
