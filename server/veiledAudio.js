const fs = require('node:fs/promises');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');

function playlist(data, helpers, stream) {
    const release = helpers.releaseEntries(data).find(item =>
        helpers.normalizePublicSlug(item.slug || item.title) === 'veiled');
    return (Array.isArray(release?.tracks) ? release.tracks : []).flatMap(track => {
        const audioFile = track?.audioFile || track?.audioUrl;
        if (typeof audioFile !== 'string' || !/^\/uploads\/audio\/[\w.-]+\.mp3$/i.test(audioFile)) return [];
        const result = { id: helpers.publicPlainText(track.id, 80),
            title: helpers.publicPlainText(track.title, 120), audioFile };
        if (stream && /-[a-f0-9]{12}\.mp3$/.test(audioFile))
            result.stream = '/api/veiled-audio/' + path.basename(audioFile, '.mp3');
        return [result];
    }).slice(0, 4);
}

// An embedded cover makes some mobile decoders probe megabytes before
// playback. Retain the MP3's Info/Xing frame, delay and padding unchanged.
async function firstFrame(file, size) {
    const header = Buffer.alloc(10);
    await file.read(header, 0, header.length, 0);
    if (header.toString('ascii', 0, 3) !== 'ID3' || header[3] < 2 || header[3] > 4) return 0;
    const bytes = header.subarray(6);
    if (bytes.some(b => b >= 128)) return 0;
    const footer = header[3] === 4 && (header[5] & 16) ? 10 : 0;
    const offset = 10 + footer + bytes.reduce((n, b) => n * 128 + b, 0);
    if (offset + 4 > size) return 0;
    await file.read(header, 0, 4, offset);
    return header[0] === 255 && (header[1] & 224) === 224 ? offset : 0;
}

function installVeiledAudio(app, audioDir, getPlaylist) {
    app.get('/api/veiled-audio/:name', async (req, res) => {
        let file;
        try {
            const track = (await getPlaylist()).find(t => t.stream === '/api/veiled-audio/' + req.params.name);
            if (!track) return res.sendStatus(404);
            file = await fs.open(path.join(audioDir, path.basename(track.audioFile)),
                fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
            const stat = await file.stat();
            if (!stat.isFile() || !stat.size) return res.sendStatus(404);
            const offset = await firstFrame(file, stat.size);
            const size = stat.size - offset;
            const range = req.range(size);
            let start = 0, end = size - 1;
            res.type('audio/mpeg').set('Accept-Ranges','bytes');
            if (range !== undefined) {
                if (!Array.isArray(range) || range.type !== 'bytes' || range.length !== 1)
                    return res.status(416).set('Content-Range','bytes */' + size).end();
                ({ start, end } = range[0]);
                res.status(206).set('Content-Range', `bytes ${start}-${end}/${size}`);
            }
            res.set('Content-Length', String(end - start + 1));
            if (req.method === 'HEAD') return res.end();
            await pipeline(file.createReadStream({start:offset + start, end:offset + end}), res);
        } catch {
            if (!res.headersSent && !res.destroyed) res.sendStatus(404);
            else if (!res.destroyed) res.destroy();
        } finally {
            await file?.close();
        }
    });
}

module.exports = { playlist, installVeiledAudio };
