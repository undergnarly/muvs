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
async function fixture(t,shiftVerifier){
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
  app.use('/api/studio',create({dataDir,nightOptions:{clock:()=>ms,verifier:hash(token),shiftVerifier},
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
test('One approved session can deliver privately before the normal window, retaining all other checks',async t=>{
  const proof=crypto.randomBytes(32).toString('hex');
  const {request,claim,jump,admin}=await fixture(t,hash(proof));
  const hdr={'X-Muvs-Shift':proof};
  const queue=async h=>await (await request('night/queue',undefined,h)).json();
  const begin=(headers=hdr,track=one,revision=0)=>request('night/tracks/'+track+'/claim',{notes:['a'],revision},headers);
  jump(892); // The previous day's exception is closed.
  assert.equal((await queue(hdr)).open,false);
  assert.equal((await begin()).status,423);
  jump(1603); // 15 December, 15:35 SGT. Yesterday's slot is closed too.
  assert.equal((await queue(hdr)).open,false);
  assert.equal((await begin()).status,423);
  jump(1314); // 16 December, 13:29 SGT
  assert.equal((await begin()).status,423);
  jump(1);
  assert.equal((await queue()).open,false);
  assert.equal((await claim(one,['a'])).status,423);
  assert.equal((await begin({...hdr,authorization:''})).status,401);
  assert.equal((await begin({'X-Muvs-Shift':'f'.repeat(64)})).status,423);
  assert.equal((await begin(hdr,'s')).status,404);
  assert.equal((await begin(hdr,two)).status,409);
  const q=await queue(hdr);
  assert.equal(q.open,true);
  assert.equal(q.stop,Date.parse('2026-12-16T14:00:00Z'));
  let job=(await (await begin()).json()).track.night.id;
  assert.equal((await begin()).status,409);
  const post=async headers=>{
    const mp3=spawnSync(require('ffmpeg-static'),['-loglevel','error','-f','lavfi','-i','sine=duration=10','-b:a','320k','-f','mp3','pipe:1']).stdout;
    const als=gzip('<Ableton Creator="Test"></Ableton>');
    const form=new FormData();
    form.set('audio',new Blob([mp3]),'check.mp3');form.set('set',new Blob([als]),'check.als');
    form.set('changes','test');form.set('mp3Hash',hash(mp3));form.set('alsHash',hash(als));
    return request('night/tracks/'+one+'/deliver',form,{'X-Muvs-Job':job,...headers});
  };
  assert.equal((await post({})).status,423);
  await admin('night-settings',{paused:true});
  assert.equal((await post(hdr)).status,423);
  await admin('night-settings',{paused:false});
  assert.equal((await post(hdr)).status,409);
  job=(await (await begin(hdr,one,2)).json()).track.night.id;
  const res=await post(hdr);
  assert.equal(res.status,200);
  const track=(await res.json()).track;
  assert.equal(track.notes.find(n=>n.id==='a').review,track.versions[0].id);
  assert.equal((await post(hdr)).status,409);
  jump(509); // 21:59 SGT
  assert.equal((await queue(hdr)).open,true);
  assert.equal((await begin()).status,423);
  jump(1); // 22:00 SGT
  assert.equal((await queue(hdr)).open,false);
  assert.equal((await begin()).status,423);
  assert.equal((await queue()).open,true);
  jump(15*60);
  assert.equal((await queue(hdr)).open,false);
  assert.equal((await queue()).open,false);
});
function comparison({length=28,at=0,short=false}={}){
  const low='sub bass lo body warm peak on sideMid sideTop'.split(' ');
  const keys=short?low:low.concat('upperMid presence top snap crest mono lowSM bar four spread'.split(' '));
  const bands=Object.fromEntries(keys.map(k=>[k,[0,1,2]]));
  return {at,length,bpm:136,radius:6,hz:75,spots:[[at,1,3]],values:Object.fromEntries(low.map(k=>[k,1])),
    cesco:{n:12,bands},dj:{n:30,bands}};
}
test('Reference comparisons are append-only and stay on the scored phrase and audio',async t=>{
  const {request,admin,audio,privateHash,claim,release}=await fixture(t);
  const send=(items,headers)=>request('night/analysis',{items},headers);
  const values=Object.fromEntries('low sub upper body top upperMid presence crest snap attack loFill loCrest sync repeat bar four spread mono lowSM'.split(' ').map(k=>[k,0]));
  const report={score:81,parts:[35,20,12,14],values,refs:values,curve:Array(29).fill(0),shortForm:false,length:28,at:0,bpm:136,radius:6,count:42,cesco:12};
  const row={track:one,media:audio,comparison:comparison()};
  assert.equal((await send([row],{authorization:''})).status,401);
  assert.equal((await (await send([row])).json()).added,0);
  assert.equal((await (await send([{track:one,media:audio,report}])).json()).added,1);
  const invalid=comparison();invalid.cesco.bands.on=[3,2,1];
  assert.equal((await send([{...row,comparison:invalid}])).status,400);
  assert.equal((await send([{...row,comparison:{...row.comparison,spots:[[29,1,2]]}}])).status,400);
  assert.equal((await (await send([{...row,comparison:comparison({at:3})}])).json()).added,0);
  assert.equal((await (await send([{...row,track:'s',media:privateHash}])).json()).added,0);
  const job=(await (await claim(one,['a'])).json()).track.night.id;
  assert.ok(job);
  assert.equal((await (await send([row])).json()).added,0);
  await release(one,job);
  const query=async()=>await (await request()).json();
  const before=await query();
  assert.equal((await (await send([{...row,comparison:{...row.comparison,ignore:'metadata'}}])).json()).added,1);
  assert.equal((await (await send([{...row,comparison:{...row.comparison,hz:40}}])).json()).added,0);
  const result=await query();
  const track=x=>x.tracks.find(t=>t.id===one);
  assert.deepEqual(track(result).versions[0].mixReport,{...report,comparison:row.comparison});
  assert.deepEqual(track(result).notes,track(before).notes);
  assert.equal(track(result).revision,track(before).revision);
  assert.deepEqual(result.comparisonStats,{tracks:2,rendered:2,versions:2,compared:1,previews:0,comparedPreviews:0});
  const short={short:true,comparison:comparison({length:7,short:true})};
  assert.equal((await (await send([{track:two,media:audio,report:short}])).json()).added,1);
  assert.deepEqual((await query()).tracks.find(t=>t.id===two).versions[0].mixReport,short);
  await admin('night-settings',{paused:true});
  assert.equal((await send([row])).status,423);
});
test('Bounded private analysis follows December bytes without touching the queue',async t=>{
  const {request,admin,audio,privateHash,jump}=await fixture(t);jump(-30);
  const send=(items,headers)=>request('night/analysis',{items},headers);
  const row={track:one,media:audio,report:{short:true}};
  assert.equal((await send([row],{authorization:''})).status,401);
  assert.equal((await send([{...row,report:{score:88}}])).status,400);
  const values=Object.fromEntries('low sub upper body top upperMid presence crest snap attack loFill loCrest sync repeat bar four spread mono lowSM'.split(' ').map(k=>[k,0]));
  const report={score:81,parts:[35,20,12,14],values,refs:values,curve:Array(29).fill(0),shortForm:false,length:28,at:0,bpm:136,radius:6,count:42,cesco:12};
  assert.deepEqual(await (await send([{...row,report},{...row,track:'s',media:privateHash}])).json(),{added:1,skipped:1});
  assert.deepEqual(await (await send([row])).json(),{added:0,skipped:1});
  const track=(await (await request()).json()).tracks.find(t=>t.id===one);
  assert.equal(track.revision,0);assert.equal(track.preferred,'old');
  assert.deepEqual(track.versions[0].mixReport,report);
  assert.equal((await admin('night-settings',{paused:true})).status,200);
  assert.equal((await send([row])).status,423);
});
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
test('No hourly ceiling, preserving order, exclusive sessions, expiry and stale snapshot checks',async t=>{
  const {request,claim,jump,release,admin}=await fixture(t);
  jump(-1);assert.equal((await claim(one,['a'])).status,423);jump(1);
  assert.equal((await claim(two,['c'])).status,409);
  assert.equal((await claim(one,['b'])).status,409);
  assert.equal((await claim(one,['a'],4)).status,409);
  const job=(await (await claim(one,['a','b'])).json()).track.night.id;
  assert.equal((await claim(two,['c'])).status,409);
  assert.equal((await release(one,'bad')).status,409);
  assert.equal((await release(one,job,'Check the source')).status,200);
  const queue=await (await request()).json();
  assert.equal(queue.hourlyLimit,null);
  assert.equal(queue.remaining,2);
  assert.equal((await claim(two,['c','c'])).status,409);
  assert.equal((await claim(two,['c','d'])).status,200);
  assert.equal((await claim(two,['c'],1)).status,409);
  jump(60);assert.equal((await claim(two,['c','d'],1)).status,200);
  assert.equal((await admin('tracks/d36/notes/a',{done:false})).status,200);
  assert.ok(!(await (await request()).json()).tracks.find(t=>t.id===one).notes.find(n=>n.id==='a').question);
  jump(595);assert.equal((await claim(one,['a'],3)).status,423);
  jump(5);assert.equal((await (await request()).json()).open,false);
  assert.equal((await claim(one,['a'],3)).status,423);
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
  const mp3=spawnSync(require('ffmpeg-static'),['-loglevel','error','-f','lavfi','-i','sine=duration=12','-b:a','320k','-f','mp3','pipe:1']).stdout;
  const values=Object.fromEntries('low sub upper body top upperMid presence crest snap attack loFill loCrest sync repeat bar four spread mono lowSM'.split(' ').map(k=>[k,0]));
  const report={score:81,parts:[35,20,12,14],values,refs:values,curve:Array(29).fill(0),shortForm:true,length:10,at:0,bpm:170,radius:6,count:42,cesco:12};
  const als=gzip('<Ableton Creator="Test"></Ableton>');
  const replies=[{id:'a',text:'First'},{id:'b',text:'Second'}];
  const send=(job,withSet=true,answers=replies)=>{
    const form=new FormData();form.set('audio',new Blob([mp3]),'check.mp3');
    if(withSet)form.set('set',new Blob([als]),'check.als');
    form.set('changes','test mix');form.set('mp3Hash',hash(mp3));form.set('alsHash',hash(als));
    form.set('mixReport',JSON.stringify(report));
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
  const preview=spawnSync(require('ffmpeg-static'),['-loglevel','error','-f','lavfi','-i','sine=frequency=280:duration=12','-b:a','320k','-f','mp3','pipe:1']).stdout;
  const sendPreview=(source,headers)=>{
    const form=new FormData();form.set('preview',new Blob([preview]),'preview.mp3');form.set('mp3Hash',hash(preview));
    return request('night/preview/d36/'+source,form,headers);
  };
  assert.equal((await sendPreview(hash(mp3),{authorization:''})).status,401);
  assert.equal((await sendPreview(hash('wrong'))).status,409);
  assert.equal((await sendPreview(hash(mp3))).status,200);
  assert.equal((await sendPreview(hash(mp3))).status,409);
  const linked=(await (await request()).json()).tracks.find(t=>t.id===one);
  assert.equal(linked.versions[0].masterPreview.media,hash(preview));
  assert.equal(linked.versions[0].media,hash(mp3));
  assert.deepEqual(linked.versions[0].mixReport,report);
  const compare=at=>request('night/analysis',{items:[{track:one,media:hash(preview),report:{...report,at},gainDb:-1.5}]});
  assert.equal((await (await compare(1)).json()).added,0);
  assert.equal((await (await compare(0)).json()).added,1);
  const annotated=(await (await request()).json()).tracks.find(t=>t.id===one);
  assert.equal(annotated.versions[0].masterPreview.mixReport.gainDb,-1.5);
  const c={...comparison({length:10}),bpm:report.bpm};
  const previewRow={track:one,media:hash(preview),comparison:c};
  assert.equal((await (await request('night/analysis',{items:[previewRow]})).json()).added,1);
  const updated=(await (await request()).json()).tracks.find(t=>t.id===one).versions[0];
  assert.deepEqual(updated.masterPreview.mixReport,{...report,gainDb:-1.5,comparison:c});
  assert.deepEqual(updated.mixReport,report);
  assert.equal(annotated.revision,linked.revision);
  assert.deepEqual(linked.notes,payload.track.notes);
  assert.equal(linked.revision,payload.track.revision);
  assert.equal((await request('media/'+hash(preview))).status,401);
  assert.equal((await request('media/'+hash(preview),undefined,{Cookie:'admin=yes'})).status,200);
  const unread={items:[{track:one,version:payload.track.preferred}]};
  assert.equal((await request('notifications',unread,{},'PATCH')).status,401);
  assert.equal((await admin('notifications',{items:[...unread.items,{track:one,version:'old'}]})).status,409);
  const before=await (await request('',undefined,{Cookie:'admin=yes'})).json();
  assert.ok(!before.tracks.find(t=>t.id===one).versions[0].seenAt);
  const received=await (await admin('notifications',unread)).json();
  const seen=received.tracks.find(t=>t.id===one);
  assert.ok(seen.versions[0].seenAt);
  assert.equal(seen.revision,payload.track.revision);
  assert.deepEqual(seen.notes,payload.track.notes);
  assert.equal((await (await admin('notifications',unread)).json()).revision,received.revision);
  assert.equal((await admin('tracks/d36/notes/a',{done:false})).status,200);
  const row=(await (await request()).json()).tracks.find(t=>t.id===one);
  assert.ok(!row.notes.find(n=>n.id==='a').review);
  assert.deepEqual(row.versions[0].nightNotes,['a','b']);
  assert.deepEqual(row.versions[0].replies,replies);
  assert.equal(row.versions[0].basedOn,'old');
  assert.equal(row.versions[0].finishedAt,'2026-12-13T13:00:00.000Z');
  assert.equal(row.versions[0].uploadedAt,payload.track.versions[0].date);
  assert.ok(!row.versions[0].seenAt);
});
