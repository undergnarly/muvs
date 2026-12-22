'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const work = require('./work');

test('Stereo replacement keeps original samples, choices, notes and both playhead positions', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'muvs-stereo-'));
  const app = express();
  app.use(express.json());
  app.use('/api/work', work({
    dataDir: dir,
    requireAdmin: (req, res, next) => req.get('x-test') === 'admin' ? next() : res.sendStatus(401),
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const slug = 'ingredient-sound';
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work/';
  const file = path.join(dir, 'work/projects', slug + '.json');
  const media = path.join(dir, 'work/media');
  const old = {
    scene: '6', id: 'old', series: 'boat', edition: 'mix', file: 'a'.repeat(32),
    shared: true, number: 4, title: '06 · Scene', duration: 1, wav: 'old-wav',
  };
  const card = { id: 'pick', clip: '06-005', track: 'old', a: ['first', 0.2, 0.6, 'В миксе'], b: ['b', 0, 0.4, 'Тише'] };
  const data = {
    slug, tracks: [{ ...old, play: 'first' }], questions: [card], files: {}, previousTracks: { oldest: 'old' },
    rows: [{ k: '6', c: '06-005', t: 0.1, b: 0.8 }],
  };
  const project = {
    slug, plan: 'f'.repeat(32), share: '1'.repeat(48), rev: 2, state: { 'r.pick': '{"v":"B"}' },
    comments: [{ track: 'old', text: 'private', private: true }], tasks: [], questions: [card],
    tracks: [{ ...old, id: 'left', series: 'left' }, old, { ...old, id: 'right', series: 'right' }],
    files: [{ id: 'old-wav', file: 'c'.repeat(32) }],
    listen: {
      marks: [{ track: 'old' }],
      cursor: { track: 'old', at: 0.3 },
      museum: { cursor: { track: 'old', at: 0.7 } },
    },
  };
  const html = '<script id="data" type="application/json">' + JSON.stringify(data) + '</script>';
  fs.writeFileSync(path.join(media, project.plan), html);
  fs.writeFileSync(file, JSON.stringify(project));
  const state = () => JSON.parse(fs.readFileSync(file, 'utf8'));
  const send = (channels, frames, applied, auth = true) => {
    const stride = channels * 3;
    const wav = Buffer.alloc(44 + stride * frames);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(channels, 22);
    wav.writeUInt32LE(48000, 24);
    wav.writeUInt32LE(48000 * stride, 28);
    wav.writeUInt16LE(stride, 32);
    wav.writeUInt16LE(24, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    const f = new FormData();
    f.append('previous', old.id);
    f.append('duration', '1');
    f.append('title', old.title);
    f.append('cues', '06-005 private mix cue');
    f.append('applied', JSON.stringify({ pick: applied }));
    f.append('peaks', '[33,42,60]');
    f.append('master', new Blob([wav]), 'mix.wav');
    f.append('file', new Blob(['ID3' + 'x'.repeat(110)]), 'mix.mp3');
    return fetch(base + 'admin/' + slug + '/aligned', {
      method: 'POST', headers: auth ? { 'x-test': 'admin' } : {}, body: f,
    });
  };
  assert.equal((await send(2, 48000, 'B', false)).status, 401);
  assert.equal((await send(1, 48000, 'B')).status, 400);
  assert.equal((await send(2, 48001, 'B')).status, 400);
  assert.equal((await send(2, 48000, 'A')).status, 409);
  assert.deepEqual(state(), project);
  assert.equal((await send(2, 48000, 'B')).status, 201);
  const p = state();
  const next = p.tracks.at(-1);
  assert.equal(next.shared, false);
  assert.equal(p.tracks[1].shared, true);
  assert.equal(p.questions[0].track, next.id);
  assert.equal(p.questions[0].inMix, 'B');
  assert.equal(p.questions[0].a[0], 'first');
  assert.deepEqual(p.questions[0].b, card.b);
  assert.deepEqual(p.state, project.state);
  assert.deepEqual(p.comments, project.comments);
  assert.deepEqual(p.listen.marks, project.listen.marks);
  assert.deepEqual(p.listen.cursor, { track: next.id, at: 0.3 });
  assert.deepEqual(p.listen.museum.cursor, { track: next.id, at: 0.7 });
  assert.equal(fs.readFileSync(path.join(media, project.plan), 'utf8'), html);
  const updated = JSON.parse(fs.readFileSync(path.join(media, p.plan), 'utf8').split('>')[1].split('<')[0]);
  assert.deepEqual(updated.previousTracks, { oldest: next.id, old: next.id });
  assert.equal(updated.tracks[0].wav, next.wav);
  assert.equal(updated.questions[0].tip, 'private mix cue');
  assert.equal((await send(2, 48000, 'B')).status, 409);
  const publish = (previous) => fetch(base + 'admin/' + slug + '/actions', {
    method: 'POST', headers: { 'x-test': 'admin', 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'replaceAligned', id: next.id, previous }),
  });
  assert.equal((await publish('left')).status, 409);
  assert.equal((await publish('old')).status, 200);
  assert.equal((await publish('old')).status, 409);
  const client = await fetch(base + 'review/' + slug + '/open', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: project.share }),
  });
  const review = await client.json();
  assert.deepEqual(review.tracks.map((t) => t.id), ['left', next.id, 'right']);
  assert.ok(!JSON.stringify(review).includes('private'));
  assert.ok(!review.questions && !review.state && !review.files);
  assert.equal(state().tracks.find((t) => t.id === old.id).shared, false);
  assert.equal(fs.readdirSync(media).length, 4);
});
