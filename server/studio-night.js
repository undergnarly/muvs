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
// A single additionally authenticated receipt window for this worker. The
// ordinary schedule and the administrator's pause always remain independent.
const extraShift = {
  from:Date.parse('2026-12-14T12:52:00+08:00'),
  stop:Date.parse('2026-12-14T22:00:00+08:00'),
  verifier:'8577b3abb4c9246c837a36e40d5bbc44c2447e3a53c2dc76d2e8fb249f8c59dc',
};
function slot(ms) {
  const local = new Date(ms+8*hour);
  const h = local.getUTCHours();
  const stop = Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+(h>=22?1:0),1);
  return {open:h>=22||h<9,stop};
}
const active = (track,ms) => !!(track.night && track.night.until>ms);
function remaining(tracks) {
  // Legacy workers use this number to bound their next request.
  return tracks.filter(eligible).reduce((sum,t)=>sum+(t.notes||[]).filter(pending).length,0);
}
const digest = value=>crypto.createHash('sha256').update(value).digest();
const brief = t => {
  const {id,number,workingTitle,finalTitle,name,bpm,preferred,priority,rating,selected,status,revision=0,setHash,setName,
    structure,notes=[],night,live,tags,key,updated} = t;
  const versions=t.versions.map(({id,date,name,media,setHash,setName,changes,duration,lufs,nightNotes,origin,replies,finishedAt,basedOn,uploadedAt,mixReport,masterPreview}) =>
    ({id,date,name,media,setHash,setName,changes,duration,lufs,nightNotes,origin,replies,finishedAt,basedOn,uploadedAt,mixReport,masterPreview}));
  return {id,number,workingTitle,finalTitle,name,bpm,preferred,priority,rating,selected,status,revision,setHash,setName,
    structure,notes,night,live,tags,key,updated,versions};
};
module.exports = function night({library,commit,getTrack,change,receive,handleFile,uploadVersion,check,media,sets,
  analyzePreview,store,options={}}) {
  const {clock=Date.now,verifier=productionDigest}=options;
  const router=express.Router();
  const enabled=()=>!library().nightPaused;
  const tracks=()=>library().tracks.filter(scope);
  const requestSlot=(req,ms)=>{
    const proof=req.get('X-Muvs-Shift');
    if(proof===undefined)return slot(ms);
    const {from,stop}=extraShift;
    const open=ms>=from&&ms<stop&&/^[a-f0-9]{64}$/.test(proof)&&
      crypto.timingSafeEqual(digest(proof),Buffer.from(options.shiftVerifier??extraShift.verifier,'hex'));
    return {open,stop};
  };
  const windowCheck=req=>{
    const ms=clock();
    check(enabled(),'Ночная смена приостановлена',423);
    check(requestSlot(req,ms).open,'Вне ночной смены',423);
  };
  router.use((req,res,next)=>{
    const token=req.get('Authorization')||'';
    if(!req.secure||!/^Bearer [A-Za-z0-9+/]{64}$/.test(token)||
      !crypto.timingSafeEqual(digest(token.slice(7)),Buffer.from(verifier,'hex')))return res.sendStatus(401);
    if(!enabled())return res.status(423).json({paused:true});
    next();
  });
  // Only bounded measurements tied to one exact December audio hash. No strings,
  // filenames or changes to the author's ratings, notes, selected version or lease.
  const number=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max;
  const integer=(x,min,max)=>Number.isInteger(x)&&number(x,min,max);
  function readComparison(c){
    const {at,length,bpm,radius,hz,spots}=c||{};
    check(number(at,0,3600)&&number(length,1,120)&&number(bpm,60,220)&&integer(radius,1,30)&&
      integer(hz,30,115)&&hz%5===0,'Проверь фрагмент');
    const bandKeys=['sub','bass','lo','body','warm','peak','on','sideMid','sideTop'];
    const inBand=(k,x)=>k==='on'?number(x,0,100):number(x,-200,200);
    const values=Object.fromEntries(bandKeys.map(k=>{
      const x=c.values?.[k];
      check(inBand(k,x),'Проверь уровни');
      return [k,x];
    }));
    check(Array.isArray(spots)&&spots.length>=1&&spots.length<=60&&spots.every((row,i)=>
      Array.isArray(row)&&row.length===3&&number(row[0],at,at+length)&&
      (i?row[0]>spots[i-1][0]:row[0]===at)&&row.slice(1).every(x=>number(x,-200,200))),'Проверь метки');
    const result={at,length,bpm,radius,hz,spots,values};
    const short=length<8||length*bpm<7*240;
    if(!short)bandKeys.push('upperMid','presence','top','snap','crest','mono','lowSM','bar','four','spread');
    let total=0;
    for(const kind of ['cesco','dj']){
      const group=c[kind];
      if(!group)continue;
      check(integer(group.n,1,5000),'Проверь подборку');
      total+=group.n;
      const bands=Object.fromEntries(bandKeys.map(k=>{
        const q=group.bands?.[k];
        check(Array.isArray(q)&&q.length===3&&q.every(x=>inBand(k,x))&&q[0]<=q[1]&&q[1]<=q[2],'Проверь разброс');
        return [k,q];
      }));
      result[kind]={n:group.n,bands};
    }
    check(total>=5&&total<=5000,'Проверь размер подборки');
    return result;
  }
  function fits(r,c){
    if(!r)return false;
    if(r.short)return c.length<8||c.length*c.bpm<7*240;
    return c.length>=8&&c.length*c.bpm>=7*240&&sameWindow(r,c)&&r.radius===c.radius&&
      r.cesco===(c.cesco?.n||0)&&r.count===r.cesco+(c.dj?.n||0);
  }
  function withComparison(report,raw){
    if(raw===undefined)return report;
    const comparison=readComparison(raw);
    check(fits(report,comparison),'Сверь фрагмент и подборки');
    return {...report,comparison};
  }
  function readReport(value) {
    let r=value;
    if(typeof value==='string'){try{r=JSON.parse(value);}catch{check(false,'Проверь анализ');}}
    if(r?.short===true)return withComparison({short:true},r.comparison);
    const num=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
    const int=(v,min,max)=>Number.isInteger(v)&&num(v,min,max);
    check(Array.isArray(r?.parts)&&r.parts.length===4&&r.parts.every((x,i)=>int(x,0,[40,25,15,20][i]))&&
      r.score===r.parts.reduce((s,x)=>s+x,0)&&num(r.bpm,60,220)&&num(r.at,0,3600)&&num(r.length,8,120)&&
      int(r.count,5,5000)&&int(r.cesco,0,r.count)&&int(r.radius,1,30)&&typeof r.shortForm==='boolean'&&
      Array.isArray(r.curve)&&r.curve.length===29&&r.curve.every(x=>num(x,-140,60)),'Проверь измерения');
    const bands='low sub upper body top upperMid presence crest snap attack loFill loCrest sync repeat bar four spread mono lowSM'.split(' ');
    const read=o=>Object.fromEntries(bands.map(k=>{check(num(o?.[k],-200,200),'Проверь спектр');return [k,o[k]];}));
    const {score,parts,bpm,at,length,count,cesco,radius,shortForm,curve}=r;
    return withComparison({score,parts,bpm,at,length,count,cesco,radius,shortForm,curve,values:read(r.values),refs:read(r.refs)},r.comparison);
  }
  router.post('/analysis',(req,res)=>{
    const rows=req.body?.items;
    check(Array.isArray(rows)&&rows.length>0&&rows.length<=20,'Проверь число версий');
    const pending=new Map();
    for(const row of rows){
      check(typeof row?.track==='string'&&/^[a-z0-9_-]{1,64}$/i.test(row.track)&&typeof row.media==='string'&&/^[a-f0-9]{64}$/.test(row.media));
      const key=row.track+'/'+row.media;
      check(!pending.has(key));
      if(row.comparison!==undefined){
        check(row.report===undefined&&row.gainDb===undefined);
        pending.set(key,{comparison:readComparison(row.comparison)});
        continue;
      }
      const report=readReport(row.report);
      if(row.gainDb!==undefined){
        check(Number.isFinite(row.gainDb)&&row.gainDb<=0&&row.gainDb>=-24,'Проверь запас MP3');
        report.gainDb=row.gainDb;
      }
      pending.set(key,{report});
    }
    let added=0;
    const next=library().tracks.map(t=>{
      if(!scope(t)||active(t,clock()))return t;
      let touched=false;
      function annotated(file,mix){
        if(!file)return file;
        const row=pending.get(t.id+'/'+file.media);
        if(!row)return file;
        let report=row.report;
        if(row.comparison){
          if(file.mixReport?.comparison||!fits(file.mixReport,row.comparison))return file;
          report={...file.mixReport,comparison:row.comparison};
        }else if(file.mixReport)return file;
        const section=report.comparison||report;
        if(file.duration&&section.at+section.length>file.duration+1)return file;
        if(mix&&!sameWindow(mix.mixReport,report))return file;
        touched=true;added++;
        return {...file,mixReport:report};
      }
      const versions=t.versions.map(v=>{
        const mix=annotated(v);
        const preview=annotated(v.masterPreview,mix);
        return preview===v.masterPreview?mix:{...mix,masterPreview:preview};
      });
      return touched?{...t,versions}:t;
    });
    if(added)commit({tracks:next});
    res.json({added,skipped:rows.length-added});
  });
  // Keep the listening master on its source version, never in the editable mix chain.
  function sameWindow(a,b){
    return a&&b&&!a.short&&!b.short&&a.bpm===b.bpm&&Math.abs(a.at-b.at)<.05&&Math.abs(a.length-b.length)<.1;
  }
  const previewSource=(id,media)=>{
    const t=getTrack(id);
    const v=t.versions.find(x=>x.media===media);
    check(enabled()&&eligible(t)&&!active(t,clock())&&v?.setHash&&v?.nightNotes?.length&&
      t.preferred===v.id&&!v.masterPreview,'Проверь основную версию',409);
    return v;
  };
  router.post('/preview/:track/:source',(req,res,next)=>{
    previewSource(req.params.track,req.params.source);
    next();
  },receive('preview',70),handleFile(async(req,res)=>{
    const {track,source}=req.params;
    const preview=await analyzePreview(req.file,req.body?.mp3Hash);
    const v=previewSource(track,source);
    check(Math.abs(preview.duration-v.duration)<.16&&preview.media!==v.media,'Сверь синхронизацию',409);
    check(!tracks().some(t=>t.versions.some(row=>row.media===preview.media||row.masterPreview?.media===preview.media)),'Уже загружено',409);
    const masterPreview={...preview,source,preset:'BandLab Universal',uploadedAt:new Date(clock()).toISOString()};
    if(req.body.mixReport){
      const report=readReport(req.body.mixReport);
      const gainDb=Number(req.body.gainDb);
      check(sameWindow(v.mixReport,report)&&Number.isFinite(gainDb)&&gainDb>=-24&&gainDb<=0,'Сверь фрагмент мастера');
      masterPreview.mixReport={...report,gainDb};
    }
    store(req.file,preview.media);
    commit({tracks:library().tracks.map(t=>t.id!==track?t:{...t,versions:t.versions.map(x=>x!==v?x:{...x,masterPreview})})});
    res.json({track,source,media:preview.media,duration:preview.duration});
  }));
  router.use((req,res,next)=>{
    if(req.method!=='GET'&&req.method!=='HEAD'&&req.path!=='/plan')windowCheck(req);
    next();
  });
  router.get('/queue',(req,res)=>{
    const ms=clock(), rows=tracks(),{open,stop}=requestSlot(req,ms);
    const versions=rows.flatMap(t=>t.versions.filter(v=>v.media));
    const previews=versions.flatMap(v=>v.masterPreview?[v.masterPreview]:[]);
    const measured=arr=>arr.filter(v=>v.mixReport?.comparison).length;
    const comparisonStats={tracks:rows.length,rendered:rows.filter(t=>t.versions.some(v=>v.media)).length,
      versions:versions.length,compared:measured(versions),previews:previews.length,comparedPreviews:measured(previews)};
    res.json({collection:'dec-26',reports:1,asOf:ms,open,stop,hourlyLimit:null,remaining:remaining(rows),revision:library().revision,
      comparisonStats,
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
      (t.versions.some(v=>v.media===k||v.masterPreview?.media===k)||t.notes.some(n=>!n.done&&n.media===k))));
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
    const ms=clock(),list=tracks(),{stop}=requestSlot(req,ms);
    const ids=req.body?.notes;
    check(eligible(t)&&!list.some(row=>active(row,ms)),'Сет отложен или уже есть активная задача',409);
    check(stop-ms>10*60000,'Смена заканчивается',423);
    check(Array.isArray(ids)&&ids.length>0&&ids.length<=(t.notes||[]).length&&new Set(ids).size===ids.length,'Проверь список правок',409);
    check(req.body.revision===(t.revision||0),'Обнови очередь',409);
    const ordered=list.filter(eligible).flatMap(row=>(row.notes||[]).filter(pending).map(n=>({track:row.id,rating:row.rating||0,n})))
      .sort((a,b)=>b.rating-a.rating||a.n.date.localeCompare(b.n.date)||a.n.id.localeCompare(b.n.id));
    check(ids.every((id,i)=>ordered[i]?.track===t.id&&ordered[i]?.n.id===id),'Сначала треки с высокой оценкой, затем более ранние правки',409);
    t.night={id:crypto.randomUUID(),started:ms,until:Math.min(stop,ms+55*60000),notes:ids,revision:(t.revision||0)+1};
  }));
  function owns(t,id,req) {
    windowCheck(req);
    check(active(t,clock())&&t.night.id===id,'Задача больше не закреплена',409);
  }
  function fresh(t,id,req) {
    owns(t,id,req);
    check(eligible(t)&&t.revision===t.night.revision&&t.night.notes.every(key=>t.notes.some(n=>n.id===key&&pending(n))),
      'Проект изменился. Обнови очередь',409);
  }
  router.post('/tracks/:track/release',(req,res)=>change(req,res,t=>{
    const {job,question}=req.body||{};
    owns(t,job,req);
    if(question) {
      fresh(t,job,req);
      check(typeof question==='string'&&question.trim()&&question.length<=500,'Укажи короткий вопрос');
      t.notes=t.notes.map(n=>t.night.notes.includes(n.id)?{...n,question:question.trim()}:n);
    }
    delete t.night;
  }));
  function parseReplies(value) {
    let rows;
    try { rows=JSON.parse(value); } catch { check(false,'Проверь формат отчёта'); }
    check(Array.isArray(rows)&&rows.length>=1&&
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
    if(body.mixReport)v.mixReport=readReport(body.mixReport);
    v.origin='Ночная смена';
    t.notes=t.notes.map(n=>ids.includes(n.id)?{...n,review:v.id}:n);
  }
  router.post('/tracks/:track/deliver',(req,res,next)=>{
    fresh(getTrack(req.params.track),req.get('X-Muvs-Job'),req);
    next();
  },receive('audio',70),handleFile(async(req,res)=>{
    const job=req.get('X-Muvs-Job');
    check(req.files?.set?.[0]&&req.body?.changes?.trim(),'Нужны проект и описание');
    await uploadVersion(req,res,(t,v)=>{
      fresh(t,job,req);
      forReview(t,v,req.body,t.night.notes);
      delete t.night;
    });
  }));
  return router;
};
