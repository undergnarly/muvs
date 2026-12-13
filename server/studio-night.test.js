const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const crypto=require('node:crypto');
const gzip=require('node:zlib').gzipSync;
const create=require('./studio');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const dec='dec-26';
const one='d36',two='d37';
const note=(id,index)=>({id,text:'Music',date:new Date(1e12+index).toISOString(),done:false,version:'old'});
async function fixture(t,approved=[]){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'night-test-'));
  const root=path.join(dataDir,'studio');
  const audio=hash('abc'),privateHash=hash('vault');
  for(const k of ['media','sets'])fs.mkdirSync(path.join(root,k),{recursive:true});
  fs.writeFileSync(path.join(root,'media',audio),'abc');
  fs.writeFileSync(path.join(root,'media',privateHash),'vault');
  function track(id,notes,collection=dec){
    return {collection,id,notes,preferred:'old',versions:[{id:'old',media:collection===dec?audio:privateHash}]};
  }
  fs.writeFileSync(path.join(root,'library.json'),JSON.stringify({schema:1,revision:1,collections:[],tracks:[
    track(two,[note('d',4),note('c',3)]),track(one,[note('b',2),note('a',1)]),
    track('s',[note('secret',0)],'vault')]}));
  const token=crypto.randomBytes(48).toString('base64');
  let ms=Date.parse('2026-12-13T14:00:00Z');
  const app=express();app.set('trust proxy','loopback');app.use(express.json());
  app.use('/api/studio',create({dataDir,nightOptions:{clock:()=>ms,verifier:hash(token),approved},
    requireAdmin:(req,res,next)=>req.get('Cookie')==='admin=yes'?next():res.sendStatus(401)}));
  const srv=app.listen(0,'127.0.0.1');
  await new Promise(ok=>srv.once('listening',ok));
  const request=(route='night/queue',body,headers={},method)=>fetch('http://127.0.0.1:'+srv.address().port+'/api/studio/'+route,{
    method:method||(body?'POST':'GET'),headers:{authorization:'Bearer '+token,'x-forwarded-proto':'https',
    ...(body&&!(body instanceof FormData)?{'content-type':'application/json'}:{}),...headers},
    body:body instanceof FormData?body:JSON.stringify(body)});
  const admin=(route,body)=>request(route,body,{Cookie:'admin=yes','X-Muvs-Studio':'1'},'PATCH');
  const claim=(id,notes,revision=0)=>request('night/tracks/'+id+'/claim',{notes,revision});
  const release=(id,job,question)=>request('night/tracks/'+id+'/release',{job,question});
  const jump=min=>ms+=min*60000;
  t.after(()=>{srv.close();srv.closeAllConnections();fs.rmSync(dataDir,{recursive:true,force:true});});
  return {audio,privateHash,request,admin,jump,claim,release};
}
test('Worker has a separate TLS credential scoped to December tasks, with administrator revocation',async t=>{
  const {audio,privateHash,request,claim,admin}=await fixture(t);
  for (const headers of [{authorization:''},{'x-forwarded-proto':'http'},{authorization:'Bearer '+ 'z'.repeat(64)}])
    assert.equal((await request('night/queue',undefined,headers)).status,401);
  for(const path of ['','feedback','sets/'+audio,'media/'+audio])assert.equal((await request(path)).status,401);
  assert.equal((await request('night-settings',{paused:true},{},'PATCH')).status,401);
  assert.equal((await request('night/media/'+audio)).status,200);
  assert.equal((await request('night/media/'+privateHash)).status,404);
  assert.equal((await claim('s',['secret'])).status,404);
  assert.deepEqual((await (await request()).json()).tracks.map(t=>t.id),[two,one]);
  assert.equal((await claim(one,['a'])).status,200);
  assert.equal((await admin('night-settings',{paused:true})).status,200);
  assert.equal((await request()).status,423);
  assert.equal((await admin('night-settings',{paused:false})).status,200);
  assert.ok(!(await (await request()).json()).tracks.some(t=>t.night));
});
test('Day planning preserves source notes and prevents a deferred item from taking the next slot',async t=>{
  const {request,admin,claim,jump}=await fixture(t);
  jump(-1);
  const item={track:one,id:'a',brief:'Artist will do it',deferred:true};
  const plan=(revision,i)=>request('night/plan',{revision,items:[i]});
  assert.equal((await plan(1,{...item,track:'s',id:'secret'})).status,404);
  assert.equal((await plan(1,item)).status,200);
  assert.equal((await plan(2,item)).status,409);
  assert.equal((await claim(one,['b'],1)).status,423);
  jump(1);
  assert.equal((await claim(one,['a'],1)).status,409);
  assert.equal((await claim(one,['b'],1)).status,200);
  const note=(await (await admin('tracks/d36/notes/a',{done:false})).json()).track.notes.find(n=>n.id==='a');
  assert.equal(note.text,'Music');assert.ok(!note.deferred&&!note.done);
});
test('FIFO, no overlaps, stale snapshots, expiry and rolling three edits per hour',async t=>{
  const {request,claim,jump,release,admin}=await fixture(t);
  jump(-1);assert.equal((await claim(one,['a'])).status,423);jump(1);
  assert.equal((await claim(two,['c'])).status,409);
  assert.equal((await claim(one,['b'])).status,409);
  assert.equal((await claim(one,['a'],4)).status,409);
  const job=(await (await claim(one,['a','b'])).json()).track.night.id;
  assert.equal((await claim(two,['c'])).status,409);
  assert.equal((await release(one,'bad')).status,409);
  assert.equal((await release(one,job,'Check the source')).status,200);
  assert.equal((await claim(two,['c','d'])).status,409);
  assert.equal((await claim(two,['c'])).status,200);
  assert.equal((await (await request()).json()).remaining,0);
  jump(60);assert.equal((await claim(two,['c','d'],1)).status,200);
  assert.equal((await admin('tracks/d36/notes/a',{done:false})).status,200);
  assert.ok(!(await (await request()).json()).tracks.find(t=>t.id===one).notes.find(n=>n.id==='a').question);
  jump(595);assert.equal((await claim(one,['a'],3)).status,423);
  jump(5);assert.equal((await (await request()).json()).open,false);
  assert.equal((await claim(one,['a'],3)).status,423);
});
test('An approved complete transfer is bound to both hashes, the source, answers and a hard deadline',async t=>{
  const mp3=spawnSync(require('ffmpeg-static'),['-loglevel','error','-f','lavfi','-i','sine=duration=6','-b:a','320k','-f','mp3','pipe:1']).stdout;
  const als=gzip('<Ableton Creator="Test"></Ableton>');
  const replies=JSON.stringify([{id:'a',text:'Проверка'}]),finishedAt='2026-12-13T13:00:00.000+08:00';
  const proof=hash(JSON.stringify([one,0,'old',null,hash('abc'),'V1','check.als','test',hash(als),hash(mp3),replies,finishedAt]));
  const {request,jump,admin,claim}=await fixture(t,[proof]);
  function send(changes='test',job=proof) {
    const form=new FormData();
    for (const [key,value] of Object.entries({name:'V1',changes,mp3Hash:hash(mp3),alsHash:hash(als),replies,finishedAt,setName:'check.als'}))form.set(key,value);
    form.set('audio',new Blob([mp3]),'check.mp3');
    form.set('set',new Blob([als]),'check.als');
    return request('night/prechecked/'+one,form,{'X-Muvs-Job':job});
  }
  assert.equal((await send()).status,423);
  jump(-50);
  assert.equal((await claim(one,['a'])).status,423);
  assert.equal((await send('test','other')).status,423);
  assert.equal((await send('other')).status,409);
  assert.equal((await admin('night-settings',{paused:true})).status,200);
  assert.equal((await send()).status,423);
  assert.equal((await admin('night-settings',{paused:false})).status,200);
  const res=await send(),data=await res.json();
  assert.equal(res.status,200,JSON.stringify(data.error));
  assert.equal(data.track.versions[0].replies[0].text,'Проверка');
  assert.equal(data.track.versions[0].basedOn,'old');
  assert.ok(data.track.notes.find(n=>n.id==='a').review);
  assert.ok(!data.track.notes.find(n=>n.id==='b').review);
  assert.equal((await send()).status,409);
});
test('Higher ratings take precedence over older notes on other tracks',async t=>{
  const {admin,claim}=await fixture(t);
  assert.equal((await admin('tracks/d37',{revision:0,patch:{rating:5}})).status,200);
  assert.equal((await claim(one,['a'])).status,409);
  assert.equal((await claim(two,['d'],1)).status,409);
  assert.equal((await claim(two,['c','d'],1)).status,200);
});
test('Only a fresh pair can move notes into review, and returning one keeps its submission history',async t=>{
  const {request,claim,admin,release}=await fixture(t);
  const mp3=spawnSync(require('ffmpeg-static'),['-loglevel','error','-f','lavfi','-i','sine=duration=6','-b:a','320k','-f','mp3','pipe:1']).stdout;
  const als=gzip('<Ableton Creator="Test"></Ableton>');
  const replies=[{id:'a',text:'First'},{id:'b',text:'Second'}];
  const send=(job,withSet=true,answers=replies)=>{
    const form=new FormData();form.set('audio',new Blob([mp3]),'check.mp3');
    if(withSet)form.set('set',new Blob([als]),'check.als');
    form.set('changes','test mix');form.set('mp3Hash',hash(mp3));form.set('alsHash',hash(als));
    form.set('replies',JSON.stringify(answers));form.set('finishedAt','2026-12-13T13:00:00Z');
    return request('night/tracks/d36/deliver',form,{'X-Muvs-Job':job});
  };
  const first=(await (await claim(one,['a'])).json()).track.night.id;
  assert.equal((await send(first,false)).status,400);
  assert.equal((await admin('tracks/d36',{revision:1,patch:{rating:5}})).status,200);
  assert.equal((await send(first)).status,409);
  assert.equal((await release(one,first)).status,200);
  const id=(await (await claim(one,['a','b'],3)).json()).track.night.id;
  assert.equal((await send(id,true,[replies[0]])).status,409);
  assert.equal((await send(id,true,[replies[0],replies[0]])).status,400);
  const response=await send(id),payload=await response.json();
  assert.equal(response.status,200,JSON.stringify(payload.error));
  assert.equal((await send(id)).status,409);
  assert.ok(payload.track.notes.every(n=>!n.done&&n.review===payload.track.versions[0].id));
  assert.equal(payload.track.versions[0].setHash,hash(als));
  assert.equal((await admin('tracks/d36/notes/a',{done:false})).status,200);
  const row=(await (await request()).json()).tracks.find(t=>t.id===one);
  assert.ok(!row.notes.find(n=>n.id==='a').review);
  assert.deepEqual(row.versions[0].nightNotes,['a','b']);
  assert.deepEqual(row.versions[0].replies,replies);
  assert.equal(row.versions[0].basedOn,'old');
  assert.equal(row.versions[0].finishedAt,'2026-12-13T13:00:00.000Z');
  assert.ok(payload.track.versions[0].uploadedAt);
});
