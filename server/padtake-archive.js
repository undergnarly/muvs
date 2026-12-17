const yauzl = require("yauzl");
const MiB = 1024 ** 2;
function valid(condition) {
  if (!condition) throw Error("Invalid project");
}
const within = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;

// Only inflate the small manifest. No archive paths are used as filesystem paths.
module.exports = async function inspect(file) {
  let zip;
  try {
    zip = await yauzl.openPromise(file, { strictFileNames: true });
    valid(zip.entryCount <= 256);
    const files = new Map();
    let total = 0, manifest;
    for await (const entry of zip.eachEntry()) {
      const name = entry.fileName;
      if (name.endsWith("/")) continue;
      valid(name.length <= 260 && !/[:\x00-\x1f\x7f-\x9f]/.test(name) && !files.has(name) && files.size < 128 &&
        !name.split("/").some(x => !x || x === "." || x === ".."));
      valid(!entry.isEncrypted() && [0, 8].includes(entry.compressionMethod));
      total += entry.uncompressedSize;
      valid(total <= 760 * MiB && entry.uncompressedSize <= 600 * MiB);
      files.set(name, entry.uncompressedSize);
      if (name === "project.json") {
        valid(entry.uncompressedSize <= 131072);
        const chunks = [];
        for await (const chunk of await zip.openReadStreamPromise(entry)) chunks.push(chunk);
        manifest = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      }
    }
    const m = manifest;
    valid(m?.format === "padtake.project" && m.version === 1 && typeof m.name === "string" && m.name.trim() && m.name.length <= 120);
    valid(!m.meter || JSON.stringify(m.meter) === "[4,4]");
    valid(within(m.bpm ?? 120, 30, 300) && within(m.grid?.bars ?? 2, 1, 4) && [2,4,8,12,16].includes(m.grid?.division ?? 4));
    const asset = (key, limit) => valid(files.get(key) > 0 && files.get(key) <= limit * MiB && key !== "project.json");
    const slots = new Set();
    valid(Array.isArray(m.pads ?? []));
    for (const pad of m.pads ?? []) {
      valid(within(pad.slot, 1, 8) && !slots.has(pad.slot) && within(pad.level ?? 100, 0, 100));
      slots.add(pad.slot);
      if (pad.sample) asset(pad.sample, 48);
    }
    if (m.backing) {
      asset(m.backing.file, 512);
      valid(within(m.backing.level ?? 65, 0, 100));
    }
    if (m.reference) {
      asset(m.reference.file, 8);
      valid(within(m.reference.bars ?? 1, 1, 128) && m.reference.noteToPad && typeof m.reference.noteToPad === "object");
      for (const [note, slot] of Object.entries(m.reference.noteToPad))
        valid(/^\d+$/.test(note) && within(Number(note), 0, 127) && within(slot, 1, 8));
    }
    return { name: m.name.trim(), bpm: m.bpm ?? 120, pads: slots.size, backing: !!m.backing, reference: !!m.reference };
  } catch {
    throw Object.assign(Error("Проверь архив .padtake, project.json и пути к файлам"), { status: 415 });
  } finally {
    zip?.close();
  }
};
