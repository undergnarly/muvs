'use strict';
// Single-use private edit of one scene. Prior audio, timecodes and all author decisions stay intact.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '3041903c9263f9d419125d15867a8497464d1b2421eeb6d1eecba4e5066b0a3f';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV2 ||
      Date.now() > Date.parse('2026-12-22T15:00Z') ||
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
  api.put('/deliver-sound-v2', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound-v2/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v2', allowed, (req, res) => {
    const m = load();
    good(
      m.state.slug === 'ingredient-sound' &&
        fs.existsSync(project) &&
        Object.keys(m.files).every((h) => pos(h) === -1),
      'Incomplete',
      409,
    );
    const p = JSON.parse(fs.readFileSync(project, 'utf8'));
    const data = m.state;
    const original = p.tracks.find(t => t.id === '1e5ff59b954702bd812cdd47944bc92e');
    const second = data.tracks.find(t => t.scene === '6');
    good(
      p.slug === 'ingredient-sound' && !p.soundV2 && !p.share && !data.share &&
      p.plan === '470e1b48acea56155a978c443005255c1960d35e543a36dbd3eb0a3b75b0d772' && p.tracks.length === 3 &&
      p.tracks.every(t => !t.shared && t.number === 1) && original && original.scene === '6' &&
      original.file === '1ec37dc9dd418398fd7238e4a58cf2905b22519bf961d897c77217f7b50b7fe6' && original.number === 1 && second && second.number === 2 &&
      second.series === original.series && !second.shared && second.duration === 161 &&
      data.tracks.length === 3 && data.tracks.filter(t => t.scene !== '6').every(
        t => p.tracks.some(v => v.id === t.id && v.file === t.file && v.series === t.series)) &&
      data.tracks.every(t => !t.shared && pos(t.file) === -1) && pos(data.plan) === -1 &&
      data.files.every(f => pos(f.file) === -1 && !p.files.some(g => g.id === f.id && g.file !== f.file)) &&
      data.questions.every(q => p.questions.some(v => v.id === q.id && v.clip === q.clip)) &&
      !p.tracks.some(v => v.id === second.id),
      'Project changed', 409,
    );
    original.planRef = p.plan;
    second.planRef = data.plan;
    second.wavDigest = data.files.find(f => f.id === second.wav).file;
    second.mp3Digest = second.file;
    p.tracks.push(second);
    p.files.push(...data.files.filter(f => !p.files.some(g => g.id === f.id)));
    p.plan = data.plan;
    p.questions = data.questions;
    if (p.description === "Саунд-дизайн двух сцен и голоса музея. Ёлка, наводнение, «Роза Эйнема». 12 минут 25 секунд.") p.description = data.description;
    const priorTexts = {
      "c7d02c6ecce7ca8a00346bf254264455": "65e0962dfee50aa6d375ebf9700e35bcef5739c50d399b28636885ce1618699c",
      "5f3757cf14ef804f5eca73152f949149": "55c2b94dbbd570a18f3c5f814560f7e100ba66542f4fb96678f68ebf2b103137"
};
    for (const task of p.tasks) {
      const update = data.tasks.find(t => t.id === task.id);
      if (update && hash(task.text) === priorTexts[task.id]) task.text = update.text;
    }
    const cursor = p.listen?.cursor;
    if (cursor?.track === original.id) {
      cursor.track = second.id;
      if (cursor.at > 100.656) cursor.at = Math.max(100.656, Math.round(1000 * (cursor.at - 2.193)) / 1000);
    }
    if (p.state?.lastTrack === original.id) p.state.lastTrack = second.id;
    p.soundV2 = true;
    save(p);
    fs.unlinkSync(file);
    const check = JSON.parse(fs.readFileSync(project, 'utf8'));
    res.status(201).json({
      edition: check.tracks.find(t => t.id === second.id)?.number,
      count: new Set(check.tracks.map(t => t.series)).size,
      closed: !check.share && check.tracks.every(t => !t.shared),
      choices: check.questions.length,
      tasks: check.tasks.length,
      assets: data.files.filter(f => check.files.some(g => g.id === f.id && g.file === f.file)).length,
      bytes: Object.keys(m.files).reduce((n,h) => n + fs.statSync(path.join(assets,h)).size,0),
      preserved: !!check.tracks.find(t => t.id === original.id && t.planRef === original.planRef),
    });
  });
};
