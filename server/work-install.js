'use strict';
// Single-use, write-only release of an private, immutable review set. No edits or media reads.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '50b666015c7e3c5dbf57a94e0913f9ed6c66fcf38918e2a4fe77fddde30505e5';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('secret-ingredient');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).r01Import ||
      Date.now() > Date.parse('2026-12-24T00:00Z') ||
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
  api.put('/deliver-r01', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-r01/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-r01', allowed, (req, res) => {
    const m = load();
    good(
      m.state.slug === 'secret-ingredient' &&
        fs.existsSync(project) &&
        Object.keys(m.files).every((h) => pos(h) === -1),
      'Incomplete',
      409,
    );
    const p = JSON.parse(fs.readFileSync(project, 'utf8'));
    good(
      p.cleanImport &&
        !p.r01Import &&
        p.plan &&
        m.state.tracks.length === 12 &&
        m.state.tracks.every(
          (t) =>
            p.tracks.some((v) => v.series === t.series && v.number === 2) &&
            !p.tracks.some((v) => v.id === t.id || (v.series === t.series && v.number >= 3)) &&
            t.shared === false &&
            t.number === 3 &&
            t.edition === 'R01' &&
            pos(t.file) === -1,
        ) &&
        m.state.files.every((x) => !p.files.some((y) => x.id === y.id) && pos(x.file) === -1),
      'Project changed',
      409,
    );
    let applied = 0;
    for (const m1 of p.listen?.marks || []) {
      const match = m.state.handled.find(
        (v) => v.id === m1.id && v.at === m1.at && v.kind === m1.kind && v.track === m1.track,
      );
      if (match && !m1.note && !m1.updated && !m1.cancelled) {
        m1.applied = match.applied;
        applied++;
      }
    }
    for (const t of m.state.tracks) {
      const old = p.tracks.find((v) => v.series === t.series && v.number === 2);
      old.planRef = p.plan;
      p.tracks.push(t);
    }
    p.files.push(...m.state.files);
    p.plan = m.state.plan;
    p.questions = m.state.questions;
    p.r01Import = true;
    save(p);
    fs.unlinkSync(file);
    res.status(201).json({ count: m.state.tracks.length, applied });
  });
};
