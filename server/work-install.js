'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = 'f38706936707736e7efe23b01017672cd492fdd9e1b326ad3b8b24d61873001e';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV8W ||
      Date.now() > Date.parse('2026-12-22T17:35Z') ||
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
  api.put('/deliver-sound-v8w', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound-v8w/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v8w', allowed, (req, res) => {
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
    const predecessor = (v) => originals.find((x) => x.scene === v.scene);
    const history = (item) => JSON.stringify([item.comments, item.listen?.marks, item.state,
      item.tasks.slice(0, existing).map((a) => [a.id, a.done]),
      item.quickOwners, item.share, item.reviewButtons, item.downloads]);
    const existing = p.tasks.length;
    good(
      p.slug === d.slug && p.soundV7U && !p.soundV8W && p.share && p.downloads && p.reviewButtons &&
      p.plan === d.before && pos(d.plan) === -1 && p.tracks.length === 12 &&
      originals.length === 5 && originals.every((x) => d.prior.some((v) =>
        v.id === x.id && v.file === x.file && v.series === x.series && v.number === x.number)) &&
      d.files.every((f) => pos(f.file) === -1 && !p.files.some((v) => v.id === f.id)) &&
      d.tracks.length === 2 && d.order.length === 6 && new Set(d.order).size === 6 &&
      d.tracks.every((t) => t.shared === true && t.mime === 'audio/mpeg' && pos(t.file) === -1 &&
        d.order.includes(t.id) && !p.tracks.some((v) => v.id === t.id) &&
        (predecessor(t) ? t.series === predecessor(t).series && t.number === predecessor(t).number + 1 :
          t.number === 1 && !p.tracks.some((v) => v.series === t.series)) &&
        d.files.some((f) => f.id === t.wav && f.file === t.wavDigest && pos(f.file) === -1)) &&
      p.questions.every((q) => d.questions.some((v) => v.id === q.id && v.clip === q.clip)) &&
      d.questions.length === 7 && d.questions.every((v) => d.order.includes(v.track)),
      'Project changed', 409,
    );
    const before = history(p);
    for (const t of d.tracks) {
      t.planRef = d.plan;
      const prev = predecessor(t);
      if (prev) {
        prev.shared = false;
        prev.planRef ||= p.plan;
      }
    }
    const all = [...p.tracks, ...d.tracks];
    const live = all.filter((v) => v.shared);
    good(live.length === 6 && live.every((t) => d.order.includes(t.id)), 'Unexpected selection', 409);
    for (const [old, next] of d.tasks) {
      const task = p.tasks.find((a) => a.text === old);
      if (task) task.text = next;
    }
    for (const job of d.appendTasks) {
      const keys = ['j0', 'j1', 'j2', 'j3', 'j4', 'j5', 'jExtra7', 'jExtra8', 'jExtra9'];
      const position = keys.indexOf(job.key);
      if (position === p.tasks.length && !p.tasks.some((a) => a.id === job.id))
        p.tasks.push({ id: job.id, text: job.text, done: p.state[job.key] === '1' });
    }
    p.files.push(...d.files);
    p.tracks = [...all.filter((t) => !t.shared), ...d.order.map((id) => live.find((t) => t.id === id))];
    p.questions = d.questions;
    p.description = d.description;
    p.plan = d.plan;
    p.soundV8W = true;
    good(before === history(p), 'History mismatch', 409);
    save(p);
    fs.unlinkSync(file);
    const q = JSON.parse(fs.readFileSync(project, 'utf8'));
    res.status(201).json({
      enabled: !!q.share && q.downloads && q.reviewButtons,
      count: q.tracks.filter((v) => v.shared).length,
      old: q.tracks.filter((v) => !v.shared).length,
      manual: q.tracks.filter((v) => v.shared && v.manualOnly).length,
      preserved: before === history(q),
      assets: d.files.filter((f) => q.files.some((g) => g.id === f.id && g.file === f.file)).length,
      bytes: Object.keys(m.files).reduce((n, h) => n + fs.statSync(path.join(assets, h)).size, 0),
    });
  });
};
