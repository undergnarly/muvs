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

export const stretch = section * speed;
export const duration = section * 4;
export const shore = 4 * stretch - 8 * beat * speed;
export const landingTime = duration - 16 * beat;
export function smooth(a, b, value) {
    const t = clamp((value - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}

// Last four bars reduce forward speed to zero as the canopy opens.
export function distanceAt(time) {
    if (time <= landingTime) return time * speed;
    const u = clamp((time - landingTime) / (duration - landingTime), 0, 1);
    return shore - 8 * beat * speed * (1 - u) ** 2;
}

export function seeded(seed) {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const courseX = s => (16 * Math.sin(s * .008) + 8 * Math.sin(s * .013 + .85)) * clamp((s - 120) / 270, 0, 1);
// Bake each pair of bars into the downhill profile. The route and its props
// share this curve, so no live kick ever pulls the ground out from under them.
const phrase = beat * speed * 8;
const drops = new Float32Array(64);
export function prepareProfile(tracks) {
    for (let i = 0; i < drops.length; i++) {
        let weight = 0;
        for (let j = 0; j < 8; j++) weight += envelope(tracks, (8 * i + j) * beat, 'bass') / 8;
        drops[i] = .7 + weight * (i % 2 ? 1.75 : 3.8);
    }
}
export const riverStart = stretch * 3;
export const riverMix = s => smooth(riverStart - 145, riverStart, s);
export const clearance = s => mix(5.65, 4.65, riverMix(s));
export const heightStep = s => mix(3.38, 2.84, riverMix(s));
export const riverAxis = s => Math.sin(.033 * s) * 1.24 + .63 * Math.cos(.058 * s)
    - 22 * smooth(shore - 135, shore - 12, s);
export const riverWidth = s => 10.8 + 1.16 * Math.sin(.049 * s) + .72 * Math.cos(.088 * s)
    + 4 * smooth(shore - 128, shore + 12, s);
function courseY(s) {
    const phase = s / phrase;
    const depth = drops[Math.floor(phase)] || 0;
    const dive = depth * (.5 - .5 * Math.cos(phase * Math.PI * 2));
    return -s * .195 + 3 * Math.sin(.011 * s) + dive * (1 - .76 * riverMix(s));
}
export const sand = -.195 * shore + 3 * Math.sin(.011 * shore);
export const coast = s => smooth(shore - 320, shore - 58, s);
export const center = s => mix(courseX(s), courseX(shore), coast(s));
export const level = s => mix(courseY(s), sand + 1.13 + .18 * Math.max(0, shore - s), coast(s));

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
export function gatesFor(tracks, difficulty = 1, seed = 0) {
    const random = seeded(seed);
    const course = [];
    for (const [chapter, audio] of tracks.entries()) {
        let cell = 4;
        const visited = new Set();
        const last = audio.slug === 'javanese-dub' ? 110 : 124;
        const perChapter = audio.slug === 'oud-2810' ? 2 : [2, 3, 4][difficulty];
        const start = course.length;
        for (let b = 8; b <= last; b += (chapter === 0 && b <= 24 ? 8 : 8 - 2 * difficulty)) {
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
                    candidates.push({ key, rank: side * q.x + lift * q.y - recent * 1.15 + (visited.has(key) ? 0 : 4) + random() * .94 });
                }
                cell = candidates.sort((a, b) => b.rank - a.rank)[0].key;
            }
            visited.add(cell);
            course.push({ time: chapter * section + b * beat, cell, slug: audio.slug, ...position(cell) });
        }
        // Replace a regular gate at an existing reachable position. Prefer a
        // change of altitude for diving passages and a turn for the slots.
        const local = course.slice(start);
        let previous = -2;
        for (let j = 0; j < perChapter; j++) {
            const kind = { 'shanti-koto': 'ice', 'veiled': 'pines', 'oud-2810': 'slot', 'javanese-dub': 'river' }[audio.slug];
            const middle = 2 + (local.length - 4) * (j + .5) / perChapter;
            let best = -Infinity, pick = -1;
            for (let i = Math.max(2, previous + 3); i < local.length - 1; i++) {
                const g = local[i], prev = local[i - 1];
                if (i + 3 * (perChapter - j - 1) > local.length - 1) break;
                const dive = kind === 'river' || (kind !== 'slot' && j % 2 === 0);
                const rank = -Math.abs(i - middle) + random() * .92
                    + (dive ? -g.y * 2.1 + (prev.y > g.y ? 1 : 0) : (g.x !== prev.x ? 1.2 : 0));
                if (rank > best) { best = rank; pick = i; }
            }
            if (pick < 0) continue;
            const gate = local[pick];
            gate.kind = kind === 'river' && gate.y !== -1 ? 'vines' : kind;
            gate.turn = gate.x < local[pick - 1].x ? -1 : 1;
            previous = pick;
        }
    }
    return course;
}

// Obstacles arrive on a beat between two rings and only occupy cells
// that the next ring never needs. The player can always dodge in one swipe.
export function obstaclesFor(gates, difficulty, seed) {
    const list = [];
    const random = seeded(seed ^ 937);
    let due = 2;
    for (let i = 1; i < gates.length; i++) {
        const g = gates[i], prev = gates[i - 1];
        if (g.kind || prev.kind || i < due || g.time - prev.time > 8.5 * beat) continue;
        due = i + [3, 2, 1][difficulty] + (random() < .25 ? 1 : 0);
        const time = (g.time + prev.time) / 2;
        const forest = g.slug === 'veiled', water = g.slug === 'javanese-dub';
        const columns = [];
        const cells = [];
        function block(x, y) {
            if (x === g.x) y = Math.min(y, g.y - 1);
            if (y < -1) return;
            columns.push({ x, y });
            for (let row = -1; row <= y; row++) cells.push(cellAt(x, row));
        }
        if (forest || water) {
            const count = forest ? (random() < .56 ? 3 : 2) : (random() < .42 ? 2 : 1);
            const order = [-1, 0, 1].filter(x => x !== prev.x);
            if (random() < .5) order.reverse();
            for (const x of [prev.x, ...order]) {
                if (columns.length >= count) break;
                block(x, x === prev.x ? Math.min(0, prev.y) : random() < (forest ? .53 : .16) ? 0 : -1);
            }
            list.push({ kind: forest ? 'trees' : 'boulder', time, columns, cells });
        } else if (g.slug === 'shanti-koto' && (prev.x === g.x && prev.y > g.y || random() < .32)) {
            list.push({ kind: 'birds', time, cells: [prev.cell] });
        } else {
            block(prev.x, prev.y);
            if (!columns.length) block(prev.x ? 0 : (random() < .5 ? -1 : 1), 0);
            list.push({ kind: 'rock', time, columns, cells });
        }
    }
    return list;
}

export function newRun() {
    return { x: 0, y: 0, target: 4, time: 0, next: 0, obstacle: 0, crashes: 0, streak: 0, hits: 0, score: 0, best: 0, verdict: null };
}

// Integrate the input up to the exact crossing time even when a frame is late.
export function advance(run, gates, time, hazards = [], boostedAt = () => false) {
    const p = position(run.target);
    function integrate(until) {
        const f = 1 - Math.exp(-Math.max(0, until - run.time) * 10);
        run.x = mix(run.x, p.x, f);
        run.y = mix(run.y, p.y, f);
        run.time = Math.max(run.time, until);
    }
    while (Math.min(gates[run.next]?.time ?? Infinity, hazards[run.obstacle]?.time ?? Infinity) <= time) {
        const danger = hazards[run.obstacle];
        if (danger && danger.time < (gates[run.next]?.time ?? Infinity)) {
            integrate(danger.time);
            run.obstacle++;
            const crash = danger.columns
                ? danger.columns.some(c => Math.abs(run.x - c.x) < .56 && run.y < c.y + .46)
                : danger.cells.some(cell => {
                    const { x, y } = position(cell);
                    return Math.hypot(run.x - x, run.y - y) < .54;
                });
            if (crash) {
                run.crashes++;
                run.streak = 0;
                const cost = Math.min(150, run.score);
                run.score -= cost;
                run.verdict = { time: danger.time, hit: false, crash: true, value: -cost };
            }
            continue;
        }
        const g = gates[run.next++];
        integrate(g.time);
        const hit = Math.hypot(run.x - g.x, run.y - g.y) < (g.kind === 'slot' ? .38 : .6);
        run.streak = hit ? run.streak + 1 : 0;
        run.best = Math.max(run.best, run.streak);
        const bonus = g.kind ? 200 : 0;
        const value = hit ? (100 * Math.min(5, 1 + Math.floor(run.streak / 4)) + bonus) * (boostedAt(g.time) ? 2 : 1) : -Math.min(bonus, run.score);
        if (!hit && g.kind) run.crashes++;
        run.score += value;
        if (hit) run.hits++;
        run.verdict = { time: g.time, hit, value, crash: !hit && !!g.kind, kind: g.kind };
    }
    integrate(time);
}
