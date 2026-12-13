// Dedicated December worker. This digest identifies the random credential protected
// by Windows DPAPI on the artist's PC. It is never an administrator credential.
const crypto = require('node:crypto');
const express = require('express');
const path = require('node:path');
const productionDigest = '19624b64b35861f60fde31a337bac2001ddcb13540a902e3cd1d49e7f4202baf';
const scope = t => t.collection === 'dec-26';
const pending = n => !n.done && !n.review && !n.question && !n.deferred;
const eligible = t => scope(t) && t.status !== 'shelve';
const hour = 3600000;
function slot(ms) {
  const local = new Date(ms+8*hour);
  const h = local.getUTCHours();
  const stop = Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+(h>=22?1:0),1);
  return {open:h>=22||h<9,stop};
}
const active = (track,ms) => !!(track.night && track.night.until>ms);
function remaining(tracks,ms) {
  return Math.max(0,3-tracks.reduce((sum,t)=>sum+(t.nightStarts||[]).filter(v=>v>ms-hour).length,0));
}
const digest = value=>crypto.createHash('sha256').update(value).digest();
const brief = t => {
  const {id,number,workingTitle,finalTitle,name,bpm,preferred,priority,rating,selected,status,revision=0,setHash,setName,
    structure,notes=[],night,live,tags,key,updated} = t;
  const versions=t.versions.map(({id,date,name,media,setHash,setName,changes,duration,lufs,nightNotes,origin,replies,finishedAt,basedOn,uploadedAt}) =>
    ({id,date,name,media,setHash,setName,changes,duration,lufs,nightNotes,origin,replies,finishedAt,basedOn,uploadedAt}));
  return {id,number,workingTitle,finalTitle,name,bpm,preferred,priority,rating,selected,status,revision,setHash,setName,
    structure,notes,night,live,tags,key,updated,versions};
};
module.exports = function night({library,commit,getTrack,change,receive,handleFile,uploadVersion,check,media,sets,
  options={}}) {
  const {clock=Date.now,verifier=productionDigest}=options;
  const router=express.Router();
  const enabled=()=>!library().nightPaused;
  const tracks=()=>library().tracks.filter(scope);
  const windowCheck=()=>{
    const ms=clock();
    check(enabled(),'Ночная смена приостановлена',423);
    check(slot(ms).open,'Вне ночной смены',423);
  };
  router.use((req,res,next)=>{
    const token=req.get('Authorization')||'';
    if(!req.secure||!/^Bearer [A-Za-z0-9+/]{64}$/.test(token)||
      !crypto.timingSafeEqual(digest(token.slice(7)),Buffer.from(verifier,'hex')))return res.sendStatus(401);
    if(!enabled())return res.status(423).json({paused:true});
    next();
  });
  // One continuation per artist-selected review snapshot for 13 Dec.
  // Revoked by any track edit, a pause, a concurrent shift or the regular start.
  const revisions=new Set(options.revisions||[
    '3874f16051f66f9e3381ed03a7feb4e6a04fc6c8a06f84e75e8842e0841fc00d',
    '655a6a714b937d8b666149f90920687829f19a560556af2438818882fd13e867',
    'ebdba84f8a78010732c6087380e9a4fa6c9d93c967f3734ee1e60ad4d2734a38'
  ]);
  function reviewSource(t,proof){
    const ms=clock();
    check(enabled()&&ms>=Date.parse('2026-12-13T11:38Z')&&ms<Date.parse('2026-12-13T14:00Z'),'Вне времени передачи',423);
    check(eligible(t)&&!tracks().some(row=>active(row,ms))&&remaining(tracks(),ms)>0,'Очередь занята',409);
    const v=t.versions.find(v=>v.id===t.preferred);
    const ids=v?.nightNotes;
    check(v?.setHash&&v.media&&ids?.length&&ids.every(i=>t.notes.some(n=>n.id===i&&n.review===v.id&&!n.done&&!n.deferred&&!n.question)),'Сверь версию',409);
    const sha=digest(JSON.stringify([t.id,t.revision,v.id,v.media,v.setHash,ids])).toString('hex');
    check(proof===sha&&revisions.has(sha),'Обнови карточку',409);
    return v;
  }
  router.post('/mix-review/:track',(req,res,next)=>{
    reviewSource(getTrack(req.params.track),req.get('X-Muvs-Job'));
    next();
  },receive('audio',70),handleFile(async(req,res)=>{
    check(req.files?.set?.[0]&&req.body?.changes?.trim()&&req.body.replies&&req.body.finishedAt,'Нужна пара с ответами');
    await uploadVersion(req,res,(t,v)=>{
      const old=reviewSource(t,req.get('X-Muvs-Job'));
      check(t.versions.every(row=>row.setHash!==v.setHash),'Сет уже в карточке',409);
      forReview(t,v,req.body,old.nightNotes);
      v.origin='MUVS Studio';
      t.nightStarts=[...(t.nightStarts||[]).filter(start=>start>clock()-hour),clock()];
    });
  }));
  router.use((req,res,next)=>{
    if(req.method!=='GET'&&req.method!=='HEAD'&&req.path!=='/plan')windowCheck();
    next();
  });
  router.get('/queue',(req,res)=>{
    const ms=clock(), rows=tracks(),{open,stop}=slot(ms);
    res.json({collection:'dec-26',reports:1,asOf:ms,open,stop,remaining:remaining(rows,ms),revision:library().revision,
      tracks:rows.filter(t=>t.notes?.length||t.structure||t.updated||t.selected||t.rating).map(brief)});
  });
  // Planning is available during the day. A brief may be added once. It never
  // edits the author's comment, accepts work, switches a version or starts Live.
  router.post('/plan',(req,res)=>{
    const changes=req.body?.items,lib=library(),ms=clock();
    check(req.body?.revision===lib.revision,'Список обновился',409);
    check(Array.isArray(changes)&&changes.length>0&&changes.length<=100,'Проверь список');
    const planned=new Map();
    for(const item of changes) {
      check(item&&typeof item.id==='string'&&!planned.has(item.id)&&typeof item.brief==='string'&&item.brief.trim()&&
        item.brief.length<=700&&typeof item.deferred==='boolean','Нужны уникальные заметки и краткие планы');
      planned.set(item.id,item);
    }
    const next=lib.tracks.map(t=>{
      if(!scope(t)||!t.notes?.some(n=>planned.has(n.id)))return t;
      check(!active(t,ms),'В работе',409);
      const notes=t.notes.map(n=>{
        const item=planned.get(n.id);
        if(!item)return n;
        check(!n.brief&&pending(n)&&item.track===t.id,'Уже обработано',409);
        planned.delete(n.id);
        return {...n,brief:item.brief.trim(),deferred:item.deferred};
      });
      return {...t,notes,revision:(t.revision||0)+1};
    });
    check(planned.size===0,'Нет такой задачи',404);
    const saved=commit({tracks:next});
    res.json({revision:saved.revision,count:changes.length});
  });
  for(const kind of ['media','sets'])router.get('/'+kind+'/:hash',(req,res,next)=>{
    const k=req.params.hash;
    if(!/^[0-9a-f]{64}$/.test(k))return res.sendStatus(404);
    const allowed=tracks().some(t=>(t.notes||[]).some(n=>!n.done) && (kind==='sets' ?
      (t.setHash===k||t.versions.some(v=>v.setHash===k)) :
      (t.versions.some(v=>v.media===k)||t.notes.some(n=>!n.done&&n.media===k))));
    if(!allowed)return res.sendStatus(404);
    res.type('application/octet-stream');
    res.sendFile(path.join(kind==='sets'?sets:media,k),{cacheControl:false,lastModified:false},err=>{
      if(err&&!res.headersSent)next(err);
    });
  });
  router.use('/tracks/:track',(req,res,next)=>{
    check(scope(getTrack(req.params.track)),'Нет такого трека',404);
    next();
  });
  router.post('/tracks/:track/claim',(req,res)=>change(req,res,t=>{
    const ms=clock(),list=tracks(),{stop}=slot(ms);
    const ids=req.body?.notes;
    check(eligible(t)&&!list.some(row=>active(row,ms)),'Сет отложен или уже есть активная задача',409);
    check(stop-ms>10*60000,'Смена заканчивается',423);
    check(Array.isArray(ids)&&ids.length>0&&ids.length<=remaining(list,ms)&&new Set(ids).size===ids.length,'Лимит правок за час',409);
    check(req.body.revision===(t.revision||0),'Обнови очередь',409);
    const ordered=list.filter(eligible).flatMap(row=>(row.notes||[]).filter(pending).map(n=>({track:row.id,rating:row.rating||0,n})))
      .sort((a,b)=>b.rating-a.rating||a.n.date.localeCompare(b.n.date)||a.n.id.localeCompare(b.n.id));
    check(ids.every((id,i)=>ordered[i]?.track===t.id&&ordered[i]?.n.id===id),'Сначала треки с высокой оценкой, затем более ранние правки',409);
    t.nightStarts=[...(t.nightStarts||[]).filter(v=>v>ms-hour),...ids.map(()=>ms)];
    t.night={id:crypto.randomUUID(),started:ms,until:Math.min(stop,ms+55*60000),notes:ids,revision:(t.revision||0)+1};
  }));
  function owns(t,id) {
    windowCheck();
    check(active(t,clock())&&t.night.id===id,'Задача больше не закреплена',409);
  }
  function fresh(t,id) {
    owns(t,id);
    check(eligible(t)&&t.revision===t.night.revision&&t.night.notes.every(key=>t.notes.some(n=>n.id===key&&pending(n))),
      'Проект изменился. Обнови очередь',409);
  }
  router.post('/tracks/:track/release',(req,res)=>change(req,res,t=>{
    const {job,question}=req.body||{};
    owns(t,job);
    if(question) {
      fresh(t,job);
      check(typeof question==='string'&&question.trim()&&question.length<=500,'Укажи короткий вопрос');
      t.notes=t.notes.map(n=>t.night.notes.includes(n.id)?{...n,question:question.trim()}:n);
    }
    delete t.night;
  }));
  function parseReplies(value) {
    let rows;
    try { rows=JSON.parse(value); } catch { check(false,'Проверь формат отчёта'); }
    check(Array.isArray(rows)&&rows.length>=1&&rows.length<=3&&
      rows.every(r=>typeof r?.id==='string'&&typeof r.text==='string'&&r.text.trim()&&r.text.length<=2000)&&
      new Set(rows.map(r=>r.id)).size===rows.length,'Нужен отдельный ответ на каждую заметку');
    return rows.map(({id,text})=>({id,text:text.trim()}));
  }
  function forReview(t,v,body,ids) {
    check(v.bitrate>=315&&v.bitrate<=325&&Number.isFinite(v.lufs),'Проверь MP3 320 и уровень сигнала',415);
    check(v.media===body.mp3Hash&&v.setHash===body.alsHash,'Не совпали контрольные суммы',409);
    if(body.replies!=null) {
      const rows=parseReplies(body.replies);
      check(rows.length===ids.length&&rows.every(r=>ids.includes(r.id)),'Ответы не совпали с заметками',409);
      v.replies=rows;
    }
    if(body.finishedAt) {
      const at=Date.parse(body.finishedAt);
      check(Number.isFinite(at)&&at<=clock()+60000&&at>=0,'Проверь время работы');
      v.finishedAt=new Date(at).toISOString();
    }
    v.nightNotes=ids;
    v.origin='Ночная смена';
    t.notes=t.notes.map(n=>ids.includes(n.id)?{...n,review:v.id}:n);
  }
  router.post('/tracks/:track/deliver',(req,res,next)=>{
    fresh(getTrack(req.params.track),req.get('X-Muvs-Job'));
    next();
  },receive('audio',70),handleFile(async(req,res)=>{
    const job=req.get('X-Muvs-Job');
    check(req.files?.set?.[0]&&req.body?.changes?.trim(),'Нужны проект и описание');
    await uploadVersion(req,res,(t,v)=>{
      fresh(t,job);
      forReview(t,v,req.body,t.night.notes);
      delete t.night;
    });
  }));
  return router;
};
