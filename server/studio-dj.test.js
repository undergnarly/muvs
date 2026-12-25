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

test('Slot tempo controls duration and the confirmed list keeps original cue times',async()=>{
  const {position,timeline,confirmedList,tempoLabel,transition}=await import('../src/studio/dj/model.js');
  const a={id:'a',title:'Draft',artist:'First',bpm:120,key:'12A',duration:180};
  const b={...a,id:'b',title:'Chosen',bpm:139,key:'1A'};
  const s={...position(a),tempo:120,bars:60};
  const end={...position(b),locked:true,tempo:139,bars:0,choices:[a,b]};
  const m={name:'Test',bpm:140,slots:[s,end]};
  assert.equal(timeline(m).time,300);
  assert.equal(tempoLabel(m),'120–139');
  assert.match(confirmedList(m),/02:00.*Chosen/);
  assert.doesNotMatch(confirmedList(m),/Draft/);
  assert.equal(transition(a,b),'По кругу');
  assert.equal(transition(a,{...b,key:'12B'}),'По кругу');
  assert.equal(transition(a,{...b,key:'9A'}),'Через ударные');
  assert.equal(transition(a,{...b,key:'1A ?'}),'На слух');
});

test('Review moves past locked and requested slots and keeps the timing of gaps',async()=>{
  const {position,nextReview,confirmedList,tracklist}=await import('../src/studio/dj/model.js');
  const mk=title=>({...position({title,artist:'A',id:title,bpm:120}),bars:60,id:title});
  const slots=[mk('Free'),{...mk('Pass'),needsMore:true},{...mk('Done'),locked:true},mk('Last')];
  const m={name:'Show',slots,bpm:120};
  assert.equal(nextReview(slots,'Free'),'Last');
  assert.equal(nextReview(slots,'Last'),'Free');
  assert.match(tracklist(m),/02:00.*Искать ещё 3/);
  assert.match(tracklist(m),/04:00.*Done/);
  assert.doesNotMatch(tracklist(m),/Pass/);
  assert.doesNotMatch(confirmedList(m),/Pass|Free|Last/);
  slots[0].needsMore=true;
  assert.equal(nextReview(slots,'Last'),undefined);
});
