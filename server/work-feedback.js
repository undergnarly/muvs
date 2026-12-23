'use strict';
// Feedback from an authorised reviewer is a versioned comment. Never merge it into the
// editor's listen queue or accept any reviewer-supplied role, cue sheet or resolution.
const { randomBytes } = require('node:crypto');
const { edits } = require('./work-pass');
const validDevice = /^[a-f0-9]{48}$/;

function deviceFor(req, res, p) {
  if (!p.reviewButtons) return null;
  const name = 'work_reviewer_' + p.slug;
  const pair = (req.headers.cookie || '').split(/;\s*/).find((x) => x.startsWith(name + '='));
  const id = pair && pair.slice(name.length + 1);
  if (id && validDevice.test(id)) return id;
  if (!res) return null;
  const created = randomBytes(24).toString('hex');
  res.cookie(name, created, {
    secure: true,
    httpOnly: true,
    sameSite: 'strict',
    path: '/api/work/review/' + p.slug,
    maxAge: 30 * 24 * 3600000,
  });
  return created;
}

const visibleComments = (p) => p.comments.filter((c) => !c.withdrawn);
function ownNotes(p, device) {
  const shared = new Map(p.tracks.filter((t) => t.shared).map((t) => [t.id, t]));
  const marks = [];
  if (device)
    for (const c of p.comments) {
      if (!c.quick || c.private || c.staff || !shared.has(c.track) || p.quickOwners?.[c.id] !== device)
        continue;
      const t = shared.get(c.track),
        { kind, note, start, previous } = c.quick;
      const prev = shared.get(previous);
      marks.push({
        id: c.id,
        kind,
        track: t.id,
        title: t.title,
        version: t.number,
        at: c.at,
        start,
        label: edits[kind][0],
        note,
        cancelled: !!c.withdrawn,
        applied: c.done ? 'Выполнено' : undefined,
        ...(prev
          ? { prev: { track: prev.id, start: Math.max(0, prev.duration - (5 - c.at)), title: prev.title } }
          : {}),
      });
    }
  return { rev: p.rev, listen: { marks } };
}
function describe(kind, note) {
  return kind === 'note' ? note : edits[kind][0] + (note ? ' · ' + note : '');
}
function registerFeedback({ api, review, good, str, time, limit, save }) {
  api.post('/review/:slug/listen', (req, res) => {
    limit(req, 'review-listen', 80);
    const p = review(req);
    const device = deviceFor(req, null, p);
    good(p.reviewButtons && device, 'Откройте страницу проекта заново.', 403);
    const ops = req.body?.ops;
    good(Array.isArray(ops) && ops.length > 0 && ops.length <= 20);
    const shared = new Map(p.tracks.filter((t) => t.shared).map((t) => [t.id, t]));
    const author = str(req.body.author || 'Слушатель', 60);
    const owners = (p.quickOwners ??= {});
    for (const op of ops) {
      good(
        op &&
          ['add', 'note', 'cancel', 'restore'].includes(op.op) &&
          typeof op.id === 'string' &&
          /^[a-zA-Z0-9_-]{8,64}$/.test(op.id) &&
          !Object.hasOwn(Object.prototype, op.id),
      );
      const existing = p.comments.find((c) => c.id === op.id);
      if (op.op === 'add') {
        const t = shared.get(op.track);
        good(t, 'Недоступная версия.', 404);
        good(typeof op.kind === 'string' && Object.hasOwn(edits, op.kind) && op.kind !== 'long');
        const at = time(op.at, t.duration + 0.05),
          kind = op.kind;
        const note = kind === 'note' ? str(op.value, 750) : '';
        if (existing) {
          good(
            owners[op.id] === device &&
              existing.track === t.id &&
              existing.quick?.kind === kind &&
              existing.at === at,
            'Не удалось сохранить метку.',
            409,
          );
          continue;
        }
        good(p.comments.length < 10000, 'Достигнут предел комментариев.', 413);
        const previous =
          op.prev && op.prev !== op.track && at < 5 && shared.has(op.prev) ? op.prev : undefined;
        p.comments.push({
          id: op.id,
          track: t.id,
          at,
          author,
          text: describe(kind, note),
          private: false,
          approved: false,
          staff: false,
          done: false,
          created: new Date().toISOString(),
          quick: { kind, note, start: Math.max(0, Math.round((at - 5) * 1000) / 1000), previous },
        });
        owners[op.id] = device;
      } else {
        good(
          existing?.quick &&
            !existing.staff &&
            !existing.private &&
            owners[op.id] === device &&
            shared.has(existing.track),
          'Недоступная метка.',
          404,
        );
        good(!existing.done, 'Эта правка уже выполнена.', 409);
        if (op.op === 'note') {
          const kind = existing.quick.kind,
            note = str(op.value, 750, kind !== 'note');
          existing.quick.note = note;
          existing.text = describe(kind, note);
        } else existing.withdrawn = op.op === 'cancel';
        existing.updated = new Date().toISOString();
      }
    }
    res.json(ownNotes(save(p), device));
  });
}
// Only an explicit, up-to-date set of recording ids can replace the current playlist.
// Earlier files, comments and the access link remain untouched.
function useEdition(p, b, good) {
  good(typeof b.edition === 'string' && b.edition.length > 0 && Array.isArray(b.ids));
  const all = new Map();
  for (const t of require('./work-scope').selection(p).tracks)
    if (!all.has(t.series) || all.get(t.series).number < t.number) all.set(t.series, t);
  const requested = new Set(b.ids);
  good(
    requested.size > 0 &&
      requested.size === b.ids.length &&
      requested.size === all.size &&
      [...all.values()].every((t) => t.edition === b.edition && requested.has(t.id)),
    'Состав изменился. Проверьте список заново.',
    409,
  );
  for (const t of p.tracks) t.shared = requested.has(t.id);
  if (p.slug === 'ingredient-sound' && p.previewEdition === b.edition && p.previewDescription) {
    p.description = p.previewDescription;
    delete p.previewDescription;
    delete p.previewEdition;
  }
}
module.exports = { registerFeedback, ownNotes, deviceFor, visibleComments, useEdition };
