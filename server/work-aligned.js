'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const multer = require('multer');
const uid = () => randomBytes(16).toString('hex');

// This route is mounted behind the same studio login as every other upload.
// Keep the curated plan and every older recording immutable. Accept only audio,
// never a replacement script, HTML or project supplied by the browser.
function frames(file, good) {
  const header = Buffer.alloc(44),
    fd = fs.openSync(file.path, 'r');
  try {
    good(fs.readSync(fd, header, 0, 44, 0) === 44);
  } finally {
    fs.closeSync(fd);
  }
  good(
    header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 16) === 'WAVEfmt ' &&
      header.readUInt32LE(16) === 16 &&
      header.readUInt16LE(20) === 1 &&
      header.readUInt16LE(22) === 1 &&
      header.readUInt32LE(24) === 48000 &&
      header.readUInt16LE(32) === 3 &&
      header.readUInt16LE(34) === 24 &&
      header.toString('ascii', 36, 40) === 'data' &&
      header.readUInt32LE(40) === file.size - 44 &&
      (file.size - 44) % 3 === 0,
    'Нужен моно WAV PCM 24 бита, 48 кГц, без служебных блоков.',
  );
  return (file.size - 44) / 3;
}
function fingerprint(f) {
  const hash = createHash('sha256'),
    buf = Buffer.alloc(256 * 1024),
    fd = fs.openSync(f.path, 'r');
  try {
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null))) hash.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}
function readPlan(p, assets, good) {
  good(p.plan && /^[a-f0-9]{32,64}$/.test(p.plan), 'Нет монтажного листа.');
  const html = fs.readFileSync(path.join(assets, p.plan), 'utf8');
  const tag = '<script id="data" type="application/json">';
  const start = html.indexOf(tag) + tag.length,
    stop = html.indexOf('</script>', start);
  good(start >= tag.length && stop > start, 'Нет исходной разметки.');
  return { html, start, stop, data: JSON.parse(html.slice(start, stop)) };
}
function register({ api, assets, good, edit, str, adminView, validatePeaks }) {
  const files = multer({
    dest: assets,
    limits: { fileSize: 94 * 1024 ** 2, files: 2, fields: 9, fieldSize: 16000 },
  }).fields([
    { name: 'file', maxCount: 1 },
    { name: 'master', maxCount: 1 },
  ]);
  api.post('/admin/:slug/aligned', files, (req, res) => {
    const mp = req.files?.file?.[0],
      wav = req.files?.master?.[0];
    let saved = false,
      resource;
    try {
      good(mp && wav && mp.size > 100, 'Выбери MP3 и WAV одного рендера.');
      const fd = fs.openSync(mp.path, 'r'),
        prefix = Buffer.alloc(4);
      try {
        fs.readSync(fd, prefix, 0, 4, 0);
      } finally {
        fs.closeSync(fd);
      }
      good(
        prefix.toString('ascii', 0, 3) === 'ID3' || (prefix[0] === 255 && (prefix[1] & 224) === 224),
        'Нужен MP3.',
      );
      const body = req.body,
        samples = frames(wav, good);
      const p = edit(req.params.slug, (p) => {
        const before = require('./work-scope')
          .selection(p)
          .tracks.find((t) => t.id === body.previous);
        good(
          before?.scene && before.edition && before.wav && p.files?.some((x) => x.id === before.wav),
          'Выбери версию с разметкой.',
        );
        good(
          !p.tracks.some((t) => t.series === before.series && t.number > before.number),
          'У этой записи есть более новая версия.',
          409,
        );
        good(
          samples === Math.round(before.duration * 48000) &&
            Math.abs(Number(body.duration) - before.duration) < 0.08,
          'Длительность изменилась. Загрузи как обычную новую версию.',
        );
        const { html, start, stop, data } = readPlan(p, assets, good);
        const k = before.scene;
        good(
          Object.hasOwn(data.sets, k) && data.lens[k] === before.duration && data.srcs[k],
          'Разметка не совпадает.',
        );
        const rows = data.rows.filter((r) => r.k === k);
        good(
          rows.length > 0 && rows.every((r) => r.t >= 0 && r.t < r.b && r.b <= before.duration),
          'Проверь привязки.',
        );
        const preview = uid(),
          master = uid(),
          number = before.number + 1;
        const url = (id) => '/api/work/admin/' + p.slug + '/resources/' + id;
        const next = {
          ...before,
          id: uid(),
          number,
          created: new Date().toISOString(),
          file: mp.filename,
          mime: 'audio/mpeg',
          wav: master,
          shared: false,
          alignedTo: before.id,
          title: str(body.title),
          description: str(body.description || before.description || '', 800, true),
          peaks: validatePeaks(JSON.parse(body.peaks || '[]')),
          wavDigest: fingerprint(wav),
          mp3Digest: fingerprint(mp),
        };
        good(next.peaks.length > 0, 'Браузер не прочитал волну. Повтори с компьютера.');
        p.files.push(
          { id: preview, file: mp.filename, mime: next.mime },
          {
            id: master,
            file: wav.filename,
            mime: 'audio/wav',
            download: next.title + ' · v' + number + '.wav',
          },
        );
        if (!before.planRef) before.planRef = p.plan;
        for (const q of p.questions || [])
          if (q.track === before.id) {
            q.track = next.id;
            if (q.a && data.srcs[k] === url(q.a[0]))
              q.a = [preview, q.a[1], q.a[2], next.edition + ' · v' + number];
          }
        // Optional plain, clip-specific editing notes for the private cue sheet.
        const comments = str(body.cues || '', 1800, true)
          .split(/\r?\n/)
          .filter((x) => x.trim());
        for (const line of comments) {
          const code = line.trim().split(/\s+/)[0],
            r = rows.find((x) => x.c === code);
          good(r, 'Не найдена реплика ' + code.slice(0, 24) + '.');
          const note = str(line.trim().slice(code.length), 450);
          good(!/[<>]/.test(note), 'Используй обычный текст.');
          const key = 'compare-' + before.id;
          data.srcs[key] = data.srcs[k];
          data.lens[key] = before.duration;
          r.note = note;
          r.alts ??= [];
          if (!r.alts.some((a) => a[0] === key))
            r.alts.push([key, r.t, r.b, 'До изменения · v' + before.number]);
          const q = p.questions?.find((q) => q.track === next.id && q.clip === code);
          if (q) q.tip = note;
        }
        data.srcs[k] = url(preview);
        data.sets[k].wav = url(master);
        data.waves[k] = next.peaks;
        const revised =
          html.slice(0, start) + JSON.stringify(data).replace(/</g, '\\u003c') + html.slice(stop);
        p.plan = uid();
        resource = path.join(assets, p.plan);
        fs.writeFileSync(resource, revised, { flag: 'wx', mode: 0o600 });
        next.planRef = p.plan;
        p.tracks.push(next);
        for (const pass of [p.listen, p.listen?.museum])
          if (pass?.cursor?.track === before.id) pass.cursor.track = next.id;
        if (p.state?.lastTrack === before.id) p.state.lastTrack = next.id;
        if (p.state?.['resume.' + before.id]) p.state['resume.' + next.id] = p.state['resume.' + before.id];
      });
      saved = true;
      res.status(201).json(adminView(p));
    } finally {
      if (!saved)
        for (const f of [mp?.path, wav?.path, resource]) if (f && fs.existsSync(f)) fs.unlinkSync(f);
    }
  });
}
module.exports = { register };
