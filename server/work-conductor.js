'use strict';
// Read-only invitations to the conductor. No calls to the editorial API,
// full-size masters or source recordings are needed on a guide's device.
const fs = require('node:fs');
const path = require('node:path');
const { createHmac, createHash, timingSafeEqual } = require('node:crypto');
const score = require('./work-ingredient');
const projectId = 'ingredient-sound';
const cookie = 'show_guide';
const token = (project) => project?.slug === projectId && typeof project.share === 'string' &&
  project.share.length >= 24
  ? createHmac('sha256', project.share).update('muvs/ingredient/guide/1').digest('base64url').slice(0, 24)
  : '';
function accepts(project, value) {
  const key = token(project);
  return !!key && typeof value === 'string' && /^[a-zA-Z0-9_-]{24}$/.test(value)
    && timingSafeEqual(Buffer.from(value), Buffer.from(key));
}

function edition(project, assets, good, plan = score) {
  // File names are immutable SHA-256 digests. Bind only to the reviewed cut
  // and never expose the admin document, comments, scripts or internal paths.
  const files = [];
  const add = (meta, source) => {
    good(source && /^[a-f0-9]{64}$/.test(source.file) && source.mime === 'audio/mpeg'
      && Number.isFinite(source.duration) && source.duration > 0
      && Array.isArray(source.peaks), 'Подготовка программы. Попробуйте позже.', 503);
    const stat = fs.lstatSync(path.join(assets, source.file), { throwIfNoEntry: false });
    good(stat?.isFile() && stat.size > 0, 'Запись ещё загружается.', 503);
    files.push({ ...meta, sha: source.file, bytes: stat.size, duration: source.duration, peaks: source.peaks });
  };
  for (const [scene, meta] of Object.entries(plan.review)) {
    const current = project.tracks.filter((t) => t.scene === scene && t.shared === true);
    good(current.length === 1, 'Обновляем записи. Повторите позже.', 503);
    add(meta, current[0]);
  }
  for (const { media, ...meta } of plan.guide) add(meta, media);
  const data = { schema: 1, title: 'Секретный ингредиент', release: plan.release, complete: plan.complete,
    files, routes: plan.routes };
  data.version = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 20);
  // Independent of the programme version. A UI update never invalidates a
  // playback checkpoint and never requires the audio to be downloaded again.
  data.uiBuild = '04';
  return data;
}

function register({ api, get, good, assets, media, limit, requireAdmin }) {
  const load = () => get(projectId);
  function authorized(req) {
    const p = load();
    const pair = (req.headers.cookie || '').split(/;\s*/).find((q) => q.startsWith(cookie + '='));
    good(accepts(p, pair?.slice(cookie.length + 1)), 'Откройте полную ссылку на пульт.', 403);
    return p;
  }
  api.get('/admin/ingredient-sound/conductor/link', requireAdmin, (_req, res) => {
    const key = token(load());
    good(key, 'Сначала откройте доступ к проекту.', 409);
    res.redirect(302, '/p/go.html#' + key);
  });
  api.post('/conductor/open', (req, res) => {
    limit(req, 'guide-open', 36);
    const p = load();
    good(accepts(p, req.body?.key), 'Проверьте ссылку на пульт.', 403);
    res.cookie(cookie, token(p), { secure: true, httpOnly: true, sameSite: 'strict',
      path: '/api/work/conductor', maxAge: 30 * 24 * 3600000 });
    res.json(edition(p, assets, good));
  });
  api.get('/conductor/program', (req, res) => {
    limit(req, 'guide-check', 120);
    res.json(edition(authorized(req), assets, good));
  });
  api.get('/conductor/guide.pdf', (req, res) => {
    authorized(req);
    res.type('application/pdf').sendFile('conductor-ru.pdf', {root: __dirname, cacheControl:false, dotfiles:'deny'});
  });
  api.get('/conductor/audio/:digest', (req, res) => {
    limit(req, 'guide-audio', 300);
    const { files } = edition(authorized(req), assets, good);
    const track = files.find((x) => x.sha === req.params.digest);
    good(track, 'Запись отсутствует в этой программе.', 404);
    return media(res, assets, track.sha, 'audio/mpeg');
  });
}
module.exports = { register, token, accepts, edition };
