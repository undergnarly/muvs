'use strict';

// One data migration for the existing rehearsal link. No new HTTP interface or credentials.
// The fingerprint includes the current link, project revision and both ordered editions.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { useEdition: publishEdition } = require('./work-feedback');

const pin = 'b20c2330446da08fe23e154b76c0eaa19a742d02bfe6d7040cdcafac5811f4cf';
const slug = 'ingredient-sound';

function publish({ root, assets, fileFor, get, save, good }) {
  const file = fileFor(slug);
  if (!fs.existsSync(file)) return false;
  const p = get(slug);
  if (p.rev !== 34 || !p.share || !p.downloads || !p.reviewButtons || p.soundV10 !== true ||
      !p.previewEdition || !p.previewDescription || p.slug !== slug) return false;
  const old = p.tracks.filter(t => t.shared);
  const selected = p.tracks.filter(t => t.edition === p.previewEdition);
  if (old.length !== 9 || selected.length !== 10 ||
      selected.some(t => t.shared || t.mime !== 'audio/mpeg' || t.file !== t.mp3Digest ||
        t.planRef !== p.plan || t.edition !== p.previewEdition)) return false;
  const identity = [p.slug, String(p.rev), p.plan, p.previewEdition, p.previewDescription, p.share,
    ...old.map(t => t.id).sort()];
  for (const t of selected) {
    identity.push(t.scene, t.id, t.series, String(t.number), t.file, t.wavDigest,
      t.title, t.description, String(Math.round(t.duration * 48000)), t.manualOnly ? 'manual' : 'play');
  }
  if (createHash('sha256').update(identity.join('\n')).digest('hex') !== pin) return false;
  for (const t of selected) {
    const audio = path.join(assets, t.file);
    if (!fs.lstatSync(audio, { throwIfNoEntry: false })?.isFile() ||
        createHash('sha256').update(fs.readFileSync(audio)).digest('hex') !== t.file) return false;
  }

  const original = fs.readFileSync(file, 'utf8');
  if (JSON.stringify(p) !== JSON.stringify(JSON.parse(original))) return false;
  const backup = path.join(root, 'ingredient-sound.pre-review-34.json');
  if (fs.existsSync(backup)) {
    if (fs.readFileSync(backup, 'utf8') !== original) return false;
  } else {
    fs.writeFileSync(backup, original, { mode: 0o600, flag: 'wx' });
  }

  publishEdition(p, { edition: p.previewEdition, ids: selected.map(t => t.id) }, good);
  p.description = 'Прогон на согласование. В 07 на 02:17 ждём дозапись про Колумба, с 03:32 до 06:12 звучит временная партия уду. ' + p.description;
  if (fs.readFileSync(file, 'utf8') !== original) return false;
  save(p);
  return true;
}

module.exports = publish;
