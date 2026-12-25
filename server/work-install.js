'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = '8625572db1e2a2e080d112fc006462e93fba4663647fbf4ea86b0087f46cf316';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV15 ||
      Date.now() > Date.parse('2026-12-25T18:48Z') ||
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
  api.put('/deliver-sound-v15', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  // Copy only byte ranges verified against this scene's previous approved audio.
  const sameRanges = new Map([["7w",[4,4,"wavDigest","089bd6d548606fb4b24866995a1ce2a89bef4cb3a6ade56036b8bda91e3ee50f",[[65536,60751872,0]]]],["7m",[4,4,"mp3Digest","39738ea3fc7527d1a7780e79121010bb317a0a613b3fe6bf1ff463a6f1f2c01f",[[65536,8388608,0]]]],["8w",[5,5,"wavDigest","2f01b49828ebdcb6ef68e82b02d8661cbd43351c0ab9d8a0ea4db4d4b3ad1e71",[[14221312,60948480,0],[62586880,114714604,0]]]],["8m",[5,5,"mp3Digest","e9b77c77da607aecb27497d1b4c232f7d20fac31ac1f80e8da50804ccdfea7b2",[[2031616,8454144,0],[8716288,15934061,0]]]],["9w",[6,6,"wavDigest","2a6bb713dc74a524ba608699ef70cd1561f0328af758a76a71eac37983c57437",[[0,50069504,0],[63569920,106692608,0],[111083520,167772160,0]]]],["9m",[6,6,"mp3Digest","a80410de0441ff33f46d06454ba9236f4da110027d91387fc35761c9901de6b4",[[65536,6946816,77]]]],["9mw",[8,8,"wavDigest","d217fee281393489828070e3195fa443f552c8c18265d0726dfeb0647620543c",[[0,50069504,0],[63569920,106692608,0],[111083520,203948032,0]]]],["9mm",[8,8,"mp3Digest","c3dc49dc7d649b8ed41fdbbf743cecba970a7ef21f4de3d8ca3e71bf90989ca7",[[65536,6946816,99]]]]]);
  api.put('/deliver-sound-v15-copy/:key/:offset', allowed, (req, res) => {
    const {key, offset} = req.params;
    good(sameRanges.has(key));
    const [i,j,k,from,ranges] = sameRanges.get(key);
    const m = load(), h = m.state.tracks[i][k], a = Number(offset);
    const old = JSON.parse(fs.readFileSync(project,'utf8')).tracks.filter(t => t.shared)[j];
    good(old?.id === m.state.prior[j].id && old[k] === from && /^[0-9a-f]{64}$/.test(from) && /^[0-9a-f]{64}$/.test(h));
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
  api.put('/deliver-sound-v15/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v15', allowed, (req, res) => {
    const {state:d,files:sizes}=load();
    const valid=h=>/^[a-f0-9]{64}$/.test(h)&&Number.isSafeInteger(sizes[h])&&sizes[h]>0&&
      pos(h)===-1&&fs.lstatSync(path.join(assets,h)).isFile()&&fs.statSync(path.join(assets,h)).size===sizes[h];
    good(d.slug==='ingredient-sound' && Object.keys(sizes).length===d.files.length+1 &&
      valid(d.plan) && d.files.every(f=>valid(f.file)), 'Incomplete',409);
    const original=fs.readFileSync(project,'utf8'),p=JSON.parse(original);
    const pub=p.tracks.filter(t=>t.shared), before=new Map(pub.map(t=>[t.scene,t]));
    const order=['4b','6','7a','5','7','8','9','M','9m','7b','8b','letter','9open','9mopen'];
    const same=(v,w)=>v&&w&&['scene','series','id','number','file'].every(k=>v[k]===w[k]);
    const updated=d.tracks.filter(t=>d.changed.includes(t.scene));
    const target=new Map(d.tracks.map(t=>[t.scene,t]));
    const priorIds=new Set(pub.map(t=>t.id));
    good(p.slug===d.slug && p.soundV14 && !p.soundV15 && p.plan===d.oldPlan &&
      p.share && p.reviewButtons && p.downloads && !p.questions.length && !d.questions.length &&
      pub.length===d.prior.length && pub.length===12 && pub.every((t,i)=>same(t,d.prior[i])&&
        t.title===d.prior[i].title&&t.description===d.prior[i].description&&t.edition===d.oldEdition&&
        !p.tracks.some(q=>q.series===t.series&&q.number>t.number)) &&
      d.tracks.length===order.length && order.every((s,i)=>d.tracks[i].scene===s&&!!d.tracks[i].manualOnly===(i>=7)) &&
      new Set(d.tracks.map(t=>t.id)).size===order.length &&
      new Set(d.tracks.map(t=>t.series)).size===order.length &&
      d.files.every(f=>!p.files.some(v=>v.id===f.id)) && new Set(d.files.map(f=>f.id)).size===d.files.length &&
      d.tracks.every(t=>t.edition===d.edition && (d.changed.includes(t.scene) ? (
        !p.tracks.some(q=>q.id===t.id) && (before.has(t.scene) ?
          t.series===before.get(t.scene).series&&t.number===before.get(t.scene).number+1 :
          t.number===1&&!p.tracks.some(q=>q.series===t.series)) &&
        t.file===t.mp3Digest&&valid(t.file)&&valid(t.wavDigest)&&
        d.files.some(f=>f.file===t.file&&f.mime==='audio/mpeg')&&
        d.files.some(f=>f.id===t.wav&&f.file===t.wavDigest&&f.mime==='audio/wav')
      ):same(t,before.get(t.scene))&&t.duration===before.get(t.scene).duration)) &&
      d.tasks.every(v=>p.tasks.some(t=>t.id===v.id)) &&
      d.handoff.items.length>0&&d.handoff.items.every(v=>v.start<d.handoff.seconds&&d.tracks.some(t=>t.id===v.track&&v.at>=0&&v.at<t.duration)) &&
      d.files.some(f=>f.id===d.handoff.sample&&f.mime==='audio/mpeg') &&
      Array.isArray(d.handled)&&new Set(d.handled.map(c=>c.id)).size===d.handled.length&&
      d.handoff.handled.length===d.handled.length&&d.handled.every(c=>d.handoff.handled.includes(c.id)),
      'Unexpected edition',409);
    // Resolve only the exact, listened-through notes included in this delivery.
    // If a new message, edit or withdrawal appeared while uploading, keep the current review live.
    const addressed=new Set(d.handoff.handled);
    good(d.handled.every(v=>p.comments.some(c=>c.id===v.id&&c.track===v.track&&priorIds.has(c.track)&&
      c.at===v.at&&!c.done&&!c.withdrawn&&!c.private&&!c.staff&&!c.approved&&hash(c.text)===v.text&&
      (c.quick?.kind||'')===v.kind&&(c.quick?.start??null)===v.start))&&
      !p.comments.some(c=>priorIds.has(c.track)&&!c.withdrawn&&!c.done&&!c.approved&&!c.private&&!addressed.has(c.id)),
      'Review changed during upload',409);
    const html=fs.readFileSync(path.join(assets,d.plan),'utf8');
    const plan=JSON.parse(html.split('<script id="data" type="application/json">')[1].split('</script>')[0]);
    good(plan.slug===d.slug&&plan.rows.length===d.actorCount&&plan.tracks.length===d.tracks.length&&
      plan.tracks.every((t,i)=>t.id===d.tracks[i].id&&t.duration===d.tracks[i].duration)&&
      plan.rows.every(v=>target.has(v.k)&&v.t>=0&&v.t<v.b&&v.b<=target.get(v.k).duration+0.0001)&&
      updated.every(t=>!before.has(t.scene)||plan.previousTracks[before.get(t.scene).id]===t.id)&&
      d.tasks.every((t,i)=>t.text===plan.tasks[i])&&
      Object.keys(plan.files).every(id=>[...p.files,...d.files].some(f=>f.id===id)), 'Plan',409);
    // Keep all original files, hidden versions, answers, marks, check states and comments.
    const oldIds=new Set(p.tracks.map(t=>t.id));
    const retained=s=>JSON.stringify([s.share,s.reviewButtons,s.downloads,s.quickOwners,s.listen,
      s.state,s.comments.map(c=>addressed.has(c.id)?{...c,done:true}:c),s.tasks.map(t=>[t.id,t.done]),
      s.tracks.filter(t=>oldIds.has(t.id)).map(t=>[t.id,t.file,t.series,t.number,t.wav,t.duration]).sort((a,b)=>a[0].localeCompare(b[0]))]);
    const fingerprintBefore=retained(p);
    const snapshot=path.join(root,'before-sound15-'+p.rev+'-'+fingerprint);
    if(!fs.existsSync(snapshot))fs.writeFileSync(snapshot,original,{mode:0o600,flag:'wx'});
    good(fs.readFileSync(snapshot,'utf8')===original,'Snapshot',409);
    const oldTracks=p.tracks;
    const current=d.tracks.map(t=>{
      if(d.changed.includes(t.scene))return {...t,shared:false,planRef:d.plan};
      return {...before.get(t.scene),edition:d.edition,title:t.title,description:t.description,planRef:d.plan};
    });
    const retainedIds=new Set(current.map(t=>t.id));
    const history=oldTracks.filter(t=>!retainedIds.has(t.id));
    p.tracks=[...current,...history];
    p.files.push(...d.files);p.plan=d.plan;
    p.handoff=d.handoff;p.questions=d.questions;
    for(const c of p.comments) if(addressed.has(c.id))c.done=true;
    for(const t of d.tasks)p.tasks.find(q=>q.id===t.id).text=t.text;
    p.previewEdition=d.edition;p.previewDescription=d.description;
    require('./work-feedback').useEdition(p,{edition:d.edition,ids:current.map(t=>t.id)},good);
    p.soundV15=true;
    good(p.description===d.description&&retained(p)===fingerprintBefore&&p.tracks.length===oldIds.size+updated.length&&
      p.tracks.filter(t=>t.shared).length===d.tracks.length&&p.tracks.filter(t=>t.shared).every((t,i)=>same(t,d.tracks[i])&&
        t.title===d.tracks[i].title&&t.description===d.tracks[i].description)&&
      p.comments.filter(c=>addressed.has(c.id)&&c.done).length===addressed.size&&
      fs.readFileSync(project,'utf8')===original,'Changed',409);
    save(p);
    const q=JSON.parse(fs.readFileSync(project,'utf8'));
    fs.unlinkSync(file);
    res.status(201).json({enabled:!!q.share&&q.downloads&&q.reviewButtons,rev:q.rev,
      count:q.tracks.filter(t=>t.shared).length,manual:q.tracks.filter(t=>t.shared&&t.manualOnly).length,
      archived:fs.existsSync(snapshot),preserved:retained(q)===fingerprintBefore,lines:plan.rows.length,
      questions:q.questions.length,assets:d.files.length,bytes:Object.values(sizes).reduce((a,b)=>a+b,0)});
  });
};
