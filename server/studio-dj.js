const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');
const {isDeepStrictEqual} = require('node:util');
const {audioKind, analyzeAudio} = require('./dubplates');

const idFormat = /^[a-zA-Z0-9_-]{1,64}$/;
const digest = /^[a-f0-9]{64}$/;
const types = {mp3:'audio/mpeg', wav:'audio/wav', flac:'audio/flac'};
const read = file => JSON.parse(fs.readFileSync(file,'utf8'));

// Mounted after the Studio session and same-origin checks. No audio or mix
// data belongs to the public releases, Pad Take, or the EP review database.
module.exports = function dj({root,library,check,atomic,checksum,header}) {
  const router = express.Router();
  const home = path.join(root,'dj');
  const data = path.join(home,'data');
  const mixes = path.join(data,'mixes');
  const media = path.join(data,'media');
  const staging = path.join(home,'incoming');
  for (const dir of [mixes,media,staging]) fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const upload = multer({dest:staging, limits:{files:1,fields:0,fileSize:96*1024*1024}});
  const meta = hash => path.join(media,hash+'.json');
  const audio = hash => path.join(media,hash);
  function text(v,max,required=false) {
    check(typeof v==='string' && v.length<=max && (!required || v.trim()),'Проверь названия и длину полей');
    return v.trim();
  }
  function id(v) {
    check(typeof v==='string' && idFormat.test(v),'Неверный номер записи');
    return v;
  }
  function number(v,min,max,integer=false) {
    check(Number.isFinite(v) && v>=min && v<=max && (!integer||Number.isInteger(v)),'Проверь темп, время и такты');
    return v;
  }
  function link(v) {
    if (!v) return '';
    const url = text(v,1500);
    check(URL.canParse(url) && ['http:','https:'].includes(new URL(url).protocol),'Нужна полная ссылка на трек');
    return url;
  }
  function sanitize(input,db) {
    const hashes = new Set(db.tracks.flatMap(t=>t.versions.flatMap(v=>[v.media,v.masterPreview?.media])));
    const slotIds = new Set();
    check(!input.collection || db.collections.some(c=>c.id===input.collection),'Нет такого релиза');
    check(Array.isArray(input.slots) && input.slots.length<=180,'В одном миксе до 180 позиций');
    const slots = input.slots.map(s=>{
      check(s && !slotIds.has(id(s.id)) && typeof s.locked==='boolean','Проверь позиции сета');
      check((s.needsMore===undefined||typeof s.needsMore==='boolean')&&!(s.needsMore&&s.locked),
        'Для нового поиска сначала сними подтверждение');
      slotIds.add(s.id);
      check(Array.isArray(s.choices) && s.choices.length>0 && s.choices.length<=32,'На позиции от 1 до 32 вариантов');
      const ids = new Set();
      const choices = s.choices.map(c=>{
        check(c && !ids.has(id(c.id)),'Проверь варианты треков');
        ids.add(c.id);
        const source = c.source || '';
        const media = c.media || '';
        check(typeof media==='string' && ((!source && !media) || (digest.test(media) &&
          (source==='dj' ? fs.existsSync(meta(media)) : source==='studio' && hashes.has(media)))),
          'Аудио недоступно в Studio. Обнови библиотеку.');
        return {id:c.id, artist:text(c.artist,120,true), title:text(c.title,220,true), source, media,
          bpm:number(c.bpm,0,400), key:text(c.key,60), energy:number(c.energy,0,5,true),
          seek:number(c.seek,0,7200), duration:number(c.duration,0,7200), note:text(c.note,1600),
          url:link(c.url), reference:link(c.reference)};
      });
      check(ids.has(s.pick),'Выбери рабочий вариант');
      return {id:s.id, ...(s.needsMore?{needsMore:true}:{}), locked:s.locked, pick:s.pick,
        ...(s.tempo==null || s.tempo==='' ? {} : {tempo:number(s.tempo,40,300)}), bars:number(s.bars,0,2048,true),
        mood:text(s.mood,70), note:text(s.note,1600), choices};
    });
    return {id:id(input.id), name:text(input.name,100,true), collection:input.collection||'',
      bpm:number(input.bpm,40,300), target:number(input.target,1,600), slots};
  }

  router.get('/',(req,res)=>{
    const list = fs.readdirSync(mixes).filter(f=>/^[a-zA-Z0-9_-]{1,64}\.json$/.test(f)).map(f=>read(path.join(mixes,f)));
    const assets = fs.readdirSync(media).filter(f=>/^[a-f0-9]{64}\.json$/.test(f)).map(f=>read(path.join(media,f)));
    res.json({mixes:list.sort((a,b)=>b.updated.localeCompare(a.updated)),assets});
  });
  router.put('/:id',(req,res)=>{
    const input = req.body?.mix;
    check(input && id(input.id)===req.params.id);
    check(Buffer.byteLength(JSON.stringify(input))<=1200000,'Слишком большой микс');
    const file = path.join(mixes,input.id+'.json');
    const prev = fs.existsSync(file) ? read(file) : null;
    const rev = prev?.revision||0;
    check(rev===input.revision,'Микс изменился в другой вкладке. Обнови или сохрани свою копию.',409);
    const mix = sanitize(input,library());
    // An unlock must be an explicit, separate write. Reordering and timing
    // edits are safe because the commitment is attached to the recording.
    for (const old of prev?.slots||[]) {
      if (!old.locked) continue;
      const s = mix.slots.find(x=>x.id===old.id);
      check(s && (s.locked || req.body.unlock===s.id) && s.pick===old.pick &&
        isDeepStrictEqual(s.choices.find(c=>c.id===s.pick),old.choices.find(c=>c.id===old.pick)),
        'Сначала сними подтверждение с выбранного трека',409);
    }
    mix.revision = rev+1;
    mix.updated = new Date().toISOString();
    if (prev) atomic(file+'.prev',prev);
    atomic(file,mix);
    res.json(mix);
  });
  router.post('/media',upload.single('audio'),async(req,res)=>{
    const f = req.file;
    check(f,'Выбери аудиофайл');
    try {
      const buf = await header(f.path);
      const kind = buf.toString('ascii',0,4)==='fLaC' ? 'flac' : audioKind(buf);
      check(kind,'Нужен MP3, WAV или FLAC',415);
      const hash = await checksum(f.path);
      if (fs.existsSync(meta(hash))) return res.json(read(meta(hash)));
      let info;
      try { info = await analyzeAudio(require('ffmpeg-static'),kind,f.path); }
      catch { check(false,'Не удалось прочитать аудио. Проверь формат и длину трека.',422); }
      const item = {media:hash,type:types[kind],duration:info.duration,wave:info.peaks.map(p=>Math.round(p*100))};
      if (!fs.existsSync(audio(hash))) fs.renameSync(f.path,audio(hash));
      atomic(meta(hash),item);
      res.json(item);
    } finally { fs.rmSync(f.path,{force:true}); }
  });
  router.get('/media/:hash',(req,res)=>{
    const h = req.params.hash;
    check(digest.test(h) && fs.existsSync(meta(h)),'Нет такого аудио',404);
    res.set({'Content-Type':read(meta(h)).type,'Content-Security-Policy':"default-src 'none'; sandbox"});
    res.sendFile(audio(h),{cacheControl:false});
  });
  return router;
};
