'use strict';
// One PM2 process owns small, atomic per-project documents. Media lives outside the web root.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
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
function publicView(p) {
  const versions = p.tracks
    .filter((t) => t.shared)
    .map(({ id, title, number, duration, peaks, created, description, series }) => ({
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
    comments: p.comments.filter((c) => ids.has(c.track) && !c.private),
    rev: p.rev,
  };
}
const entry = (p) => ({
  slug: p.slug,
  title: p.title,
  description: p.description,
  updated: p.updated,
  rev: p.rev,
  count: new Set(p.tracks.map((t) => t.series)).size,
  open: p.comments.filter((c) => !c.done).length,
  tasks: p.tasks.length,
  left: p.tasks.filter((t) => !t.done).length,
  plan: !!p.plan,
  shared: !!p.share,
});
function adminView(p) {
  const { files, ...rest } = p;
  return { ...rest, plan: !!p.plan };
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
  const planSteps = ['j0', 'j1', 'j2', 'j3', 'j4', 'j5', 'jExtra7', 'jExtra8'];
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
  // Migrate the first normalized waveforms to the integer scale of the studio player.
  {
    const name = 'secret-ingredient';
    if (fs.existsSync(fileFor(name))) {
      const p = get(name);
      if (p.plan === 'de5f4cb420d3a42e439a3265f4ab843ca0592fe4dd7a8348d0bc56eb50bf730c') {
        const convert = (data) => data.map((x) => Math.min(100, Math.round(94 * Math.sqrt(x))));
        const replace = (hash, fn) => {
          const text = fs.readFileSync(path.join(assets, hash), 'utf8');
          const version = fn(text);
          const key = require('node:crypto').createHash('sha256').update(version).digest('hex');
          const destination = path.join(assets, key);
          if (!fs.existsSync(destination))
            fs.writeFileSync(destination, version, { mode: 0o600, flag: 'wx' });
          return key;
        };
        const js = p.files.find((f) => f.id === 'client-pre');
        js.file = replace(js.file, (source) =>
          source
            .replace('открываю по одному сету «сухой 21»', 'открываю общий сет «01–09 • Голос PRE CODEX»')
            .replace('к рабочим прослушкам от 21 декабря', 'к голосу PRE от 21 декабря')
            .replace('Правки переноси в копии сетов.', 'Для правок сохрани свою копию общего сета PRE.'),
        );
        p.plan = replace(p.plan, (text) =>
          text.replace(
            /(<script id="data" type="application\/json">)([\s\S]+?)(<\/script>)/,
            (_, head, body, tail) => {
              const d = JSON.parse(body);
              for (const a of Object.keys(d.waves)) {
                if (Math.max(...d.waves[a]) <= 1) d.waves[a] = convert(d.waves[a]);
              }
              if (d.jobs?.[0]?.desc)
                d.jobs[0].desc =
                  'Сравни короткие варианты на странице проекта. Открой в Live общий сет PRE, сохрани свою копию. Сверь статус 07-028.';
              return head + JSON.stringify(d).replaceAll('<', '\\u003c') + tail;
            },
          ),
        );
        for (const t of p.tracks) if (t.wav && Math.max(...t.peaks) <= 1) t.peaks = convert(t.peaks);
        save(p);
      }
    }
  }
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
    res.json(publicView(p));
  });
  api.get('/review/:slug', (req, res) => res.json(publicView(review(req))));
  api.get('/review/:slug/audio/:id', (req, res) => {
    const t = review(req).tracks.find((t) => t.id === req.params.id && t.shared);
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
    res.json(publicView(save(p)));
  });
  api.use('/admin', requireAdmin);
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
    return media(res, assets, f.file, f.mime, f.download);
  });
  api.get('/admin/:slug/plan', (req, res) => {
    const p = get(req.params.slug);
    good(p.plan, 'Монтажный лист пока не создан.', 404);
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
        case 'visibility':
          good(typeof b.value === 'boolean');
          find(p.tracks).shared = b.value;
          break;
        case 'track': {
          const t = find(p.tracks);
          t.title = str(b.title);
          t.description = str(b.description, 800, true);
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
          find(p.comments).done = b.done;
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
        const parent = p.tracks.find((t) => t.id === b.previous);
        good(!b.previous || parent, 'Выберите исходную версию.');
        const series = parent?.series || uid();
        const number = 1 + Math.max(0, ...p.tracks.filter((t) => t.series === series).map((t) => t.number));
        const duration = time(Number(b.duration), 86400);
        good(duration > 0);
        p.tracks.push({
          file: file.filename,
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
