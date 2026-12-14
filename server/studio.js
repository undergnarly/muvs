// Private listening room. No media is placed under /uploads or in the public CMS.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { createGunzip } = require("node:zlib");
const express = require("express");
const multer = require("multer");
const ffmpeg = require("ffmpeg-static");
const { audioKind, analyzeAudio, analyzeLoudness } = require("./dubplates");
const uuid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const sha = /^[a-f0-9]{64}$/;
const problem = (status, message) => Object.assign(new Error(message), { status });
function check(condition, message = "Проверь поля", code = 400) {
  if (!condition) throw problem(code, message);
}
function text(value, max = 100) {
  check(typeof value === "string" && value.length <= max);
  return value.trim();
}
function atomic(file, value) {
  const tmp = file + "." + uuid();
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), { flag: "wx", mode: 0o600, flush: true });
    fs.renameSync(tmp, file);
  } finally { fs.rmSync(tmp, { force: true }); }
}
async function checksum(file) {
  const hash = crypto.createHash("sha256");
  for await (const data of fs.createReadStream(file)) hash.update(data);
  return hash.digest("hex");
}
async function header(file) {
  const fp = await fs.promises.open(file, "r");
  try { return (await fp.read(Buffer.alloc(32), 0, 32, 0)).buffer; }
  finally { await fp.close(); }
}
function voiceType(buf) {
  const kind = audioKind(buf);
  if (kind) return kind === "wav" ? "audio/wav" : "audio/mpeg";
  if (buf.toString("hex", 0, 4) === "1a45dfa3") return "audio/webm";
  if (buf.toString("ascii", 4, 8) === "ftyp") return "audio/mp4";
  if (buf.toString("ascii", 0, 4) === "OggS") return "audio/ogg";
  throw problem(415, "Нужна аудиозапись WebM, M4A, OGG, WAV или MP3");
}
async function liveHeader(file) {
  const stream = fs.createReadStream(file);
  const gzip = createGunzip();
  stream.on("error", err=>gzip.destroy(err));
  stream.pipe(gzip);
  try {
    let start = "";
    for await (const part of gzip) {
      start += part.toString("utf8", 0, 4096);
      if (start.includes("<Ableton ") || start.length >= 4096) break;
    }
    return /<Ableton\s/.test(start);
  } catch { return false; }
  finally { stream.destroy(); gzip.destroy(); }
}
const statuses = ["listen", "maybe", "develop", "mix", "ready", "shelve"];
const priorities = ["normal", "high", "low"];
const allowed = new Set(["rating", "selected", "status", "priority", "structure", "preferred", "workingTitle", "finalTitle", "bpm", "key", "tags"]);
function patchTrack(track, patch) {
  check(patch && typeof patch === "object" && !Array.isArray(patch) && Object.keys(patch).length > 0);
  for (const [key, value] of Object.entries(patch)) {
    check(allowed.has(key));
    if (key === "rating") check(Number.isInteger(value) && value >= 0 && value <= 5);
    if (key === "selected") check(typeof value === "boolean");
    if (key === "status") check(statuses.includes(value));
    if (key === "priority") check(priorities.includes(value));
    if (key === "structure") text(value, 12000);
    if (key === "workingTitle") check(text(value, 120).length > 0);
    if (["finalTitle","key","tags"].includes(key)) text(value, key === "tags" ? 300 : 120);
    if (key === "bpm") check(value === null || (Number.isFinite(value) && value > 0 && value <= 999));
    if (key === "preferred") check(track.versions.some(v => v.id === value));
    track[key] = value;
  }
}
module.exports = function studio({ dataDir, requireAdmin, nightOptions }) {
  const router = express.Router();
  const root = path.resolve(dataDir, "studio");
  const file = path.join(root, "library.json");
  const media = path.join(root, "media");
  const sets = path.join(root, "sets");
  const incoming = path.join(root, "incoming");
  const archive = path.join(root, "history");
  let cached, processing = 0;
  function library() {
    if (!cached && fs.existsSync(file)) {
      const lib = JSON.parse(fs.readFileSync(file, "utf8"));
      check(lib.schema === 1 && Array.isArray(lib.tracks) && Array.isArray(lib.collections), "Нет каталога", 503);
      cached = lib;
    }
    return cached || { schema: 1, revision: 0, collections: [], tracks: [] };
  }
  // Single PM2 writer. Commit synchronously after all processing, and re-read the current revision.
  function commit(fields) {
    const old = library();
    const next = { ...old, ...fields, updated: now(), revision: (old.revision || 0) + 1 };
    fs.mkdirSync(archive, { recursive: true, mode: 0o700 });
    if (fs.existsSync(file)) atomic(path.join(archive, String(old.revision || 0) + ".json"), old);
    atomic(file, next);
    cached = next;
    if (next.revision > 64) {
      try { fs.rmSync(path.join(archive, (next.revision - 65) + ".json"), { force: true }); }
      catch { console.warn("Studio metadata rotation deferred"); }
    }
    return next;
  }
  function getTrack(id) {
    const track = library().tracks.find(t => t.id === id);
    check(track, "Трек не найден", 404);
    return track;
  }
  function change(req, res, apply) {
    const old = getTrack(req.params.track);
    const next = { ...old, versions: [...old.versions], notes: [...(old.notes || [])] };
    apply(next);
    next.updated = now();
    next.revision = (old.revision || 0) + 1;
    const lib = commit({ tracks: library().tracks.map(t => t === old ? next : t) });
    res.json({ track: next, revision: lib.revision });
  }
  function store(upload, hash, folder = media) {
    check(sha.test(hash));
    const target = path.join(folder, hash);
    if (!fs.existsSync(target)) {
      fs.chmodSync(upload.path, 0o600);
      fs.renameSync(upload.path, target);
    }
  }
  function receive(field, mib) {
    const form = multer({
      storage: multer.diskStorage({ destination: (_req, _file, cb) => cb(null, incoming) }),
      limits: { fileSize: mib * 1024 * 1024, files: 2, fields: 9, fieldSize: 48000, parts: 13 },
    });
    const upload = field === "audio" ? form.fields([{name:"audio",maxCount:1},{name:"set",maxCount:1}]) : form.single(field);
    return (req, res, next) => {
      getTrack(req.params.track);
      for (const dir of [root, incoming, media, sets]) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      check(processing < 3, "Идёт другая загрузка. Попробуй чуть позже", 429);
      processing++;
      upload(req, res, err => {
        if (err) { processing--; return next(err); }
        next();
      });
    };
  }
  const handleFile = fn => async (req, res) => {
    try { await fn(req, res); }
    finally {
      processing--;
      for (const item of req.files ? Object.values(req.files).flat() : [req.file]) {
        if (item) await fs.promises.rm(item.path, {force:true}).catch(() => {});
      }
    }
  };
  router.use((req, res, next) => {
    res.set({ "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive", "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "same-origin" });
    res.vary("Cookie");
    next();
  });
  async function analyzePreview(upload,expected) {
    check(upload&&audioKind(await header(upload.path))==="mp3","Нужен MP3",415);
    const media=await checksum(upload.path);
    check(media===expected,"Аудио изменилось",409);
    const a=await analyzeAudio(ffmpeg,"mp3",upload.path);
    const lufs=await analyzeLoudness(ffmpeg,"mp3",upload.path);
    const bitrate=Math.round(upload.size*8/a.duration/1000);
    check(bitrate>=315&&bitrate<=325&&Number.isFinite(lufs),"Нужен MP3 320",415);
    return {media,type:"audio/mpeg",duration:a.duration,size:upload.size,bitrate,lufs,wave:a.peaks.map(p=>Math.round(100*p))};
  }
  router.use('/night', require('./studio-night')({library,commit,getTrack,change,receive,handleFile,
    uploadVersion,check,media,sets,analyzePreview,store,options:nightOptions}));
  // Temporary, single-manifest deployment. A separate 256-bit credential is
  // bound to this exact private payload. Grants no general read or write access.
  router.post('/cycle-import', (req,res) => {
    const auth=req.get('Authorization')||'';
    check(req.secure && Date.now()<Date.parse('2026-12-14T12:00:00Z') &&
      /^Bearer [A-Za-z0-9+/]{43}=$/.test(auth) && req.is('application/json') &&
      crypto.timingSafeEqual(crypto.createHash('sha256').update(auth+'\n'+JSON.stringify(req.body)).digest(),
        Buffer.from('4ad1f2dc283b3c99636e4a3698a600269fee749796b1d740731107ee348a31d3','hex')),'Недоступно',403);
    const {updates,months}=req.body;
    const old=library();
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const matches=db=>same(db.releasePlan,months)&&updates.every(({id,name,kind,start,end})=>{
      const c=db.collections.find(row=>row.id===id);
      return c&&c.name===name&&c.kind===kind&&c.start===start&&c.end===end;
    });
    if(!matches(old)){
      check(!old.releasePlan && updates.every(u=>old.collections.filter(c=>c.id===u.id).length===1 &&
        old.collections.some(c=>c.id===u.id && (c.name===u.from||c.name===u.name))), 'Проверь названия разделов',409);
      const revised=updates.map(({id,name,kind,start,end})=>({
        ...old.collections.find(c=>c.id===id),name,kind,start,end
      }));
      const collections=old.collections.map(c=>updates.some(u=>u.id===c.id)?revised.shift():c);
      commit({collections,releasePlan:months});
    }
    const saved=JSON.parse(fs.readFileSync(file,'utf8'));
    check(matches(saved)&&same(saved.tracks,old.tracks),'Проверь данные',409);
    res.json({verified:true,revision:saved.revision,months:saved.releasePlan.length,tracksUnchanged:true});
  });
  router.use(requireAdmin);
  router.use((req, res, next) => {
    if (!["GET","HEAD"].includes(req.method)) check(req.get("X-Muvs-Studio") === "1", "Недопустимый запрос", 403);
    if (req.get("Sec-Fetch-Site") === "cross-site") return res.sendStatus(403);
    next();
  });
  router.use('/mastering',require('./mastering').router({root,media,library,getTrack,check,checksum,header,atomic}));
  router.use('/planning',require('./studio-planning')({root,library,check,atomic}));
  router.get("/", (req, res) => res.json(library()));
  router.patch("/night-settings", (req,res) => {
    const lib=library();
    const paused=req.body?.paused;
    check(typeof paused==="boolean"&&!!lib.nightPaused!==paused,"Обнови состояние смены",409);
    const tracks=lib.tracks.map(t=>{
      if(!paused||t.collection!=="dec-26"||!t.night)return t;
      const copy={...t,revision:(t.revision||0)+1};
      delete copy.night;
      return copy;
    });
    res.json(commit({tracks,nightPaused:paused}));
  });
  router.get("/revision", (req, res) => res.json({ revision: library().revision || 0 }));
  router.patch("/notifications", (req,res) => {
    const items=req.body?.items;
    check(Array.isArray(items)&&items.length&&items.every(i=>typeof i?.track==="string"&&typeof i.version==="string"),"Укажи версии");
    const wanted=new Set(items.map(i=>JSON.stringify([i.track,i.version])));
    const seenAt=now(), lib=library();
    let changed=false;
    // An acknowledgement only concerns the versions displayed when clicked.
    // Leave track revisions, pending notes and any active lease untouched.
    const tracks=lib.tracks.map(t=>{
      let edited=false;
      const versions=t.versions.map(v=>{
        if(!v.uploadedAt||!wanted.delete(JSON.stringify([t.id,v.id]))||v.seenAt)return v;
        edited=changed=true;
        return {...v,seenAt};
      });
      return edited?{...t,versions}:t;
    });
    check(!wanted.size,"Обнови список уведомлений",409);
    res.json(changed?commit({tracks}):lib);
  });
  router.get("/sets/:hash", (req,res,next) => {
    const hash = req.params.hash;
    if (!sha.test(hash)) return res.sendStatus(404);
    let name;
    for (const t of library().tracks) {
      name = t.setHash === hash ? t.setName : t.versions.find(v=>v.setHash===hash)?.setName;
      if (name) break;
    }
    if (!name) return res.sendStatus(404);
    return res.download(path.join(sets,hash),path.basename(name),{cacheControl:false},err=>{
      if (err && !res.headersSent) next(problem(err.status||500,"Нет копии проекта"));
    });
  });
  router.get("/feedback", (req, res) => {
    const lib = library();
    const rows = lib.tracks.filter(t => t.selected || t.rating || t.structure || t.notes?.length || t.status || t.priority || t.updated)
      .map(({id,number,name,workingTitle,finalTitle,bpm,key,tags,collection,preferred,updated,selected,rating,status,priority,structure,versions,notes}) => ({
        id,number,name,workingTitle,finalTitle,bpm,key,tags,collection,preferred,updated,selected,rating,status,priority,structure,
        versions: versions.map(({id,date,name,changes,setHash,setName,duration,lufs,nightNotes,replies,finishedAt,basedOn}) =>
          ({id,date,name,changes,setHash,setName,duration,lufs,nightNotes,replies,finishedAt,basedOn})),
        notes: (notes || []).map(n => ({...n, voiceUrl:n.media ? "/api/studio/media/" + n.media : undefined})),
      }));
    res.attachment("muvs-feedback.json").json({revision:lib.revision || 0, exported:now(), tracks:rows});
  });
  router.get("/media/:hash", (req, res, next) => {
    const key = req.params.hash;
    if (!sha.test(key)) return res.sendStatus(404);
    let item;
    for (const t of library().tracks) {
      item = t.versions.find(v => v.media === key) || t.versions.find(v => v.masterPreview?.media === key)?.masterPreview || t.notes?.find(n => n.media === key);
      if (item) break;
    }
    if (!item) return res.sendStatus(404);
    res.set("Content-Type", item.type);
    res.set("Content-Security-Policy", "default-src 'none'; sandbox");
    return res.sendFile(path.join(media, key), { cacheControl: false, lastModified: false, acceptRanges: true },
      err => { if (err && !res.headersSent) next(problem(err.status || 500, "Запись недоступна")); });
  });
  router.patch("/tracks/:track", (req, res) => change(req, res, t => {
    check(req.body?.revision === (t.revision || 0), "Есть изменения с другого устройства. Обнови данные", 409);
    patchTrack(t, req.body.patch);
  }));
  router.post("/tracks/:track/notes", receive("voice", 16), handleFile(async (req,res) => {
    const b = req.body || {};
    const body = text(b.text || "", 6000);
    check(body || req.file, "Добавь текст или запись");
    const version = text(b.version || "", 64);
    const time = b.time == null || b.time === "" ? null : Number(b.time);
    const note = { id: uuid(), date: now(), version, time, text: body, done: false };
    if (req.file) {
      note.type = voiceType(await header(req.file.path));
      note.media = await checksum(req.file.path);
    }
    change(req,res,t => {
      const v = t.versions.find(k => k.id === version);
      check(!version || v, "Версия не найдена");
      check(time === null || (v && Number.isFinite(time) && time >= 0 && time <= v.duration + 1), "Проверь время");
      if (req.file) store(req.file,note.media);
      t.notes.unshift(note);
    });
  }));
  router.patch("/tracks/:track/notes/:note", (req,res) => change(req,res,t => {
    const i = t.notes.findIndex(n=>n.id === req.params.note);
    check(i !== -1 && typeof req.body?.done === "boolean");
    const note = {...t.notes[i],done:req.body.done,changed:now()};
    if(!note.done){delete note.review;delete note.question;delete note.deferred;}
    t.notes[i]=note;
    if(t.night?.notes.includes(note.id))delete t.night;
  }));
  router.post("/tracks/:track/versions/:version/pair", (req, res) => change(req,res,t => {
    check((t.revision || 0) === req.body?.revision, "Сначала обнови данные", 409);
    const i = t.versions.findIndex(v => v.id === req.params.version);
    check(i !== -1 && t.setHash && req.body.setHash === t.setHash && sha.test(t.setHash), "Снимок не найден", 404);
    const v = t.versions[i];
    check(!v.setHash && !v.pairedByOwner, "У этой версии уже есть сет", 409);
    check(fs.existsSync(path.join(sets, t.setHash)), "Не найден файл проекта", 404);
    t.versions[i] = { ...v, setHash: t.setHash, setName: t.setName, pairedByOwner: now() };
  }));
  async function uploadVersion(req,res,onVersion) {
    const upload = req.files?.audio?.[0], project = req.files?.set?.[0];
    check(upload, "Выбери MP3");
    const kind = audioKind(await header(upload.path));
    check(kind === "mp3", "Для рендеров нужен MP3", 415);
    const hash = await checksum(upload.path);
    const b = req.body || {};
    const label = text(b.name || "", 130) || "Рендер";
    const changes = text(b.changes || "", 2000);
    let setHash = "", setName = "";
    const track = getTrack(req.params.track);
    check(!track.versions.some(v=>v.media===hash), "Такое аудио уже есть в треке", 409);
    if (project) {
      check(await liveHeader(project.path), "Нужен сет Ableton Live в формате .als", 415);
      setHash = await checksum(project.path);
      const input = path.basename(text(b.setName || "Project.als", 250)).replace(/[\\/:*?"<>|\x00-\x1F]/g,"_");
      check(/\.als$/i.test(input));
      setName = input;
    }
    let analysis, lufs;
    try {
      analysis = await analyzeAudio(ffmpeg, kind, upload.path);
      lufs = await analyzeLoudness(ffmpeg, kind, upload.path).catch(() => null);
    } catch { throw problem(415, "Не удалось декодировать этот рендер"); }
    change(req,res,t => {
      check(!t.versions.some(v=>v.media === hash), "Такое аудио уже есть в треке", 409);
      const id = "v"+hash.slice(0,20);
      const v={id, media:hash, type:"audio/mpeg", size:upload.size, date:now(),
        sourceFormat:"MP3", name:label, changes, setHash, setName, bpm:t.bpm, origin:"Studio", check:"Загружен в Studio",
        bitrate:Math.round(upload.size*8/analysis.duration/1000),
        duration:analysis.duration,wave:analysis.peaks.map(p=>Math.round(100*p)),lufs};
      v.basedOn=t.preferred||t.versions[0]?.id||null;
      v.uploadedAt=v.date;
      if(onVersion)onVersion(t,v);
      store(upload,hash);
      if (project) store(project,setHash,sets);
      t.versions.unshift(v);
      t.preferred = id;
      t.check = "Загружен в Studio";
    });
  }
  router.post("/tracks/:track/versions", receive("audio", 70), handleFile(uploadVersion));
  router.post("/collections", (req,res) => {
    const {name,start,end,kind,target} = req.body || {};
    const validDate = d => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d;
    check(text(name,80) && validDate(start) && validDate(end) && start<=end && Number.isInteger(target) && target>=0 && target<=200);
    const c = {id:uuid(),name:name.trim(),kind:text(kind,40),start,end,target};
    res.json(commit({collections:[c,...library().collections]}));
  });
  router.post("/collections/:collection/tracks",(req,res) => {
    const lib=library(),collection=req.params.collection;
    check(lib.collections.some(c=>c.id===collection));
    const number=1+Math.max(0,...lib.tracks.filter(t=>t.collection===collection).map(t=>t.number));
    const title=text(req.body?.name,100);
    const bpm=Number(req.body?.bpm||0);
    check(title && Number.isFinite(bpm) && bpm>=0 && bpm<=999);
    const track={id:uuid(),collection,name:title,workingTitle:title,finalTitle:"",number,bpm:bpm||null,group:"Studio",check:"Не найден",versions:[],markers:[],notes:[]};
    res.json(commit({tracks:[...lib.tracks,track]}));
  });
  router.use((err,req,res,next) => {
    if (res.headersSent) return next(err);
    if (err instanceof multer.MulterError) return res.status(400).json({error:"Проверь формат и размер файла"});
    const code = Number.isInteger(err.status) && err.status>=400 && err.status<500 ? err.status : 500;
    res.status(code).json({error:code===500?"Не удалось сохранить данные студии":err.message});
  });
  return router;
};
