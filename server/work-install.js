'use strict';
// Authenticated one-time review delivery. Only the exact pinned manifest is accepted.
const { createHash } = require('node:crypto');
const express = require('express'),
  path = require('node:path'),
  fs = require('node:fs');
const hash = (b) => createHash('sha256').update(b).digest('hex');
const fingerprint = 'e12f29d10e66a03aec434e123d2d86bd1627925a31b452e375a0875910127aeb';
module.exports = ({ api, assets, root, save, fileFor, good }) => {
  const file = path.join(root, 'pending-' + fingerprint),
    project = fileFor('ingredient-sound');
  const started = new Set();
  const allowed = (req, res, next) => {
    if (
      !fs.existsSync(project) ||
      JSON.parse(fs.readFileSync(project, 'utf8')).soundV14 ||
      Date.now() > Date.parse('2026-12-24T20:47Z') ||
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
  api.put('/deliver-sound-v14', allowed, express.raw({ limit: '70kb' }), (req, res) => {
    good(Buffer.isBuffer(req.body) && hash(req.body) === fingerprint);
    if (!fs.existsSync(file)) fs.writeFileSync(file, req.body, { mode: 0o600, flag: 'wx' });
    res.json(Object.fromEntries(Object.keys(load().files).map((h) => [h, pos(h)])));
  });
  // Copy only byte ranges verified against this scene's previous approved audio.
  const sameRanges = new Map([["6w",[1,1,"wavDigest","8057e67ad17a49502936f9342604022e64af5e9acd98dbd4b53c4a9b6637b5e0",[[0,20774912,0],[27983872,47197006,0]]]],["6m",[1,1,"mp3Digest","842d25b59bcbc291e8df596b80ce402f67e234a0311b778aa374f1d78195efd2",[[65536,2883584,67]]]],["7aw",[2,2,"wavDigest","d06fc4e1dd45a51cd82fb74033b976b738c220c7a015efd5f8f59aa1e5c409fb",[[65536,10420224,0]]]],["7am",[2,2,"mp3Digest","913b70353cf37dc3f9f17f71bec29b8a18d5554f370ffc5dd5ddd945b9c17854",[[65536,1441792,94]]]],["5w",[3,0,"wavDigest","6e6460441e5a76122e199ca70332f3cbfc25aeb1537d7cb7fdf28f7e2b16dd47",[[65536,83623936,0]]]],["5m",[3,0,"mp3Digest","859a2463211a1d223cc129541532da5008ac88ba7ed1e99941f98d53640c4913",[[65536,11599872,84]]]],["7w",[4,2,"wavDigest","d06fc4e1dd45a51cd82fb74033b976b738c220c7a015efd5f8f59aa1e5c409fb",[[4325376,28901376,18977760],[36306944,36569088,18977760],[36700160,36962304,18977760],[37158912,37421056,18977760],[37552128,37748736,18977760],[38010880,38207488,18977760],[38404096,38666240,18977760],[38862848,39059456,18977760],[39256064,39452672,18977760],[39714816,39911424,18977760],[40042496,40304640,18977760],[40894464,41156608,18977760],[41353216,41615360,18977760],[41746432,42008576,18977760],[42205184,42401792,18977760]]]],["8w",[5,3,"wavDigest","ff45171135d199026c681c656ce200b94ea7d95faff0e465f6d8e69b4a74cbb6",[[14221312,29884416,0]]]]]);
  api.put('/deliver-sound-v14-copy/:key/:offset', allowed, (req, res) => {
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
  api.put('/deliver-sound-v14/:hash/:offset', allowed, express.raw({ limit: '5mb' }), async (req, res) => {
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
  api.post('/deliver-sound-v14', allowed, (req, res) => {
    const {state:d,files:sizes}=load();
    const valid=h=>/^[a-f0-9]{64}$/.test(h)&&Number.isSafeInteger(sizes[h])&&sizes[h]>0&&
      pos(h)===-1&&fs.lstatSync(path.join(assets,h)).isFile()&&fs.statSync(path.join(assets,h)).size===sizes[h];
    good(d.slug==='ingredient-sound' && Object.keys(sizes).length===d.files.length+1 &&
      valid(d.plan) && d.files.every(f=>valid(f.file)), 'Incomplete',409);
    const original=fs.readFileSync(project,'utf8'),p=JSON.parse(original);
    const pub=p.tracks.filter(t=>t.shared), before=new Map(pub.map(t=>[t.scene,t]));
    const order=['4b','6','7a','5','7','8','9','M','9m','7b','8b','letter'];
    const same=(v,w)=>v&&w&&['scene','series','id','number','file'].every(k=>v[k]===w[k]);
    const updated=d.tracks.filter(t=>d.changed.includes(t.scene));
    const target=new Map(d.tracks.map(t=>[t.scene,t]));
    const priorIds=new Set(pub.map(t=>t.id));
    good(p.slug===d.slug && p.soundV13 && !p.soundV14 && p.plan===d.oldPlan &&
      p.share && p.reviewButtons && p.downloads && !p.questions.length && !d.questions.length &&
      pub.length===d.prior.length && pub.length===10 && pub.every((t,i)=>same(t,d.prior[i])&&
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
      d.handled.length>0&&new Set(d.handled.map(c=>c.id)).size===d.handled.length&&
      d.handoff.handled.length===d.handled.length&&d.handled.every(c=>d.handoff.handled.includes(c.id)),
      'Unexpected edition',409);
    // Resolve only the exact, listened-through notes included in this delivery.
    // If a new message, edit or withdrawal appeared while uploading, keep the current review live.
    const addressed=new Set(d.handoff.handled);
    good(d.handled.every(v=>p.comments.some(c=>c.id===v.id&&c.track===v.track&&priorIds.has(c.track)&&
      c.at===v.at&&!c.withdrawn&&!c.private&&!c.staff&&!c.approved&&hash(c.text)===v.text&&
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
    const snapshot=path.join(root,'before-sound14-'+p.rev+'-'+fingerprint);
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
    p.soundV14=true;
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
