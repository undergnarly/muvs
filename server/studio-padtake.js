const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const inspect = require("./padtake-archive");
const MiB = 1024 ** 2;
const roles = ["phone", "agent"];
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
const read = (file, fallback) => fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
const mkdir = dir => fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const size = file => fs.statSync(file, { throwIfNoEntry: false })?.size || 0;
const now = () => new Date().toISOString();
const title = t => t.finalTitle || t.workingTitle || t.name;
const safeName = name => {
  const ext = path.extname(name);
  const stem = name.slice(0, -ext.length).replace(/[\x00-\x1f\\/:*?"<>|]/g, "_");
  return Array.from(stem).slice(0, 100).join("") + ext;
};

module.exports = function padTake({ root, library, getTrack, check, checksum, atomic, requireAdmin }) {
  const api = express.Router();
  const base = path.join(root, "padtake");
  const data = path.join(base, "data");
  const inbox = path.join(base, "incoming");
  const keys = path.join(base, "keys.json");
  const index = path.join(data, "index.json");
  const catalog = () => read(index, { projects: [], takes: [] });
  const project = id => {
    const result = catalog().projects.find(x => x.id === id);
    check(result, "Нет такого проекта", 404);
    return result;
  };
  const allowed = (req, role) => check(req.role === "owner" || req.role === role, "Нет доступа", 403);
  const active = req => {
    if (req.role !== "owner") check(read(keys, {})[req.role]?.hash === req.verifier, "Ключ отозван", 401);
  };
  api.use((req, res, next) => {
    res.vary("Authorization");
    check(req.get("Sec-Fetch-Site") !== "cross-site", "Недопустимый запрос", 403);
    if (!["HEAD","GET"].includes(req.method)) check(req.get("X-Muvs-Studio") === "1", "Недопустимый запрос", 403);
    const auth = req.get("authorization");
    if (!auth) return requireAdmin(req, res, () => { req.role = "owner"; next(); });
    check(/^Bearer [0-9a-f]{32}$/.test(auth), "Неверный ключ", 401);
    req.verifier = digest(auth.slice(7));
    const config = read(keys, {});
    req.role = roles.find(k => config[k]?.hash === req.verifier);
    check(req.role, "Неверный ключ", 401);
    next();
  });
  api.get("/keys", (req, res) => {
    allowed(req);
    const config = read(keys, {});
    res.json(Object.fromEntries(roles.map(k => [k, config[k]?.created || null])));
  });
  function changeKey(req, res) {
    allowed(req);
    const role = req.params.role;
    check(roles.includes(role));
    const config = read(keys, {});
    const token = req.method === "POST" ? crypto.randomBytes(16).toString("hex") : null;
    if (token) config[role] = { hash: digest(token), created: now() };
    else delete config[role];
    mkdir(base);
    atomic(keys, config);
    res.json({ token });
  }
  api.post("/keys/:role", changeKey);
  api.delete("/keys/:role", changeKey);
  api.get("/tracks", (req, res) => {
    allowed(req, "agent");
    const db = library();
    res.json({tracks: db.tracks.map(t => ({
      id: t.id, title: title(t), release: db.collections.find(c => c.id === t.collection)?.name,
      versions: t.versions.map(v => ({id: v.id, date: v.date, setHash: v.setHash}))
    }))});
  });
  api.get("/projects", (req, res) => {
    allowed(req, "phone");
    const db = library();
    res.json({projects: catalog().projects.map(p => {
      const track = db.tracks.find(t => t.id === p.track);
      return { ...p, title: track && title(track), release: db.collections.find(c => c.id === track?.collection)?.name };
    })});
  });
  function send(res, hash, name, type) {
    res.attachment(safeName(name)).type(type);
    res.sendFile(path.join(data, hash), {cacheControl: false, lastModified: false, acceptRanges: true});
  }
  api.get("/projects/:id/archive", (req, res) => {
    allowed(req, "phone");
    const p = project(req.params.id);
    send(res, p.sha256, p.name + ".padtake", "application/x-padtake-project");
  });
  api.get("/takes", (req, res) => {
    allowed(req);
    res.json({takes: catalog().takes});
  });
  api.get("/takes/:id/:part", (req, res) => {
    allowed(req);
    const t = catalog().takes.find(x => x.id === req.params.id);
    const key = req.params.part;
    check(t && ["wav","midi"].includes(key), "Нет записи", 404);
    if (key === "wav" && req.query.play === "1") {
      res.type("audio/wav");
      return res.sendFile(path.join(data, t.hashes.wav), {cacheControl: false, lastModified: false, acceptRanges: true});
    }
    send(res, t.hashes[key], t.name + (key === "wav" ? ".wav" : ".mid"), key === "wav" ? "audio/wav" : "audio/midi");
  });
  function name(value) {
    check(typeof value === "string" && value.trim() && value.length <= 120);
    return value.trim();
  }
  api.patch("/takes/:id", (req, res) => {
    allowed(req, "phone");
    const db = catalog();
    const t = db.takes.find(x => x.id === req.params.id);
    check(t, "Нет записи", 404);
    t.name = name(req.body?.name);
    atomic(index, db);
    res.json({done:true});
  });

  // The manifest is a reservation, not a visible project/take. Keep the id through retries.
  const writing = new Set();
  function authorize(req, m) {
    allowed(req, m.files.archive ? "agent" : "phone");
  }
  function validate(req) {
    const b = req.body, f = b?.files;
    check(f && typeof f === "object" && !Array.isArray(f));
    const archive = Object.hasOwn(f, "archive");
    allowed(req, archive ? "agent" : "phone");
    const limits = archive ? {archive: 600 * MiB} : {wav: 2 ** 32 + 7, midi: 32 * MiB};
    const hashes = {}, files = {};
    for (const [part, limit] of Object.entries(limits)) {
      check(Number.isSafeInteger(f[part]) && f[part] > 0 && f[part] <= limit, "Проверь размер файла");
      files[part] = f[part];
      if (!archive || b.hashes) {
        const hash = b.hashes?.[part];
        check(typeof hash === "string" && /^[0-9a-f]{64}$/.test(hash), "Нужен SHA-256");
        hashes[part] = hash;
      }
    }
    check(Object.keys(f).length === Object.keys(files).length);
    const common = {id:req.params.id, files, hashes};
    if (archive) {
      const track = getTrack(b.track);
      const version = b.version ?? "";
      check(typeof version === "string" && (!version || track.versions.some(v => v.id === version)), "Версия из другого трека");
      return {...common, track: track.id, version};
    }
    const p = project(b.project);
    check(Number.isSafeInteger(b.date) && b.date > 0 && b.date < 8640000000000000);
    check(Number.isInteger(b.bpm) && b.bpm >= 0 && b.bpm <= 300);
    const timing = b.timing ?? null;
    check(timing === null || (typeof timing === "object" && !Array.isArray(timing) && JSON.stringify(timing).length <= 8000 &&
      ["score","timing","early","late","inTime","total","missed","extra","mae","bias"].every(k => timing[k] == null || Number.isFinite(timing[k]))));
    return {...common, project:p.id, track:p.track, name:name(b.name), date:b.date, bpm:b.bpm, timing};
  }
  function prune() {
    mkdir(inbox);
    const folders = fs.readdirSync(inbox).filter(id => validId.test(id));
    let count = 0;
    for (const id of folders) {
      const dir = path.join(inbox, id);
      const last = Math.max(fs.statSync(dir).mtimeMs, ...fs.readdirSync(dir).map(n => fs.statSync(path.join(dir, n)).mtimeMs));
      if (!writing.has(id) && Date.now() - last > 7 * 86400000) fs.rmSync(dir, {recursive:true, force:true});
      else count++;
    }
    check(count < 64, "Слишком много незавершённых загрузок", 429);
  }
  const offsetMap = (dir, m) => Object.fromEntries(Object.keys(m.files).map(k => [k, size(path.join(dir,k))]));
  function upload(req) {
    const {id} = req.params;
    check(validId.test(id));
    check(!writing.has(id), "Загрузка занята", 409);
    return path.join(inbox, id);
  }
  function pending(req, dir) {
    const m = read(path.join(dir,"meta.json"));
    check(m, "Начни загрузку заново", 404);
    authorize(req, m);
    return m;
  }
  api.post("/uploads/:id", (req, res) => {
    const dir = upload(req), m = validate(req);
    const db = catalog();
    const done = db.projects.find(x => x.id === m.id) || db.takes.find(x => x.id === m.id);
    const previous = done || read(path.join(dir,"meta.json"));
    if (previous) {
      check(previous.project === m.project && previous.track === m.track && previous.version === m.version &&
        JSON.stringify(previous.files) === JSON.stringify(m.files) &&
        Object.entries(m.hashes).every(([k,h]) => previous.hashes[k] === h), "Идентификатор уже занят", 409);
      if (done) return res.json({done:true, id:m.id});
    } else {
      prune();
      mkdir(dir);
      atomic(path.join(dir, "meta.json"), m);
    }
    res.json({done:false, offsets:offsetMap(dir, m)});
  });
  api.put("/uploads/:id/:part/:offset", express.raw({type:"application/octet-stream", limit:4*MiB, inflate:false}), async (req, res) => {
    const dir = upload(req), m = pending(req, dir);
    const {part, offset} = req.params;
    check(Object.hasOwn(m.files, part) && Buffer.isBuffer(req.body) && req.body.length);
    const file = path.join(dir, part), start = size(file);
    check(String(start) === offset && start + req.body.length <= m.files[part], "Сверь позицию загрузки", 409);
    const disk = fs.statfsSync(base);
    check(disk.bavail * disk.bsize > 1024 * MiB, "На сервере мало места", 413);
    writing.add(m.id);
    try {
      await fs.promises.appendFile(file, req.body, {mode:0o600, flush:true});
      res.json({offset:size(file)});
    } finally { writing.delete(m.id); }
  });
  async function pair(dir, m) {
    const head = async (part, n) => {
      const fp = await fs.promises.open(path.join(dir,part), "r");
      try { return (await fp.read(Buffer.alloc(n), 0, n, 0)).buffer; } finally { await fp.close(); }
    };
    const a = await head("wav", 44), b = await head("midi", 22);
    check(a.toString("ascii",0,4)==="RIFF" && a.toString("ascii",8,16)==="WAVEfmt " &&
      a.readUInt32LE(4)+8===m.files.wav && a.readUInt32LE(16)===16 && a.readUInt16LE(20)===1 &&
      a.readUInt16LE(22)===2 && a.readUInt32LE(24)===48000 && a.readUInt16LE(34)===16 &&
      a.toString("ascii",36,40)==="data" && a.readUInt32LE(40)+44===m.files.wav && m.files.wav%4===0,
      "Проверь mix.wav",415);
    check(b.toString("ascii",0,4)==="MThd" && b.readUInt32BE(4)===6 && b.toString("ascii",14,18)==="MTrk" &&
      b.readUInt32BE(18)+22===m.files.midi, "Проверь performance.mid",415);
    return {durationMs:Math.round((m.files.wav-44)/192)};
  }
  api.post("/uploads/:id/finish", async (req, res) => {
    const dir = upload(req), m = pending(req, dir);
    const offsets = offsetMap(dir,m);
    check(Object.keys(offsets).every(k => offsets[k] === m.files[k]), "Не все части приняты",409);
    writing.add(m.id);
    try {
      const archive = !!m.files.archive;
      for (const k of Object.keys(m.files)) {
        const file = path.join(dir,k);
        const actual = await checksum(file);
        if (m.hashes[k] && actual !== m.hashes[k]) {
          fs.unlinkSync(file);
          check(false,"Контрольная сумма не совпадает. Повтори отправку",409);
        }
        m.hashes[k] = actual;
      }
      const info = archive ? await inspect(path.join(dir,"archive")) : await pair(dir,m);
      active(req);
      const db = catalog();
      check(!db.projects.some(x => x.id === m.id) && !db.takes.some(x => x.id === m.id), "Загрузка уже завершена", 409);
      mkdir(data);
      for (const [part, hash] of Object.entries(m.hashes)) {
        const target = path.join(data, hash);
        if (!fs.existsSync(target)) fs.linkSync(path.join(dir,part), target);
      }
      const item = {...m, ...info, created:now()};
      if (archive) db.projects.unshift({...item, sha256:m.hashes.archive});
      else db.takes.unshift(item);
      atomic(index, db);
      fs.rmSync(dir, {recursive:true, force:true});
      res.json({done:true, id:m.id});
    } finally { writing.delete(m.id); }
  });
  return api;
};
