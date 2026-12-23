'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '6ef630c42a0146233a1d90837e7ed91d0df8186153e9e647b4a91a39cb153f77';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV13 ||
      Date.now() > Date.parse('2026-12-23T12:36Z') ||
      hash(req.get('X-Work-Delivery') || '') !==
        '364f785e61fb15aeb714247700d803632f6ee0be82707cc04c8bd110206b7b73'
    )
      return res.sendStatus(404);
    next();
  };
  const load = () => {
    good(fs.existsSync(file), 'First supply manifest', 409);
    const b = fs.readFileSync(file);
    good(hash(b) === fingerprint);
    return JSON.parse(b);
  };
  const part = (h) => path.join(assets, '.pending-' + h);
  function pos(h) {
    if (fs.existsSync(path.join(assets, h))) return -1;
    return fs.existsSync(part(h)) ? fs.statSync(part(h)).size : 0;
  }
  api.put('/deliver-sound-v13', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  // Copy only byte ranges verified against this scene's previous approved audio.
  const sameRanges = new Map([["5w",[5,"wavDigest","b01e45d691474f2fda01d89a793b176a29f6293955973c8319a58f33ccf7fecb",[[0,119592000,0],[120816000,128721600,0],[133056000,197288971,0]]]],["5m",[5,"mp3Digest","d1e4b4287cc2e0db242273a52feafc3fe14caf95cb777f63dfb8e9e065a54229",[[3840,16619520,0],[16792320,17879040,0],[18485760,27403321,0]]]],["6w",[6,"wavDigest","751e929046cbec2786e0c0ad9099b117947bea0cc354dc893f1d380792fa2555",[[14400,72000,0],[23515200,32328000,-391680],[57556800,59385600,-1054080],[80006400,82742400,-1826208],[89769600,94915483,571536]]]],["7w",[7,"wavDigest","a7469dc01e945438621b4c8364388f9a5a3ea7c6f34206be4464d4c6dbb23650",[[0,155750400,0],[156960000,164880000,0],[169214400,211112971,0]]]],["7m",[7,"mp3Digest","9f6e14b138466b936494cc3d70df8cf32f813f14f6e4cb9ccfbfcade93560013",[[3840,21638400,0],[23500800,29323343,0]]]]]);
  api.put('/deliver-sound-v13-copy/:key/:offset', allowed, (req, res) => {
    const {key, offset} = req.params;
    good(sameRanges.has(key));
    const [i,k,from,ranges] = sameRanges.get(key);
    const m = load(), h = m.state.tracks[i][k], a = Number(offset);
    const old = JSON.parse(fs.readFileSync(project,'utf8')).tracks.filter(t => t.shared)[i];
    good(old.id === m.state.prior[i].id && old[k] === from && /^[0-9a-f]{64}$/.test(h));
    const span = ranges.find(([s,e]) => a >= s && a < e);
    good(span && Number.isSafeInteger(a) && a >= 0 && span[1] < m.files[h]);
    good(!started.has(h) && pos(h) === a, 'Resume', 409);
    const src = path.join(assets,from);
    const end = Math.min(a + 48*1024*1024, span[1]);
    good(a + span[2] >= 0 && fs.lstatSync(src).isFile() && end + span[2] <= fs.statSync(src).size);
    const fd = fs.openSync(src,'r');
    started.add(h);
    try {
      const buf = Buffer.alloc(1024 * 1024);
      for (let p = a; p < end;) {
        const n = fs.readSync(fd, buf, 0, Math.min(buf.length,end-p), p + span[2]);
        good(n > 0);
        fs.appendFileSync(part(h),buf.subarray(0,n),{mode:0o600});
        p += n;
      }
      res.json({offset:pos(h)});
    } finally {
      fs.closeSync(fd);
      started.delete(h);
    }
  });
  // Museum only. Buffer a bounded set of exact offsets so a timeout on one
  // audio chunk does not stall all the others. Files never leave staging.
  const slices = new Map();
  for (const [start,end] of [[32328000,57556800],[59385600,80006400],[82742400,89769600]]) {
    for (let a = start; a < end; a += 131072) slices.set(a,Math.min(131072,end-a));
  }
  function museum() {
    const m = load(), t = m.state.tracks[6];
    good(t.scene === 'M' && m.files[t.wavDigest] === 94915484 && /^[0-9a-f]{64}$/.test(t.wavDigest));
    return t.wavDigest;
  }
  function held(h,a) { return part(h) + '.piece-' + a; }
  api.put('/deliver-sound-v13-museum/:op', allowed, express.raw({ limit: '128kb' }), (req,res) => {
    const h = museum(), op = req.params.op;
    good(!started.has(h), 'Busy', 409);
    let at = pos(h);
    if (op === 'flush') {
      const missing = [];
      for (const [a,len] of slices) {
        const f = held(h,a);
        if (!fs.existsSync(f)) {
          if (at >= 0 && at < a + len) missing.push(a);
          continue;
        }
        const buf = fs.readFileSync(f);
        good(buf.length === len);
        if (at < 0 || at >= a+len) fs.unlinkSync(f);
        else if (at >= a) {
          fs.appendFileSync(part(h),buf.subarray(at-a),{mode:0o600});
          fs.unlinkSync(f);
          at = pos(h);
        }
      }
      return res.json({offset:at,missing});
    }
    const a = Number(op);
    good(String(a) === op && slices.has(a) && Buffer.isBuffer(req.body) && req.body.length === slices.get(a));
    const to = held(h,a);
    if (at >= 0 && at < a+req.body.length && !fs.existsSync(to))
      fs.writeFileSync(to,req.body,{flag:'wx',mode:0o600});
    res.json({ok:true});
  });
  api.put('/deliver-sound-v13/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
    const { hash: h, offset } = req.params;
    const limit = load().files[h];
    good(/^[a-f0-9]{64}$/.test(h) && Number.isInteger(limit));
    good(!started.has(h) && pos(h) === Number(offset) && Number(offset) >= 0, 'Resume', 409);
    good(Buffer.isBuffer(req.body) && req.body.length > 0 && Number(offset) + req.body.length <= limit);
    const temp = part(h);
    started.add(h);
    try {
      fs.appendFileSync(temp, req.body, { mode: 0o600 });
      if (pos(h) === limit) {
        const dig = createHash('sha256');
        for await (const chunk of fs.createReadStream(temp)) dig.update(chunk);
        if (dig.digest('hex') !== h) {
          fs.unlinkSync(temp);
          return res.sendStatus(422);
        }
        fs.renameSync(temp, path.join(assets, h));
      }
      res.json({ offset: pos(h) });
    } finally {
      started.delete(h);
    }
  });
  api.post('/deliver-sound-v13', allowed, (req, res) => {
    const m = load(), d = m.state;
    const valid = h => /^[a-f0-9]{64}$/.test(h) && m.files[h] > 0 &&
      pos(h) === -1 && fs.lstatSync(path.join(assets, h)).isFile() &&
      fs.statSync(path.join(assets, h)).size === m.files[h];
    const changes = [[5, "9", 685.031], [6, "M", 329.5675], [7, "9m", 733.031]];
    good(d.slug === 'ingredient-sound' && Object.keys(m.files).length === 2 * changes.length + 3 &&
      Object.keys(m.files).every(valid) && valid(d.plan), 'Incomplete', 409);
    const original = fs.readFileSync(project, 'utf8');
    const p = JSON.parse(original);
    const pub = p.tracks.filter(t => t.shared);
    const same = (a,b) => a.id === b.id && a.file === b.file && a.number === b.number &&
      a.scene === b.scene && a.series === b.series;
    const edited = changes.map(([i,scene,duration]) => ({from:pub[i], to:d.tracks[i], scene, duration}));
    good(p.slug === d.slug && p.soundV12 === true && !p.soundV13 &&
      p.share && p.reviewButtons && p.downloads && p.plan === d.oldPlan &&
      pub.length === 10 && pub.every((t,i) => same(t,d.prior[i]) && t.edition === d.edition &&
        (edited.some(e => e.from === t) || same(t,d.tracks[i]))) &&
      d.files.every(f => valid(f.file) && !p.files.some(t => t.id === f.id)) &&
      new Set(d.files.map(f => f.id)).size === d.files.length &&
      new Set(d.tracks.map(t => t.id)).size === 10 &&
      edited.every(({from,to,scene,duration}) => from.scene === scene && to.scene === scene &&
        to.series === from.series && to.number === from.number + 1 && to.duration === duration &&
        !p.tracks.some(t => t.id === to.id || (t.series === to.series && t.number >= to.number)) &&
        to.file === to.mp3Digest && valid(to.file) && valid(to.wavDigest) &&
        d.files.some(f => f.file === to.wavDigest && f.id === to.wav && f.mime === 'audio/wav') &&
        d.files.some(f => f.file === to.file && f.mime === 'audio/mpeg')) &&
      d.questions.length === 0 && p.questions.length === 1 &&
      p.questions[0].id === 'tree23' && p.questions[0].track === pub[6].id &&
      d.handoff.seconds === 90 && d.handoff.items.length === 7 &&
      d.files.some(f => f.id === d.handoff.sample && f.mime === 'audio/mpeg') &&
      d.handoff.items.every(v => d.tracks.some(t => t.id === v.track && v.at < t.duration)) &&
      new Set(d.handled.map(v => v.id)).size === 27 &&
      d.handled.every(v => p.comments.some(c => c.id === v.id && c.track === v.track &&
        c.at === v.at && !c.private && !c.approved && hash(c.text) === v.text)) &&
      d.tasks.every(t => p.tasks.some(v => v.id === t.id)), 'Unexpected edition', 409);
    const html = fs.readFileSync(path.join(assets,d.plan),'utf8');
    const plan = JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0]);
    good(plan.slug === p.slug && plan.rows.length === 507 && plan.tracks.length === 10 &&
      plan.tracks.every((v,i) => v.id === d.tracks[i].id && v.duration === d.tracks[i].duration) &&
      edited.every(({from,to}) => plan.previousTracks[from.id] === to.id) &&
      plan.rows.filter(v => v.k === '7').length === 29 &&
      d.tasks.every((t,i) => plan.tasks[i] === t.text) && !html.includes('tempUdu23'), 'Plan', 409);
    const retained = s => JSON.stringify([s.share, s.downloads, s.reviewButtons, s.quickOwners, s.listen,
      s.state, s.comments.map(c => d.handoff.handled.includes(c.id) ? {...c,done:true} : c),
      s.tasks.map(t => [t.id,t.done]),
      s.tracks.filter(t => !edited.some(e => t.id === e.to.id)).map(t =>
        [t.id,t.file,edited.some(e => t.id === e.from.id) ? null : t.shared,t.number])]);
    const before = retained(p);
    const snapshot = path.join(root,'before-sound13-' + p.rev + '-' + fingerprint);
    if (!fs.existsSync(snapshot)) fs.writeFileSync(snapshot,original,{mode:0o600,flag:'wx'});
    good(fs.readFileSync(snapshot,'utf8') === original,'Snapshot',409);
    for (const {from,to} of edited) {
      to.planRef = d.plan;
      p.tracks.splice(p.tracks.indexOf(from),0,to);
    }
    p.files.push(...d.files);
    p.questions = [];
    p.handoff = d.handoff;
    for (const c of p.comments) if (d.handoff.handled.includes(c.id)) c.done = true;
    for (const t of d.tasks) p.tasks.find(x => x.id === t.id).text = t.text;
    p.previewEdition = d.edition;
    p.previewDescription = d.description;
    require('./work-feedback').useEdition(p,{edition:d.edition,ids:d.tracks.map(t => t.id)},good);
    p.plan = d.plan;
    p.soundV13 = true;
    good(retained(p) === before && edited.every(({from,to}) => !from.shared && to.shared) &&
      p.tracks.filter(t => t.shared).length === 10 && p.tracks.filter(t => t.shared).every((t,i) => same(t,d.tracks[i])) &&
      fs.readFileSync(project,'utf8') === original, 'Project changed',409);
    save(p);
    const q = JSON.parse(fs.readFileSync(project,'utf8'));
    fs.unlinkSync(file);
    res.status(201).json({enabled:!!q.share && q.downloads && q.reviewButtons,
      count:q.tracks.filter(t => t.shared).length, manual:q.tracks.filter(t => t.shared && t.manualOnly).length,
      archived:fs.existsSync(snapshot),preserved:retained(q) === before,rev:q.rev,lines:plan.rows.length,
      resolved:q.comments.filter(c => d.handoff.handled.includes(c.id) && c.done).length,
      questions:q.questions.length,assets:d.files.length,bytes:Object.values(m.files).reduce((a,b) => a+b,0)});
  });
};
