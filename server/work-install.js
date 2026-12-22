'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '1566d595cfeac6e39d1be64461741428688886719fc6b695241d9a2ab7be4e73';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV5 ||
      Date.now() > Date.parse('2026-12-22T13:05Z') ||
      hash(req.get('X-Work-Delivery') || '') !==
        '364f785e61fb15aeb714247700d803632f6ee0be82707cc04c8bd110206b7b73'
    )
      return res.sendStatus(404);
    next();
  };
  const load = () => {
    good(fs.existsSync(file), 'First supply manifest', 409);
    const b = fs.readFileSync(file);
    good(hash(b) === fingerprint);
    return JSON.parse(b);
  };
  const part = (h) => path.join(assets, '.pending-' + h);
  function pos(h) {
    if (fs.existsSync(path.join(assets, h))) return -1;
    return fs.existsSync(part(h)) ? fs.statSync(part(h)).size : 0;
  }
  api.put('/deliver-sound-v5', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound-v5/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
    const { hash: h, offset } = req.params;
    const limit = load().files[h];
    good(/^[a-f0-9]{64}$/.test(h) && Number.isInteger(limit));
    good(!started.has(h) && pos(h) === Number(offset) && Number(offset) >= 0, 'Resume', 409);
    good(Buffer.isBuffer(req.body) && req.body.length > 0 && Number(offset) + req.body.length <= limit);
    const temp = part(h);
    started.add(h);
    try {
      fs.appendFileSync(temp, req.body, { mode: 0o600 });
      if (pos(h) === limit) {
        const dig = createHash('sha256');
        for await (const chunk of fs.createReadStream(temp)) dig.update(chunk);
        if (dig.digest('hex') !== h) {
          fs.unlinkSync(temp);
          return res.sendStatus(422);
        }
        fs.renameSync(temp, path.join(assets, h));
      }
      res.json({ offset: pos(h) });
    } finally {
      started.delete(h);
    }
  });
  api.post('/deliver-sound-v5', allowed, (req, res) => {
    const m = load();
    good(
      m.state.slug === 'ingredient-sound' &&
        fs.existsSync(project) &&
        Object.keys(m.files).every((h) => pos(h) === -1),
      'Incomplete',
      409,
    );
    const p = JSON.parse(fs.readFileSync(project, 'utf8'));
    const d = m.state;
    const originals = p.tracks.filter((t) => t.shared);
    const byScene = (scene) => originals.find((v) => v.scene === scene);
    const pending = d.tracks;
    good(
      p.slug === d.slug && p.soundV4 && !p.soundV5 && p.share && p.downloads && p.reviewButtons &&
      p.plan === d.before && pos(d.plan) === -1 && p.tracks.length === 7 &&
      originals.length === 3 && originals.every((t) => d.prior.some((v) =>
        v.id === t.id && v.file === t.file && v.series === t.series && v.number === t.number)) &&
      d.files.every((f) => pos(f.file) === -1 && !p.files.some((v) => v.id === f.id)) &&
      pending.map((t) => t.scene).join() === '5,6' && byScene('M') &&
      new Set(pending.map((t) => t.id)).size === 2 &&
      pending.every((t) => t.shared === true && t.mime === 'audio/mpeg' && pos(t.file) === -1 &&
        !p.tracks.some((v) => v.id === t.id) && byScene(t.scene)?.series === t.series &&
        byScene(t.scene).number + 1 === t.number && t.duration > byScene(t.scene).duration &&
        d.files.some((f) => f.id === t.wav && f.file === t.wavDigest && pos(f.file) === -1)) &&
      d.questions.every((q) => p.questions.some((v) => v.id === q.id && v.clip === q.clip)) &&
      p.comments.filter((c) => d.done.includes(c.id) && c.track === byScene('5').id &&
        !c.private && !c.staff && !c.approved).length === 5,
      'Project changed', 409,
    );
    const museum = byScene('M');
    const history = (x) => JSON.stringify([x.comments, x.listen?.marks, x.state,
      x.tasks.map((t) => t.done), x.share, x.quickOwners]);
    for (const c of p.comments) if (d.done.includes(c.id)) c.done = true;
    const before = history(p);
    for (const t of pending) {
      const prev = byScene(t.scene);
      prev.shared = false;
      prev.planRef ||= p.plan;
      t.planRef = d.plan;
      const cur = p.listen?.cursor;
      if (cur && cur.track === prev.id && Number.isFinite(cur.at)) {
        cur.at += d.shifts[prev.id].reduce((n, [from, add]) => n + (cur.at > from ? add : 0), 0);
        cur.track = t.id;
      }
    }
    for (const [prev, next] of d.tasks) {
      const task = p.tasks.find((t) => t.text === prev);
      if (task) task.text = next;
    }
    p.files.push(...d.files);
    p.tracks.splice(p.tracks.indexOf(museum), 0, ...pending);
    p.questions = d.questions;
    p.plan = d.plan;
    if (p.description === d.beforeDesc) p.description = d.description;
    p.soundV5 = true;
    save(p);
    fs.unlinkSync(file);
    const q = JSON.parse(fs.readFileSync(project, 'utf8'));
    res.status(201).json({
      enabled: !!q.share && q.downloads && q.reviewButtons,
      count: q.tracks.filter((t) => t.shared).length,
      old: q.tracks.filter((t) => !t.shared).length,
      preserved: before === history(q),
      done: q.comments.filter((c) => d.done.includes(c.id) && c.done).length,
      assets: d.files.filter((f) => q.files.some((g) => g.id === f.id && g.file === f.file)).length,
      bytes: Object.keys(m.files).reduce((n, h) => n + fs.statSync(path.join(assets, h)).size, 0),
    });
  });
};
