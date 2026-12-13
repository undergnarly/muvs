// Studio is the single writer for dates and cross-app IDs. The content service
// remains the owner of shoots, scripts, media, feedback and publications.
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const {randomUUID} = require('node:crypto');

const validId = value => typeof value === 'string' && /^[\w-]{1,128}$/.test(value);
const validDay = day => typeof day === 'string' && /^[12]\d{3}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;

module.exports = function planning({root, library, check, atomic}) {
  const router = express.Router();
  const file = path.join(root, 'planning.json');
  const archive = path.join(root, 'planning-history');
  const read = () => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8'))
    : {revision:0, links:[], events:[]};

  function event(form, id) {
    check(form && typeof form === 'object');
    const {title, day, time='', kind, collection='', track='', source=null, note='', status='auto'} = form;
    check(typeof title === 'string' && title.trim() && title.length<=220,'Укажи название до 220 знаков');
    check(typeof note === 'string' && note.length<=6000);
    check(['release','track','master','shoot','post','task'].includes(kind));
    check(['auto','done','todo'].includes(status));
    check(validDay(day) && typeof time==='string' && (!time || /^([01]\d|2[0-3]):[0-5]\d$/.test(time)), 'Проверь день и время');
    const db=library();
    check(collection==='' || db.collections.some(c=>c.id===collection),'Релиз не найден');
    check(track==='' || db.tracks.some(t=>t.id===track && t.collection===collection),'Выбери трек этого релиза');
    check(!['master','track'].includes(kind) || track, 'Выбери трек');
    check(kind!=='release' || collection || source?.kind==='release','Выбери релиз');
    check(source===null || (['release','track','idea','shoot','reel'].includes(source.kind) && validId(source.id)), 'Проверь связь с контентом');
    return {id, title:title.trim(), day, time, kind, collection, track, status, note:note.trim(),
      source:source && {kind:source.kind,id:source.id}};
  }

  // The revision covers the whole plan. Never replace another tab's changes.
  router.get('/', (_req,res)=>res.json(read()));
  router.patch('/', (req,res)=>{
    const old=read();
    const {revision, op, collection, release, item, id}=req.body||{};
    check(old.revision===revision,'План уже изменился. Обнови календарь и проверь изменения.',409);
    const next={...old, revision:old.revision+1, updated:new Date().toISOString()};
    if(op==='link'){
      check(library().collections.some(c=>c.id===collection),'Релиз не найден');
      check(release==='' || validId(release));
      check(!release || !old.links.some(l=>l.release===release && l.collection!==collection),
        'Эта карточка уже связана с другим релизом',409);
      next.links=[...old.links.filter(l=>l.collection!==collection),{collection,release}];
    } else if(op==='trackLink'){
      const {track,card}=req.body;
      check(library().tracks.some(t=>t.id===track&&t.collection===collection),'Трек не найден');
      check(validId(release)&&(card===''||validId(card)));
      const entries=old.trackLinks||[];
      check(!card||!entries.some(l=>l.release===release&&l.card===card&&l.track!==track),
        'У карточки уже есть трек. Сначала отвяжи его.',409);
      next.trackLinks=[...entries.filter(l=>l.release!==release||l.track!==track),{collection,track,release,card}];
    } else if(op==='add'){
      next.events=[...old.events,event(item,randomUUID())];
    } else {
      check(op==='edit' || op==='remove');
      check(old.events.some(e=>e.id===id),'Событие не найдено',404);
      next.events=op==='remove' ? old.events.filter(e=>e.id!==id)
        : old.events.map(e=>e.id===id ? event(item,id) : e);
    }
    fs.mkdirSync(archive,{recursive:true,mode:0o700});
    atomic(path.join(archive,old.revision+'.json'),old);
    atomic(file,next);
    if(next.revision>64){
      try{fs.rmSync(path.join(archive,(next.revision-65)+'.json'),{force:true});}
      catch{console.warn('Studio planning history rotation deferred');}
    }
    res.json(next);
  });
  return router;
};
