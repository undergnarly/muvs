const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const yauzl = require('yauzl');
const work = require('./work');

function inspectZip(data) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(data, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const files = [];
      zip.on('error', reject);
      zip.on('end', () => resolve(files));
      zip.on('entry', (entry) => {
        zip.openReadStream(entry, (err, stream) => {
          if (err) return reject(err);
          const bytes = [];
          stream.on('data', (b) => bytes.push(b));
          stream.on('error', reject);
          stream.on('end', () => {
            files.push([entry.fileName, Buffer.concat(bytes).toString()]);
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

test('Review downloads only serve the shared player files and follow visibility and link changes', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'muvs-dl-'));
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
  await new Promise((resolve) => server.once('listening', resolve));
  t.after(() => {
    server.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port + '/api/work';
  const key = 'demo';
  const p = {
    slug: 'album',
    title: 'Сцены 6–9',
    share: key,
    tracks: [],
    files: [],
    comments: [],
    tasks: [],
    rev: 2,
  };
  const add = (series, number, title, shared, format = 'audio/mpeg') => {
    const id = series + number,
      file = (p.tracks.length + 1).toString(16).repeat(32);
    fs.writeFileSync(path.join(root, 'work/media', file), 'media-' + id);
    p.tracks.push({ id, file, number, series, shared, title, mime: format, wav: 'studio-file', duration: 4 });
  };
  add('a', 1, 'Ранняя версия', true);
  add('a', 2, '06 Наводнение', true);
  add('a', 3, 'Заметки студии', false);
  add('b', 2, '06 Наводнение', true);
  add('c', 2, '../07Б Письмо.wav', true, 'audio/wav');
  add('d', 1, 'Скрытая сцена', false);
  const resource = '9'.repeat(64);
  fs.writeFileSync(path.join(root, 'work/media', resource), 'unshared wav');
  p.files.push({ id: 'studio-file', file: resource, mime: 'audio/wav' });
  fs.writeFileSync(path.join(root, 'work/projects/album.json'), JSON.stringify(p));
  const post = (url, obj) =>
    fetch(base + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-test-admin': 'yes' },
      body: JSON.stringify(obj),
    });
  const action = (action, more) => post('/admin/album/actions', { action, ...more });
  const r = await post('/review/album/open', { key });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const get = (url, headers = {}) => fetch(base + '/review/album' + url, { headers: { cookie, ...headers } });
  const one = '/download/a2',
    all = '/downloads.zip';
  assert.equal((await get(one)).status, 403);
  assert.equal((await get(all)).status, 403);
  assert.equal((await action('downloads', { value: 'true' })).status, 400);
  assert.equal((await action('downloads', { value: true })).status, 200);
  for (const path of [one, all]) assert.equal((await get(path, { cookie: '' })).status, 403);
  const view = await (await get('')).json();
  assert.equal(view.downloads, true);
  assert.equal(view.tracks[1].format, 'mp3');
  assert.ok(!JSON.stringify(view).includes('studio-file'));
  for (const id of ['a3', 'd1', 'studio-file', resource])
    assert.equal((await get('/download/' + id)).status, 404);
  const single = await get(one);
  assert.ok(single.ok);
  assert.match(single.headers.get('content-type'), /audio\/mpeg/);
  assert.match(
    decodeURIComponent(single.headers.get('content-disposition')),
    /attachment.*06 Наводнение.mp3/,
  );
  assert.equal(await single.text(), 'media-a2');
  const portion = await get(one, { range: 'bytes=0-4' });
  assert.equal(portion.status, 206);
  assert.equal(await portion.text(), 'media');
  assert.equal(await (await get('/download/a1')).text(), 'media-a1');
  const download = await get(all);
  assert.match(download.headers.get('content-type'), /application\/zip/);
  assert.match(decodeURIComponent(download.headers.get('content-disposition')), /attachment.*Сцены 6–9.zip/);
  assert.match(download.headers.get('cache-control'), /no-store/);
  const files = await inspectZip(Buffer.from(await download.arrayBuffer()));
  assert.deepEqual(files, [
    ['06 Наводнение.mp3', 'media-a2'],
    ['06 Наводнение (2).mp3', 'media-b2'],
    ['07Б Письмо.wav', 'media-c2'],
  ]);
  assert.equal((await action('visibility', { id: 'a2', value: false })).status, 200);
  assert.equal((await get(one)).status, 404);
  const updated = await inspectZip(Buffer.from(await (await get(all)).arrayBuffer()));
  assert.deepEqual(updated[0], ['Ранняя версия.mp3', 'media-a1']);
  await action('downloads', { value: false });
  assert.equal((await get('/audio/b2')).status, 200);
  assert.equal((await get('/download/b2')).status, 403);
  assert.equal((await get(all)).status, 403);
  await action('downloads', { value: true });
  await action('link', { mode: 'rotate' });
  assert.equal((await get('/download/b2')).status, 403);
  assert.equal((await get(all)).status, 403);
});
