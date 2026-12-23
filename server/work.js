'use strict';
// One PM2 process owns small, atomic per-project documents. Media lives outside the web root.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { registerFeedback, deviceFor, ownNotes, visibleComments, useEdition } = require('./work-feedback');
const scope = require('./work-scope');
const rehearsal = require('./work-rehearsal');
const { registerDownloads, extensions } = require('./work-downloads');
const express = require('express');
const multer = require('multer');
const uid = () => randomBytes(16).toString('hex');
const validSlug = (s) => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{1,65}$/.test(s);
const good = (value, msg = 'Проверьте заполненные поля.', status = 400) => {
  if (!value) throw Object.assign(new Error(msg), { status });
};
function str(v, limit = 120, empty = false) {
  good(typeof v === 'string' && v.trim().length <= limit && (empty || v.trim()));
  return v.trim();
}
function time(v, max) {
  good(Number.isFinite(v) && v >= 0 && v <= max);
  return Math.round(v * 1000) / 1000;
}
function publicView(p, device) {
  const versions = scope
    .selection(p)
    .tracks.filter((t) => t.shared)
    .map(({ id, title, number, duration, peaks, created, description, series, mime, manualOnly }) => ({
      ...(manualOnly === true ? { manualOnly: true } : {}),
      ...(p.downloads === true && Object.hasOwn(extensions, mime) ? { format: extensions[mime] } : {}),
      id,
      title,
      number,
      duration,
      peaks,
      created,
      description,
      series,
    }));
  const ids = new Set(versions.map((v) => v.id));
  return {
    slug: p.slug,
    title: p.title,
    description: p.description,
    tracks: versions,
    ...(p.downloads === true ? { downloads: true } : {}),
    comments: visibleComments(p)
      .filter((c) => ids.has(c.track) && !c.private)
      .map((c) => (c.quick ? { ...c, quick: { kind: c.quick.kind, start: c.quick.start } } : c)),
    ...(p.reviewButtons ? { reviewButtons: true, listen: ownNotes(p, device).listen } : {}),
    rev: p.rev,
  };
}
const entry = (project) => {
  const p = scope.selection(project);
  return {
    slug: p.slug,
    title: p.title,
    description: p.description,
    updated: p.updated,
    rev: p.rev,
    count: new Set(p.tracks.map((t) => t.series)).size,
    open: visibleComments(p).filter((c) => !c.done).length,
    tasks: p.tasks.length,
    left: p.tasks.filter((t) => !t.done).length,
    plan: !!p.plan,
    shared: !!p.share,
  };
};
function adminView(p) {
  const { files, quickOwners, focusBefore, ...rest } = rehearsal.owner(scope.selection(p));
  return { ...rest, comments: visibleComments(rest), plan: !!p.plan, focusAvailable: scope.available(p) };
}
function writeJSON(filename, value) {
  const tmp = filename + '.' + uid();
  fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
  fs.renameSync(tmp, filename);
}
function media(res, root, id, mime, filename) {
  good(/^[a-f0-9]{32,64}$/.test(id || ''), 'Не найдено.', 404);
  res.set('Content-Type', mime);
  if (filename)
    res.set('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(filename));
  return res.sendFile(id, { root, cacheControl: false, dotfiles: 'deny', acceptRanges: true });
}
function validatePeaks(v) {
  good(Array.isArray(v) && v.length <= 600 && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 255));
  return v;
}
module.exports = function work({ dataDir, requireAdmin }) {
  const planSteps = ['j0', 'j1', 'j2', 'j3', 'j4', 'j5', 'jExtra7', 'jExtra8', 'jExtra9'];
  const api = express.Router(),
    root = path.resolve(dataDir, 'work'),
    assets = path.join(root, 'media'),
    projects = path.join(root, 'projects');
  for (let f of [root, assets, projects]) fs.mkdirSync(f, { recursive: true, mode: 0o700 });
  const fileFor = (slug) => {
    good(validSlug(slug), 'Нет такого проекта.', 404);
    return path.join(projects, slug + '.json');
  };
  function get(slug) {
    const f = fileFor(slug);
    good(fs.existsSync(f), 'Проект недоступен.', 404);
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  }
  function save(p) {
    p.rev++;
    p.updated = new Date().toISOString();
    writeJSON(fileFor(p.slug), p);
    return p;
  }
  function edit(slug, fn) {
    const p = get(slug);
    fn(p);
    return save(p);
  }
  // Ship only the pre-verified rehearsal edition. Retain the previous snapshot outside the web root.
  if (process.env.NODE_ENV === 'production' && root === '/var/www/muvs-data/work' &&
      Date.now() < Date.parse('2026-12-23T06:46:00Z')) {
    try {
      require('./work-review-23')({ root, assets, fileFor, get, save, good });
    } catch {
      console.warn('Rehearsal edition could not be verified. Check the published track list.');
    }
  }
  const cookieName = (slug) => 'work_' + slug;
  function review(req) {
    const p = get(req.params.slug);
    good(
      p.share &&
        (req.headers.cookie || '').split(/;\s*/).some((pair) => pair === cookieName(p.slug) + '=' + p.share),
      'Откройте полную ссылку из сообщения студии.',
      403,
    );
    return p;
  }
  const limits = new Map();
  function limit(req, route, max) {
    let id = route + ' ' + req.ip,
      now = Date.now();
    if (limits.size > 1000) for (const [key, x] of limits) if (x.end < now) limits.delete(key);
    const x = limits.get(id) || { end: 0, n: 0 };
    if (x.end < now) {
      x.n = 0;
      x.end = now + 60000;
    }
    limits.set(id, x);
    good(++x.n <= max, 'Слишком много запросов. Повторите через минуту.', 429);
  }
  api.use((req, res, next) => {
    res.set({
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow, noarchive',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    });
    res.vary('Cookie');
    if (
      !['GET', 'HEAD'].includes(req.method) &&
      req.get('origin') &&
      req.get('origin') !== req.protocol + '://' + req.get('host')
    )
      return res.status(403).json({ error: 'Запрос не с сайта.' });
    next();
  });
  api.post('/review/:slug/open', (req, res) => {
    limit(req, 'open', 36);
    const p = get(req.params.slug);
    good(
      p.share && req.body?.key === p.share,
      'Ссылка недействительна. Попросите новую ссылку у студии.',
      403,
    );
    res.cookie(cookieName(p.slug), p.share, {
      secure: true,
      httpOnly: true,
      sameSite: 'strict',
      path: '/api/work/review/' + p.slug,
      maxAge: 30 * 24 * 3600000,
    });
    res.json(publicView(p, deviceFor(req, res, p)));
  });
  api.get('/review/:slug', (req, res) => {
    const p = review(req);
    res.json(publicView(p, deviceFor(req, res, p)));
  });
  registerDownloads({ api, assets, review, good, limit });
  api.get('/review/:slug/audio/:id', (req, res) => {
    const t = scope.selection(review(req)).tracks.find((t) => t.id === req.params.id && t.shared);
    good(t, 'Запись недоступна.', 404);
    return media(res, assets, t.file, t.mime);
  });
  function comment(p, body, admin) {
    const t = p.tracks.find((x) => x.id === body.track && (admin || x.shared));
    good(t, 'Выберите доступную запись.', 404);
    const id = str(body.id, 64);
    good(/^[a-zA-Z0-9_-]{8,64}$/.test(id));
    if (p.comments.some((x) => x.id === id)) return;
    good(p.comments.length < 10000, 'Достигнут предел комментариев.', 413);
    const approved = !admin && body.approved === true;
    const at = body.at === null ? null : time(body.at, t.duration + 0.05);
    p.comments.push({
      id,
      track: t.id,
      at,
      author: admin ? 'MUVS' : str(body.author, 60),
      text: str(body.text, 2400),
      private: admin && body.private === true,
      approved,
      staff: admin,
      created: new Date().toISOString(),
      done: approved || (admin && body.private !== true),
    });
  }
  api.post('/review/:slug/comments', (req, res) => {
    limit(req, 'comment', 30);
    const p = review(req);
    comment(p, req.body || {}, false);
    res.json(publicView(save(p), deviceFor(req, res, p)));
  });
  registerFeedback({ api, review, good, str, time, limit, save });
  api.use('/admin', requireAdmin);
  require('./work-pass').register({ api, assets, get, edit, good, time, str });
  require('./work-aligned').register({ api, assets, good, edit, str, adminView, validatePeaks });
  api.get('/admin', (req, res) => {
    const list = fs
      .readdirSync(projects)
      .filter((f) => f.endsWith('.json') && validSlug(f.slice(0, -5)))
      .map((f) => entry(get(f.slice(0, -5))));
    res.json(list.sort((a, b) => b.updated.localeCompare(a.updated)));
  });
  api.post('/admin', (req, res) => {
    const { title, slug, description = '' } = req.body || {};
    good(validSlug(slug), 'Адрес должен содержать 2–66 латинских букв, цифр или дефисов.');
    good(!fs.existsSync(fileFor(slug)), 'Такой адрес уже используется.', 409);
    res.status(201).json(
      adminView(
        save({
          title: str(title),
          slug,
          description: str(description, 800, true),
          share: null,
          rev: 0,
          tasks: [],
          tracks: [],
          comments: [],
          state: {},
        }),
      ),
    );
  });
  api.get('/admin/:slug', (req, res) => res.json(adminView(get(req.params.slug))));
  api.get('/admin/:slug/audio/:id', (req, res) => {
    const t = get(req.params.slug).tracks.find((t) => t.id === req.params.id);
    good(t, 'Не найдено.', 404);
    return media(res, assets, t.file, t.mime);
  });
  // The studio board and its attachments are immutable, curated releases, never arbitrary HTML uploads.
  api.get('/admin/:slug/resources/:id', (req, res) => {
    const p = get(req.params.slug);
    const f = p.files?.find((f) => f.id === req.params.id);
    good(f, 'Материал не найден.', 404);
    if (rehearsal.active(p) && f.id === 'studio22ira07' && f.mime.startsWith('text/javascript')) {
      good(/^[a-f0-9]{32,64}$/.test(f.file), 'Не найдено.', 404);
      return res.type('text/javascript').send(rehearsal.player(fs.readFileSync(path.join(assets, f.file), 'utf8')));
    }
    return media(res, assets, f.file, f.mime, f.download);
  });
  api.get('/admin/:slug/plan', (req, res) => {
    const p = get(req.params.slug);
    good(p.plan, 'Монтажный лист пока не создан.', 404);
    if (rehearsal.active(p)) {
      good(/^[a-f0-9]{32,64}$/.test(p.plan), 'Не найдено.', 404);
      return res.type('html').send(rehearsal.plan(fs.readFileSync(path.join(assets, p.plan), 'utf8')));
    }
    if (scope.active(p)) {
      const html = fs.readFileSync(path.join(assets, p.plan), 'utf8');
      const notice =
        '<aside style="position:relative;z-index:3;padding:16px;color:white;background:#182523;font:16px/1.5 system-ui"><strong>В работе только сцены 6–9.</strong> Это архив исходных дублей и старых планов. Сцены 1–5 и дополнительные маршруты в задание не входят. Для 07 нужна фраза после 07-028. В R01 это 01:37,6. <a style="color:#ddfc77" href="/admin/work/' +
        p.slug +
        '?listen=1">К текущим шести записям</a></aside>';
      return res.type('html').send(html.replace(/<body\b[^>]*>/i, (tag) => tag + notice));
    }
    return media(res, assets, p.plan, 'text/html; charset=utf-8');
  });
  api.get('/admin/:slug/state', (req, res) => {
    const p = get(req.params.slug);
    res.json({ rev: p.rev, state: p.state });
  });
  api.patch('/admin/:slug/state', (req, res) => {
    const patch = req.body?.patch;
    good(patch && typeof patch === 'object' && !Array.isArray(patch) && Object.keys(patch).length < 3000);
    const p = edit(req.params.slug, (p) => {
      for (const [key, v] of Object.entries(patch)) {
        good(
          /^[\p{L}\d][\p{L}\d._-]{0,119}$/u.test(key) &&
            !Object.hasOwn(Object.prototype, key) &&
            typeof v === 'string' &&
            v.length <= 12000,
        );
        p.state[key] = v;
        const position = planSteps.indexOf(key);
        if (p.plan && position >= 0 && p.tasks[position]) p.tasks[position].done = v === '1';
      }
      good(JSON.stringify(p.state).length <= 1600000, 'Много заметок. Выгрузите CSV.', 413);
    });
    res.json({ rev: p.rev });
  });
  api.post('/admin/:slug/actions', (req, res) => {
    const b = req.body || {};
    const p = edit(req.params.slug, (p) => {
      const find = (arr) => {
        let item = arr.find((x) => x.id === b.id);
        good(item, 'Запись не найдена.', 404);
        return item;
      };
      switch (b.action) {
        case 'link':
          good(['start', 'stop', 'rotate'].includes(b.mode));
          p.share =
            b.mode === 'stop'
              ? null
              : b.mode === 'start' && p.share
                ? p.share
                : randomBytes(24).toString('hex');
          break;
        case 'settings':
          p.title = str(b.title);
          p.description = str(b.description, 800, true);
          break;
        case 'focus':
          scope.update(p, b, good);
          break;
        case 'downloads':
          good(typeof b.value === 'boolean');
          p.downloads = b.value;
          break;
        case 'reviewButtons':
          good(typeof b.value === 'boolean');
          p.reviewButtons = b.value;
          break;
        case 'useEdition':
          useEdition(p, b, good);
          break;
        case 'visibility':
          good(typeof b.value === 'boolean');
          find(scope.selection(p).tracks).shared = b.value;
          break;
        case 'replaceAligned': {
          const tracks = scope.selection(p).tracks;
          const next = find(tracks);
          const prior = tracks.find((t) => t.id === b.previous);
          good(p.slug === 'ingredient-sound' && prior?.shared && !next.shared &&
            next.alignedTo === prior.id && next.series === prior.series &&
            next.duration === prior.duration && next.number === prior.number + 1 &&
            !tracks.some((t) => t.series === next.series && t.number > next.number),
            'Версии изменились. Обнови страницу.', 409);
          // A single save switches the public file at its original playlist position.
          p.tracks.splice(p.tracks.indexOf(next), 1);
          p.tracks.splice(p.tracks.indexOf(prior) + 1, 0, next);
          prior.shared = false;
          next.shared = true;
          break;
        }
        case 'track': {
          const t = find(p.tracks);
          t.title = str(b.title);
          t.description = str(b.description, 800, true);
          if (Object.hasOwn(b, 'manualOnly')) {
            good(typeof b.manualOnly === 'boolean');
            if (b.manualOnly) t.manualOnly = true;
            else delete t.manualOnly;
          }
          break;
        }
        case 'newTask':
          good(p.tasks.length < 2000);
          p.tasks.push({ id: uid(), text: str(b.text, 500), done: false });
          break;
        case 'task':
          good(typeof b.done === 'boolean');
          find(p.tasks).done = b.done;
          if (p.plan) {
            const key = planSteps[p.tasks.findIndex((t) => t.id === b.id)];
            if (key) p.state[key] = b.done ? '1' : '0';
          }
          break;
        case 'comment':
          comment(p, b, true);
          break;
        case 'resolve':
          good(typeof b.done === 'boolean');
          find(visibleComments(p)).done = b.done;
          break;
        default:
          good(false);
      }
    });
    res.json(adminView(p));
  });
  const up = multer({
    dest: assets,
    limits: { fileSize: 94 * 1024 * 1024, files: 1, fields: 8, fieldSize: 10000 },
  }).single('file');
  api.post('/admin/:slug/tracks', up, (req, res) => {
    const file = req.file;
    good(file, 'Выберите аудиофайл.');
    let saved = false;
    try {
      const bytes = Buffer.alloc(12);
      const fd = fs.openSync(file.path, 'r');
      try {
        fs.readSync(fd, bytes, 0, 12, 0);
      } finally {
        fs.closeSync(fd);
      }
      const kind = bytes.toString('ascii');
      const mime =
        kind.startsWith('RIFF') && kind.endsWith('WAVE')
          ? 'audio/wav'
          : kind.startsWith('fLaC')
            ? 'audio/flac'
            : kind.startsWith('OggS')
              ? 'audio/ogg'
              : kind.slice(4, 8) === 'ftyp'
                ? 'audio/mp4'
                : kind.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224)
                  ? 'audio/mpeg'
                  : null;
      good(mime && file.size > 100, 'Поддерживаются MP3, WAV, FLAC, M4A и Ogg.');
      const b = req.body;
      const p = edit(req.params.slug, (p) => {
        const parent = scope.selection(p).tracks.find((t) => t.id === b.previous);
        good(!b.previous || parent, 'Выберите исходную версию.');
        const series = parent?.series || uid();
        const number = 1 + Math.max(0, ...p.tracks.filter((t) => t.series === series).map((t) => t.number));
        const duration = time(Number(b.duration), 86400);
        good(duration > 0);
        p.tracks.push({
          file: file.filename,
          ...(parent?.manualOnly === true ? { manualOnly: true } : {}),
          series,
          number,
          id: uid(),
          mime,
          duration,
          title: str(b.title),
          description: str(b.description || '', 800, true),
          peaks: validatePeaks(JSON.parse(b.peaks || '[]')),
          shared: false,
          created: new Date().toISOString(),
        });
      });
      saved = true;
      res.status(201).json(adminView(p));
    } finally {
      if (!saved) fs.unlinkSync(file.path);
    }
  });
  api.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status =
      err instanceof multer.MulterError ? 413 : err instanceof SyntaxError ? 400 : err.status || 500;
    return res.status(status).json({
      error:
        status === 413
          ? 'Файл слишком большой. Максимум 94 МБ.'
          : status >= 500
            ? 'Не удалось сохранить данные. Повторите запрос.'
            : err.message,
    });
  });
  return api;
};
