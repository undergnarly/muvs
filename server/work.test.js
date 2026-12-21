const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const express = require('express');
const work = require('./work');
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
  form.append('previous', track);
  const second = await (await admin('/test/tracks', 'POST', form)).json();
  assert.equal(second.tracks[1].number, 2);
  assert.equal(second.tracks[1].shared, false);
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
