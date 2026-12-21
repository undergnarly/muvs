import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeClock } from './music.js';
import { advance, beat, cellAt, obstaclesFor, distanceAt, shore, envelope, gatesFor, move, newRun, position, section, prepareProfile, level, stretch, riverWidth, riverAxis, clearance, heightStep, sand } from './flight.js';

const { tracks } = JSON.parse(fs.readFileSync(new URL('../public/game3/course.json', import.meta.url)));

test('nine stops including diagonals, no edge wrap', () => {
    for (let cell = 0; cell < 9; cell++) {
        const { x, y } = position(cell);
        assert.equal(cellAt(x, y), cell);
        assert.equal(move(4, x, y), cell);
        assert.equal(move(cell, x, y), cell);
    }
});

test('every starting track gives four beat-aligned playable routes', () => {
    for (let start = 0; start < tracks.length; start++) {
        const order = tracks.slice(start).concat(tracks.slice(0, start));
        const gates = gatesFor(order);
        const run = newRun();
        for (let chapter = 0; chapter < 4; chapter++) {
            const list = gates.filter(g => Math.floor(g.time / section) === chapter);
            assert.equal(list[0].cell, 4);
            assert.equal(new Set(list.map(g => g.cell)).size, 9);
            for (const g of list) {
                assert.ok(Math.abs(g.time / beat - Math.round(g.time / beat)) < 1e-6);
                assert.ok(g.time - run.time > 2);
                const prev = position(run.target);
                assert.ok(Math.max(Math.abs(prev.x - g.x), Math.abs(prev.y - g.y)) <= 1);
                run.target = g.cell;
                advance(run, gates, g.time);
            }
        }
        assert.equal(run.hits, gates.length);
        assert.equal(run.best, gates.length);
        assert.equal(run.next, gates.length);
    }
});

test('a miss breaks the chain, paused time cannot earn extra points', () => {
    const run = newRun();
    const gates = gatesFor(tracks);
    advance(run, gates, gates[0].time);
    advance(run, gates, gates[0].time);
    assert.equal(run.score, 100);
    advance(run, gates, gates[1].time);
    assert.equal(run.streak, 0);
    assert.equal(run.best, 1);
    assert.equal(run.score, 100);
});

test('the terrain follows the actual drop envelopes even beyond the endpoints', () => {
    for (let i = 0; i < 4; i++) {
        for (const band of ['air', 'bass', 'body', 'mid']) {
            assert.equal(envelope(tracks, (i + .5) * section, band), tracks[i][band][256] / 255);
            for (const t of [-30, 500]) assert.ok(Number.isFinite(envelope(tracks, t, band)));
        }
    }
});

test('each seeded challenge leaves a playable path, even when crossing a gate and a hazard in one frame', () => {
    for (const difficulty of [0, 1, 2]) {
        for (let seed = 1; seed <= 24; seed++) {
            const list = tracks.slice(seed % 4);
            const gates = gatesFor(list, difficulty, seed);
            const hazards = obstaclesFor(gates, difficulty, seed);
            assert.ok(hazards.length > 2);
            assert.ok(gates.at(-1).time <= list.length * section - 16 * beat);
            const run = newRun();
            for (const gate of gates) {
                run.target = gate.cell;
                advance(run, gates, gate.time, hazards);
            }
            assert.equal(run.crashes, 0);
            assert.equal(run.hits, gates.length);
            assert.equal(run.obstacle, hazards.length);
        }
    }
});

test('a rock and a flock can break the combo only once per encounter', () => {
    const run = newRun();
    const gates = gatesFor(tracks);
    const hazards = obstaclesFor(gates, 1, 11);
    for (const type of ['rock', 'birds']) {
        const danger = hazards.find(o => o.kind === type);
        assert.ok(danger);
        const old = run.crashes;
        run.target = danger.cells[0];
        const isolated = { ...danger, time: run.time + 1 };
        advance(run, [], isolated.time, [isolated]);
        advance(run, [], isolated.time, [isolated]);
        assert.equal(run.crashes, old + 1);
        assert.equal(run.score, 0);
        run.obstacle = 0;
    }
});

test('difficulty changes rhythm and repeat flights vary, with consistent travel to the beach', () => {
    const counts = [0, 1, 2].map(d => gatesFor(tracks, d, 3).length);
    assert.ok(counts[0] < counts[1] && counts[1] < counts[2]);
    assert.notDeepEqual(gatesFor(tracks, 1, 41), gatesFor(tracks, 1, 67));
    assert.equal(distanceAt(4 * section), shore);
    let s = 0;
    for (let tick = 1; tick <= 2048; tick++) {
        const current = distanceAt(tick * beat / 4);
        assert.ok(current >= s);
        s = current;
    }
});

test('each terrain has its own pass, with no blocking encounters on either side', () => {
    for (let seed = 1; seed <= 48; seed++) {
        for (const mode of [0,1,2]) {
            const gates = gatesFor(tracks, mode, seed);
            const events = obstaclesFor(gates, mode, seed);
            for (const [index, kind] of ['ice', 'pines', 'slot', 'river'].entries()) {
                const pass = gates.find(g => g.kind === kind);
                assert.ok(pass, kind + ' seed ' + seed);
                assert.equal(Math.floor(pass.time / section),index);
                if (kind === 'river') assert.equal(pass.y,-1);
            }
            gates.forEach((g, i) => {
                if (!g.kind) return;
                const before = gates[i - 1].time;
                const after = gates[i + 1]?.time ?? Infinity;
                assert.ok(!events.some(o => o.time > before && o.time < after));
            });
        }
    }
});

test('the player has to line up the narrow slot to earn the extra points', () => {
    const slot = { time: 1, x: -1, y: 1, cell: 0, kind: 'slot' };
    const hit = newRun();
    hit.target = 0;
    advance(hit, [slot], 1.25);
    assert.equal(hit.score, 300);
    const miss = newRun();
    miss.score = 450;
    advance(miss, [slot], 1.25);
    assert.equal(miss.crashes, 1);
    assert.equal(miss.score, 250);
    assert.equal(miss.hits, 0);
});

test('lane obstacles stand on quarter notes, with two cave slots and clear exits', () => {
    for (let seed = 0; seed < 100; seed++) {
        for (const difficulty of [0,1,2]) {
            const gates = gatesFor(tracks, difficulty, seed);
            assert.equal(gates.filter(g => g.kind === 'slot').length, 2);
            const hazards = obstaclesFor(gates, difficulty, seed);
            for (const h of hazards) {
                assert.ok(Math.abs(h.time / beat - Math.round(h.time / beat)) < 1e-6);
                assert.ok(!h.cells.includes(gates.find(g => g.time > h.time).cell));
                if (h.kind === 'trees') {
                    assert.ok([2,3].includes(h.columns.length));
                    assert.ok(h.columns.every(c => c.y <= 0));
                }
            }
            assert.ok(hazards.some(h => h.kind === 'trees'));
            assert.ok(hazards.some(h => h.kind === 'boulder'));
        }
    }
});

test('boost doubles only positive scores at the exact gate crossings, including late frames', () => {
    const run = newRun();
    const gates = [1, 2, 3].map(time => ({ x: 0, y: 0, time }));
    gates[1].kind = 'slot';
    gates[2].kind = 'ice';
    gates[2].x = 1;
    advance(run, gates, 4, [], time => time > 1);
    assert.equal(run.score, 100 + 600 - 200);
});

test('route speed doubles on the original music clock and switches drops on time', () => {
    for (const held of [false, true]) {
        const clock = routeClock(4, 10);
        const starts = [];
        const span = section / (held ? 2 : 1);
        clock.plan(300, held, (i, when) => starts.push(when));
        assert.equal(starts.length, 4);
        starts.forEach((time, i) => assert.ok(Math.abs(time - 10 - i * span) < .00001));
        const mid = clock.read(10 + span + 5);
        assert.equal(mid.index, 1);
        assert.ok(Math.abs(mid.music - section - 5) < 1e-6);
        assert.ok(Math.abs(mid.time - section - (held ? 10 : 5)) < 1e-6);
        assert.equal(clock.boostedAt(8 * beat), held);
        assert.ok(clock.read(10 + span * 4 + .01).ended);
    }
});

test('odd boost intervals and delayed audio never skip a chapter', () => {
    const clock = routeClock(2, 0);
    clock.plan(0, false, () => true);
    clock.plan(64 * beat + .1, true, i => !i);
    assert.ok(!clock.boostedAt(beat) && clock.boostedAt(2 * beat));
    assert.ok(!clock.boostedAt(128 * beat));
    clock.plan(100, true, () => false);
    assert.ok(clock.read(100).waiting);
    clock.restartAt(101);
    clock.plan(101, false, () => true);
    assert.equal(clock.read(101).time, section);
    assert.equal(clock.read(101).index, 1);
});

test('the baked profile stays downhill, preserves the river channel and ends on dry sand', () => {
    prepareProfile(tracks);
    for (let s = 0; s < shore - 145; s++) {
        const descent = level(s) - level(s + 1);
        assert.ok(descent >= 0 && descent < .38, 'slope at ' + s);
        assert.ok(clearance(s) - heightStep(s) > 2.2);
        if (s >= 3 * stretch) assert.ok(riverWidth(s) - Math.abs(riverAxis(s)) > 6);
    }
    assert.ok(-riverAxis(shore) > riverWidth(shore));
    assert.ok(Math.abs(level(shore) - sand - 1.13) < .001);
});
