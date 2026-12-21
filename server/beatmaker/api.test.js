const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {preview}=require('./audio');

test('private sample bank, upload and edit roundtrip protect original audio and stale takes',async t=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'beatmaker-'));
  const root=path.join(dataDir,'studio','beatmaker','data','bank');
  fs.mkdirSync(root,{recursive:true});
  const bank=['kick','hat','snare','open'].map(lane=>({lane,id:lane+'-01',tone:[1,0,0,0],name:lane}));
  fs.writeFileSync(path.join(root,'bank.json'),JSON.stringify(bank));
  const pcm=new Float32Array(32000);
  for(let i=0;i<1800;i++)for(let j=0;j<8;j++)pcm[i+j*4000]=Math.sin(i/22)*Math.exp(-i/350);
  const wav=preview(pcm);
  fs.writeFileSync(path.join(root,'kick-01.wav'),wav);
  const app=express();
  app.use(express.json());
  app.use('/studio',require('../studio')({dataDir,requireAdmin:(req,res,next)=>
    req.headers.cookie==='owner=test'?next():res.sendStatus(401)}));
  const server=app.listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dataDir,{recursive:true,force:true});});
  const url='http://127.0.0.1:'+server.address().port+'/studio/beatmaker';
  const api=(route,opts={})=>fetch(url+route,{...opts,headers:{cookie:'owner=test','X-Muvs-Studio':'1',...opts.headers}});
  const record=audio=>{
    const body=new FormData();
    body.append('name',' Первый дубль ');
    body.append('bpm','120');
    body.append('click','1');
    body.append('audio',new Blob([audio]),'clip.wav');
    return api('/takes',{method:'POST',body});
  };
  const put=(id,payload)=>api('/takes/'+id,{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  assert.equal((await fetch(url)).status,401);
  assert.equal((await api('/takes',{method:'POST',headers:{'X-Muvs-Studio':''}})).status,403);
  assert.equal((await api('/samples/kick-01',{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403);
  assert.equal((await api('/samples/kick-01',{headers:{Range:'bytes=0-10'}})).status,206);
  assert.equal((await api('/samples/fake')).status,404);
  assert.equal((await record('not audio')).status,415);
  assert.equal((await record(preview(new Float32Array(8000)))).status,422);
  assert.equal((await record(preview(new Float32Array(61*16000)))).status,413);
  assert.equal((await api('').then(r=>r.json())).projects.length,0);
  const response=await record(wav);
  assert.equal(response.status,201);
  const take=await response.json();
  const {id,pattern}=take;
  assert.equal(take.name,'Первый дубль');
  assert.equal(take.pattern.notes.length,8);
  assert.equal(pattern.bars,1);
  for(const route of ['/takes/'+id,'/takes/'+id+'/audio','/takes/'+id+'/original','/samples/kick-01']){
    assert.equal((await fetch(url+route)).status,401);
  }
  const audio=await api('/takes/'+id+'/original');
  assert.match(audio.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await audio.arrayBuffer()),wav);
  assert.equal((await put(id,{...take,pattern:{...pattern,samples:{}}})).status,400);
  assert.equal((await put(id,{...take,pattern:{...pattern,bpm:-1}})).status,400);
  const changed={...take,pattern:{...pattern,mute:['hat'],notes:[]}};
  assert.equal((await put(id,changed)).status,200);
  assert.equal((await put(id,take)).status,409);
  assert.deepEqual((await api('/takes/'+id).then(r=>r.json())).pattern.mute,['hat']);
  assert.equal((await api('/takes/'+id+'/grid?bpm=120').then(r=>r.json())).notes.length,8);
  assert.equal((await api('').then(r=>r.json())).projects[0].revision,2);
  assert.equal(fs.readdirSync(path.join(dataDir,'studio','beatmaker','incoming')).length,0);
});
