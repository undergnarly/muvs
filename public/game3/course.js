export const beatSeconds = 60 / 140;
export const chapterSeconds = 128 * beatSeconds;
const step = beatSeconds / 4;
const chapterFrames = 512;
const bands = ['body', 'bass', 'mid', 'air'];

export const palettes = [
    { zenith: '#151329', horizon: '#343357', floor: '#11152a', accent: '#a6f1dc', haze: '#9893e9', ground: '#292748' },
    { zenith: '#20152f', horizon: '#503347', floor: '#20172a', accent: '#ffcca2', haze: '#e69b93', ground: '#4b3042' },
    { zenith: '#0d202c', horizon: '#1d4359', floor: '#102331', accent: '#8de5ff', haze: '#6fcaba', ground: '#24425b' },
    { zenith: '#241632', horizon: '#493352', floor: '#201727', accent: '#f3baff', haze: '#cd87de', ground: '#473053' },
];

export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

function makeEvents(tracks) {
    const positions = [-0.91, 0, 0.91];
    const intervals = [4, 5, 4, 4, 6];
    const events = [];

    tracks.forEach((track, trackIndex) => {
        let previous = -1;
        let count = 0;
        for (let beat = 4; beat < 126; beat += intervals[(count + trackIndex) % intervals.length]) {
            const index = beat * 4;
            const strike = track.air[index] / 255;
            const weight = track.bass[index] / 255;
            const rift = count > 1 && (count % 4 === 3 || (count % 4 === 1 && strike > 0.86));
            let path = (Math.floor(strike * 9) + Math.floor(weight * 5) + count + trackIndex) % 3;
            if (path === previous) path = (path + 1 + (count % 2)) % 3;
            const time = trackIndex * chapterSeconds + beat * beatSeconds;
            events.push({ time, offset: positions[path], rift });
            previous = path;
            count++;
        }
    });
    return events;
}

export function makeCourse(tracks) {
    if (tracks.length !== palettes.length || tracks.some(track =>
        !/^[a-z0-9-]+$/.test(track.slug) || !track.title ||
        bands.some(band => !Array.isArray(track[band]) || track[band].length !== chapterFrames + 1)
    )) throw new Error('Invalid drop profiles');

    const count = tracks.length * chapterFrames + 1;
    const x = new Float32Array(count);
    const y = new Float32Array(count);
    const z = new Float32Array(count);
    const energy = new Float32Array(count);

    for (let index = 0; index < count; index++) {
        const chapter = Math.min(tracks.length - 1, Math.floor(index / chapterFrames));
        const track = tracks[chapter];
        const local = index - chapter * chapterFrames;
        const bass = track.bass[local] / 255;
        const mid = track.mid[local] / 255;
        const body = track.body[local] / 255;
        const turn = 5.4 * (mid - bass) + 1.6 * (body - 0.5);
        const elevation = 3.6 * bass + 1.3 * body - 2.45;
        const before = Math.max(0, index - 1);
        x[index] = x[before] + 0.11 * (turn - x[before]);
        y[index] = y[before] + 0.16 * (elevation - y[before]);
        z[index] = index ? z[before] + (5.4 + 4.0 * body) * step : 0;
        energy[index] = 0.55 * bass + 0.45 * body;
    }

    function sample(time, point) {
        const frame = clamp(time / step, 0, count - 1);
        const index = Math.min(count - 2, Math.floor(frame));
        const mix = frame - index;
        point.x = x[index] + (x[index + 1] - x[index]) * mix;
        point.y = y[index] + (y[index + 1] - y[index]) * mix;
        point.z = z[index] + (z[index + 1] - z[index]) * mix;
        point.energy = energy[index] + (energy[index + 1] - energy[index]) * mix;
    }

    const events = makeEvents(tracks);
    return { events, sample, tracks, duration: tracks.length * chapterSeconds };
}
