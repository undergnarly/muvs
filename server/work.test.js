const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const express = require('express');
const work = require('./work');
test('Activating a four-scene brief keeps the facilitator inserts, personal work and old review notes intact', () => {
  const scope = require('./work-scope'),
    { useEdition } = require('./work-feedback');
  const good = (ok) => {
    if (!ok) throw Error('invalid selection');
  };
  const order = ['01', '02', '03', '03b', '04', '05', '6', '7', '7b', '8', '9', 'letter'];
  const p = {
    slug: 'secret-ingredient',
    plan: 'plan',
    description: 'original',
    tasks: Array.from({ length: 9 }, (_, i) => ({ id: i, done: i === 2 })),
    tracks: [1, 2, 3].flatMap((number) =>
      order.map((series) => ({
        series,
        number,
        id: series + '-' + number,
        shared: number === 2,
        edition: number === 3 ? 'R01' : '',
        scene: number === 3 ? series : undefined,
      })),
    ),
    comments: [
      { track: '01-2', text: 'Old' },
      { track: '6-2', text: 'Current' },
    ],
    questions: [{ track: '01-3' }, { track: '9-3' }],
    state: { j2: '1', 'r.01': 'A' },
  };
  scope.update(p, { focus: true }, good);
  const v = scope.selection(p);
  assert.equal(v.tracks.length, 18);
  assert.equal(p.tracks.length, 36);
  assert.equal(v.tasks.length, 7);
  assert.equal(v.tasks[2].done, true);
  assert.deepEqual(v.questions, [{ track: '9-3' }]);
  assert.deepEqual(v.comments, [p.comments[1]]);
  assert.deepEqual(
    p.tracks.filter((t) => t.shared).map((t) => t.series),
    order.slice(6),
  );
  assert.throws(() => useEdition(p, { edition: 'R01', ids: order.map((k) => k + '-3') }, good));
  useEdition(p, { edition: 'R01', ids: order.slice(6).map((k) => k + '-3') }, good);
  assert.deepEqual(
    p.tracks.filter((t) => t.shared).map((t) => t.id),
    order.slice(6).map((k) => k + '-3'),
  );
  scope.update(p, { focus: false }, good);
  assert.equal(scope.selection(p).tracks.length, 36);
  assert.equal(p.description, 'original');
  assert.equal(p.comments.length, 2);
  assert.equal(p.tracks.filter((t) => t.shared).length, 6);
  assert.equal(p.state['r.01'], 'A');
});
test('Access separation, timeline feedback, private edits, project state and revoked links', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'muvs-work-'));
  const app = express();
  app.use(express.json());
  app.use(
    '/api/work',
    work({
      dataDir: root,
      requireAdmin: (req, res, next) => (req.get('x-test-admin') === 'yes' ? next() : res.sendStatus(401)),
    }),
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work';
  const hit = async (path, method = 'GET', body, headers = {}) =>
    fetch(base + path, {
      method,
      headers: {
        ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
  const admin = (url, method, body) => hit('/admin' + url, method, body, { 'x-test-admin': 'yes' });
  const a = async (b) => {
    const r = await admin('/test/actions', 'POST', b);
    assert.ok(r.ok);
    return r.json();
  };
  const shared = '/review/test';
  assert.equal((await hit('/admin')).status, 401);
  assert.equal((await admin('', 'POST', { slug: 'test', title: 'Test' })).status, 201);
  assert.equal((await admin('', 'POST', { slug: 'test', title: 'Other' })).status, 409);
  assert.equal((await admin('', 'POST', { slug: '../test', title: 'bad' })).status, 400);
  assert.equal((await hit(shared)).status, 403);
  const key = (await a({ action: 'link', mode: 'start' })).share;
  const auth = await hit(shared + '/open', 'POST', { key });
  assert.equal(auth.status, 200);
  const cookie = auth.headers.get('set-cookie').split(';')[0];
  const ask = (url = '', data, headers = {}) =>
    hit(shared + url, data ? 'POST' : 'GET', data, { cookie, ...headers });
  const form = new FormData();
  form.append('title', 'Track A');
  form.append('duration', '100.5');
  form.append('file', new Blob(['ID3' + 'A'.repeat(200)]), 'demo.mp3');
  const one = await admin('/test/tracks', 'POST', form);
  assert.equal(one.status, 201);
  const track = (await one.json()).tracks[0].id;
  assert.equal((await (await ask()).json()).tracks.length, 0);
  assert.equal((await ask('/audio/' + track)).status, 404);
  await a({ action: 'visibility', id: track, value: true });

  const mark = { op: 'add', id: 'listening-1', track, at: 8.238, kind: 'noise' };
  const log = (ops) => admin('/test/listen', 'POST', { ops });
  const download = async () => await (await admin('/test/listen/export')).json();
  assert.equal((await hit('/admin/test/listen/export', 'GET', null, { cookie })).status, 401);
  assert.equal((await hit('/admin/test/listen', 'POST', { ops: [mark] }, { cookie })).status, 401);
  assert.equal((await log([mark, mark])).status, 200);
  assert.equal((await log([{ ...mark, id: 'listening-2', at: 101 }])).status, 400);
  assert.equal((await log([{ ...mark, id: 'listening-2', kind: 'bad' }])).status, 400);
  let doc = await download();
  assert.equal(doc.marks.length, 1);
  assert.equal(doc.marks[0].start, 3.238);
  assert.equal(doc.marks[0].anchor, 7.488);
  assert.equal(doc.share, undefined);
  await log([
    { op: 'note', id: mark.id, value: 'detail' },
    { op: 'cancel', id: mark.id },
  ]);
  assert.equal((await download()).marks.length, 0);
  await log([
    { op: 'restore', id: mark.id },
    { op: 'finish', track, at: 94.6 },
  ]);
  doc = await download();
  assert.ok(doc.finished);
  assert.equal(doc.marks[0].note, 'detail');
  const note = { ...mark, id: 'paused-note', kind: 'note', value: '  На вдохе короче  ' };
  const level = { ...mark, id: 'volume-mark', kind: 'level' };
  assert.equal((await log([note, level, note])).status, 200);
  const savedMarks = (await download()).marks;
  assert.equal(savedMarks.length, 3);
  assert.equal(savedMarks[1].note, 'На вдохе короче');
  assert.equal(savedMarks[1].at, 8.238);
  assert.equal(savedMarks[2].label, 'Громкость');
  assert.equal((await log([{ ...note, id: 'note-blank', value: '   ' }])).status, 400);
  assert.equal((await log([{ ...note, id: 'note-longs', value: 'a'.repeat(751) }])).status, 400);
  const opened = await (await ask()).json();
  assert.equal(opened.listen, undefined);
  assert.equal(opened.tracks.length, 1);
  assert.equal(opened.tracks[0].file, undefined);
  for (const x of ['share', 'files', 'state', 'plan', 'tasks', 'questions', 'cleanImport'])
    assert.equal(opened[x], undefined);
  assert.equal((await ask('/audio/' + track, null, { range: 'bytes=3-6' })).status, 206);
  assert.equal((await hit('/admin/test', 'GET', null, { cookie })).status, 401);
  const msg = { id: 'feedback-test', track, at: 14.235, author: 'Ann', text: 'Test' };
  assert.equal((await ask('/comments', { ...msg, at: 500 })).status, 400);
  assert.equal((await ask('/comments', msg, { Origin: 'https://elsewhere.test' })).status, 403);
  assert.equal((await ask('/comments', msg)).status, 200);
  assert.equal((await ask('/comments', msg)).status, 200);
  await a({ ...msg, id: 'internal-note', action: 'comment', private: true });
  const feedback = (await (await ask()).json()).comments;
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].at, 14.235);
  await a({ action: 'resolve', id: msg.id, done: true });
  assert.equal((await (await ask()).json()).comments[0].done, true);
  await admin('/test/state', 'PATCH', { patch: { j1: '1' } });
  await admin('/test/state', 'PATCH', { patch: { 'r.05_Н5-011': 'A' } });
  assert.deepEqual((await (await admin('/test/state')).json()).state, { j1: '1', 'r.05_Н5-011': 'A' });
  const label = { action: 'track', id: track, title: 'Track A', description: '' };
  assert.equal((await admin('/test/actions', 'POST', { ...label, manualOnly: 'yes' })).status, 400);
  await a({ ...label, manualOnly: true });
  assert.equal((await (await ask()).json()).tracks[0].manualOnly, true);
  form.append('previous', track);
  const second = await (await admin('/test/tracks', 'POST', form)).json();
  assert.equal(second.tracks[1].number, 2);
  assert.equal(second.tracks[1].shared, false);
  assert.equal(second.tracks[1].manualOnly, true);
  await a({ ...label, manualOnly: false });
  assert.equal((await (await ask()).json()).tracks[0].manualOnly, undefined);
  assert.equal((await (await admin('')).json()).find((x) => x.slug === 'test').count, 1);
  assert.equal((await (await ask()).json()).tracks.length, 1);
  assert.equal((await ask('/audio/' + second.tracks[1].id)).status, 404);
  assert.equal((await hit('/deliver-next', 'PUT', {})).status, 404);
  const v2 = second.tracks[1].id;
  const markReview = {
    op: 'add',
    id: 'quick-sound-1',
    track,
    kind: 'level',
    at: 9.752,
    approved: true,
    staff: true,
    prev: v2,
  };
  const submitReview = (who, ops) => ask('/listen', { ops, author: 'Оля' }, { cookie: who });
  assert.equal((await submitReview(cookie, [markReview])).status, 403);
  assert.equal(
    (await admin('/test/actions', 'POST', { action: 'useEdition', edition: 'R01', ids: [v2] })).status,
    409,
  );
  await a({ action: 'reviewButtons', value: true });
  assert.equal((await ask('/audio/' + v2)).status, 404);
  const reviewer = async () => {
    const r = await ask();
    assert.equal((await r.json()).listen.marks.length, 0);
    return cookie + '; ' + r.headers.get('set-cookie').split(';')[0];
  };
  const oneCookie = await reviewer(),
    otherCookie = await reviewer();
  const userGet = async (who) => await (await ask('', null, { cookie: who })).json();
  const userPost = (ops) => submitReview(oneCookie, ops);
  assert.equal((await userPost([{ ...markReview, track: v2 }])).status, 404);
  assert.equal((await userPost([{ ...markReview, id: 'guest-unknown', kind: 'sample' }])).status, 400);
  assert.equal(
    (await userPost([{ ...markReview, id: 'guest-blank', kind: 'note', value: '  ' }])).status,
    400,
  );
  assert.equal((await userPost([{ ...markReview, at: -0.2 }])).status, 400);
  assert.equal((await userPost([{ op: 'position', track, at: 3 }])).status, 400);
  assert.equal((await userPost([markReview, { op: 'cancel', id: 'internal-note' }])).status, 404);
  assert.equal((await userGet(oneCookie)).listen.marks.length, 0);
  const quickNote = {
    ...markReview,
    id: 'quick-text-2',
    kind: 'note',
    at: 1.244,
    value: 'Нужно время вспомнить',
  };
  const sent = await (await userPost([markReview, markReview, quickNote])).json();
  assert.equal(sent.listen.marks.length, 2);
  assert.equal(sent.listen.marks[0].start, 4.752);
  assert.equal(sent.listen.marks[1].note, 'Нужно время вспомнить');
  assert.equal(sent.listen.marks[1].prev, undefined);
  const other = await userGet(otherCookie);
  assert.equal(other.listen.marks.length, 0);
  assert.equal(other.comments.length, 3);
  assert.equal(other.comments[1].text, 'Громкость');
  assert.equal(other.comments[1].approved, false);
  assert.equal(other.comments[1].staff, false);
  assert.equal(other.comments[1].at, 9.752);
  assert.equal(JSON.stringify(other).includes(v2), false);
  const adminAfter = await (await admin('/test')).json();
  assert.equal(adminAfter.quickOwners, undefined);
  assert.equal(adminAfter.comments.at(-1).author, 'Оля');
  assert.equal(adminAfter.comments.at(-1).at, 1.244);
  assert.equal(
    adminAfter.listen.marks.some((m) => m.id === quickNote.id),
    false,
  );
  assert.equal(
    (await download()).marks.some((m) => m.id === quickNote.id),
    false,
  );
  const cancel = { op: 'cancel', id: quickNote.id };
  assert.equal((await submitReview(otherCookie, [cancel])).status, 404);
  assert.equal((await userPost([cancel])).status, 200);
  assert.equal((await userGet(otherCookie)).comments.length, 2);
  assert.equal((await userGet(oneCookie)).listen.marks[1].cancelled, true);
  assert.equal(
    (
      await userPost([
        { ...cancel, op: 'restore' },
        { ...cancel, op: 'note', value: 'После имени' },
      ])
    ).status,
    200,
  );
  assert.equal((await userGet(oneCookie)).comments.at(-1).text, 'После имени');
  await a({ action: 'resolve', id: quickNote.id, done: true });
  assert.equal((await userPost([cancel])).status, 409);
  assert.equal((await userGet(oneCookie)).listen.marks[1].applied, 'Выполнено');
  await a({ action: 'visibility', id: track, value: false });
  assert.equal((await userGet(oneCookie)).listen.marks.length, 0);
  assert.equal((await userGet(oneCookie)).comments.length, 0);
  await a({ action: 'visibility', id: track, value: true });
  await a({ action: 'reviewButtons', value: false });
  assert.equal((await userGet(oneCookie)).listen, undefined);
  assert.equal((await userPost([markReview])).status, 403);
  await a({ action: 'link', mode: 'rotate' });
  assert.equal((await ask()).status, 403);
  assert.equal((await ask('/audio/' + track)).status, 403);
  assert.equal((await hit(shared + '/open', 'POST', { key })).status, 403);
});

test('Gap keys follow the phrase just heard. Cut and noise stay as review windows', () => {
  const { identify } = require('./work-pass');
  const r = [
    { t: 0.3, b: 2.6, c: 'first' },
    { t: 3.2, b: 4.9, c: 'second' },
    { t: 5.2, b: 7.7, c: 'third' },
  ];
  for (const [kind, delta] of Object.entries({ small: 0.3, more: 0.8, long: 1.5, less: -0.35 })) {
    const m = identify(r, 5.96, kind);
    assert.equal(m.before, 'second');
    assert.equal(m.after, 'third');
    assert.equal(m.delta, delta);
    assert.equal(m.gap, 0.3);
  }
  assert.equal(identify(r, 1.4, 'small').review, true);
  assert.equal(identify(r, 4.22, 'cut').clip, 'second');
  assert.equal(identify(r, 4.22, 'noise').delta, undefined);
});

test('Only a complete, current edition can be made visible as a group', () => {
  const { useEdition } = require('./work-feedback');
  const good = (ok) => {
    if (!ok) throw Error('refused');
  };
  const p = {
    tracks: [
      { id: 'a', number: 1, series: 'one', shared: true },
      { id: 'b', number: 2, series: 'one', shared: false, edition: 'R01' },
      { id: 'c', number: 2, series: 'two', shared: false, edition: 'R01' },
    ],
    comments: [{ text: 'saved', track: 'a' }],
  };
  for (const ids of [['b'], ['a', 'c'], ['b', 'a', 'c'], ['b', 'b']])
    assert.throws(() => useEdition(p, { edition: 'R01', ids }, good));
  assert.deepEqual(
    p.tracks.map((t) => t.shared),
    [true, false, false],
  );
  useEdition(p, { edition: 'R01', ids: ['b', 'c'] }, good);
  assert.deepEqual(
    p.tracks.map((t) => t.shared),
    [false, true, true],
  );
  assert.equal(p.comments[0].text, 'saved');
});

test('An aligned private version keeps cue times while preserving every earlier comment and recording', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'muvs-aligned-'));
  const app = express();
  app.use(express.json());
  app.use(
    '/api/work',
    work({
      dataDir: root,
      requireAdmin: (req, res, next) => (req.get('x-test-admin') === 'yes' ? next() : res.sendStatus(401)),
    }),
  );
  const media = path.join(root, 'work/media'),
    file = path.join(root, 'work/projects/project.json'),
    plan = 'a'.repeat(32);
  const data = {
    rows: [{ k: '1', t: 0, b: 1, c: '01-001', note: 'old', alts: [] }],
    sets: { 1: { wav: 'version1' } },
    srcs: { 1: '/api/work/admin/project/resources/before' },
    waves: {},
    lens: { 1: 1 },
  };
  const html = '<script id="data" type="application/json">' + JSON.stringify(data) + '</script>';
  fs.writeFileSync(path.join(media, plan), html);
  const previous = {
    scene: '1',
    id: 'first-track',
    series: '1',
    number: 1,
    wav: 'old',
    edition: 'R01',
    file: 'b'.repeat(32),
    shared: true,
    duration: 1,
    title: 'Original',
  };
  const prev = {
    slug: 'project',
    rev: 2,
    plan,
    files: [{ id: 'old', file: 'c'.repeat(32) }],
    listen: {
      cursor: { track: previous.id, at: 0.2, when: 3 },
      marks: [{ id: 'original', track: previous.id }],
    },
    tracks: [previous],
    tasks: [],
    questions: [{ id: 'q', track: previous.id, clip: '01-001', a: ['before', 0.1, 0.8, 'old'] }],
    comments: [{ track: previous.id, text: 'Good' }],
    state: { 'r.q': 'A' },
  };
  fs.writeFileSync(file, JSON.stringify(prev));
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => srv.once('listening', resolve));
  t.after(() => {
    srv.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + srv.address().port + '/api/work/admin/project';
  const headers = { 'x-test-admin': 'yes' };
  const post = (at = 1, cues = '', admin = true, frames = 48000) => {
    const wave = Buffer.alloc(44 + 3 * frames);
    wave.write('RIFF');
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.write('WAVEfmt ', 8);
    wave.writeUInt32LE(16, 16);
    wave.writeUInt16LE(1, 20);
    wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(48000, 24);
    wave.writeUInt32LE(144000, 28);
    wave.writeUInt16LE(3, 32);
    wave.writeUInt16LE(24, 34);
    wave.write('data', 36);
    wave.writeUInt32LE(wave.length - 44, 40);
    const f = new FormData();
    f.append('previous', previous.id);
    f.append('peaks', '[40,90,70]');
    f.append('cues', cues);
    f.append('duration', String(at));
    f.append('title', 'New');
    f.append('master', new Blob([wave]), 'New.wav');
    f.append('file', new Blob(['ID3' + 'a'.repeat(120)]), 'New.mp3');
    return fetch(base + '/aligned', { headers: admin ? headers : {}, method: 'POST', body: f });
  };
  assert.equal((await post(1, '', false)).status, 401);
  assert.equal((await post(1, '', true, 48001)).status, 400);
  assert.equal((await post(2)).status, 400);
  assert.equal((await post(1, 'unknown note')).status, 400);
  assert.equal((await post(1, '01-001 <text>')).status, 400);
  assert.deepEqual(fs.readdirSync(media), [plan]);
  const r = await post(1, '01-001 Хороший дубль');
  assert.equal(r.status, 201);
  const p = await r.json(),
    next = p.tracks.at(-1);
  assert.equal(next.number, 2);
  assert.equal(next.shared, false);
  assert.equal(next.alignedTo, previous.id);
  assert.equal(p.comments[0].track, previous.id);
  assert.equal(p.listen.cursor.track, next.id);
  assert.equal(p.listen.marks[0].track, previous.id);
  assert.equal(p.state['r.q'], 'A');
  assert.equal(p.questions[0].tip, 'Хороший дубль');
  assert.equal(p.questions[0].track, next.id);
  assert.notEqual(p.questions[0].a[0], 'before');
  const page = await (await fetch(base + '/plan', { headers })).text();
  assert.ok(page.includes('Хороший дубль') && page.includes(next.wav));
  assert.equal(fs.readFileSync(path.join(media, plan), 'utf8'), html);
  const ex = await (await fetch(base + '/listen/export', { headers })).json();
  assert.equal(ex.aligned[0].base, previous.id);
  assert.equal(ex.aligned[0].wavDigest.length, 64);
  assert.equal((await post()).status, 409);
  assert.equal(fs.readdirSync(media).length, 4);
});

test('Preview, upload and sharing agree on versions independent of insertion order', async () => {
  const { currentVersions } = await import('../src/work/playlist.js');
  const rec = (series, number) => ({ series, number, id: series + '-' + number });
  const pending = [rec('05', 4), rec('08', 3), rec('08Б', 1), rec('09', 2)];
  const published = [rec('05', 3), rec('08', 2), rec('09', 1)];
  const rows = Object.freeze([...pending, ...published, rec('08', 1)]);
  assert.deepEqual(currentVersions(rows), pending);
  assert.deepEqual(currentVersions(published), published);
  const replaced = rec('08', 4);
  assert.deepEqual(currentVersions([...rows, replaced]), [pending[0], replaced, ...pending.slice(2)]);
  assert.deepEqual(currentVersions([]), []);
});

test('Facilitator cues stay reachable without joining continuous playback', async () => {
  const { routeFor } = await import('../src/work/playlist.js');
  const cue = { duration: 10, manualOnly: true };
  const list = [cue, { duration: 60 }, cue, cue, { duration: 25 }, cue];
  assert.deepEqual(routeFor(list, 1), { first: 1, next: 4, total: 85, prior: 0, manual: false });
  assert.deepEqual(routeFor(list, 4), { first: 1, next: -1, total: 85, prior: 60, manual: false });
  for (const i of [0, 2, 3, 5])
    assert.deepEqual(routeFor(list, i), { first: 1, next: -1, total: 10, prior: 0, manual: true });
  assert.equal(routeFor([cue, cue], 0).next, -1);
  assert.equal(routeFor([{ duration: 9 }, { duration: 2 }], 0).next, 1);
});

test('The arrival file follows the train on each review path, with a direct start on 07', async () => {
  const { listeningRoutes, routeFor, startAtScene } = await import('../src/work/playlist.js');
  const slug = 'ingredient-sound';
  const list = ['05', '06', '07', '08', '08Б', '09', 'Музей', '09М', '07Б', '09Б']
    .map((id, i) => ({ id, title: id + ' · сцена', duration: 10, manualOnly: i >= 6 }))
    .reverse();
  const [a, b] = listeningRoutes(slug, list);
  assert.equal(a.duration, 60);
  assert.equal(b.duration, 70);
  for (const path of [a, b]) {
    assert.equal(new Set(path.tracks.map((t) => t.id)).size, 10);
    assert.deepEqual(startAtScene(path, '07'), { track: '07', at: 0 });
    assert.equal(startAtScene(path, '07Б'), null);
    assert.equal(startAtScene(path, ''), null);
    const ids = [];
    let i = routeFor(path.tracks, 0).first;
    while (i >= 0 && ids.length < 10) {
      ids.push(path.tracks[i].id);
      i = routeFor(path.tracks, i).next;
    }
    assert.deepEqual(ids, path === a ? ['05', '06', '07', '08', '08Б', '09'] :
      ['Музей', '05', '06', '07', '08', '08Б', '09М']);
    assert.equal(i, -1);
  }
  assert.equal(startAtScene({}, '07'), null);
  assert.deepEqual(listeningRoutes(slug, list.map((t) =>
    t.id === '08Б' ? { ...t, manualOnly: true } : t)), []);
  assert.deepEqual(listeningRoutes(slug, list.map((t) =>
    t.id === '08Б' ? { ...t, title: 'Новый трек' } : t)), []);
});

test('The walk precedes the flood after the bureau. Both paths play Art, Tree and Columbus in order.', async () => {
  const { listeningRoutes, startAtScene, routeFor, currentVersions } = await import('../src/work/playlist.js');
  const slug = 'ingredient-sound';
  const bureau = ['04Б', '06', '07А', '05', '07', '08', '08Б', '09'];
  const museum = ['Музей', '06', '07А', '05', '07', '08', '08Б', '09М'];
  const list = [...bureau, 'Музей', '09М', '07Б', '09Б'].map((code, i) => ({
    id: code, series: code, title: code + ' · запись', number: 3, duration: i + 1, manualOnly: i >= bureau.length,
  })).reverse();
  const old = { ...list.find(t => t.id === '07'), id: 'old07', number: 2, duration: 900 };
  const paths = listeningRoutes(slug, currentVersions([old, ...list]));
  assert.equal(paths.length, 2);
  for (const path of paths) {
    const expected = path.id === 'museum' ? museum : bureau;
    assert.equal(new Set(path.tracks.map(t => t.id)).size, list.length);
    assert.equal(path.duration, expected.reduce((n, k) => n + list.find(t => t.id === k).duration, 0));
    const played = [];
    for (let i = 0; i >= 0 && played.length < 12; i = routeFor(path.tracks, i).next)
      played.push(path.tracks[i].id);
    assert.deepEqual(played, expected);
    assert.deepEqual(startAtScene(path, 'start'), { track: expected[0], at: 0 });
    assert.deepEqual(startAtScene(path, '07А'), { track: '07А', at: 0 });
    assert.equal(startAtScene(path, ''), null);
    for (const t of path.tracks.slice(expected.length)) {
      assert.equal(t.manualOnly, true);
      assert.equal(startAtScene(path, t.id), null);
    }
  }
  assert.deepEqual(listeningRoutes(slug, list.slice(1)), []);
  assert.deepEqual(listeningRoutes(slug, list.map(t => t.id === '04Б' ? { ...t, manualOnly: true } : t)), []);
  assert.deepEqual(listeningRoutes(slug, list.map(t => t.id === '07А' ? old : t)), []);
});

test('After the rehearsal, the old 07 link opens Art, then Tree and Columbus', async () => {
  const { listeningRoutes, startAtScene, routeFor } = await import('../src/work/playlist.js');
  for (const walk of ['04Б', '05']) {
    const bureau = [walk,'06','07','08','09','10','10Б','11'];
    const museum = ['Музей',...bureau.slice(1,7),'11М'];
    const list = [...bureau,'Музей','11М','09Б','11Б'].map((id,i) => ({
      id, series:id, title:id + ' · тест', duration:i + 1, manualOnly:i >= 8,
    }));
    const paths = listeningRoutes('ingredient-sound', list.slice().reverse());
    assert.equal(paths.length, 2);
    for (const p of paths) {
      assert.deepEqual(p.order, p.id === 'bureau' ? bureau : museum);
      assert.deepEqual(startAtScene(p, 'start'), {track:p.order[0], at:0});
      assert.equal(p.arrival,'10Б');
      assert.deepEqual(p.cues, ['09Б','11Б']);
      assert.deepEqual(startAtScene(p,'07'), {track:'07', at:0});
      assert.deepEqual(startAtScene(p,'09'), {track:'09', at:0});
      assert.equal(startAtScene(p,'09Б'), null);
      assert.equal(startAtScene(p,'11Б'), null);
      for (let i = 0; i < p.tracks.length; i++) {
        const q = routeFor(p.tracks,i);
        assert.equal(q.next, i >= 7 ? -1 : i + 1);
        assert.equal(q.manual, i >= 8);
      }
    }
    assert.deepEqual(listeningRoutes('ingredient-sound',list.map(t => t.id === '09Б' ? {...t,manualOnly:false}:t)),[]);
    assert.deepEqual(listeningRoutes('ingredient-sound',list.slice(1)),[]);
  }
});

test('The merged train plays into the right ending and the door voice stays manual', async () => {
  const { listeningRoutes, startAtScene, routeFor } = await import('../src/work/playlist.js');
  const idList = ['05','06','07','08','09','10','11','Музей','11М','09Б','10Б','11Б'];
  const list = idList.map((id, i) => ({
    id, series: id, title: id + ' · тест', duration: i + 1, manualOnly: i >= 7,
  }));
  const paths = listeningRoutes('ingredient-sound', list);
  assert.equal(paths.length, 2);
  for (const p of paths) {
    assert.equal(p.entranceCue, true);
    assert.equal(p.arrival, null);
    assert.deepEqual(p.cues, ['09Б','10Б','11Б']);
    assert.deepEqual(p.order, p.id === 'bureau' ? idList.slice(0, 7)
      : ['Музей','06','07','08','09','10','11М']);
    assert.deepEqual(startAtScene(p, 'start'), { track: p.order[0], at: 0 });
    assert.deepEqual(startAtScene(p, '07'), { track: '07', at: 0 });
    assert.deepEqual(startAtScene(p, '10'), { track: '10', at: 0 });
    assert.equal(startAtScene(p, '10Б'), null);
    assert.equal(routeFor(p.tracks, 5).next, 6);
    assert.equal(routeFor(p.tracks, 6).next, -1);
    assert.equal(routeFor(p.tracks, 8).manual, true);
    assert.equal(p.tracks[8].id, '10Б');
    assert.equal(p.duration, p.id === 'bureau' ? 28 : 37);
  }
});

test('Outdoor walks use just one finale, with separate deep links and three manual cues', async () => {
  const { listeningRoutes, listeningPass, startAtScene, routeFor } = await import('../src/work/playlist.js');
  const slug = 'ingredient-sound';
  const ids = ['05','06','07','08','09','10','11','Музей','11М','09Б','10Б','11Б','11А','11МА'];
  const tracks = ids.map((id, i) => ({ id, title: id + ' · Сцена', duration: i+1, manualOnly: i >= 7 }));
  const walks = listeningRoutes(slug, tracks.slice().reverse());
  assert.deepEqual(walks.map(w => w.id), ['bureau','museum','bureau-open','museum-open']);
  assert.equal(new Set(walks.map(w => w.title)).size, 4);
  for (const [i, w] of walks.entries()) {
    const first = i % 2 ? 'Музей' : '05';
    const last = ['11','11М','11А','11МА'][i];
    const desired = [first, '06', '07', '08', '09', '10', last];
    assert.deepEqual(w.order, desired);
    assert.deepEqual(w.tracks.filter(t => !t.manualOnly).map(t => t.id), desired);
    assert.deepEqual(w.cues, ['09Б','10Б','11Б']);
    assert.equal(new Set(w.tracks.map(t=>t.id)).size, 14);
    assert.equal(w.duration, desired.reduce((n,k) => n + ids.indexOf(k) + 1,0));
    assert.equal(routeFor(w.tracks, 6).next,-1);
    assert.equal(routeFor(w.tracks, 7).manual,true);
    assert.equal(listeningPass(slug, tracks, new URLSearchParams(w.query).get('route')).id, w.id);
    assert.deepEqual(startAtScene(w,'start'), {track:first,at:0});
    assert.deepEqual(startAtScene(w,last), {track:last,at:0});
    assert.equal(startAtScene(w,'11Б'), null);
    if (i>=2) assert.equal(startAtScene(w, '11'), null);
  }
  assert.deepEqual(listeningRoutes(slug, tracks.slice(0,-1)), []);
  for (const key of ['11А','11МА','10Б','Музей','11М']) {
    assert.deepEqual(listeningRoutes(slug,tracks.map(t=>t.id===key ? {...t,manualOnly:false}:t)),[]);
  }
  assert.deepEqual(listeningRoutes(slug, [...tracks.slice(0,-1), tracks.at(-2)]), []);
  assert.equal(listeningPass(slug, tracks, 'invalid').id, 'bureau');
});

test('A private edition changes the public description only with a complete, approved selection', () => {
  const { useEdition } = require('./work-feedback');
  const p = { slug: 'ingredient-sound', description: 'previous', previewDescription: 'split',
    previewEdition: 'new', tracks: [
      { id: 'a', series: '1', number: 1, shared: true, edition: 'old' },
      { id: 'b', series: '1', number: 2, shared: false, edition: 'new' },
      { id: 'c', series: '2', number: 1, shared: false, edition: 'new' },
    ] };
  const good = (ok) => assert.ok(ok);
  assert.throws(() => useEdition(p, { ids: ['b'], edition: 'new' }, good));
  assert.equal(p.description, 'previous');
  assert.deepEqual(p.tracks.filter((t) => t.shared).map((t) => t.id), ['a']);
  useEdition(p, { ids: ['b', 'c'], edition: 'new' }, good);
  assert.equal(p.description, 'split');
  assert.equal(p.previewDescription, undefined);
  assert.deepEqual(p.tracks.filter((t) => t.shared).map((t) => t.id), ['b', 'c']);
});

test('Both rehearsal routes run once and end before standby cues', async () => {
  const { listeningRoutes, listeningPass, routeFor } = await import('../src/work/playlist.js');
  const samples = [
    ['05', 355.315], ['06', 163.53], ['07', 602.59], ['07Б', 10.45, true],
    ['08', 227.616], ['09', 698.531], ['09М', 826.951, true], ['09Б', 128.42, true],
    ['Музей', 331.552, true],
  ];
  const list = samples.map(([id, duration, manualOnly]) =>
    Object.freeze({ id, title: id + ' · Звук', duration, manualOnly })).reverse();
  const slug = 'ingredient-sound';
  const [short, long] = listeningRoutes(slug, list);
  assert.equal(Math.round(short.duration), 2048);
  assert.equal(Math.round(long.duration), 2508);
  for (const path of [short, long]) {
    assert.equal(new Set(path.tracks.map((t) => t.id)).size, 9);
    let i = routeFor(path.tracks, 0).first;
    const played = [];
    while (i >= 0) {
      played.push(path.tracks[i].id);
      assert.ok(played.length < 7);
      i = routeFor(path.tracks, i).next;
    }
    assert.deepEqual(played, path === short
      ? ['05', '06', '07', '08', '09']
      : ['Музей', '05', '06', '07', '08', '09М']);
    for (let k = played.length; k < 9; k++) assert.equal(routeFor(path.tracks, k).next, -1);
  }
  assert.equal(listeningPass(slug, list, 'museum').id, 'museum');
  assert.equal(listeningPass(slug, list, 'other').id, 'bureau');
  assert.deepEqual(listeningRoutes('another', list), []);
  assert.deepEqual(listeningRoutes(slug, list.slice(1)), []);
  assert.deepEqual(listeningRoutes(slug, [...list.slice(1), list[1]]), []);
  assert.deepEqual(listeningRoutes(slug, list.map((t) => ({ ...t, manualOnly: false }))), []);
  assert.equal(listeningPass('other', list, 'museum').tracks, list);
});

test('Second route has its own position and status, with shared editorial marks', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'work-walk-'));
  const app = express();
  app.use(express.json());
  app.use('/api/work', work({ dataDir: root, requireAdmin: (req, res, next) => next() }));
  const slug = 'ingredient-sound';
  const file = path.join(root, 'work/projects', slug + '.json');
  fs.writeFileSync(file, JSON.stringify({
    slug, rev: 1, files: [], comments: [], tasks: [], questions: [], state: {},
    tracks: [{ id: 'start', title: '05 · У ёлки', duration: 60, series: 'start', number: 1 }],
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/work/admin/' + slug + '/listen';
  const position = { op: 'position', at: 6, track: 'start', when: 5 };
  const alternate = { ...position, route: 'museum', at: 26 };
  const send = async (...ops) => {
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ops }) });
    assert.equal(response.status, 200);
    return (await response.json()).listen;
  };
  const result = await send(position, { ...alternate, op: 'finish' }, { ...alternate, when: 3, at: 3 });
  assert.equal(result.cursor.at, 6);
  assert.equal(result.museum.cursor.at, 26);
  assert.ok(result.museum.finished && !result.finished);
  const after = await send({ ...alternate, op: 'add', id: 'walk-note', kind: 'noise', at: 21, when: 7 });
  assert.equal(after.marks.length, 1);
  assert.equal(after.museum.finished, null);
  const separate = await send({ ...position, route: 'bureau-open', at: 12 },
    { ...position, op: 'finish', route: 'museum-open', at: 17 });
  assert.equal(separate['bureau-open'].cursor.at, 12);
  assert.ok(separate['museum-open'].finished && !separate['bureau-open'].finished);
  const exported = await (await fetch(url + '/export')).json();
  assert.equal(exported.cursor.at, 6);
  assert.equal(exported.museum.cursor.at, 21);
  assert.equal(exported['bureau-open'].cursor.at, 12);
  assert.equal(exported['museum-open'].cursor.at, 17);
  assert.equal(exported.marks[0].id, 'walk-note');
});
