import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { advance, beat, cellAt, envelope, gatesFor, move, newRun, position, section } from './flight.js';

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
