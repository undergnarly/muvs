const express = require('express');
const multer = require('multer');
const path = require('node:path');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const {Worker} = require('node:worker_threads');
const {decode,preview} = require('./audio');
const {arrange} = require('./analysis');

function analyze(data) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(require.resolve('./worker'),{workerData:data,transferList:[data.pcm.buffer]});
    const timer=setTimeout(()=>worker.terminate(),15000);
    worker.once('message',resolve);
    worker.once('error',reject);
    worker.once('exit',()=>{clearTimeout(timer);reject(Error('No analysis result'));});
  });
}

module.exports=({root,check,atomic,voiceType,header})=>{
  const router=express.Router();
  const base=path.join(root,'beatmaker');
  const data=path.join(base,'data');
  const bankDir=path.join(data,'bank');
  const takes=path.join(data,'takes');
  const profileDir=path.join(data,'profile');
  const profileFile=path.join(profileDir,'index.json');
  const profile=()=>fs.existsSync(profileFile)?JSON.parse(fs.readFileSync(profileFile,'utf8')):{};
  const summaryProfile=()=>Object.fromEntries(Object.entries(profile()).map(([k,v])=>[k,{count:v.points.length,id:v.id}]));
  const voices=()=>Object.fromEntries(Object.entries(profile()).map(([k,v])=>[k,v.points]));
  const incoming=path.join(base,'incoming');
  const bank=()=>{
    const file=path.join(bankDir,'bank.json');
    return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):[];
  };
  const upload=multer({storage:multer.diskStorage({destination(req,file,cb){
    fs.mkdir(incoming,{recursive:true,mode:0o700},err=>cb(err,incoming));
  }}),limits:{fileSize:24*1024*1024,fields:4,files:1,parts:6,fieldSize:512}}).single('audio');
  const fileFor=id=>path.join(takes,id+'.json');
  function read(id) {
    check(/^[a-f0-9-]{36}$/.test(id)&&fs.existsSync(fileFor(id)),'Запись не найдена',404);
    return JSON.parse(fs.readFileSync(fileFor(id),'utf8'));
  }
  function summary({id,name,updated,revision,pattern,duration}){
    return {id,name,updated,revision,bpm:pattern.bpm,bars:pattern.bars,duration};
  }
  function name(value){
    check(typeof value==='string'&&value.trim().length>=1&&value.length<=80,'Дай биту название');
    return value.trim();
  }
  function tempo(v,auto=false){
    check(Number.isInteger(v)&&((v>=55&&v<=200)||(auto&&v===0)),'Темп от 55 до 200 BPM');
    return v;
  }
  function validate(pattern){
    const {bpm,notes,bars,quantize,samples,mute,origin}=pattern||{};
    const list=bank(),lanes=[...new Set(list.map(s=>s.lane))];
    check(Number.isInteger(bars)&&bars>=1&&bars<=64);
    check(Number.isFinite(origin)&&origin>=0&&origin<=60);
    check(Number.isInteger(quantize)&&quantize>=0&&quantize<=100);
    check(Array.isArray(notes)&&notes.length<=2048);
    check(samples&&lanes.every(l=>list.some(s=>s.lane===l&&s.id===samples[l])));
    check(Array.isArray(mute)&&mute.length<=lanes.length&&mute.every(l=>lanes.includes(l)));
    const cleaned=notes.map(n=>{
      const {lane,step,velocity,offset,confidence}=n||{};
      check(lanes.includes(lane)&&Number.isInteger(step)&&step>=0&&step<bars*16);
      check(Number.isInteger(velocity)&&velocity>0&&velocity<=127);
      check(Number.isFinite(offset)&&Math.abs(offset)<=.501);
      check(confidence==null||(Number.isInteger(confidence)&&confidence>=0&&confidence<=100));
      return {lane,step,velocity,offset,confidence};
    });
    return {bpm:tempo(bpm),bars,origin,quantize,mute,notes:cleaned,
      samples:Object.fromEntries(lanes.map(l=>[l,samples[l]]))};
  }
  router.get('/',(req,res)=>{
    const projects=fs.existsSync(takes)?fs.readdirSync(takes).filter(n=>n.endsWith('.json'))
      .map(n=>summary(read(n.slice(0,-5)))).sort((a,b)=>b.updated-a.updated):[];
    res.json({projects,profile:summaryProfile(),bank:bank().map(({id,lane,name})=>({id,lane,name}))});
  });
  router.get('/samples/:id',(req,res)=>{
    const {id}=req.params;
    check(bank().some(s=>s.id===id),'Сэмпл не найден',404);
    res.type('audio/wav').sendFile(path.join(bankDir,id+'.wav'),{cacheControl:false});
  });
  let active=0;
  router.get('/profile/:lane',(req,res)=>{
    const saved=profile()[req.params.lane];
    check(saved?.id,'Пример не найден',404);
    res.type('audio/wav').sendFile(path.join(profileDir,saved.id+'.wav'),{cacheControl:false});
  });
  router.delete('/profile/:lane',(req,res)=>{
    const state=profile(),saved=state[req.params.lane];
    check(saved?.id&&saved.id===req.body?.id,'Пример изменился. Обнови страницу.',409);
    delete state[req.params.lane];
    atomic(profileFile,state);
    fs.rmSync(path.join(profileDir,saved.id+'.wav'),{force:true});
    res.json(summaryProfile());
  });
  router.post('/profile/:lane',upload,async(req,res)=>{
    const file=req.file?.path;
    try{
      const lane=req.params.lane;
      check(file&&bank().some(s=>s.lane===lane));
      const pcm=await decode(file,voiceType(await header(file)),10);
      const points=require('./personal').examples(pcm);
      check(points.length>=2,'Нужно минимум два отчётливых повтора. Сделай короткие паузы.',422);
      const state=profile(),old=state[lane],id=randomUUID();
      fs.mkdirSync(profileDir,{recursive:true,mode:0o700});
      fs.writeFileSync(path.join(profileDir,id+'.wav'),preview(pcm),{flag:'wx',mode:0o600});
      atomic(profileFile,{...state,[lane]:{id,points}});
      if(old)fs.rmSync(path.join(profileDir,old.id+'.wav'),{force:true});
      res.json(summaryProfile());
    }finally{if(file)fs.rmSync(file,{force:true});}
  });
  router.post('/takes',upload,async(req,res)=>{
    const file=req.file?.path;
    let busy=false;
    try{
      check(file,'Добавь запись');
      check(active<2,'Студия разбирает две записи. Повтори чуть позже.',429);
      active++;busy=true;
      const title=name(req.body.name);
      const bpm=tempo(Number(req.body.bpm),true);
      const samples=bank();
      check(samples.length,'Банк ударных ещё не подключён',503);
      const type=voiceType(await header(file));
      const pcm=await decode(file,type);
      const seconds=pcm.length/16000;
      const wav=preview(pcm);
      const result=await analyze({pcm,bpm,bank:samples,profiles:voices(),click:bpm>0&&req.body.click==='1'});
      check(result.detected.length,'Не слышно ударов. Попробуй записать ближе к микрофону.',422);
      const id=randomUUID();
      const take={id,name:title,type,duration:seconds,revision:1,updated:Date.now(),...result};
      fs.mkdirSync(takes,{recursive:true,mode:0o700});
      const audio=path.join(takes,id+'.original'), via=path.join(takes,id+'.wav');
      try{
        fs.renameSync(file,audio);
        fs.writeFileSync(via,wav,{mode:0o600,flag:'wx'});
        atomic(fileFor(id),take);
      }catch(err){
        fs.rmSync(via,{force:true});fs.rmSync(audio,{force:true});throw err;
      }
      res.status(201).json(take);
    }finally{
      if(busy)active--;
      if(file)fs.rmSync(file,{force:true});
    }
  });
  router.get('/takes/:id',(req,res)=>res.json(read(req.params.id)));
  router.get('/takes/:id/audio',(req,res)=>{
    const {id}=read(req.params.id);
    res.type('audio/wav').sendFile(path.join(takes,id+'.wav'),{cacheControl:false});
  });
  router.get('/takes/:id/original',(req,res)=>{
    const {id,type}=read(req.params.id);
    const ext={'audio/wav':'wav','audio/mpeg':'mp3','audio/webm':'webm','audio/mp4':'m4a','audio/ogg':'ogg'}[type];
    res.download(path.join(takes,id+'.original'),'Beatmaker-'+id+'.'+ext,{cacheControl:false});
  });
  router.get('/takes/:id/grid',(req,res)=>{
    const {pattern,detected}=read(req.params.id);
    const bpm=tempo(Number(req.query.bpm),true);
    res.json(arrange(detected,bpm,pattern.origin));
  });
  router.put('/takes/:id',(req,res)=>{
    const old=read(req.params.id);
    check(req.body?.revision===old.revision,'Есть более новая версия. Открой запись заново.',409);
    const take={...old,name:name(req.body.name),revision:old.revision+1,updated:Date.now(),pattern:validate(req.body.pattern)};
    atomic(fileFor(old.id),take);
    res.json(take);
  });
  return router;
};
