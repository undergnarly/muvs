const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {randomUUID,createHash}=require('node:crypto');
const create=require('./studio');
const digest=b=>createHash('sha256').update(b).digest('hex');
async function zip(fields={}) {
  const {ZipArchive}=await import('archiver');
  const z=new ZipArchive(),chunks=[];
  z.on('data',b=>chunks.push(b));
  z.append(JSON.stringify({format:'padtake.project',version:1,name:'Демо',bpm:135,...fields}),{name:'project.json'});
  await z.finalize();
  return Buffer.concat(chunks);
}
async function fixture(t) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'padtake-'));
  const root=path.join(dir,'studio');
  fs.mkdirSync(root);
  const library=JSON.stringify({schema:1,collections:[{id:'c',name:'EP'}],tracks:[
    {id:'track1',name:'Трек',collection:'c',notes:[{text:'private'}],versions:[{id:'v1',media:'hidden'}]}]});
  const file=path.join(root,'library.json');
  fs.writeFileSync(file,library);
  const app=express();
  app.use(express.json());
  app.use('/api/studio',create({dataDir:dir,requireAdmin:(rq,rs,next)=>rq.get('cookie')==='owner=1'?next():rs.sendStatus(401)}));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>{server.close();server.closeAllConnections();assert.equal(fs.readFileSync(file,'utf8'),library);fs.rmSync(dir,{recursive:true,force:true});});
  const url='http://127.0.0.1:'+server.address().port+'/api/studio/padtake';
  function call(token,route,method='GET',data,extra={}) {
    const bytes=Buffer.isBuffer(data);
    return fetch(url+route,{method,headers:{...(token==='owner'?{cookie:'owner=1'}:{authorization:'Bearer '+token}),
      'X-Muvs-Studio':'1','content-type':bytes?'application/octet-stream':'application/json',...extra},body:bytes?data:JSON.stringify(data)});
  }
  async function key(role) {
    const response=await call('owner','/keys/'+role,'POST');
    assert.equal(response.status,200);
    return (await response.json()).token;
  }
  const phone=await key('phone'), agent=await key('agent');
  async function publish(bytes=undefined) {
    bytes??=await zip();
    const id=randomUUID(),route='/uploads/'+id;
    const meta={track:'track1',version:'v1',files:{archive:bytes.length}};
    assert.equal((await call(agent,route,'POST',meta)).status,200);
    assert.equal((await call(agent,route+'/archive/0','PUT',bytes)).status,200);
    return {id,response:await call(agent,route+'/finish','POST')};
  }
  return {call,phone,agent,publish,key};
}
test('Scoped keys, admin-only pairing, private catalog and revocation',async t=>{
  const {call,phone,agent,key}=await fixture(t);
  for(const route of ['/projects','/keys','/takes','/tracks']) {
    const r=await call('bad',route);
    assert.equal(r.status,401);assert.match(r.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await call(phone,'/../feedback')).status,401);
  assert.equal((await call(phone,'/keys/agent','POST')).status,403);
  assert.equal((await call('owner','/keys/phone','POST',{}, {'X-Muvs-Studio':''})).status,403);
  assert.equal((await call('owner','/keys','GET',undefined,{'Sec-Fetch-Site':'cross-site'})).status,403);
  assert.equal((await call(phone,'/tracks')).status,403);
  const tracks=await call(agent,'/tracks');assert.equal(tracks.status,200);
  assert.doesNotMatch(await tracks.text(),/hidden|private/);
  assert.equal((await call(agent,'/takes')).status,403);
  await key('phone');
  assert.equal((await call(phone,'/projects')).status,401);
  assert.equal((await call('owner','/keys/agent','DELETE')).status,200);
  assert.equal((await call(agent,'/tracks')).status,401);
});
test('Private immutable archive, valid track/version, bad project rejection and ranges',async t=>{
  const {call,phone,agent,publish}=await fixture(t);
  const bytes=await zip(), {id,response}=await publish(bytes);
  assert.equal(response.status,200);
  const {projects}=await (await call(phone,'/projects')).json();
  assert.equal(projects[0].id,id);assert.equal(projects[0].sha256,digest(bytes));assert.equal(projects[0].name,'Демо');
  const route='/projects/'+id+'/archive';
  assert.equal((await call('',route)).status,401);
  const part=await call(phone,route,'GET',undefined,{range:'bytes=10-'});
  assert.equal(part.status,206);assert.deepEqual(Buffer.from(await part.arrayBuffer()),bytes.subarray(10));
  for(const bad of [Buffer.from('junk'),await zip({pads:[{slot:1,sample:'missing.wav'}]}),await zip({version:99})])
    assert.equal((await publish(bad)).response.status,415);
  const m={track:'track1',version:'wrong',files:{archive:23}};
  assert.equal((await call(agent,'/uploads/'+randomUUID(),'POST',m)).status,400);
  assert.equal((await call(phone,'/uploads/'+randomUUID(),'POST',{...m,version:''})).status,403);
  assert.equal((await (await call(phone,'/projects')).json()).projects.length,1);
});
test('Phone resumes from server offset and commits the pair once, with timing, title and source',async t=>{
  const {call,phone,agent,publish}=await fixture(t);
  const {id}=await publish();
  const wav=Buffer.from('524946462800000057415645666d7420100000000100020080bb000000ee020004001000646174610400000000000000','hex');
  const midi=Buffer.from('4d546864000000060000000103c04d54726b0000000400ff2f00','hex');
  const route='/uploads/'+randomUUID();
  const meta={project:id,name:'Поле',date:Date.now(),bpm:135,timing:{total:10,score:90,early:1},files:{wav:wav.length,midi:midi.length},hashes:{wav:digest(wav),midi:digest(midi)}};
  assert.equal((await call(agent,route,'POST',meta)).status,403);
  assert.equal((await call(phone,route,'POST',meta)).status,200);
  assert.equal((await call(phone,route+'/wav/0','PUT',wav.subarray(0,25))).status,200);
  assert.equal((await call(phone,route+'/wav/0','PUT',wav)).status,409);
  assert.equal((await call(phone,route+'/finish','POST')).status,409);
  assert.equal((await (await call(phone,route,'POST',meta)).json()).offsets.wav,25);
  assert.equal((await call(phone,route+'/wav/25','PUT',wav.subarray(25))).status,200);
  assert.equal((await call(phone,route+'/midi/0','PUT',midi)).status,200);
  assert.equal((await call(phone,route+'/finish','POST')).status,200);
  assert.equal((await (await call(phone,route,'POST',meta)).json()).done,true);
  assert.equal((await call(phone,route,'POST',{...meta,files:{...meta.files,wav:77}})).status,409);
  const {takes}=await (await call('owner','/takes')).json();
  assert.equal(takes.length,1);assert.equal(takes[0].timing.score,90);assert.equal(takes[0].project,id);
  const take='/takes/'+takes[0].id;
  assert.equal((await call(phone,take,'PATCH',{name:'Финал'})).status,200);
  assert.equal((await (await call('owner','/takes')).json()).takes[0].name,'Финал');
  assert.equal((await call(agent,take+'/midi')).status,403);
  assert.deepEqual(Buffer.from(await (await call('owner',take+'/wav')).arrayBuffer()),wav);
  assert.deepEqual(Buffer.from(await (await call('owner',take+'/midi')).arrayBuffer()),midi);
});
test('A corrupt chunk is reset, revocation blocks continuation and long filenames keep the archive extension',async t=>{
  const {call,agent,phone,key}=await fixture(t);
  const bytes=await zip({name:'Long name '.repeat(11)});
  const id=randomUUID(),route='/uploads/'+id;
  const meta={track:'track1',files:{archive:bytes.length},hashes:{archive:digest(bytes)}};
  assert.equal((await call(agent,route,'POST',meta)).status,200);
  assert.equal((await call(phone,route+'/archive/0','PUT',bytes)).status,403);
  assert.equal((await call(agent,route+'/archive/0','PUT',Buffer.alloc(bytes.length))).status,200);
  assert.equal((await call(agent,route+'/finish','POST')).status,409);
  assert.equal((await (await call(agent,route,'POST',meta)).json()).offsets.archive,0);
  const newKey=await key('agent');
  assert.equal((await call(agent,route+'/archive/0','PUT',bytes)).status,401);
  assert.equal((await call(newKey,route+'/archive/0','PUT',bytes)).status,200);
  assert.equal((await call(newKey,route+'/finish','POST')).status,200);
  const file=await call(phone,'/projects/'+id+'/archive');
  assert.match(file.headers.get('content-disposition'),/\.padtake/);
  assert.equal(digest(Buffer.from(await file.arrayBuffer())),digest(bytes));
});
