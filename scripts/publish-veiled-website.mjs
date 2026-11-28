import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const DATA = '/var/www/muvs-data';
const RELEASE_ID = '1780980196268';
export const trackOrder = Object.freeze([
    ['veiled-shanti-roko', 'Shanti Koto', '01-shanti-koto.mp3'],
    ['veiled-title-track', 'Veiled', '02-veiled.mp3'],
    ['veiled-mantras', 'Oud 2810', '03-oud-2810.mp3'],
    ['veiled-javanese-dub', 'Javanese Dub', '04-javanese-dub.mp3'],
]);
export const mediaFiles = ['veiled-album.jpg', ...trackOrder.map(track => track[2])];

export function patchRelease(source, paths) {
    const db = structuredClone(source);
    const releases = db.releases?.filter(item => String(item.id) === RELEASE_ID && item.slug === 'veiled');
    if (releases?.length !== 1 || releases[0].title !== 'Veiled' || !releases[0].coverImage) {
        throw new Error('Veiled release identity or scene artwork did not match');
    }
    const [release] = releases;
    if (release.tracks?.length !== trackOrder.length) throw new Error('Unexpected number of existing tracks');
    const tracks = trackOrder.map(([id, title, media]) => {
        const matching = release.tracks.filter(track => track.id === id);
        if (matching.length !== 1 || !paths[media]?.startsWith('/uploads/audio/')) {
            throw new Error('Unexpected track identity or missing audio');
        }
        return { ...matching[0], title, audioFile: paths[media] };
    });
    if (!paths['veiled-album.jpg']?.startsWith('/uploads/')) throw new Error('Missing release cover');
    Object.assign(release, { albumCoverImage: paths['veiled-album.jpg'], tracks });
    return { db, release };
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [bundle, mode, ...hashes] = process.argv.slice(2);
    if (!/^\/var\/www\/muvs-data\/\.veiled-web\.[\w-]+$/.test(bundle || '') ||
        !['check', 'apply'].includes(mode) || hashes.length !== mediaFiles.length ||
        !hashes.every(hash => /^[a-f0-9]{64}$/.test(hash)) || fs.realpathSync(bundle) !== bundle) {
        throw new Error('Expected a protected staging directory, mode, and five SHA-256 hashes');
    }
    const items = mediaFiles.map((name, index) => {
        const input = path.join(bundle, name);
        if (!fs.lstatSync(input).isFile()) throw new Error(`Invalid staged file: ${name}`);
        const bytes = fs.readFileSync(input);
        if (!bytes.length || sha(bytes) !== hashes[index]) throw new Error(`Checksum mismatch: ${name}`);
        const { name: stem, ext } = path.parse(name);
        const rel = `/uploads/${ext === '.mp3' ? 'audio/' : ''}${stem}-${hashes[index].slice(0, 12)}${ext}`;
        const target = DATA + rel;
        if (fs.existsSync(target) &&
            (!fs.lstatSync(target).isFile() || sha(fs.readFileSync(target)) !== hashes[index])) {
            throw new Error(`Existing upload does not match checksum: ${name}`);
        }
        return { name, bytes, rel, target };
    });
    const file = path.join(DATA, 'db.json');
    const original = fs.readFileSync(file);
    const source = JSON.parse(original);
    const { db, release } = patchRelease(source, Object.fromEntries(items.map(item => [item.name, item.rel])));
    const changed = JSON.stringify(db) !== JSON.stringify(source);
    if (mode === 'apply') {
        for (const item of items) {
            if (!fs.existsSync(item.target)) {
                fs.writeFileSync(item.target, item.bytes, { mode: 0o644, flag: 'wx' });
                if (sha(fs.readFileSync(item.target)) !== sha(item.bytes)) throw new Error('Public file verification failed');
            }
        }
        if (changed) {
            const suffix = randomUUID();
            const stat = fs.statSync(file);
            const backup = path.join(DATA, 'backups', `veiled-media-${suffix}.json`);
            const staged = path.join(DATA, `.veiled-db-${suffix}.tmp`);
            fs.writeFileSync(backup, original, { mode: 0o600, flag: 'wx' });
            let created = false;
            try {
                const fd = fs.openSync(staged, 'wx', stat.mode & 0o777);
                created = true;
                try {
                    fs.fchownSync(fd, stat.uid, stat.gid);
                    fs.writeFileSync(fd, JSON.stringify(db, null, 2), 'utf8');
                    fs.fsyncSync(fd);
                } finally {
                    fs.closeSync(fd);
                }
                if (!fs.readFileSync(file).equals(original)) throw new Error('Concurrent database update; rerun the check');
                fs.renameSync(staged, file);
                created = false;
            } finally {
                if (created) fs.unlinkSync(staged);
            }
        }
    }
    console.log(JSON.stringify({
        mode, changed, title: release.title, scene: release.coverImage, cover: release.albumCoverImage,
        tracks: release.tracks.map(({ title, audioFile }) => ({ title, audioFile })),
    }));
}
