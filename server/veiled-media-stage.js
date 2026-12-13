// One-use, authenticated delivery of four immutable Veiled assets to private storage.
// No database access, no user-provided names, no public files and no session issuance.
const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { createHash, timingSafeEqual } = require("node:crypto");
const allowed = [
  [
    "01-shanti-koto.mp3",
    7860924,
    "e103e04a35e1e0507df381bff73d4b28bd1a2c1c4426cd68dacffd38e868048d"
  ],
  [
    "02-veiled.mp3",
    12249485,
    "4aca9d5731117d2dc723277bc881e931dc2ad0d77ec5bd39058b33b887316f45"
  ],
  [
    "03-oud-2810.mp3",
    6763775,
    "0ca589d1a9b2e2b54fd45dee180b115e6320b9240c514a996624e4fb249d121a"
  ],
  [
    "04-javanese-dub.mp3",
    6832746,
    "42f2c8ece092b481c1d669b9cf6714cdf6fab28db27954aa47b786a97901fa1d"
  ]
];
const verifier = Buffer.from("d35a4c1aae717e5bae6fbfafa623abd1feff12db726a94b74c5aa69aa3a1c144", "hex");
const digest = data => createHash("sha256").update(data).digest();
const deadline = Date.parse("2026-12-13T11:00:00Z");
const total = allowed.reduce((n, t) => n + t[1], 0);

module.exports = function stage(dataDir) {
  const router = express.Router();
  const dest = path.join(dataDir, ".veiled-web.dec13final");
  const used = () => fs.existsSync(dest);
  router.post("/", (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    const auth = req.get("authorization") || "";
    if (!req.secure || Date.now() >= deadline || !auth.startsWith("Bearer ") ||
        !timingSafeEqual(digest(auth.slice(7)), verifier)) return res.sendStatus(401);
    if (used()) return res.sendStatus(410);
    if (!req.is("application/octet-stream") || Number(req.get("Content-Length")) !== total)
      return res.sendStatus(422);
    next();
  }, express.raw({ type: "application/octet-stream", limit: total, inflate: false }), (req, res) => {
    if (used() || Date.now() >= deadline) return res.sendStatus(410);
    if (!Buffer.isBuffer(req.body) || req.body.length !== total) return res.sendStatus(422);
    let i = 0;
    const items = allowed.map(([name, size, hash]) => {
      const bytes = req.body.subarray(i, i + size);
      i += size;
      return {name, bytes, hash};
    });
    if (items.some(x => digest(x.bytes).toString("hex") !== x.hash)) return res.sendStatus(422);
    const stageDir = fs.mkdtempSync(path.join(dataDir, ".veiled-delivery-"));
    for (const item of items) {
      const file = path.join(stageDir, item.name);
      fs.writeFileSync(file, item.bytes, {flag:"wx", mode:0o600, flush:true});
      if (digest(fs.readFileSync(file)).toString("hex") !== item.hash) return res.sendStatus(500);
    }
    fs.renameSync(stageDir, dest);
    return res.status(201).json({files: items.map(x => x.hash), bytes: total});
  });
  router.use((_e, _req, res, _next) => res.sendStatus(400));
  return router;
};
