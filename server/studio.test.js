const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const create = require('./studio');

async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-fixture-'));
  const root = path.join(dir, 'studio');
  const bytes = Buffer.from('render-test');
  const media = crypto.createHash('sha256').update(bytes).digest('hex');
  const project = 'a'.repeat(64);
  for(const target of ['sets','media'])fs.mkdirSync(path.join(root,target),{recursive:true});
  fs.writeFileSync(path.join(root,'media',media),bytes);
  fs.writeFileSync(path.join(root,'sets',project),'project');
  fs.writeFileSync(path.join(root,'library.json'), JSON.stringify({
    schema:1,collections:[{id:'test'}],tracks:[{id:'t1',collection:'test',number:1,preferred:'one',
      setHash:project,setName:'Draft.als',versions:[{id:'one',media,duration:5,type:'audio/mpeg'}]}],
  }));
  const app=express();
  app.use(express.json());
  app.use('/api/studio',create({dataDir:dir,requireAdmin:(req,res,next)=>{
    if(req.headers.cookie==='admin=test')next();else res.sendStatus(401);
  }}));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/api/studio';
  const call=(sub='',method='GET',body,extra={})=>fetch(url+sub,{method,headers:{cookie:'admin=test','x-muvs-studio':'1',...(body && !(body instanceof FormData)?{'content-type':'application/json'}:{}),...extra},body:body instanceof FormData?body:JSON.stringify(body)});
  t.after(()=>{server.close();server.closeAllConnections();fs.rmSync(dir,{recursive:true,force:true});});
  return {call,media,project,root};
}
test('DJ mixes keep a confirmed track across reorder, unlock separately, isolate conflicting edits',async t=>{
  const {call,media,root}=await fixture(t);
  const name='test-set',api='/dj/'+name;
  const choice={id:'a',artist:'Guest',title:'One',bpm:140,energy:3,seek:0,key:'10m',note:'',
    duration:123,source:'studio',media,url:'https://example.org/audio',reference:''};
  const alt={...choice,id:'b',title:'Two',source:'',media:''};
  const first={id:'s1',pick:'a',choices:[choice,alt],bars:64,locked:true,note:'',mood:''};
  const last={...first,id:'s2',pick:'b',locked:false,bars:0,tempo:97.5};
  const start={id:name,name:'Set',revision:0,bpm:140,target:50,collection:'test',slots:[first,last]};
  const put=(mix,unlock)=>call(api,'PUT',{mix,unlock});
  const before=fs.readFileSync(path.join(root,'library.json'),'utf8');
  for(const sub of ['/dj','/dj/media/'+media]){
    const res=await call(sub,'GET',undefined,{cookie:''});
    assert.equal(res.status,401);
    assert.match(res.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await call(api,'PUT',{mix:start},{'x-muvs-studio':''})).status,403);
  assert.equal((await call(api,'PUT',{mix:start},{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await put({...start,slots:[{...first,tempo:500}]})).status,400);
  const saved=await (await put(start)).json();
  assert.equal(saved.revision,1);
  assert.equal((await put(start)).status,409);
  for(const slots of [[last],[{...first,pick:'b'}],[{...first,locked:false}],
    [{...first,choices:[{...choice,title:'Swap'}]}]]){
    assert.equal((await put({...saved,slots})).status,409);
  }
  const moved=await (await put({...saved,slots:[last,first]})).json();
  assert.deepEqual(moved.slots,[last,first]);
  assert.equal((await put({...moved,slots:[{...first,locked:false,pick:'b'}]},'s1')).status,409);
  const free=await (await put({...moved,slots:[last,{...first,locked:false}]},'s1')).json();
  assert.equal(free.revision,3);
  const chosen=await (await put({...free,slots:[last,{...first,pick:'b'}]})).json();
  assert.equal(chosen.slots[1].pick,'b');
  const result=await (await call('/dj')).json();
  assert.deepEqual(result.mixes,[chosen]);
  assert.equal(fs.readFileSync(path.join(root,'library.json'),'utf8'),before);
  for(const c of [{url:'javascript:alert(1)'},{source:'dj'},{media:'../outside'},{energy:8}]){
    assert.equal((await put({...chosen,slots:[{...first,choices:[{...choice,...c}]}]})).status,400);
  }
  assert.equal((await put({...chosen,slots:[last,last]})).status,400);
});
test('DJ audio is private, hashed, deduplicated and seekable',async t=>{
  const {call}=await fixture(t);
  const upload=bytes=>{
    const body=new FormData();
    body.append('audio',new Blob([bytes]),'clip.wav');
    return call('/dj/media','POST',body);
  };
  assert.equal((await upload(Buffer.from('not audio'))).status,415);
  const wav=Buffer.alloc(44+16000);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);
  wav.writeUInt32LE(16000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
  wav.write('data',36);wav.writeUInt32LE(16000,40);
  const clip=await (await upload(wav)).json();
  assert.equal(clip.duration,1);
  assert.equal(clip.media,crypto.createHash('sha256').update(wav).digest('hex'));
  assert.deepEqual(await (await upload(wav)).json(),clip);
  assert.equal((await (await call('/dj')).json()).assets.length,1);
  const url='/dj/media/'+clip.media;
  assert.equal((await call(url,'GET',undefined,{cookie:''})).status,401);
  const partial=await call(url,'GET',undefined,{range:'bytes=0-3'});
  assert.equal(partial.status,206);
  assert.equal(await partial.text(),'RIFF');
});
test('Private library, notes export, byte ranges and Live snapshots require the site administrator',async t=>{
  const {call,media,project}=await fixture(t);
  for(const suffix of ['','/revision','/feedback','/media/'+media,'/sets/'+project]){
    const denied=await call(suffix,'GET',undefined,{cookie:''});
    assert.equal(denied.status,401);assert.match(denied.headers.get('cache-control'),/no-store/);
  }
  const file=await call('/media/'+media,'GET',undefined,{Range:'bytes=1-4'});
  assert.equal(file.status,206);assert.equal(await file.text(),'ende');
  assert.equal((await call('/media/'+project)).status,404);
  assert.equal((await call('/sets/'+media)).status,404);
  assert.equal(await (await call('/sets/'+project)).text(),'project');
  assert.equal((await call('/tracks/t1','PATCH',{revision:0,patch:{selected:true}},{'x-muvs-studio':''})).status,403);
});
test('Edits persist, prevent stale overwrites and keep note anchors with their version',async t=>{
  const {call,root}=await fixture(t);
  const patch={finalTitle:'Mix',workingTitle:'Loop',rating:5,bpm:132,selected:true,structure:'intro',status:'mix',priority:'high'};
  assert.equal((await call('/tracks/t1','PATCH',{revision:0,patch})).status,200);
  assert.equal((await call('/tracks/t1','PATCH',{revision:0,patch})).status,409);
  for(const bad of [{rating:9},{versions:[]},{preferred:'absent'},{bpm:99999}])
    assert.equal((await call('/tracks/t1','PATCH',{revision:1,patch:bad})).status,400);
  const add=async (time,version)=>{const fd=new FormData();fd.set('text','Fix swing');fd.set('version',version);fd.set('time',time);return call('/tracks/t1/notes','POST',fd);};
  assert.equal((await add(9,'one')).status,400);assert.equal((await add(0,'x')).status,400);
  const note=(await (await add(1.2,'one')).json()).track.notes[0];
  assert.equal(note.time,1.2);assert.equal(note.version,'one');
  assert.equal((await call('/tracks/t1/notes/'+note.id,'PATCH',{done:true})).status,200);
  const stored=JSON.parse(fs.readFileSync(path.join(root,'library.json'),'utf8')).tracks[0];
  assert.equal(stored.rating,5);assert.equal(stored.versions.length,1);assert.ok(stored.notes[0].done);
  assert.equal((await (await call('/feedback')).json()).tracks[0].notes[0].text,'Fix swing');
});
test('Reject non-MP3 music, invalid voice and invalid sets without leaving uploads',async t=>{
  const {call,root}=await fixture(t);
  for(const [field,data] of [['audio','RIFF0000WAVE'],['voice','not-a-voice'],['set','not-a-set']]){
    const form=new FormData();form.set(field,new Blob([data]),field);
    if(field==='set')form.set('audio',new Blob(['ID3placeholder']),'audio');
    assert.equal((await call('/tracks/t1/'+(field==='voice'?'notes':'versions'),'POST',form)).status,415);
  }
  await new Promise(r=>setTimeout(r,100));
  assert.deepEqual(fs.readdirSync(path.join(root,'incoming')),[]);
  assert.equal((await (await call()).json()).tracks[0].versions.length,1);
});
test('A snapshot can only be assigned to its own track and never replace an established pairing',async t=>{
  const {call,project}=await fixture(t);
  const route='/tracks/t1/versions/one/pair';
  assert.equal((await call(route,'POST',{setHash:'b'.repeat(64),revision:0})).status,404);
  const result=await (await call(route,'POST',{setHash:project,revision:0})).json();
  assert.equal(result.track.versions[0].setHash,project);
  assert.equal((await call(route,'POST',{setHash:project,revision:1})).status,409);
});

test('A request for three replacements persists through reload and reorder until cleared or confirmed',async t=>{
  const {call}=await fixture(t);
  const choice={id:'a',artist:'Guest',title:'Old',bpm:124,energy:2,seek:10,key:'8B',duration:180,note:''};
  const choices=['a','b','c'].map(id=>({...choice,id,title:'Track '+id}));
  const first={id:'first',pick:'b',choices,bars:64,tempo:125,locked:false,mood:'Warm up',note:'Cue',needsMore:true};
  const other={...first,id:'next',needsMore:false,locked:true};
  const start={id:'revisit',name:'Set',revision:0,bpm:140,target:60,slots:[first,other]};
  const put=mix=>call('/dj/revisit','PUT',{mix});
  for(const change of [{needsMore:'yes'},{needsMore:true,locked:true}]){
    assert.equal((await put({...start,slots:[{...first,...change}]})).status,400);
  }
  const saved=await (await put(start)).json();
  assert.equal(saved.slots[0].needsMore,true);
  assert.equal(saved.slots[0].choices.length,3);
  const moved=await (await put({...saved,slots:[...saved.slots].reverse()})).json();
  const reread=(await (await call('/dj')).json()).mixes[0];
  assert.equal(reread.slots[1].needsMore,true);
  assert.equal(reread.slots[1].pick,'b');
  assert.equal(reread.slots[0].locked,true);
  assert.deepEqual(reread,moved);
  const clear=await (await put({...moved,slots:[other,{...first,needsMore:false}]})).json();
  assert.ok(!clear.slots[1].needsMore);
  const accepted=await (await put({...clear,slots:[other,{...first,needsMore:false,pick:'c',locked:true}]})).json();
  assert.equal(accepted.slots[1].locked,true);
  assert.equal(accepted.slots[1].pick,'c');
  assert.ok(!accepted.slots[1].needsMore);
  assert.equal((await put(start)).status,409);
});
