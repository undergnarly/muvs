// One-shot migration for the private, checksum-verified 13 December transfer.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const manifest = [
  ["veiled-shanti-roko", "Shanti Koto", "01-shanti-koto", "32a81c058329", 7860924, "e103e04a35e1e0507df381bff73d4b28bd1a2c1c4426cd68dacffd38e868048d"],
  ["veiled-title-track", "Veiled", "02-veiled", "d8901b0c9bf2", 12249485, "4aca9d5731117d2dc723277bc881e931dc2ad0d77ec5bd39058b33b887316f45"],
  ["veiled-mantras", "Oud 2810", "03-oud-2810", "17ae14780b03", 6763775, "0ca589d1a9b2e2b54fd45dee180b115e6320b9240c514a996624e4fb249d121a"],
  ["veiled-javanese-dub", "Javanese Dub", "04-javanese-dub", "a11267a2a093", 6832746, "42f2c8ece092b481c1d669b9cf6714cdf6fab28db27954aa47b786a97901fa1d"],
];

function verify(file, size, digest) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size !== size) throw Error("Unexpected media");
  const bytes = fs.readFileSync(file);
  if (createHash("sha256").update(bytes).digest("hex") !== digest) throw Error("Checksum mismatch");
  return bytes;
}

module.exports = function apply(dir) {
  const bundle = path.join(dir, ".veiled-web.dec13final");
  const done = path.join(bundle, ".applied");
  if (!fs.existsSync(bundle) || fs.existsSync(done)) return false;
  if (!fs.lstatSync(bundle).isDirectory() || fs.realpathSync(bundle) !== fs.realpathSync(dir) + path.sep + path.basename(bundle))
    throw Error("Unexpected delivery directory");
  const file = path.join(dir, "db.json");
  const stat = fs.lstatSync(file);
  if (!stat.isFile()) throw Error("Unexpected database");
  const original = fs.readFileSync(file);
  const db = JSON.parse(original);
  const releases = db.releases.filter(r => r.slug === "veiled" || String(r.id) === "1780980196268");
  const [r] = releases;
  if (releases.length !== 1 || r.slug !== "veiled" || String(r.id) !== "1780980196268" ||
      r.title !== "Veiled" || r.artists !== "Muvs" || r.active !== true || r.tracks.length !== 4)
    throw Error("Unexpected release");
  const media = manifest.map(([id, title, stem, old, size, sha], i) => {
    const track = r.tracks[i];
    if (track.id !== id || track.title !== title || track.audioFile !== "/uploads/audio/" + stem + "-" + old + ".mp3")
      throw Error("Previous track changed");
    const bytes = verify(path.join(bundle, stem + ".mp3"), size, sha);
    const name = stem + "-" + sha.slice(0, 12) + ".mp3";
    const target = path.join(dir, "uploads", "audio", name);
    if (fs.existsSync(target)) verify(target, size, sha);
    track.audioFile = "/uploads/audio/" + name;
    return { target, bytes, size, sha };
  });
  const suffix = randomUUID();
  const saved = path.join(dir, "backups", "veiled-media-" + suffix + ".json");
  fs.writeFileSync(saved, original, {flag: "wx", mode: 0o600, flush: true});
  if (!fs.readFileSync(saved).equals(original)) throw Error("Backup check failed");
  for (const {target, bytes, size, sha} of media) {
    if (!fs.existsSync(target)) fs.writeFileSync(target, bytes, {flag: "wx", mode: 0o644, flush: true});
    verify(target, size, sha);
  }
  const tmp = path.join(dir, ".veiled-db-" + suffix + ".tmp");
  const contents = Buffer.from(JSON.stringify(db, null, 2));
  const fd = fs.openSync(tmp, "wx", stat.mode & 0o777);
  try {
    if (process.platform !== "win32") fs.fchownSync(fd, stat.uid, stat.gid);
    fs.writeFileSync(fd, contents);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  if (!fs.readFileSync(tmp).equals(contents) || !fs.readFileSync(file).equals(original))
    throw Error("Database changed");
  fs.renameSync(tmp, file);
  fs.writeFileSync(done, suffix, {flag: "wx", mode: 0o600});
  return true;
};
