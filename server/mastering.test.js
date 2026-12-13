const test=require('node:test');
const assert=require('node:assert/strict');
const {start,choose,outcome,blind}=require('./mastering');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');
const express=require('express');
const studio=require('./studio');

test('Each choice earns one point. Balanced schedules include all masters and keep all identities hidden',()=>{
  for(const count of [2,3,4,5,6,7,8,9,13,16,21,36,257]){
    const keys=Array.from({length:count},(_,i)=>'PRIVATE-'+i);
    for(const target of [1,2]){
      if(count>40&&target===2)continue;
      const g=start(keys,target,true),seen=new Set(),tickets=new Set(),total=g.total;
      const counts=Object.fromEntries(keys.map(k=>[k,0]));
      while(!g.champion){
        const view=blind(g);
        assert.equal(JSON.stringify(view).includes('PRIVATE'),false);
        assert.ok(!tickets.has(view.ticket));tickets.add(view.ticket);
        assert.equal(new Set(g.sides).size,2);
        if(!g.extra){
          const edge=g.sides.slice().sort().join('/');
          if(count>=7||count>2&&target===1)assert.ok(!seen.has(edge),'unexpected repeat');
          seen.add(edge);
          for(const key of g.sides)counts[key]++;
        }
        const seat=keys.indexOf(g.sides[0])<keys.indexOf(g.sides[1])?0:1;
        const winner=g.sides[seat],before=g.points[winner];
        choose(g,seat);assert.equal(g.points[winner],before+1);
        if(g.results.length===1)assert.ok(!g.champion);
        assert.ok(g.results.length<=total*3);
      }
      const h=outcome(g);
      assert.ok(Math.min(...Object.values(counts))>=2);
      assert.equal(new Set(Object.values(counts)).size,1);
      assert.equal(h.table.length,count);
      assert.equal(h.table[0].key,g.champion);
      assert.equal(h.table[1].rank,2);
      assert.equal(h.table.reduce((sum,row)=>sum+row.points,0),g.results.length);
      assert.equal(h.table.reduce((sum,row)=>sum+row.played,0),g.results.length*2);
    }
  }
});
test('Arc repairs also avoid repeating opponents when a reversal wraps around the first position',()=>{
  for(let n=7;n<=20;n++)for(let pass=0;pass<20;pass++){
    const g=start(Array.from({length:n},(_,i)=>String(i)),1,true);
    for(let i=0;i<2*n;i++)choose(g,i%2);
    assert.equal(new Set(g.results.map(r=>[r.winner,r.loser].sort().join('/'))).size,2*n);
  }
});
test('Circular preferences prompt a blind tie-break and a first defeat can still become first place',()=>{
  const g=start(['a','b','c'],1,true);
  const losesTo={a:'c',b:'a',c:'b'};
  const firstLoser=losesTo[g.sides[0]]===g.sides[1]?g.sides[0]:g.sides[1];
  for(let i=0;i<3;i++)choose(g,losesTo[g.sides[0]]===g.sides[1]?1:0);
  assert.equal(g.extra,1);assert.ok(!g.champion);
  while(!g.champion)choose(g,g.sides[1]===firstLoser?1:0);
  assert.equal(g.champion,firstLoser);
  assert.equal(outcome(g).table[0].points,3);
});

async function setup(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'muvs-masters-'));
  const app=express();app.use(express.json());
  const root=path.join(dir,'studio');
  fs.mkdirSync(path.join(root,'media'),{recursive:true});
  const tracks=['one','two'].map(id=>({id,versions:[],notes:[],night:{revision:9},revision:9}));
  const before=JSON.stringify({schema:1,tracks,collections:[],revision:13});
  fs.writeFileSync(path.join(root,'library.json'),before);
  const api=()=>studio({dataDir:dir,requireAdmin:(req,res,next)=>req.headers.cookie==='private=test'?next():res.sendStatus(401)});
  let controller=api();
  app.use('/api/studio',(req,res,next)=>controller(req,res,next));
  const server=app.listen(0,'127.0.0.1');await new Promise(ok=>server.once('listening',ok));
  const base='http://127.0.0.1:'+server.address().port+'/api/studio/mastering';
  const call=(url='',data,headers={})=>fetch(base+url,{method:data?'POST':'GET',
    headers:{cookie:'private=test','x-muvs-studio':'1','content-type':Buffer.isBuffer(data)?'application/octet-stream':'application/json',...headers},
    body:!data?undefined:Buffer.isBuffer(data)?data:JSON.stringify(data)});
  t.after(()=>{server.closeAllConnections();server.close();fs.rmSync(dir,{force:true,recursive:true});});
  return {call,before,root,restart:()=>{controller=api();}};
}
function sound(hz=500,format='mp3'){
  const a=spawnSync(require('ffmpeg-static'),['-v','error','-f','lavfi','-i','sine=frequency='+hz+':duration=3','-f',format,'pipe:1']);
  assert.equal(a.status,0);return a.stdout;
}
async function put(call,name,data,lossless=false){
  const {key}=await (await call('/one/upload',{name,size:data.length,lossless})).json();
  const url='/one/upload/'+key;
  assert.equal((await call('/two/upload/'+key+'/part?at=0',data)).status,409);
  assert.equal((await call(url+'/part?at=1',data)).status,409);
  assert.equal((await call(url+'/part?at=0',data.subarray(0,12))).status,200);
  assert.equal((await call(url+'/part?at=12',data.subarray(12))).status,200);
  return call(url+'/finish',{});
}
test('Master uploads, replay protection, reload, votes, download, cancel and history never change the Studio or active night job',async t=>{
  const {call,before,root,restart}=await setup(t);
  for(const url of ['','/one','/one/play/invalid/0','/one/audio/nope']){
    const r=await call(url,null,{cookie:''});assert.equal(r.status,401);assert.match(r.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await call('/one/start',{}, {'x-muvs-studio':''})).status,403);
  assert.equal((await call('/other')).status,404);
  assert.equal((await put(call,'x.wav',Buffer.from('not-an-audio-document'))).status,415);
  const data=sound();
  const first=await (await put(call,'Тест первый.mp3',data)).json();
  const dup=await (await put(call,'duplicate.mp3',data)).json();
  assert.equal(dup.added,first.added);assert.equal(dup.duplicate,true);
  assert.equal((await put(call,'Тест второй.wav',sound(600,'wav'))).status,201);
  assert.equal((await put(call,'Тест третий.flac',sound(777,'flac'),true)).status,201);
  const state=await (await call('/one')).json();
  const keys=state.choices.map(m=>m.key);
  assert.deepEqual(state.choices.map(m=>m.ext),['mp3','mp3','flac']);
  assert.equal((await call('/one/start',{keys:[keys[0],keys[0]],target:1,match:true})).status,400);
  assert.equal((await call('/two/start',{keys,target:1,match:true})).status,400);
  let g=await (await call('/one/start',{keys,target:1,match:true})).json();
  assert.equal((await call('/one/start',{keys,target:1,match:true})).status,409);
  assert.equal((await call('/one/audio/'+keys[0])).status,409);
  assert.ok(!JSON.stringify(g).includes('Тест')&&!g.choices);
  restart();
  assert.deepEqual(await (await call('/one')).json(),g);
  const ticket=g.active.ticket;
  const part=await call('/one/play/'+ticket+'/1',null,{range:'bytes=0-7'});
  assert.equal(part.status,206);assert.equal((await part.arrayBuffer()).byteLength,8);
  assert.equal(part.headers.get('content-disposition'),null);
  g=await (await call('/one/vote',{ticket,side:0})).json();
  assert.equal((await call('/one/play/'+ticket+'/0')).status,409);
  assert.equal((await call('/one/vote',{ticket,side:1})).status,409);
  assert.equal(g.active.total,3);assert.equal(g.active.played,1);
  while(g.active){
    const rec=JSON.parse(fs.readFileSync(path.join(root,'mastering','one.json'))).active;
    const side=Number(rec.sides[1]<rec.sides[0]);
    g=await (await call('/one/vote',{ticket:g.active.ticket,side})).json();
  }
  const winner=g.history[0].champion;
  assert.equal(g.active,null);assert.equal(g.history[0].table.length,3);
  const download=await call('/one/audio/'+winner+'?download=1');
  assert.equal(download.status,200);assert.match(download.headers.get('content-disposition'),/attachment/);
  const other=await (await call('/one/start',{keys,target:2,match:false})).json();
  assert.ok(!other.history&&!other.choices);
  const stopped=await (await call('/one/stop',{ticket:other.active.ticket})).json();
  assert.deepEqual(stopped.history,g.history);
  assert.equal(fs.readFileSync(path.join(root,'library.json'),'utf8'),before);
  assert.deepEqual(fs.readdirSync(path.join(root,'mastering','staging')),[]);
});
