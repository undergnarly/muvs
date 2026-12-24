const express = require('express');
const path = require('node:path');

function inboxRouter({dataDir, requireAdmin}) {
  const router = express.Router();
  let database;
  function db() {
    if (!database) {
      const {DatabaseSync} = require('node:sqlite');
      database = new DatabaseSync(dataDir ? path.join(dataDir,'enquiries.sqlite') : ':memory:');
      database.exec(`CREATE TABLE IF NOT EXISTS inbox (
        id TEXT PRIMARY KEY, created INTEGER, project TEXT, email TEXT, message TEXT,
        handled INTEGER NOT NULL DEFAULT 0
      )`);
    }
    return database;
  }
  const limits = new Map();
  let until = 0;
  const failed = res => res.status(503).json({error:'Unavailable'});
  router.post('/', express.json({limit:'8kb'}), (req,res) => {
    if (req.get('origin') !== req.protocol+'://'+req.get('host') || !req.is('application/json')) return res.sendStatus(403);
    const now = Date.now();
    if (now > until) { limits.clear(); until = now + 600000; }
    if (limits.size >= 2000 || (limits.get(req.ip) || 0) >= 6) return res.sendStatus(429);
    limits.set(req.ip,(limits.get(req.ip)||0)+1);
    const {id,project,email,message,company} = req.body || {};
    if (company || ![id,project,email,message].every(x=>typeof x==='string')
        || !/^[0-9a-f-]{36}$/.test(id) || !project.trim() || project.length>140
        || email.length>254 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)
        || !message.trim() || message.length>1000) return res.sendStatus(400);
    try {
      const result = db().prepare('INSERT OR IGNORE INTO inbox(id,created,project,email,message) VALUES(?,?,?,?,?)')
        .run(id,now,project.trim(),email.trim(),message.trim());
      if (!result.changes && !db().prepare('SELECT 1 FROM inbox WHERE id=? AND email=? AND message=? AND project=?')
        .get(id,email.trim(),message.trim(),project.trim())) return res.sendStatus(409);
      return res.status(201).json({saved:true});
    } catch { return failed(res); }
  });
  router.use(requireAdmin);
  router.get('/',(req,res)=>{
    try {
      const offset = Math.max(0,parseInt(req.query.offset,10)||0);
      const counts = db().prepare('SELECT count(*) AS total,count(*) FILTER(WHERE handled=0) AS unread FROM inbox').get();
      const rows = db().prepare('SELECT * FROM inbox ORDER BY created DESC LIMIT 25 OFFSET ?').all(offset);
      res.json({...counts,rows});
    } catch { failed(res); }
  });
  router.patch('/:id',express.json(),(req,res)=>{
    if (typeof req.body?.handled !== 'boolean') return res.sendStatus(400);
    try {
      const row = db().prepare('UPDATE inbox SET handled=? WHERE id=?').run(Number(req.body.handled),req.params.id);
      res.sendStatus(row.changes?204:404);
    } catch { failed(res); }
  });
  router.delete('/:id',(req,res)=>{
    try {
      const row = db().prepare('DELETE FROM inbox WHERE id=?').run(req.params.id);
      res.sendStatus(row.changes?204:404);
    } catch { failed(res); }
  });
  return router;
}
module.exports = { inboxRouter };
