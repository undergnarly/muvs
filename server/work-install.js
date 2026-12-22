'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '37280cafd9561bc0e24d769810a21fbfa18bf81944cf95756aefa38fb286c71f';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV4 ||
      Date.now() > Date.parse('2026-12-22T11:40Z') ||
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
  api.put('/deliver-sound-v4', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound-v4/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v4', allowed, (req, res) => {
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
    const prev = (t) => p.tracks.filter((u) => u.series === t.series).at(-1);
    const all = [...p.files, ...d.files];
    good(
      p.slug === d.slug && p.soundV2 && !p.soundV4 && !p.share && !p.downloads &&
      p.plan === d.before && pos(d.plan) === -1 && p.tracks.length === 4 &&
      p.tracks.every((t) => !t.shared && d.prior.some((v) =>
        v.id === t.id && v.file === t.file && v.series === t.series && v.number === t.number)) &&
      /^[0-9a-f]{48}$/.test(d.share) &&
      d.files.every((f) => pos(f.file) === -1 && !p.files.some((v) => v.id === f.id)) &&
      d.tracks.length === 3 && d.tracks.map((t) => t.scene).join() === '5,6,M' &&
      new Set(d.tracks.map((t) => t.id)).size === 3 &&
      d.tracks.every((t) => t.shared === true && t.mime === 'audio/mpeg' && pos(t.file) === -1 &&
        !p.tracks.some((v) => v.id === t.id) && prev(t)?.scene === t.scene &&
        prev(t).number + 1 === t.number && prev(t).duration === t.duration &&
        all.some((f) => f.id === t.wav && f.file === t.wavDigest && pos(f.file) === -1)) &&
      d.questions.every((q) => p.questions.some((v) => v.id === q.id && v.clip === q.clip)),
      'Project changed', 409,
    );
    const prior = p.tracks.map((t) => t.id);
    const before = JSON.stringify([p.comments, p.listen?.marks, p.state, p.tasks.map((t) => t.done)]);
    for (const t of p.tracks) t.planRef ||= p.plan;
    for (const t of d.tracks) t.planRef = d.plan;
    const cursor = p.listen?.cursor;
    const replacement = cursor && d.tracks.find((t) => prev(t).id === cursor.track);
    if (replacement) cursor.track = replacement.id;
    const task = p.tasks.find((t) => t.id === d.task[0] && t.text === d.task[1]);
    if (task) task.text = d.task[2];
    p.files.push(...d.files);
    p.tracks.push(...d.tracks);
    p.questions = d.questions;
    p.plan = d.plan;
    p.title = d.title;
    p.description = d.description;
    p.downloads = true;
    p.reviewButtons = true;
    p.share = d.share;
    p.soundV4 = true;
    save(p);
    fs.unlinkSync(file);
    const q = JSON.parse(fs.readFileSync(project, 'utf8'));
    res.status(201).json({
      enabled: !!q.share && q.downloads && q.reviewButtons,
      count: q.tracks.filter((t) => t.shared).length,
      old: q.tracks.filter((t) => !t.shared && prior.includes(t.id)).length,
      preserved: before === JSON.stringify([q.comments, q.listen?.marks, q.state, q.tasks.map((t) => t.done)]),
      assets: d.files.filter((f) => q.files.some((g) => g.id === f.id && g.file === f.file)).length,
      bytes: Object.keys(m.files).reduce((n, h) => n + fs.statSync(path.join(assets, h)).size, 0),
    });
  });
};
