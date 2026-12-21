'use strict';

const fs = require('node:fs');
const path = require('node:path');
const scope = require('./work-scope');

const extensions = {
  'audio/mpeg': 'mp3',
  'audio/mp4': 'm4a',
  'audio/wav': 'wav',
  'audio/flac': 'flac',
  'audio/ogg': 'ogg',
};

// Portable filenames for Windows, Finder, iOS and ZIP readers. Treat a title as text only.
function stem(title) {
  const clean = String(title || '')
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let name = '';
  for (const ch of clean) {
    if (Buffer.byteLength(name + ch) > 210) break;
    name += ch;
  }
  name = name.replace(/^[. ]+|[. ]+$/g, '') || 'MUVS';
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name) ? '_' + name : name;
}

function latest(tracks) {
  const bySeries = new Map();
  for (const t of tracks) {
    const key = t.series || t.id;
    if (!bySeries.has(key) || bySeries.get(key).number < t.number) bySeries.set(key, t);
  }
  return [...bySeries.values()];
}

function registerDownloads({ api, assets, review, good, limit }) {
  function available(req) {
    const p = review(req);
    good(p.downloads === true, 'Скачивание выключено.', 403);
    return { title: p.title, tracks: scope.selection(p).tracks.filter((t) => t.shared) };
  }
  function file(t, used = new Set()) {
    // Use precisely the audio that the client can play. Never use a linked studio resource.
    good(
      t && Object.hasOwn(extensions, t.mime) && /^[a-f0-9]{32,64}$/.test(t.file),
      'Запись недоступна.',
      404,
    );
    const source = path.join(assets, t.file);
    good(fs.lstatSync(source, { throwIfNoEntry: false })?.isFile(), 'Запись недоступна.', 404);
    const ext = extensions[t.mime];
    const base = stem(t.title.replace(new RegExp('\\.' + ext + '$', 'i'), ''));
    let name = base + '.' + ext;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = base + ' (' + i + ').' + ext;
    used.add(name.toLowerCase());
    return { source, name };
  }
  api.get('/review/:slug/download/:id', (req, res) => {
    const { tracks } = available(req);
    const t = tracks.find((track) => track.id === req.params.id);
    const { name } = file(t);
    res.attachment(name).type(t.mime);
    return res.sendFile(t.file, { root: assets, cacheControl: false, dotfiles: 'deny', acceptRanges: true });
  });
  api.get('/review/:slug/downloads.zip', async (req, res) => {
    const { title, tracks } = available(req);
    good(tracks.length, 'Нет доступных записей.', 404);
    limit(req, 'zip', 12);
    const used = new Set();
    // Match the order and newest visible version of each row in the review player.
    const files = latest(tracks).map((t) => file(t, used));
    res.attachment(stem(title) + '.zip').type('application/zip');
    if (req.method === 'HEAD') return res.end();
    const { ZipArchive } = await import('archiver');
    if (res.destroyed) return;
    const archive = new ZipArchive({ store: true, statConcurrency: 1 });
    const fail = () => res.destroy();
    res.once('close', () => archive.abort());
    archive.on('warning', fail);
    archive.on('error', fail);
    archive.pipe(res);
    for (const { source, name } of files) archive.file(source, { name });
    void archive.finalize().catch(fail);
  });
}

module.exports = { registerDownloads, extensions };
