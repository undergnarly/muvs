// Private listening tournaments. Independent from track revisions and night assignments.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const {spawn} = require('node:child_process');
const ffmpeg = require('ffmpeg-static');
const {audioKind,analyzeAudio,analyzeLoudness} = require('./dubplates');

const now=()=>new Date().toISOString();
const id=()=>crypto.randomUUID();
function shuffle(values) {
  const list=values.slice();
  for(let i=list.length-1;i>0;i--){
    const k=crypto.randomInt(i+1);
    [list[i],list[k]]=[list[k],list[i]];
  }
  return list;
}
// One preference equals one point, independent of the presentation side.
// A cycle gives everyone two opponents, even for an odd-sized field.
function cycle(keys,g) {
  const points=g.points;
  const ranked=shuffle(keys).sort((a,b)=>points[b]-points[a]);
  const ring=ranked.filter((_,i)=>i%2===0).concat(ranked.filter((_,i)=>i%2===1).reverse());
  const n=ring.length;
  if(!g.extra&&g.results.length) {
    const seen=new Set(g.results.flatMap(({winner:a,loser:b})=>[a+':'+b,b+':'+a]));
    const met=(a,b)=>seen.has(a+':'+b);
    // Reverse an arc to repair any repeated edge. Each repair strictly
    // decreases the number of repeats, without changing anyone's game count.
    for(let attempt=0;attempt<n;attempt++){
      const i=ring.findIndex((key,j)=>met(key,ring[(j+1)%n]));
      if(i===-1)break;
      const a=ring[i],b=ring[(i+1)%n];
      let swap,score=Infinity;
      for(let len=2;len<n-1;len++){
        const c=ring[(i+len)%n],d=ring[(i+len+1)%n];
        const gap=Math.abs(points[a]-points[c])+Math.abs(points[b]-points[d]);
        if(!met(a,c)&&!met(b,d)&&gap<score){swap=len;score=gap;}
      }
      if(swap){
        for(let j=1;j<=Math.floor(swap/2);j++){
          const left=(i+j)%n,right=(i+swap+1-j)%n;
          [ring[left],ring[right]]=[ring[right],ring[left]];
        }
      }
    }
  }
  return ring.map((key,i)=>[key,ring[(i+1)%n]]);
}
function roundRobin(g){
  const round=g.rotation;
  const pairs=[];
  for(let i=0;i<round.length/2;i++){
    const a=round[i],b=round[round.length-1-i];
    if(a&&b)pairs.push([a,b]);
  }
  round.splice(1,0,round.pop());g.round++;
  g.wait=shuffle(pairs);
}
function schedule(g){
  if(!g.wait.length){
    if(g.results.length>=g.total){
      const high=Math.max(...Object.values(g.points));
      const tied=g.keys.filter(k=>g.points[k]===high);
      if(tied.length===1){g.champion=tied[0];g.finished=now();return;}
      g.extra++;
      g.wait=tied.length===2?[tied]:shuffle(cycle(tied,g));
      g.total+=g.wait.length;
    } else if(g.keys.length===2) {
      g.round++;g.wait=[g.keys.slice()];
    } else if(g.adaptive){
      g.wait=shuffle(cycle(g.keys,g));g.round++;
    } else roundRobin(g);
  }
  const prev=g.results.at(-1);
  let pick=0;
  if(prev&&g.wait.length>1){
    const different=g.wait.findIndex(p=>!p.includes(prev.winner)&&!p.includes(prev.loser));
    if(different>=0)pick=different;
    else if(g.wait[0].includes(prev.winner)&&g.wait[0].includes(prev.loser))pick=1;
  }
  g.sides=shuffle(g.wait.splice(pick,1)[0]);
  g.ticket=id();
}
function start(keys,target,match){
  const n=keys.length,adaptive=n>=7&&target===1;
  const total=n===2?(target===1?3:5):adaptive?2*n:n*(n-1)/2*(n<=6?target:1);
  const rotation=shuffle(keys);
  if(n%2)rotation.push(null);
  const g={id:id(),started:now(),keys,target,match,total,adaptive,rotation,round:0,extra:0,
    points:Object.fromEntries(keys.map(k=>[k,0])),results:[],wait:[]};
  schedule(g);return g;
}
function choose(g,side){
  const winner=g.sides[side],loser=g.sides[1-side];
  g.points[winner]++;
  g.results.push({winner,loser,round:g.round,extra:g.extra});
  schedule(g);
}
function outcome(g){
  const table=g.keys.map(key=>({key,points:g.points[key],played:0}));
  const byId=new Map(table.map(r=>[r.key,r]));
  for(const {winner,loser} of g.results){
    byId.get(winner).played++;byId.get(loser).played++;
  }
  table.sort((a,b)=>b.points-a.points);
  table.forEach((row,i)=>{row.rank=i&&row.points===table[i-1].points?table[i-1].rank:i+1;});
  return {id:g.id,started:g.started,finished:g.finished,match:g.match,target:g.target,
    champion:g.champion,results:g.results,table};
}
function blind(g){
  return {id:g.id,ticket:g.ticket,target:g.target,match:g.match,round:g.round,extra:g.extra,
    adaptive:g.adaptive,size:g.keys.length,played:g.results.length,total:g.total};
}
function convert(source,kind,to) {
  return new Promise((ok,fail)=>{
    const proc=spawn(ffmpeg,['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f',kind,'-i',source,
      '-map','0:a:0','-vn','-sn','-dn','-map_metadata','-1','-threads','1','-c:a','libmp3lame','-b:a','320k','-f','mp3','-n',to],
    {windowsHide:true,stdio:'ignore'});
    const timer=setTimeout(()=>proc.kill(),180000);
    proc.once('error',fail);
    proc.once('close',code=>{clearTimeout(timer);if(code===0)ok();else fail(new Error('encode'));});
  });
}
const MB=1024*1024;
const safeHash=k=>typeof k==='string'&&/^[a-f0-9]{64}$/.test(k);
const supported={wav:'audio/wav',flac:'audio/flac',mp3:'audio/mpeg'};
const unlink=p=>fs.rmSync(p,{force:true});
function router({root,media,library,getTrack,check,checksum,header,atomic}) {
  const api=express.Router();
  const home=path.join(root,'mastering'),pool=path.join(home,'audio'),temp=path.join(home,'staging');
  const sessions=new Map();
  const file=track=>{
    check(typeof track==='string'&&/^[a-zA-Z0-9_-]{1,70}$/.test(track),'Некорректный трек');
    return path.join(home,track+'.json');
  };
  const read=k=>fs.existsSync(file(k))?JSON.parse(fs.readFileSync(file(k),'utf8')):{uploads:[],history:[],active:null};
  function save(k,s){fs.mkdirSync(home,{recursive:true,mode:0o700});atomic(file(k),s);}
  function options(t,s) {
    const list=[];
    function put(item,key,name,kind,origin,ext){
      if(!safeHash(item?.media)||!Number.isFinite(item.lufs)||!(item.duration>0))return;
      list.push({key,name,kind,ext,origin,duration:item.duration,lufs:item.lufs,media:item.media,date:item.date||null});
    }
    for(const v of t.versions){
      put(v.masterPreview,'p-'+v.id,'Universal · '+v.name,'preview','Мастер студии','mp3');
      put(v,'v-'+v.id,v.name,'version','Версия студии','mp3');
    }
    for(const u of s.uploads)put(u,u.key,u.name,'upload','Загружен',u.ext);
    return list;
  }
  function snapshot(t,s){
    if(s.active)return {track:t.id,active:blind(s.active)};
    const choices=options(t,s);
    return {track:t.id,active:null,history:s.history,choices:choices.map(({media,...rest})=>rest)};
  }
  function mutable(data){check(!data.active,'Тест идёт. Сначала заверши его',409);}
  function current(track,ticket){
    const s=read(track);
    check(s.active&&s.active.ticket===ticket,'Пара уже сменилась. Обнови страницу',409);return s;
  }
  api.get('/',(req,res)=>{
    const rows=library().tracks.map(t=>{
      const s=read(t.id),g=s.history[0],c=options(t,s);
      return {track:t.id,count:c.length,uploads:s.uploads.length,tests:s.history.length,
        active:s.active?blind(s.active):null,winner:!s.active&&g?c.find(v=>v.key===g.champion)?.name:null,
        last:s.active?.started||g?.finished||s.uploads.at(-1)?.date};
    });
    res.json({rows});
  });
  api.param('track',(req,res,next,k)=>{req.masterTrack=getTrack(k);next();});
  api.get('/:track',(req,res)=>res.json(snapshot(req.masterTrack,read(req.params.track))));
  api.post('/:track/start',(req,res)=>{
    const t=req.masterTrack,s=read(t.id);mutable(s);
    const {keys,target,match}=req.body||{};
    const valid=new Map(options(t,s).map(v=>[v.key,v.media]));
    check(Array.isArray(keys)&&keys.length>=2&&keys.length===new Set(keys).size&&keys.every(k=>valid.has(k)),'Выбери минимум две разные версии');
    check(new Set(keys.map(k=>valid.get(k))).size===keys.length,'В подборке есть одинаковые записи');
    check([1,2].includes(target)&&typeof match==='boolean','Проверь настройки');
    s.active=start(keys,target,match);save(t.id,s);res.json(snapshot(t,s));
  });
  api.post('/:track/vote',(req,res)=>{
    const t=req.masterTrack,{ticket,side}=req.body||{},s=current(t.id,ticket);
    check(side===0||side===1,'Выбери A или B');
    choose(s.active,side);
    if(s.active.champion){s.history.unshift(outcome(s.active));s.active=null;}
    save(t.id,s);res.json(snapshot(t,s));
  });
  api.post('/:track/stop',(req,res)=>{
    const t=req.masterTrack,s=current(t.id,req.body?.ticket);
    s.active=null;save(t.id,s);res.json(snapshot(t,s));
  });
  function stream(t,s,key,res,next,download=false){
    const row=options(t,s).find(v=>v.key===key);
    check(row,'Мастер недоступен',404);
    const base=row.kind==='upload'?pool:media;
    if(download)res.attachment(row.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_')+'.'+row.ext);
    res.set('Content-Type',supported[row.ext]);
    res.set('Content-Security-Policy',"default-src 'none'; sandbox");
    res.sendFile(row.media,{root:base,acceptRanges:true,lastModified:false,cacheControl:false,etag:false},e=>{if(e&&!res.headersSent)next(e);});
  }
  api.get('/:track/play/:ticket/:seat',(req,res,next)=>{
    const t=req.masterTrack,s=current(t.id,req.params.ticket);
    check(['0','1'].includes(req.params.seat),'Некорректный канал');
    stream(t,s,s.active.sides[Number(req.params.seat)],res,next);
  });
  api.get('/:track/audio/:key',(req,res,next)=>{
    const t=req.masterTrack,s=read(t.id);mutable(s);
    stream(t,s,req.params.key,res,next,req.query.download==='1');
  });

  // One small HTTP request per chunk so long masters never hit proxy body limits.
  function expire(){
    const cutoff=Date.now()-3600000;
    for(const [k,job] of sessions)if(!job.busy&&job.at<cutoff)sessions.delete(k);
    for(const k of fs.readdirSync(temp)){
      if(!/^[0-9a-f-]{36}(\.mp3)?$/.test(k)||sessions.has(k.slice(0,36)))continue;
      const p=path.join(temp,k);
      if(fs.statSync(p).mtimeMs<cutoff)unlink(p);
    }
  }
  api.post('/:track/upload',(req,res)=>{
    const t=req.masterTrack;mutable(read(t.id));
    const {name,size,lossless}=req.body||{};
    check(typeof name==='string'&&name.trim()&&name.length<=220&&typeof lossless==='boolean','Проверь имя');
    check(Number.isSafeInteger(size)&&size>0&&size<=320*MB,'До 320 МБ на файл',413);
    fs.mkdirSync(temp,{recursive:true,mode:0o700});fs.mkdirSync(pool,{recursive:true,mode:0o700});expire();
    check(sessions.size<12,'Уже идут загрузки. Повтори позже',429);
    const room=fs.statfsSync(temp);
    check(room.bavail*room.bsize>size+250*MB,'Недостаточно места на сервере',409);
    const key=id(),p=path.join(temp,key);
    fs.writeFileSync(p,'',{flag:'wx',mode:0o600});
    sessions.set(key,{track:t.id,name:name.trim(),size,lossless,p,at:Date.now(),offset:0});
    res.json({key});
  });
  function jobFor(req){
    const x=sessions.get(req.params.key);
    check(x&&x.track===req.params.track&&!x.busy,'Загрузка устарела. Выбери файл повторно',409);
    return x;
  }
  api.post('/:track/upload/:key/part',express.raw({type:'application/octet-stream',limit:'6mb',inflate:false}),(req,res)=>{
    const x=jobFor(req);
    check(Buffer.isBuffer(req.body)&&req.body.length&&x.offset===Number(req.query.at)&&x.offset+req.body.length<=x.size,'Обнови загрузку',409);
    fs.appendFileSync(x.p,req.body);x.offset+=req.body.length;x.at=Date.now();res.json({offset:x.offset});
  });
  api.post('/:track/upload/:key/finish',async(req,res)=>{
    const x=jobFor(req),t=req.masterTrack;
    check(x.offset===x.size,'Файл загружен не полностью',409);
    x.busy=true;
    try{
      mutable(read(t.id));
      const bytes=await header(x.p);
      const kind=audioKind(bytes)||(bytes.toString('ascii',0,4)==='fLaC'?'flac':null);
      check(kind,'Подойдут MP3, WAV или FLAC',415);
      let p=x.p,ext=kind,analysis,lufs;
      try{
        analysis=await analyzeAudio(ffmpeg,kind,p);
        if(kind!=='mp3'&&!x.lossless){
          ext='mp3';p=x.p+'.mp3';await convert(x.p,kind,p);
          analysis=await analyzeAudio(ffmpeg,ext,p);
        }
        lufs=await analyzeLoudness(ffmpeg,ext,p);
      }catch{check(false,'Не удалось прочитать мастер. Проверь формат и длительность',415);}
      check(Number.isFinite(lufs),'В файле тишина или он слишком короткий',415);
      const sha=await checksum(p),s=read(t.id),fresh=getTrack(t.id);
      mutable(s);
      const choices=options(fresh,s),existing=choices.find(v=>v.media===sha);
      if(existing)return res.json({added:existing.key,duplicate:true});
      const raw=x.name.replace(/\.(mp3|wav|flac)$/i,'').trim()||'Мастер';
      let name=raw,serial=2;
      while(choices.some(c=>c.name===name))name=raw+' ('+(serial++)+')';
      const u={key:id(),media:sha,name,ext,duration:analysis.duration,lufs,date:now()};
      const dest=path.join(pool,sha);
      if(!fs.existsSync(dest)){fs.chmodSync(p,0o600);fs.renameSync(p,dest);}
      s.uploads.push(u);save(t.id,s);
      res.status(201).json({added:u.key,duplicate:false});
    }finally{sessions.delete(req.params.key);unlink(x.p);unlink(x.p+'.mp3');}
  });
  return api;
}
module.exports={router,start,choose,outcome,blind};
