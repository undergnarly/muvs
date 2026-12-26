// Private texts have their own revisions, independent of Studio tracks and releases.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const validId = value => typeof value==='string' && uuid.test(value);
const regular = file => fs.lstatSync(file, {throwIfNoEntry:false})?.isFile() === true;
const validTitle = s => typeof s === 'string' && s.length <= 180 && s.trim() && !/[\r\n\0]/.test(s);
const validBpm = bpm => bpm===null || (Number.isFinite(bpm) && bpm>=1 && bpm<=999);
const validBeat = beat => typeof beat==='string' && beat.length<=1000 && !beat.includes('\0');
const validText = s => typeof s === 'string' && s.length <= 80000 && s.trim() && !s.includes('\0');
const documentLimit = 512*1024;
const isLyric = s => validText(s) && !/[\r\n\u2028\u2029]/.test(s) && !/^\[.{1,100}\]$/.test(s.trim());
const shortNote = s => typeof s==='string' && s.length<=2000 && !s.includes('\0');
const lineKeys = ['revision','index','text','ru','note','needsEdit'];
const validFields = a => a && typeof a==='object' && !Array.isArray(a) &&
  (a.ru===undefined || shortNote(a.ru)) && (a.note===undefined || shortNote(a.note)) &&
  (a.needsEdit==null || typeof a.needsEdit==='boolean');
const rows = text => text.split(/\r?\n/).map((text,index)=>({text,index})).filter(row=>isLyric(row.text));

// Twelve ticks per quarter keep straight and triplet subdivisions on the same integer grid.
const rhythmLimit = 4*60*60;
function validRhythm({bpm,origin,hits}) {
  return Number.isFinite(bpm) && bpm>=20 && bpm<=400 &&
    Number.isFinite(origin) && origin>=0 && origin<=rhythmLimit &&
    Array.isArray(hits) && hits.length<=8192 && hits.every((hit,i)=>{
      if (!Array.isArray(hit) || hit.length!==2) return false;
      const [tick,division]=hit;
      return Number.isSafeInteger(tick) && tick>=0 && (!i || tick>hits[i-1][0]) &&
        Number.isInteger(division) && division>=1 && division<=4 && tick%(12/division)===0 &&
        origin+tick*60/(12*bpm)<=rhythmLimit;
    });
}

// Match by text. Repeats must also occupy the same lyric positions, ignoring headings and blanks.
function links(source, target) {
  function positions(list) {
    const seen = new Map();
    list.forEach(({text},i)=>{
      const key = text.trim();
      if (!seen.has(key)) seen.set(key,[]);
      seen.get(key).push(i);
    });
    return seen;
  }
  const result = new Map(), to = positions(target);
  for (const [key,before] of positions(source)) {
    const after = to.get(key);
    if (before.length!==after?.length || (before.length>1 && before.some((p,i)=>p!==after[i]))) continue;
    before.forEach((p,i)=>result.set(source[p].index,target[after[i]].index));
  }
  return result;
}

// Interpolate along the original word starts, keeping the initial rest and the phrase end.
function retime(words,end,count) {
  return Array.from({length:count},(_,i)=>{
    const x=i*words.length/count, j=Math.floor(x);
    return words[j]+(x-j)*((words[j+1]??end)-words[j]);
  });
}

module.exports = function lyrics({root, check, atomic}) {
  const router = express.Router();
  const dir = path.join(root,'lyrics','data');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file = (id,ext='.json') => path.join(dir,id+ext);
  const paired = id => regular(file(id,'.rehearsal.json')) && regular(file(id,'.mp3'));
  function requireDocument(id) {
    check(validId(id) && regular(file(id)), 'Текст не найден', 404);
  }
  function read(fileName, limit) {
    check(fs.statSync(fileName).size <= limit,'Повреждён файл',500);
    return JSON.parse(fs.readFileSync(fileName,'utf8'));
  }
  function document(id) {
    const saved = read(file(id),documentLimit);
    const {title,text,revision,updatedAt,annotations,takeEdits} = saved;
    check(saved.id === id && validTitle(title) && validText(text) &&
      Number.isSafeInteger(revision) && revision > 0 &&
      typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)), 'Не удалось прочитать текст', 500);
    if (annotations) {
      const lines = text.split(/\r?\n/);
      check(Object.entries(annotations).every(([k,v])=>/^(0|[1-9]\d*)$/.test(k) && isLyric(lines[k]) &&
        validFields(v) && Object.keys(v).every(f=>['ru','note','needsEdit'].includes(f))),'Повреждены заметки',500);
    }
    return {id,title,text,revision,updatedAt,annotations,takeEdits};
  }
  function describe({id,title,text,revision,updatedAt,annotations}) {
    return {id,title,text,revision,updatedAt,annotations,rehearsal:paired(id)};
  }

  // Independent of text revisions so saving a groove never invalidates an open lyric editor.
  const rhythmFile = id => file(id,'.rhythm.json');
  function rhythm(id) {
    const target = rhythmFile(id);
    const stat = fs.lstatSync(target,{throwIfNoEntry:false});
    if (!stat) return {revision:0};
    const invalid = 'Не удалось прочитать ритм';
    check(stat.isFile(),invalid,500);
    const saved = read(target,documentLimit);
    check(saved && validRhythm(saved) && Number.isSafeInteger(saved.revision) && saved.revision>0 &&
      typeof saved.updatedAt==='string' && Number.isFinite(Date.parse(saved.updatedAt)),invalid,500);
    const {revision,bpm,origin,hits,updatedAt}=saved;
    return {revision,bpm,origin,hits,updatedAt};
  }
  router.get('/:id/rhythm',(req,res)=>{
    requireDocument(req.params.id);
    res.json(rhythm(req.params.id));
  });
  router.put('/:id/rhythm',(req,res)=>{
    const {id}=req.params;
    requireDocument(id);
    const previous=rhythm(id);
    check(req.body?.revision===previous.revision,'Ритм изменился на другом устройстве. Обнови запись.',409);
    check(validRhythm(req.body) && Object.keys(req.body).every(k=>['revision','bpm','origin','hits'].includes(k)),
      'Проверь темп, начало и позиции слогов');
    const {bpm,origin,hits}=req.body;
    const next={revision:previous.revision+1,bpm,origin,hits,updatedAt:new Date().toISOString()};
    atomic(rhythmFile(id),next);
    res.json(next);
  });

  const projectFile = id => file(id,'.project.json');
  function project(id) {
    check(validId(id) && regular(projectFile(id)),'Проект не найден',404);
    const saved = read(projectFile(id),documentLimit);
    const {title,bpm,beat,versionIds,revision,updatedAt} = saved;
    check(saved.id===id && validTitle(title) && validBpm(bpm) && validBeat(beat) &&
      Array.isArray(versionIds) && versionIds.every(validId) && new Set(versionIds).size===versionIds.length &&
      Number.isSafeInteger(revision) && revision>0 && typeof updatedAt==='string' &&
      Number.isFinite(Date.parse(updatedAt)),'Не удалось прочитать проект',500);
    return {id,title,bpm,beat,revision,updatedAt,versionIds};
  }
  function ids(entries,ext) {
    return entries.filter(entry=>entry.isFile() && entry.name.endsWith(ext))
      .map(entry=>entry.name.slice(0,-ext.length)).filter(validId);
  }
  const newest = (a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt) || a.id.localeCompare(b.id);
  router.get('/',(_req,res)=>{
    const entries = fs.readdirSync(dir,{withFileTypes:true});
    const items = ids(entries,'.json').map(id=>describe(document(id))).sort(newest);
    const projects = ids(entries,'.project.json').map(project).sort(newest);
    res.json({items,...(projects.length && {projects})});
  });

  function writeProject(previous,changes) {
    const next = {...(previous??{id:randomUUID(),versionIds:[]}),...changes,
      revision:(previous?.revision??0)+1,updatedAt:new Date().toISOString()};
    check(Buffer.byteLength(JSON.stringify(next))<=documentLimit,'Слишком много версий в проекте');
    atomic(projectFile(next.id),next);
    return next;
  }
  function metadata(body,previous) {
    const {title,bpm=previous?.bpm??null,beat=previous?.beat??''}=body||{};
    check(validTitle(title),'Укажи название проекта до 180 знаков');
    check(validBpm(bpm),'Укажи темп от 1 до 999 BPM или оставь поле пустым');
    check(validBeat(beat),'Описание бита до 1 000 знаков');
    check(Object.keys(body).every(k=>['title','bpm','beat'].includes(k) || (previous && k==='revision')));
    return {title:title.trim(),bpm,beat:beat.trim()};
  }
  function currentProject(req) {
    const previous = project(req.params.id);
    check(req.body?.revision===previous.revision,'Проект изменился. Обнови библиотеку и повтори.',409);
    return previous;
  }
  function append(previous,id) {
    return writeProject(previous,{versionIds:[...previous.versionIds,id]});
  }
  router.post('/projects',(req,res)=>{
    res.json({project:writeProject(null,metadata(req.body))});
  });
  router.put('/projects/:id',(req,res)=>{
    const previous = currentProject(req);
    res.json({project:writeProject(previous,metadata(req.body,previous))});
  });
  router.put('/projects/:id/versions',(req,res)=>{
    const previous = currentProject(req);
    const {versionId} = req.body;
    check(Object.keys(req.body).every(k=>k==='revision'||k==='versionId'));
    requireDocument(versionId);
    const entries = fs.readdirSync(dir,{withFileTypes:true});
    check(!ids(entries,'.project.json').some(id=>project(id).versionIds.includes(versionId)),
      'Версия уже в проекте',409);
    res.json({project:append(previous,versionId)});
  });

  // Read, compare and replace synchronously under the existing single Studio writer.
  function persist(doc,previous) {
    check(Buffer.byteLength(JSON.stringify(doc))<=documentLimit,'Слишком большой текст с заметками');
    if (previous) atomic(file(doc.id)+'.prev',previous);
    atomic(file(doc.id),doc);
    return describe(doc);
  }
  function current(req) {
    requireDocument(req.params.id);
    const previous = document(req.params.id);
    check(req.body?.revision === previous.revision,'Текст изменился на другом устройстве. Обнови библиотеку или сохрани копию.',409);
    return previous;
  }
  function draft(body, previous) {
    const {title,text} = body || {};
    check(validTitle(title),'Укажи название до 180 знаков');
    check(validText(text),'Добавь текст до 80 000 знаков');
    check(Object.keys(body).every(k=>k==='title'||k==='text'||(previous && k==='revision')));
    const id = previous?.id ?? randomUUID();
    const doc = {id,title:title.trim(),text,revision:(previous?.revision ?? 0)+1,updatedAt:new Date().toISOString()};
    if (previous?.annotations) {
      const moved = links(rows(previous.text),rows(text));
      const annotations = {};
      for (const [k,value] of Object.entries(previous.annotations)) {
        if (moved.has(+k)) annotations[moved.get(+k)] = value;
      }
      if (Object.keys(annotations).length) doc.annotations = annotations;
    }
    if (previous?.takeEdits) doc.takeEdits = previous.takeEdits;
    return doc;
  }
  function copyRehearsal(source,id,created) {
    const assets = ['.rehearsal.json','.mp3','.quiet.mp3'].filter(ext=>{
      const stat = fs.lstatSync(file(source.id,ext),{throwIfNoEntry:false});
      check(!stat || stat.isFile(),'Проверь файлы репетиции',409);
      return !!stat;
    });
    if (!assets.length) return;
    check(paired(source.id),'Не хватает файлов репетиции',409);
    playback(source,original(source.id));
    for (const ext of assets) {
      const from = file(source.id,ext), to = file(id,ext);
      // Audio is immutable. Copy the small timing snapshot independently.
      if (ext==='.rehearsal.json') fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
      else {
        try { fs.linkSync(from,to); }
        catch (err) {
          if (!['EMLINK','EXDEV','ENOTSUP','EPERM'].includes(err.code)) throw err;
          fs.copyFileSync(from,to,fs.constants.COPYFILE_EXCL);
        }
      }
      created.push(to);
    }
  }
  // Publish the project reference last. Roll back only files created for this new version.
  function addVersion(previous,doc,source) {
    const created = [];
    try {
      if (source) {
        const saved=rhythm(source.id);
        if (saved.revision) {
          atomic(rhythmFile(doc.id),{...saved,revision:1,updatedAt:doc.updatedAt});
          created.push(rhythmFile(doc.id));
        }
        copyRehearsal(source,doc.id,created);
      }
      const item = persist(doc);
      created.push(file(doc.id));
      return {item,project:append(previous,doc.id)};
    } catch (err) {
      for (const name of created.reverse()) fs.unlinkSync(name);
      throw err;
    }
  }
  router.post('/projects/:id/duplicate',(req,res)=>{
    const previous=currentProject(req);
    const {versionId,title}=req.body;
    check(Object.keys(req.body).every(k=>['versionId','revision','title'].includes(k)));
    check(validTitle(title),'Укажи название версии до 180 знаков');
    requireDocument(versionId);
    check(previous.versionIds.includes(versionId),'Эта версия не входит в проект',409);
    const source = document(versionId);
    const copy = {...source,id:randomUUID(),title:title.trim(),revision:1,updatedAt:new Date().toISOString()};
    res.json(addVersion(previous,copy,source));
  });
  router.post('/',(req,res)=>{
    if (req.body?.projectId===undefined) return res.json({item:persist(draft(req.body))});
    const {projectId,...body} = req.body;
    res.json(addVersion(project(projectId),draft(body)));
  });
  router.put('/:id',(req,res)=>{
    const previous=current(req);
    res.json({item:persist(draft(req.body,previous),previous)});
  });
  router.put('/:id/line',(req,res)=>{
    const previous = current(req);
    const {index,text} = req.body;
    const chunks = previous.text.split(/(\r?\n)/);
    check(Number.isSafeInteger(index) && index>=0 && isLyric(chunks[index*2]),'Выбери строку текста');
    check(isLyric(text),'Введи одну непустую строку без заголовка');
    check(Object.keys(req.body).every(k=>lineKeys.includes(k)) && validFields(req.body),'Проверь перевод и заметку');
    chunks[index*2] = text;
    const doc = {...previous,text:chunks.join(''),revision:previous.revision+1,updatedAt:new Date().toISOString()};
    check(validText(doc.text),'Не больше 80 000 знаков в тексте');
    const annotations = {...previous.annotations};
    const {ru='',note='',needsEdit} = {...annotations[index],...req.body};
    const fields = {};
    if (ru.trim()) fields.ru = ru;
    if (note.trim()) fields.note = note;
    // False is an explicit approval. Null clears the decision.
    if (needsEdit!=null) fields.needsEdit = needsEdit;
    if (Object.keys(fields).length) annotations[index] = fields;
    else delete annotations[index];
    doc.annotations = Object.keys(annotations).length ? annotations : undefined;

    let score;
    if (paired(doc.id)) {
      const base = original(doc.id);
      const slot = playback(previous,base).lines.findIndex(line=>line.index===index);
      if (slot>=0) {
        const edits = {...previous.takeEdits};
        if (text===base.lines[slot].text) delete edits[slot];
        else edits[slot] = text;
        doc.takeEdits = Object.keys(edits).length ? edits : undefined;
      }
      score = playback(doc,base);
    }
    res.json({item:persist(doc,previous),score});
  });

  // Keep the original take immutable. Single-line corrections live in the versioned draft.
  function rehearsal(id) {
    requireDocument(id);
    check(paired(id),'Репетиция недоступна',404);
  }
  function original(id) {
    const {duration,bpm,lines,parts} = read(file(id,'.rehearsal.json'),2*1024*1024);
    const invalid = 'Неверная разметка';
    check(Number.isFinite(duration) && duration>0 && Number.isFinite(bpm) && bpm>0 &&
      Array.isArray(lines) && lines.length && Array.isArray(parts) && parts.length,invalid,500);
    const cues = lines.map(({t,end,text,c,words},i)=>{
      check(Number.isFinite(t) && Number.isFinite(end) && t>=0 && end>t && end<=duration &&
        (!i || t>=lines[i-1].end) && validText(text) &&
        Number.isInteger(c) && c>=0 && c<parts.length && i>=parts[c].first && t>=parts[c].t,invalid,500);
      // Validate the recorded starts before applying any corrections.
      if (words !== undefined) {
        check(Array.isArray(words) && words.length===text.trim().split(/\s+/).length &&
          words.every((start,j)=>Number.isFinite(start) && start>=t && start<end &&
            (j===0 || start>words[j-1])),invalid,500);
      }
      return {t,end,text,c,words};
    });
    const sections = parts.map(({t,name,ru,first},i)=>{
      check(Number.isFinite(t) && t>=0 && (!i || t>parts[i-1].t) && validTitle(name) && validTitle(ru) &&
        Number.isInteger(first) && lines[first]?.c===i && (i ? first>parts[i-1].first : first===0),invalid,500);
      return {t,name,ru,first};
    });
    const quiet = regular(file(id,'.quiet.mp3'));
    return {duration,bpm,lines:cues,parts:sections,...(quiet && {quiet:true})};
  }
  function playback(doc,base) {
    const cues = base.lines.map((line,index)=>{
      const text = doc.takeEdits?.[index] ?? line.text;
      const cue = {...line,index,text};
      if (text!==line.text && line.words) {
        const count = text.trim().split(/\s+/).length;
        if (count!==line.words.length) {
          cue.words = retime(line.words,line.end,count);
          check(cue.words.every((t,j)=>t<line.end && (!j || t>cue.words[j-1])),'Слишком много слов для фразы');
          cue.approximate = true;
        }
      }
      return cue;
    });
    const linked = links(cues,rows(doc.text));
    for (const cue of cues) cue.index = linked.get(cue.index) ?? null;
    return {...base,revision:doc.revision,lines:cues};
  }
  router.get('/:id/rehearsal',(req,res)=>{
    const {id} = req.params;
    rehearsal(id);
    res.json(playback(document(id),original(id)));
  });
  const stream = ext => (req,res,next)=>{
    rehearsal(req.params.id);
    const audio = file(req.params.id,ext);
    check(regular(audio),'Запись недоступна',404);
    res.set({'Content-Type':'audio/mpeg','Content-Security-Policy':"default-src 'none'; sandbox"});
    res.sendFile(audio,{cacheControl:false,lastModified:false,acceptRanges:true},err=>{
      if (!err || res.headersSent) return;
      if (err.status===416 && err.headers?.['Content-Range']) res.set('Content-Range',err.headers['Content-Range']);
      next(Object.assign(new Error('Запись недоступна'),{status:err.status || 500}));
    });
  };
  router.get('/:id/audio',stream('.mp3'));
  router.get('/:id/audio/quiet',stream('.quiet.mp3'));
  return router;
};
