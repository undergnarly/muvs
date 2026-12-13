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
