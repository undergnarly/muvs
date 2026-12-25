'use strict';
const fs = require('node:fs');
const path = require('node:path');

const edits = {
  small: ['Пауза +0,3 с', 0.3],
  more: ['Пауза +0,8 с', 0.8],
  long: ['Пауза +1,5 с', 1.5],
  less: ['Сократить паузу', -0.35],
  take: ['Дикция · найти дубль'],
  cut: ['Убрать лишнее'],
  noise: ['Шум'],
  level: ['Громкость'],
  note: ['Комментарий'],
};
const sec = (t) => Math.round(t * 1000) / 1000;
function identify(rows, at, type) {
  const delta = edits[type][1];
  const t = Math.max(0, sec(at - 0.75));
  const window = rows.filter((r) => r.b >= at - 5 && r.t <= at + 0.03);
  const context = window.map((r) => r.c);
  if (!rows.length) return { context, anchor: t, delta: delta ?? null };
  if (delta != null) {
    const starts = rows.filter((r, i) => i > 0 && r.t <= at + 0.16 && r.t >= at - 4);
    const future = rows.find((r, i) => i > 0 && r.t > at + 0.16 && rows[i - 1].b <= at && r.t < at + 2);
    const curr = starts.at(-1);
    const dest = future && (!curr || at - curr.t > 1.75) ? future : curr;
    if (!dest) return { anchor: t, context, delta, review: true };
    const prev = rows[rows.indexOf(dest) - 1],
      gap = sec(dest.t - prev.b);
    return {
      anchor: dest.t,
      context,
      delta,
      gap,
      before: prev.c,
      after: dest.c,
      clip: dest.c,
      text: dest.tag,
      review: gap < 0 || Math.abs(at - dest.t) > 2.5,
    };
  }
  const ref =
    window.find((r) => r.t <= t && r.b >= t) || window.filter((r) => r.t <= t).at(-1) || window.at(-1);
  return { anchor: t, context, clip: ref?.c, text: ref?.tag, review: !ref || Math.abs(t - ref.b) > 4 };
}
function register({ api, assets, get, edit, good, time, str }) {
  let cachedHash = null,
    byScene = new Map();
  function findScene(p, track) {
    const ref = track.planRef || p.plan;
    if (!ref || (!track.scene && !track.wav?.startsWith('prewav-'))) return [];
    if (ref !== cachedHash) {
      const src = fs.readFileSync(path.join(assets, ref), 'utf8');
      const z = src.match(/<script id="data" type="application\/json">([\s\S]+?)<\/script>/);
      const parsed = z ? JSON.parse(z[1]) : {},
        dict = new Map();
      for (const item of parsed.rows || []) {
        if (!dict.has(item.k)) dict.set(item.k, []);
        dict.get(item.k).push({ t: item.t, b: item.b, c: item.c, tag: String(item.tag || '').slice(0, 170) });
      }
      for (const arr of dict.values()) arr.sort((a, b) => a.t - b.t);
      byScene = dict;
      cachedHash = ref;
    }
    return byScene.get(track.scene || track.wav.slice(7)) || [];
  }
  const pack = (p) => ({ rev: p.rev, listen: p.listen || { marks: [] } });
  api.post('/admin/:slug/listen', (req, res) => {
    const batch = req.body?.ops;
    good(Array.isArray(batch) && batch.length > 0 && batch.length <= 32);
    const result = edit(req.params.slug, (p) => {
      const ls = (p.listen ??= { marks: [] });
      const lookup = (id) => p.tracks.find((t) => t.id === id);
      for (const op of batch) {
        good(op && typeof op === 'object' && typeof op.op === 'string');
        const now = new Date().toISOString();
        if (op.op === 'add' || op.op === 'position' || op.op === 'finish') {
          const track = lookup(op.track);
          good(track, 'Запись не найдена.', 404);
          const at = time(op.at, track.duration + 0.1);
          // Keep one shared list of edits, with independent resume points for each walk.
          const namedWalk = p.slug === 'ingredient-sound' &&
            ['museum', 'bureau-open', 'museum-open'].includes(op.route);
          const pass = namedWalk ? (ls[op.route] ??= {}) : ls;
          if (op.op === 'add') {
            good(
              typeof op.id === 'string' &&
                /^[a-zA-Z0-9_-]{8,64}$/.test(op.id) &&
                typeof op.kind === 'string' &&
                Object.hasOwn(edits, op.kind),
            );
            if (ls.marks.some((x) => x.id === op.id)) continue;
            good(ls.marks.length < 5000, 'Слишком много меток.', 413);
            const before = at < 5 && op.prev ? lookup(op.prev) : null;
            const marker = {
              id: op.id,
              track: track.id,
              version: track.number,
              scene: track.scene || track.wav?.replace(/^prewav-/, '') || '',
              title: track.title,
              at,
              start: Math.max(0, sec(at - 5)),
              end: Math.min(track.duration, at),
              kind: op.kind,
              label: edits[op.kind][0],
              created: now,
              note: op.kind === 'note' && op.value !== undefined ? str(op.value, 750) : '',
              cancelled: false,
              ...identify(findScene(p, track), at, op.kind),
            };
            if (before && before.id !== track.id)
              marker.prev = {
                track: before.id,
                scene: before.scene || before.wav?.replace(/^prewav-/, '') || '',
                start: Math.max(0, sec(before.duration - (5 - at))),
                end: before.duration,
                title: before.title,
              };
            ls.marks.push(marker);
            pass.finished = null;
          }
          const stamp = Number.isFinite(op.when) ? Math.min(Date.now() + 2000, op.when) : Date.now();
          if (!pass.cursor || stamp >= pass.cursor.when) pass.cursor = { track: track.id, at, when: stamp };
          if (op.op === 'finish') pass.finished = now;
        } else {
          const m = ls.marks.find((x) => x.id === op.id);
          good(m, 'Метка не найдена.', 404);
          if (op.op === 'note') {
            m.note = str(op.value, 750, true);
            delete m.applied;
          } else if (op.op === 'cancel' || op.op === 'restore') {
            m.cancelled = op.op === 'cancel';
            if (op.op === 'restore') delete m.applied;
          } else good(false);
          m.updated = now;
        }
      }
    });
    res.json(pack(result));
  });
  api.get('/admin/:slug/listen/export', (req, res) => {
    const p = get(req.params.slug);
    res.set('Content-Disposition', 'attachment; filename="muvs-' + p.slug + '-marks.json"');
    const answers = (p.questions || [])
      .map((q) => {
        let a = {};
        try {
          a = JSON.parse(p.state['r.' + q.id] || '{}') || {};
        } catch {
          /* corrupted local answer */
        }
        return { id: q.id, clip: q.clip, decision: a.v, alternative: a.alt, note: a.n };
      })
      .filter((r) => r.decision || r.note);
    res.json({
      format: 'muvs-listen-1',
      slug: p.slug,
      revision: p.rev,
      aligned: p.tracks
        .filter((t) => t.alignedTo)
        .map((t) => ({
          id: t.id,
          base: t.alignedTo,
          scene: t.scene,
          number: t.number,
          seconds: t.duration,
          wavDigest: t.wavDigest,
          mp3Digest: t.mp3Digest,
        })),
      created: new Date().toISOString(),
      finished: p.listen?.finished || null,
      cursor: p.listen?.cursor || null,
      ...Object.fromEntries(['museum', 'bureau-open', 'museum-open']
        .filter((key) => p.listen?.[key]).map((key) => [key, p.listen[key]])),
      marks: (p.listen?.marks || []).filter((m) => !m.cancelled && !m.applied),
      applied: (p.listen?.marks || []).filter((m) => !m.cancelled && m.applied),
      answers,
    });
  });
}
module.exports = { register, identify, edits };
