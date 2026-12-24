// Private texts have their own revisions, independent of Studio tracks and releases.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const regular = file => fs.lstatSync(file, {throwIfNoEntry:false})?.isFile() === true;
const validTitle = s => typeof s === 'string' && s.length <= 180 && s.trim() && !/[\r\n\0]/.test(s);
const validText = s => typeof s === 'string' && s.length <= 80000 && s.trim() && !s.includes('\0');

module.exports = function lyrics({root, check, atomic}) {
  const router = express.Router();
  const dir = path.join(root,'lyrics','data');
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file = (id,ext='.json') => path.join(dir,id+ext);
  const paired = id => regular(file(id,'.rehearsal.json')) && regular(file(id,'.mp3'));
  function requireDocument(id) {
    check(uuid.test(id) && regular(file(id)), 'Текст не найден', 404);
  }
  function read(fileName, limit) {
    check(fs.statSync(fileName).size <= limit,'Повреждён файл',500);
    return JSON.parse(fs.readFileSync(fileName,'utf8'));
  }
  function document(id) {
    const saved = read(file(id),512*1024);
    const {title,text,revision,updatedAt} = saved;
    check(saved.id === id && validTitle(title) && validText(text) &&
      Number.isSafeInteger(revision) && revision > 0 &&
      typeof updatedAt === 'string' && Number.isFinite(Date.parse(updatedAt)), 'Не удалось прочитать текст', 500);
    return {id,title,text,revision,updatedAt};
  }
  const describe = doc => ({...doc,rehearsal:paired(doc.id)});

  router.get('/',(_req,res)=>{
    const items = fs.readdirSync(dir,{withFileTypes:true})
      .filter(entry=>entry.isFile() && entry.name.endsWith('.json') && uuid.test(entry.name.slice(0,-5)))
      .map(entry=>describe(document(entry.name.slice(0,-5))));
    items.sort((a,b)=>Date.parse(b.updatedAt)-Date.parse(a.updatedAt) || a.id.localeCompare(b.id));
    res.json({items});
  });

  // Read, compare and replace synchronously under the existing single Studio writer.
  function save(body, previous) {
    const {title,text} = body || {};
    check(validTitle(title),'Укажи название до 180 знаков');
    check(validText(text),'Добавь текст до 80 000 знаков');
    check(Object.keys(body).every(k=>k==='title'||k==='text'||(previous && k==='revision')));
    const id = previous?.id ?? randomUUID();
    const doc = {id,title:title.trim(),text,revision:(previous?.revision ?? 0)+1,updatedAt:new Date().toISOString()};
    if (previous) atomic(file(id)+'.prev',previous);
    atomic(file(id),doc);
    return describe(doc);
  }
  router.post('/',(req,res)=>res.json({item:save(req.body)}));
  router.put('/:id',(req,res)=>{
    requireDocument(req.params.id);
    const previous = document(req.params.id);
    check(req.body?.revision === previous.revision,'Текст изменился на другом устройстве. Обнови библиотеку или сохрани копию.',409);
    res.json({item:save(req.body,previous)});
  });

  // Timing and recording travel together. Editing a draft must never retime the take.
  function rehearsal(id) {
    requireDocument(id);
    check(paired(id),'Репетиция недоступна',404);
  }
  router.get('/:id/rehearsal',(req,res)=>{
    rehearsal(req.params.id);
    const {duration,bpm,lines,parts} = read(file(req.params.id,'.rehearsal.json'),2*1024*1024);
    const invalid = 'Неверная разметка';
    check(Number.isFinite(duration) && duration>0 && Number.isFinite(bpm) && bpm>0 &&
      Array.isArray(lines) && lines.length && Array.isArray(parts) && parts.length,invalid,500);
    const cues = lines.map(({t,end,text,c,words},i)=>{
      check(Number.isFinite(t) && Number.isFinite(end) && t>=0 && end>t && end<=duration &&
        (!i || t>=lines[i-1].end) && validText(text) &&
        Number.isInteger(c) && c>=0 && c<parts.length && i>=parts[c].first && t>=parts[c].t,invalid,500);
      // Optional absolute starts let a phrase begin after a rest. Never infer or stretch them.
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
    const quiet = regular(file(req.params.id,'.quiet.mp3'));
    res.json({duration,bpm,lines:cues,parts:sections,...(quiet && {quiet:true})});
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
