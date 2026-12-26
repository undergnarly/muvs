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
  if (plan.edition === 3) data.edition = plan.edition;
  data.version = createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0, 20);
  // Independent of the programme version. A UI update never invalidates a
  // playback checkpoint and never requires the audio to be downloaded again.
  data.uiBuild = '10';
  return data;
}

// Pack only the operator's selected path and its own cues. The backup is
// usable in Files on a second device without a login or a running server.
function fallbackPack(show, route, tents, good, door) {
  const clean = value => value.replace(/[^\p{L}\p{N} «»().,_·—–-]/gu, '').trim().slice(0, 88);
  const get = id => show.files.find(x=>x.id===id);
  const end = route.finals[tents ? 0 : 1];
  const entry = door === 'ready' ? 1 : 0;
  const doorTitle = route.entrances ? ' · '+get(route.entrances[entry]).title : '';
  const label = route.title+doorTitle+' · '+(tents ? 'с шатрами' : 'без шатров');
  const files = [], playlist = ['#EXTM3U'];
  const lines = [show.title, show.release, label+' · '+route.note, '',
    'Резерв для ручного запуска',
    'В папке «Сцены» откройте записи по порядку. Это полные версии со вступлениями.',
    'Переходами и громкостью управляйте вручную. В этом архиве нет автоматического сведения.',
    'Реплики лежат отдельно. На одном плеере сначала поставьте музыку на паузу.',
    'Плейлист предназначен для прослушивания подряд. Он не ждёт команды на переход.', ''];
  const included = new Set();
  const steps = route.steps.map(x => route.entrances?.[0] === x ? route.entrances[entry] : x);
  if (route.opening) lines.push('Пролог для сбора гостей можно пропустить. Сама прогулка начинается со сцены 01.', '');
  for (const [i,id] of [...steps, end].entries()) {
    const f = get(id);
    good(f && !f.insert && !included.has(id), 'Сверяем маршрут.', 503);
    included.add(id);
    const title = String(i+(route.opening ? 0 : 1)).padStart(2,'0')+' · '+clean(f.title)+' ('+clean(id)+')';
    const name = 'Сцены/'+title+'.mp3';
    files.push({ name, sha:f.sha });
    playlist.push(name);
    lines.push(title, f.hint || '');
    if (f.auto) lines.push('По окончании сразу запустите '+f.auto+'.');
    if (f.cue) {
      const cue = get(f.cue);
      good(cue?.insert,'Сверяем реплики.',503);
      const cueName = 'Реплики/'+clean(cue.id)+' · '+clean(cue.title)+'.mp3';
      if (!included.has(cue.id)) files.push({ name:cueName, sha:cue.sha });
      included.add(cue.id);
      lines.push('По команде проводника — «'+cue.title+'» из папки «Реплики».');
    }
    lines.push('');
  }
  return { files, label:clean(show.release+' · '+label+' · '+end),
    plan:'\ufeff'+lines.join('\r\n'), sequence:playlist.join('\r\n')+'\r\n' };
}
function register({ api, get, good, assets, media, limit, requireAdmin }) {
  const load = () => get(projectId);
  const build = (req, p) => edition(p, assets, good, req.query.v === '3' ? score.pair : req.query.v === '2' ? score.first : score);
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
    res.json(build(req, p));
  });
  api.get('/conductor/program', (req, res) => {
    limit(req, 'guide-check', 120);
    res.json(build(req, authorized(req)));
  });
  api.get('/conductor/guide.pdf', (req, res) => {
    authorized(req);
    res.type('application/pdf').sendFile('conductor-ru.pdf', {root: __dirname, cacheControl:false, dotfiles:'deny'});
  });
  api.get('/conductor/backup/:version/:walk/:ending', async (req,res,next) => {
    let archive;
    try {
      limit(req,'guide-zip',24);
      const show=build(req, authorized(req));
      good(req.params.version===show.version,'Проверьте обновления пульта перед скачиванием.',409);
      const route=show.routes.find(r=>r.id===req.params.walk);
      good(route && ['tents.zip','open.zip'].includes(req.params.ending),'Выберите маршрут и финал.',404);
      good(req.query.door == null || (route.entrances && ['hide','ready'].includes(req.query.door)), 'Выберите вход в Бюро.', 400);
      const copy=fallbackPack(show,route,req.params.ending==='tents.zip',good,req.query.door);
      res.attachment(copy.label+'.zip').type('application/zip');
      if (req.method==='HEAD') return res.end();
      const {ZipArchive}=await import('archiver');
      if (res.destroyed) return;
      archive=new ZipArchive({store:true,statConcurrency:1});
      const fail=()=>res.destroy();
      res.once('close',()=>archive.abort());
      archive.on('warning',fail);
      archive.on('error',fail);
      archive.pipe(res);
      archive.append(Buffer.from(copy.plan,'utf8'),{name:'00 · Порядок запуска.txt'});
      archive.append(Buffer.from(copy.sequence,'utf8'),{name:'Прослушать подряд.m3u8'});
      archive.file(path.join(__dirname,'conductor-ru.pdf'),{name:'Памятка по пульту.pdf'});
      for(const {name,sha} of copy.files)archive.file(path.join(assets,sha),{name});
      await archive.finalize();
    } catch(err) {
      archive?.abort();
      if(res.headersSent)res.destroy();
      else next(err);
    }
  });
  api.get('/conductor/audio/:digest', (req, res) => {
    limit(req, 'guide-audio', 300);
    const { files } = build(req, authorized(req));
    const track = files.find((x) => x.sha === req.params.digest);
    good(track, 'Запись отсутствует в этой программе.', 404);
    return media(res, assets, track.sha, 'audio/mpeg');
  });
}
module.exports = { register, token, accepts, edition };
