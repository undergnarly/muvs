const FILES = new Set([
    '01-shanti-koto-32a81c058329',
    '01-shanti-koto-e103e04a35e1',
    '02-veiled-d8901b0c9bf2',
    '02-veiled-4aca9d573111',
    '03-oud-2810-17ae14780b03',
    '03-oud-2810-0ca589d1a9b2',
    '04-javanese-dub-a11267a2a093',
    '04-javanese-dub-42f2c8ece092',
]);

export function pitchWaveSource(audioUrl) {
    const stem = /^\/uploads\/audio\/([a-z0-9-]+)\.mp3$/.exec(audioUrl)?.[1];
    return FILES.has(stem) ? `/pitch-waves/${stem}.pw` : '';
}

export function decodePitchWave(buffer) {
    if (buffer.byteLength < 12) throw new Error('Incomplete pitch wave');
    const header = new DataView(buffer);
    if (header.getUint32(0) !== 0x50573031) throw new Error('Invalid pitch wave');
    const fps = header.getUint16(4, true);
    const points = header.getUint16(6, true);
    const frames = header.getUint32(8, true);
    if (fps < 8 || fps > 60 || points < 16 || points > 128 || frames < 2
        || buffer.byteLength !== 12 + points * frames) throw new Error('Invalid pitch wave length');
    return { fps, points, frames, samples: new Uint8Array(buffer, 12) };
}

const cache = new Map();
export function loadPitchWave(src) {
    if (!src) return Promise.resolve(null);
    if (!cache.has(src)) {
        const pending = fetch(src)
            .then(response => {
                if (!response.ok) throw new Error('Pitch wave unavailable');
                return response.arrayBuffer();
            })
            .then(decodePitchWave)
            .catch(() => { cache.delete(src); return null; });
        cache.set(src, pending);
    }
    return cache.get(src);
}

// The game reuses one byte strip; the album path keeps subpixel precision.
export function pitchFrame({ fps, points, frames, samples }, time, target) {
    const at = Math.min(frames - 1, Math.max(0, (Number.isFinite(time) ? time : 0) * fps));
    const first = Math.floor(at);
    const second = Math.min(first + 1, frames - 1);
    const fraction = at - first;
    for (let i = 0; i < points; i++) {
        const a = samples[first * points + i];
        const b = samples[second * points + i];
        target[i] = a + (b - a) * fraction;
    }
    return target;
}

export function pitchWavePath(data, time) {
    const { points } = data;
    const frame = pitchFrame(data, time, new Float64Array(points));
    let path = '';
    for (let i = 0; i < points; i++) {
        const y = 32 - (frame[i] - 128) * .235;
        path += `${i === 0 ? 'M' : 'L'}${(i * 360 / (points - 1)).toFixed(1)} ${y.toFixed(1)}`;
    }
    return path;
}
