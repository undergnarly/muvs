export const beat = 60 / 140;
export const section = beat * 128;
export const speed = 42;
export const step = 4.25;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const position = cell => ({ x: cell % 3 - 1, y: 1 - Math.floor(cell / 3) });
export const cellAt = (x, y) => (1 - clamp(y, -1, 1)) * 3 + clamp(x, -1, 1) + 1;

export function move(cell, dx, dy) {
    const { x, y } = position(cell);
    return cellAt(x + dx, y + dy);
}

// The camera follows this line. All nine corridors remain inside the open valley.
export const center = s => (16 * Math.sin(s * .008) + 8 * Math.sin(s * .013 + .85)) * clamp((s - 120) / 270, 0, 1);
export const level = s => -s * .195 + 6 * Math.sin(.011 * s) + 2 * Math.sin(.024 * s + .7);

export function envelope(tracks, seconds, band) {
    const t = clamp(seconds / section, 0, tracks.length - 1e-7);
    const i = Math.floor(t);
    const f = (t - i) * 512;
    const n = Math.floor(f);
    const a = tracks[i][band];
    return mix(a[n], a[n + 1], f - n) / 255;
}

// Two beats of the recording on either side of each gate influence the line.
// At most one step per axis, with a gentle centre start and no repeated targets.
export function gatesFor(tracks) {
    const course = [];
    for (const [chapter, audio] of tracks.entries()) {
        let cell = 4;
        const visited = new Set();
        for (let b = 8; b <= 124; b += (chapter === 0 && b <= 32 ? 8 : 6)) {
            const n = b * 4;
            if (b > 8) {
                const candidates = [];
                const p = position(cell);
                for (let key = 0; key < 9; key++) {
                    const q = position(key);
                    if (cell === key || Math.abs(p.x - q.x) > 1 || Math.abs(p.y - q.y) > 1) continue;
                    const side = (audio.mid[n + 8] - audio.air[n - 8]) / 155;
                    const lift = (audio.air[n] - audio.bass[n]) / 140;
                    const recent = course.slice(-7).filter(g => g.cell === key).length;
                    candidates.push({ key, rank: side * q.x + lift * q.y - recent * 1.15 + (visited.has(key) ? 0 : 4) });
                }
                cell = candidates.sort((a, b) => b.rank - a.rank)[0].key;
            }
            visited.add(cell);
            course.push({ time: chapter * section + b * beat, cell, ...position(cell) });
        }
    }
    return course;
}

export function newRun() {
    return { x: 0, y: 0, target: 4, time: 0, next: 0, streak: 0, hits: 0, score: 0, best: 0, verdict: null };
}

// Integrate the input up to the exact crossing time even when a frame is late.
export function advance(run, gates, time) {
    const p = position(run.target);
    function integrate(until) {
        const f = 1 - Math.exp(-Math.max(0, until - run.time) * 10);
        run.x = mix(run.x, p.x, f);
        run.y = mix(run.y, p.y, f);
        run.time = Math.max(run.time, until);
    }
    while (gates[run.next]?.time <= time) {
        const g = gates[run.next++];
        integrate(g.time);
        const hit = Math.hypot(run.x - g.x, run.y - g.y) < .6;
        run.streak = hit ? run.streak + 1 : 0;
        run.best = Math.max(run.best, run.streak);
        const value = hit ? 100 * Math.min(5, 1 + Math.floor(run.streak / 4)) : 0;
        run.score += value;
        if (hit) run.hits++;
        run.verdict = { time: g.time, hit, value };
    }
    integrate(time);
}
