const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const {DatabaseSync} = require('node:sqlite');

const stages = ['Визит','Проверить','К письму','Отправлено','Разговор','Встреча','Предложение','Сделка','Не писать'];

module.exports = function findWork({dataDir,requireAdmin}) {
  const router = express.Router();
  const file = path.join(dataDir,'find-work.json');
  let db;
  function current() {
    const data = JSON.parse(fs.readFileSync(file,'utf8'));
    if (!Array.isArray(data.leads)) throw Error('Missing leads');
    if (!db) {
      const storage = new DatabaseSync(path.join(dataDir,'find-work.sqlite'));
      storage.exec('CREATE TABLE IF NOT EXISTS visits (seq INTEGER PRIMARY KEY, id TEXT NOT NULL, stage TEXT, note TEXT, day TEXT, logged TEXT)');
      db = storage;
    }
    return data;
  }
  router.use((req,res,next)=>{res.set('Cache-Control','private, no-store'); next();},requireAdmin);
  router.get('/',(req,res)=>{
    try {
      const snapshot = current();
      const visits = db.prepare('SELECT * FROM visits ORDER BY seq DESC').all();
      res.json({...snapshot,stages,visits});
    } catch { res.status(503).json({error:'Report unavailable'}); }
  });
  router.post('/:id',express.json({limit:'8kb'}),(req,res)=>{
    if (!req.is('application/json') || req.get('origin') !== req.protocol+'://'+req.get('host')) return res.sendStatus(403);
    const {stage,note,day,version} = req.body || {};
    if (!stages.includes(stage) || typeof note !== 'string' || note.length>600 || !Number.isSafeInteger(version) ||
        typeof day !== 'string' || (day && (!/^20\d\d-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)) ||
          new Date(day).toISOString().slice(0,10)!==day))) return res.sendStatus(400);
    const id=req.params.id;
    try {
      const lead=current().leads.find(item=>item.id===id);
      if (!lead) return res.sendStatus(404);
      const result=db.prepare(`INSERT INTO visits(id,stage,note,day,logged)
        SELECT ?,?,?,?,? WHERE COALESCE((SELECT max(seq) FROM visits WHERE id=?),0)=?`)
        .run(id,stage,note.trim(),day,new Date().toISOString(),id,version);
      if (!result.changes) return res.sendStatus(409);
      res.status(201).json(db.prepare('SELECT * FROM visits WHERE seq=?').get(result.lastInsertRowid));
    } catch { res.sendStatus(503); }
  });
  return router;
};
