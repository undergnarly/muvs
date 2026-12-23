'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = 'c95cbdba10fdaed28415150d77d4c10fb76eaedb11da4970d89c2b7e9b58816c';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV10 ||
      Date.now() > Date.parse('2026-12-23T03:34Z') ||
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
  api.put('/deliver-sound-v10', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound-v10/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v10', allowed, (req, res) => {
    const m = load(), d = m.state;
    const valid = (h) => /^[a-f0-9]{64}$/.test(h) && m.files[h] > 0 &&
      pos(h) === -1 && fs.statSync(path.join(assets, h)).size === m.files[h];
    good(d.slug === 'ingredient-sound' && Object.keys(m.files).every(valid), 'Incomplete', 409);
    const p = JSON.parse(fs.readFileSync(project, 'utf8'));
    const pub = p.tracks.filter((v) => v.shared);
    const prev = (t) => pub.find((v) => v.scene === t.scene);
    const oldPlan = p.plan;
    const latest = new Map();
    for (const t of p.tracks)
      if (!latest.has(t.series) || latest.get(t.series).number < t.number) latest.set(t.series, t);
    // A version aligned in Work is stored under a random media id. Verify its actual bytes.
    const sameMedia = (x, y) => x.file === y.file || (
      x.scene === '6' && x.number === 5 && /^[a-f0-9]{32}$/.test(y.file) &&
      x.file === y.mp3Digest && fs.existsSync(path.join(assets, y.file)) &&
      hash(fs.readFileSync(path.join(assets, y.file))) === x.file
    );
    const exact = (x, y) => x && y && x.series === y.series && x.number === y.number &&
      x.id === y.id && x.scene === y.scene && sameMedia(x, y);
    good(p.slug === d.slug && p.soundV9 && !p.soundV10 && p.share && p.downloads && p.reviewButtons &&
      /^[a-f0-9]{32,64}$/.test(oldPlan) && fs.existsSync(path.join(assets, oldPlan)) &&
      pub.length === 9 && d.prior.length === 9 && latest.size === 9 &&
      pub.every((v) => d.prior.some((o) => exact(o, v)) && exact(v, latest.get(v.series))) &&
      d.files.every((f) => valid(f.file) && !p.files.some((v) => v.id === f.id)) &&
      valid(d.plan) && d.tracks.length === 10 && new Set(d.tracks.map((v) => v.series)).size === 10 &&
      d.tracks.map((v) => v.scene).join('/') === '5/6/7/8/8b/9/M/9m/7b/letter' &&
      d.tracks.every((t) => t.shared === false && t.edition === d.edition && t.duration > 0 &&
        t.mime === 'audio/mpeg' && valid(t.file) && t.mp3Digest === t.file &&
        !p.tracks.some((v) => v.id === t.id) &&
        (prev(t) ? t.series === prev(t).series && t.number === prev(t).number + 1 :
          t.scene === '8b' && t.number === 1 && !latest.has(t.series)) &&
        d.files.some((f) => f.id === t.wav && f.file === t.wavDigest && f.mime === 'audio/wav')) &&
      d.questions.every((v) => d.tracks.some((t) => t.id === v.track) &&
        [v.a[0], v.b[0]].every((id) => d.files.some((r) => r.id === id && r.mime === 'audio/mpeg'))),
      'Unexpected current edition', 409);
    const html = fs.readFileSync(path.join(assets, d.plan), 'utf8');
    const plan = JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0]);
    good(plan.slug === d.slug && d.tracks.every((t) => {
      const view = plan.tracks.find((u) => t.id === u.id && t.duration === u.duration);
      return view && d.files.some((f) => f.id === view.play && f.file === t.file) &&
        plan.rows.some((r) => r.k === t.scene);
    }) && d.questions.every((v) => plan.rows.some((r) => r.c === v.clip)) &&
      d.tasks.length === plan.tasks.length && d.tasks.every((t, i) => plan.tasks[i] === t.text));
    const history = (s) => JSON.stringify([s.description, s.tracks.filter((v) => v.shared).map((t) =>
        [t.id, t.title, t.file, t.number, t.description, t.duration, t.wav]),
      s.comments, s.listen, s.quickOwners, s.share, s.reviewButtons, s.downloads,
      Object.entries(s.state || {}).filter(([id]) => id.startsWith('r.'))]);
    const before = history(p);
    const snapshot = path.join(root, 'before-sound10-' + p.rev + '-' + fingerprint);
    if (!fs.existsSync(snapshot)) fs.writeFileSync(snapshot, JSON.stringify(p), { mode: 0o600, flag: 'wx' });
    good(fs.readFileSync(snapshot, 'utf8') === JSON.stringify(p), 'Backup', 409);
    const userTasks = p.tasks.slice(9);
    p.state ||= {};
    for (const key of ['j0','j1','j2','j3','j4','j5','jExtra7','jExtra8','jExtra9']) {
      if (Object.hasOwn(p.state, key)) p.state['v9.' + key] = p.state[key];
      delete p.state[key];
    }
    for (const t of p.tracks) t.planRef ||= oldPlan;
    for (const t of d.tracks) t.planRef = d.plan;
    p.tracks = [...d.tracks, ...p.tracks];
    p.files.push(...d.files);
    p.plan = d.plan;
    p.questions = d.questions;
    p.tasks = [...d.tasks, ...userTasks];
    p.previewEdition = d.edition;
    p.previewDescription = d.description;
    p.soundV10 = true;
    good(before === history(p), 'History', 409);
    save(p);
    const q = JSON.parse(fs.readFileSync(project, 'utf8'));
    fs.unlinkSync(file);
    res.status(201).json({
      enabled: !!q.share && q.downloads && q.reviewButtons,
      count: q.tracks.filter((v) => v.shared).length,
      preview: q.tracks.filter((v) => !v.shared && v.edition === d.edition).length,
      manual: q.tracks.filter((v) => v.manualOnly && v.edition === d.edition).length,
      preserved: before === history(q), questions: q.questions.length, rev: q.rev,
      archived: fs.existsSync(snapshot), lines: plan.rows.length,
      assets: d.files.filter((f) => q.files.some((g) => g.id === f.id && g.file === f.file)).length,
      bytes: Object.values(m.files).reduce((s, n) => s + n, 0),
    });
  });
};
