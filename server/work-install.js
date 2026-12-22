'use strict';
// Single-use, write-only release of an immutable initial project. No edits or media reads.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '3697b83b033556d7ff31faa99866553868134bb2aa70c45172c7216912eae0e3';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      fs.existsSync(project) ||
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
  api.put('/deliver-sound', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  api.put('/deliver-sound/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound', allowed, (req, res) => {
    const m = load();
    good(
      m.state.slug === 'ingredient-sound' &&
        !fs.existsSync(project) &&
        m.state.share === null &&
        m.state.tracks.length === 3 &&
        m.state.tracks.every((t) => t.shared === false && t.number === 1 && pos(t.file) === -1) &&
        m.state.files.every((x) => pos(x.file) === -1) &&
        pos(m.state.plan) === -1 &&
        Object.keys(m.files).every((h) => pos(h) === -1),
      'Incomplete',
      409,
    );
    save(m.state);
    fs.unlinkSync(file);
    const check = JSON.parse(fs.readFileSync(project, 'utf8'));
    res
      .status(201)
      .json({
        count: check.tracks.length,
        closed: check.share === null && check.tracks.every((t) => !t.shared),
        choices: check.questions.length,
        tasks: check.tasks.length,
        assets: check.files.length,
        bytes: Object.keys(m.files).reduce((n, h) => n + fs.statSync(path.join(assets, h)).size, 0),
      });
  });
};
