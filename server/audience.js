const express = require('express');
const { createHash } = require('node:crypto');
const path = require('node:path');

const DAY = 86400000;
const dayKey = time => new Date(time + 8 * 3600000).toISOString().slice(0, 10); // Bali
const fields = new Set(['arrival','visit','view','detail','screen','external','brief','telegram','social',
  'start','listen10','listen30','listen60','seconds','complete','skip','skip10','skip30','skipTime',
  'gameOpen','gameReady','gamePlay','gameFinal','mixVideo','submitted']);
const sources = new Set(['direct','instagram','facebook','telegram','google','youtube','soundcloud','bandcamp','referral','other']);
const validId = /^[a-z0-9_-]{1,80}$/i;
const digest = id => createHash('sha256').update(id).digest('hex').slice(0, 32);

function createAudienceStore(filename) {
  // Public navigation must still work if an optional reporting database is unavailable.
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS totals(
      day TEXT, browser TEXT, event TEXT, subject TEXT, source TEXT, campaign TEXT, lang TEXT,
      count INTEGER NOT NULL,
      PRIMARY KEY(day,browser,event,subject,source,campaign,lang)
    ) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS by_browser ON totals(browser);`);
  const save = db.prepare(`INSERT INTO totals VALUES (?,?,?,?,?,?,?,?)
    ON CONFLICT DO UPDATE SET count = count + excluded.count`);
  let purged;
  function expire(now) {
    const today = dayKey(now);
    if (today !== purged) {
      db.prepare('DELETE FROM totals WHERE day < ?').run(dayKey(now - 29 * DAY));
      purged = today;
    }
  }
  return {
    record(id, rows, now = Date.now()) {
      expire(now);
      const key = digest(id);
      db.exec('BEGIN');
      try {
        for (const r of rows) save.run(dayKey(now),key,r.event,r.subject,r.source,r.campaign,r.lang,r.value);
        db.exec('COMMIT');
      } catch (err) { db.exec('ROLLBACK'); throw err; }
    },
    forget(id) { db.prepare('DELETE FROM totals WHERE browser = ?').run(digest(id)); },
    snapshot(days, now = Date.now()) {
      expire(now);
      const since = dayKey(now - (days - 1) * DAY);
      const query = (dimension = '') => db.prepare(`SELECT event, ${dimension ? dimension + ',' : ''}
        SUM(count) AS total, COUNT(DISTINCT browser) AS people FROM totals WHERE day >= ?
        GROUP BY event${dimension ? ', ' + dimension : ''} ORDER BY total DESC`).all(since);
      return { since, through: dayKey(now), totals: query(), subjects: query('subject'),
        daily: query('day'), acquisition: query('source, campaign'), languages: query('lang') };
    },
    close() { db.close(); },
  };
}

function publicSubjects(data) {
  const ids = new Set(['site','home','code','about','music','mixes','veiled-game','news','lecture','lecture-text',
    'instagram','telegram','soundcloud','bandcamp','github','youtube','spotify']);
  for (const group of ['releases','projects','mixes']) {
    for (const item of data[group] || []) {
      if (item.active === false) continue;
      const id = String(item.slug || item.title || item.id).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g,'');
      ids.add(id);
      if (group === 'releases') for (const track of item.tracks || []) {
        if (track?.id != null) ids.add(String(track.id));
      }
    }
  }
  return ids;
}

function cleanRows(body, data) {
  const { source, campaign, lang, events } = body;
  if (!Array.isArray(events) || !events.length || events.length > 20) return [];
  const subjects = publicSubjects(data);
  return events.flatMap(r => {
    if (!fields.has(r?.event) || typeof r.subject !== 'string' || !validId.test(r.subject) || !subjects.has(r.subject)) return [];
    const measured = r.event === 'seconds' || r.event === 'skipTime';
    if (measured && (!Number.isSafeInteger(r.value) || r.value < 0 || r.value > 14400)) return [];
    return [{ event: r.event, subject: r.subject, value: measured ? r.value : 1,
      source: sources.has(source) ? source : 'other', lang: lang === 'ru' ? 'ru' : 'en',
      campaign: typeof campaign === 'string' && /^[a-z0-9_-]{1,36}$/i.test(campaign) ? campaign : '' }];
  });
}

function audienceRouter({ dataDir, requireAdmin, hasAdminSession, getPublicData, store }) {
  const router = express.Router();
  const limits = new Map();
  let reset = 0;
  function db() {
    store ||= createAudienceStore(path.join(dataDir,'audience.sqlite'));
    return store;
  }
  router.get('/', requireAdmin, (req,res) => {
    const days = [1,7,30].includes(Number(req.query.days)) ? Number(req.query.days) : 7;
    try { res.json(db().snapshot(days)); }
    catch { res.status(503).json({ error: 'Audience report unavailable' }); }
  });
  router.post('/', express.json({ limit: '5kb' }), (req,res) => {
    const now = Date.now();
    if (now >= reset) { limits.clear(); reset = now + 60000; }
    if (!req.is('application/json') || req.get('origin') !== req.protocol + '://' + req.get('host')) return res.sendStatus(403);
    const id = req.body?.id;
    if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) return res.sendStatus(400);
    // Only an in-memory, one-minute throttle. Never persist network addresses.
    const key = req.ip;
    if (limits.size >= 5000 || (limits.get(key) || 0) >= 180) return res.sendStatus(429);
    limits.set(key, (limits.get(key) || 0) + 1);
    try {
      if (req.body.forget === true) {
        db().forget(id);
        return res.sendStatus(204);
      }
      if (hasAdminSession(req) || req.get('DNT') === '1' || req.get('Sec-GPC') === '1'
          || /bot\b|crawler|spider|lighthouse|headlesschrome|preview|facebookexternalhit/i.test(req.get('user-agent') || '')) return res.sendStatus(204);
      const rows = cleanRows(req.body, getPublicData());
      if (!rows.length) return res.sendStatus(400);
      db().record(id,rows);
      res.sendStatus(204);
    } catch { res.sendStatus(503); }
  });
  return router;
}

module.exports = { audienceRouter, createAudienceStore, cleanRows };
