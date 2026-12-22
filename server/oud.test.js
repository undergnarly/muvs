const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const yauzl = require('yauzl');
const oud = require('./oud');

async function setup(t) {
    const {encounter,beat}=await import('../src/components/river/rhythm.js');
    const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),'oud-'));
    let time=100000;
    const app=express();
    const release={slug:'veiled',title:'Veiled',tracks:['Shanti Koto','Veiled','Oud 2810','Javanese Dub']
        .map((title,i)=>({title,audioFile:'/uploads/audio/'+i+'.mp3'}))};
    const reset=()=>oud({dataDir,now:()=>time,getPublicData:()=>({releases:[release]})});
    let handler=reset();
    app.use('/api/oud',(req,res,next)=>handler(req,res,next));
    const server=app.listen(0,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));
    t.after(async()=>{
        await new Promise(resolve=>server.close(resolve));
        await fs.rm(dataDir,{recursive:true,force:true});
    });
    async function request(route='',cookie='',body) {
        return fetch('http://127.0.0.1:'+server.address().port+'/api/oud'+route,{
            method:body?'POST':'GET', headers:{cookie,'Content-Type':'application/json'},
            body:body?JSON.stringify(body):undefined,
        });
    }
    const start=async()=>{
        const res=await request('/start','',{});
        assert.equal(res.status,200);
        const header=res.headers.get('set-cookie');
        assert.match(header,/HttpOnly/);
        return header.split(';')[0];
    };
    function taps(n) {
        const game=encounter(0);
        while(game.next && game.hits<n) {
            const note=game.next;
            const at=note.tick*beat;
            while(game.now<at-.1)game.advance(game.now+.1);
            assert.ok(game.strike(at,note.side));
        }
        return game.best;
    }
    return {release,dataDir,start,request,taps,pass:()=>{time+=180000;},restart:()=>{handler=reset();}};
}

test('Oud stores the longest verified streak per device, returns five leaders and a private rank after restart', async t=>{
    const {start,request,taps,pass,restart}=await setup(t);
    const users=await Promise.all(Array.from({length:5},start));
    pass();
    const submit=(i,beats,name)=>request('/best',users[i],{taps:taps(beats),name});
    const out=await Promise.all([submit(0,8,'Ронин'),submit(1,10,'Ронин'),
        submit(2,3,'Nami'),submit(3,4,'Lili'),submit(4,8,'')]);
    assert.ok(out.every(r=>r.status===200));
    assert.equal((await (await submit(0,2,'Ронин')).json()).me.best,8);
    restart();
    const result=await (await request('',users[2])).json();
    assert.deepEqual(result.top.map(row=>row.best),[10,8,8,4,3]);
    assert.deepEqual(result.top.map(row=>row.rank),[1,2,2,4,5]);
    assert.deepEqual(result.me,{name:'Nami',rank:5,best:3});
    assert.deepEqual(Object.keys(result.top[0]).sort(),['best','name','rank']);
    assert.equal((await (await request('')).json()).me,null);
    const own=await (await request('/start',users[0],{})).json();
    assert.deepEqual(own.me,{name:'Ронин',rank:2,best:8});
});

test('Oud rejects invented totals, invalid names, skipped beats, impossible timing and incorrect sides',async t=>{
    const {start,request,taps,pass}=await setup(t);
    const key=await start();
    const send=body=>request('/best',key,body);
    assert.equal((await request('/best','',{name:'A',taps:taps(3)})).status,403);
    assert.equal((await send({name:'A',taps:taps(8)})).status,400);
    pass();
    const wrong=taps(3);wrong[1][1]*=-1;
    for(const body of [{name:'A',best:135},{name:'<b>',taps:taps(1)},
        {name:'A',taps:wrong},{name:'A',taps:[taps(3)[0],taps(3)[2]]},
        {name:'A',taps:[[99,1]]},{name:'A',taps:[]},{name:'A',taps:Array(160).fill([10,1])}])
        assert.equal((await send(body)).status,400);
    const entire=taps(500);
    assert.ok(entire.length>300);
    assert.equal((await send({name:'A',taps:entire})).status,200);
    assert.equal((await (await request('',key)).json()).me.best,entire.length);
    const gap=entire.slice();
    gap.splice(120,1);
    assert.equal((await send({name:'A',taps:gap})).status,400);
    const old=Array.from({length:40},(_,i)=>[(68+i*2)*60/140,entire[i][1]]);
    assert.equal((await send({name:'A',taps:old})).status,400);
    assert.equal((await send({name:'A',taps:entire,start:{hits:0,from:300}})).status,400);
});

test('one name before the first note and independent standings across all four tracks',async t=>{
    const {start,request,taps,pass,restart}=await setup(t);
    const {performanceFor}=await import('../src/components/river/cadence.js');
    const key=await start(),other=await start();
    const boards=async cookie=>(await request('/boards',cookie)).json();
    const {race}=await import('../src/components/river/distance.js');
    const row=(kind,n)=>{
        if(kind==='grove'){
            const {first,period}=performanceFor(kind);
            return {kind,taps:Array.from({length:n},(_,i)=>first+i*period)};
        }
        const g=race(kind);
        for(let t=0;t<g.first+n+.1;t+=.05)g.advance(t);
        assert.equal(g.score,n);
        return {kind,inputs:g.record()};
    };
    assert.equal((await request('/name',key,{name:'Лотос'})).status,200);
    assert.equal((await boards(key)).name,'Лотос');
    assert.equal((await boards(other)).name,'');
    assert.deepEqual((await boards(key)).boards.koto.top,[]);
    assert.equal((await request('/best',key,row('koto',8))).status,400);
    pass();
    for(const entry of [row('koto',8),row('dub',6),row('grove',4),{kind:'duel',taps:taps(5)}])
        assert.equal((await request('/best',key,entry)).status,200);
    assert.equal((await request('/best',other,row('koto',11))).status,200);
    assert.equal((await request('/best',other,{kind:'dub',score:200})).status,400);
    assert.equal((await request('/best',other,{kind:'dub',inputs:'////'})).status,400);
    assert.equal((await request('/best',key,{kind:'__proto__',taps:[1]})).status,400);
    assert.equal((await request('/name',key,{name:'Парус'})).status,200);
    restart();
    const result=await boards(key);
    assert.equal(result.boards.koto.me.rank,2);
    for(const [k,n] of Object.entries({koto:8,dub:6,grove:4,duel:5})){
        assert.equal(result.boards[k].me.best,n);
        assert.equal(result.boards[k].me.name,'Парус');
    }
    assert.equal((await boards(other)).boards.dub.me,null);
    assert.equal((await (await request('',key)).json()).me.best,5);
});

test('pre-distance rows retain stroke history and Veiled checks the change of tempo',async t=>{
    const {dataDir,start,request,pass,restart}=await setup(t);
    const {race}=await import('../src/components/river/distance.js');
    const {beat}=await import('../src/components/river/rhythm.js');
    const key=await start();
    const file=path.join(dataDir,'oud-scores.json');
    await request('/name',key,{name:'Lotus'});
    const rows=JSON.parse(await fs.readFile(file,'utf8'));
    rows[0].scores={koto:78,dub:63,grove:2};
    await fs.writeFile(file,JSON.stringify(rows));
    restart();
    const before=await (await request('/start',key,{kind:'koto'})).json();
    assert.equal(before.name,'Lotus');
    assert.equal(before.me,null);
    pass();
    const game=race('koto');
    for(let t=0;t<game.first+6.2;t+=.1)game.advance(t);
    const result=await request('/best',key,{kind:'koto',inputs:game.record()});
    assert.equal((await result.json()).me.best,6);
    const submit=ticks=>request('/best',key,{kind:'grove',taps:ticks.map(tick=>tick*beat)});
    assert.equal((await submit([8,16,24,32,36])).status,400);
    assert.equal((await submit([40,48,56,64,72])).status,400);
    assert.equal((await submit([40,48,56,64,68])).status,200);
    const [saved]=JSON.parse(await fs.readFile(file,'utf8'));
    assert.deepEqual(saved.scores,{koto:78,dub:63,grove:5});
    assert.deepEqual(saved.metres,{koto:6});
});

function inspectZip(data) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(data, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const files = [];
      zip.on('error', reject);
      zip.on('end', () => resolve(files));
      zip.on('entry', (entry) => {
        zip.openReadStream(entry, (err, stream) => {
          if (err) return reject(err);
          const bytes = [];
          stream.on('data', (b) => bytes.push(b));
          stream.on('error', reject);
          stream.on('end', () => {
            files.push([entry.fileName, Buffer.concat(bytes).toString()]);
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

test('top five identify the player by cookie, including a tie at the cutoff and a lower result',async t=>{
    const {start,request,taps,pass}=await setup(t);
    const users=await Promise.all(Array.from({length:7},start));
    pass();
    for(const [i,n] of [8,7,6,5,4,4,1].entries()){
        const r=await request('/best',users[i],{name:'Muvs',taps:taps(n)});
        assert.equal(r.status,200);
    }
    for(const [i,place] of [[1,2],[4,5],[5,5],[6,7]]){
        const {boards,gift}=await (await request('/boards',users[i])).json();
        const {top,me}=boards.duel;
        assert.equal(me.rank,place);
        assert.deepEqual(top.map(row=>row.best),[8,7,6,5,4]);
        assert.deepEqual(top.filter(row=>row.mine).map(row=>row.rank),place===7?[]:[place]);
        assert.equal(gift,place<=3);
        assert.ok(!top.some(row=>'id' in row));
    }
});

test('Veiled ZIP is earned in any top three, survives displacement and restart, and uses only the active EP',async t=>{
    const {dataDir,start,request,pass,restart,release}=await setup(t);
    const player=await start(), other=await start();
    const url='/veiled.zip';
    assert.equal((await request(url)).status,403);
    assert.equal((await request(url,player)).status,403);
    assert.equal((await request('/best',player,{best:1,gift:true})).status,400);
    assert.equal((await request(url,player)).status,403);
    pass();
    const result=await request('/best',player,{kind:'grove',taps:[40*60/140]});
    assert.equal((await result.json()).gift,true);
    assert.equal((await request(url,other)).status,403);
    for(let i=0;i<3;i++){
        const key=await start();
        pass();
        assert.equal((await request('/best',key,{kind:'grove',taps:[40,48].map(n=>n*60/140)})).status,200);
    }
    restart();
    const {boards,gift}=await (await request('/boards',player)).json();
    assert.equal(boards.grove.me.rank,4);
    assert.equal(gift,true);
    assert.equal((await request('/?kind=duel',player).then(r=>r.json())).gift,true);
    assert.equal((await request(url,player)).status,404);
    const dir=path.join(dataDir,'uploads','audio');
    await fs.mkdir(dir,{recursive:true});
    for(const [i,tr] of release.tracks.entries())await fs.writeFile(path.join(dir,path.basename(tr.audioFile)), 'audio-'+i);
    const zip=await request(url,player);
    assert.equal(zip.status,200);
    assert.match(zip.headers.get('content-type'),/zip/);
    assert.match(zip.headers.get('content-disposition'),/attachment.*Veiled.*zip/);
    assert.match(zip.headers.get('cache-control'),/no-store/);
    const entries=await inspectZip(Buffer.from(await zip.arrayBuffer()));
    assert.deepEqual(entries,release.tracks.map((tr,i)=>['0'+(i+1)+' '+tr.title+'.mp3','audio-'+i]));
    release.active=false;
    assert.equal((await request(url,player)).status,404);
    release.active=true;
    release.tracks[2].audioFile='/uploads/audio/../../other.mp3';
    assert.equal((await request(url,player)).status,404);
});

test('current medal places on legacy boards keep the gift when overtaken and a tied third qualifies',async t=>{
    const {dataDir,start,request,taps,pass,restart}=await setup(t);
    const users=await Promise.all(Array.from({length:5},start));
    pass();
    for(const [i,n] of [7,6,5,5].entries()){
        const data=await (await request('/best',users[i],{taps:taps(n)})).json();
        assert.equal(data.gift,true);
    }
    const file=path.join(dataDir,'oud-scores.json');
    const old=JSON.parse(await fs.readFile(file,'utf8')).map(({id,name,best})=>({id,name,best}));
    await fs.writeFile(file,JSON.stringify(old));
    restart();
    await request('/start',users[4],{});
    pass();
    await request('/best',users[4],{taps:taps(8)});
    restart();
    const data=await (await request('/boards',users[3])).json();
    assert.equal(data.boards.duel.me.rank,4);
    assert.equal(data.gift,true);
});
