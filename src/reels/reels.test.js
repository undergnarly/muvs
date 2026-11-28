import assert from 'node:assert/strict';
import test from 'node:test';
import { ANALYSIS_RATE, POINT_COUNT, createScopeSampler, detectPeriod, prepareScope } from './waveform.js';
import { DEFAULT_REEL, clipRange, framePlan, outputSize, formatSeconds, fileStem } from './reelSettings.js';
import { reelPainter, ringGeometry } from './reelCanvas.js';
import { buildPublicSeo, renderPublicSitemap } from '../utils/publicSeo.js';

test('pitch locking finds the fundamental and returns a stable seam without inventing sound in silence', () => {
    const sine = (frequency, length = 1200) => Float32Array.from({ length }, (_, i) =>
        .43 * Math.sin(i * 2 * Math.PI * frequency / ANALYSIS_RATE));
    for (const hz of [47, 110, 261.63, 450]) assert.ok(Math.abs(ANALYSIS_RATE / detectPeriod(sine(hz)) - hz) < 2);
    const contour = createScopeSampler(sine(71, 16000))(.4);
    assert.equal(contour.length, POINT_COUNT);
    assert.equal(contour[0], 0);
    assert.equal(contour[POINT_COUNT - 1], 0);
    assert.ok(Math.max(...contour) > .3);
    assert.ok(createScopeSampler(new Float32Array(4000))(.1).every(a => a === 0));
});

test('stereo mid is converted to a fixed analysis rate and rejects opposite-phase channels', () => {
    const l = Float32Array.from({ length: 16000 }, (_, i) => .5 * Math.sin(2 * Math.PI * 83 * i / 16000));
    const mono = prepareScope({ sampleRate: 16000, numberOfChannels: 1, getChannelData: () => l });
    assert.equal(mono.length, ANALYSIS_RATE);
    assert.ok(Math.abs(ANALYSIS_RATE / detectPeriod(mono.subarray(2000, 3100)) - 83) < 1);
    const cancelled = prepareScope({ sampleRate: 16000, numberOfChannels: 2,
        getChannelData: (side) => side ? Float32Array.from(l, sample => -sample) : l });
    assert.ok(cancelled.every(x => x === 0));
});

test('trim, frame count, export dimensions and file labels are bounded', () => {
    assert.deepEqual(clipRange(3, 19, 10), { start: 3, length: 7, end: 10 });
    assert.deepEqual(clipRange(0, 90, 500), { start: 0, length: 60, end: 60 });
    assert.deepEqual(clipRange(-1, 10, undefined), { start: 0, length: 0, end: 0 });
    assert.deepEqual(framePlan(2.5, 30), { fps: 30, count: 75 });
    assert.deepEqual(outputSize('vertical'), [1080, 1920]);
    assert.deepEqual(outputSize('custom', 853, 1099), [854, 1100]);
    assert.equal(formatSeconds(59.99), '1:00.0');
    assert.equal(fileStem('A / Name.mp3'), 'A-Name');
    const max = ringGeometry(1080, 1920, 90, 20);
    assert.ok(max.radius < max.y && max.radius < max.x);
});

function captureRing(options, time) {
    const vertices = [];
    const letters = [];
    let closed = false, stroked = false, anchor;
    const ctx = {
        fillRect() {}, save() {}, restore() {}, rotate() {}, beginPath() {},
        translate(x, y) { anchor = [x, y]; },
        measureText(character) { return { width: character.length * 24, actualBoundingBoxAscent: 32 }; },
        moveTo(x, y) { vertices.push([x, y]); },
        lineTo(x, y) { vertices.push([x, y]); },
        closePath() { closed = true; },
        stroke() { stroked = closed; },
        strokeText() {},
        fillText(character) { letters.push({ character, anchor, afterRing: stroked }); },
    };
    const canvas = { width: 1080, height: 1920, getContext: () => ctx };
    reelPainter(canvas, { ...DEFAULT_REEL, top: 'TOP', bottom: 'LOW', ...options }, null, 'Arial')(0, time);
    return { vertices, letters, closed };
}

function liesOnEdge(vertices, [x, y]) {
    return vertices.some(([ax, ay], i) => {
        const [bx, by] = vertices[(i + 1) % vertices.length];
        const dx = bx - ax, dy = by - ay;
        const t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy);
        return t >= -1e-9 && t <= 1 + 1e-9 && Math.hypot(x - ax - t * dx, y - ay - t * dy) < 1e-7;
    });
}

test('arc letters follow exact wave segments while the ring stays closed and bottom reads left to right', () => {
    const { vertices, letters, closed } = captureRing({ rotation: 71 }, .65);
    assert.ok(closed);
    assert.equal(vertices.length, POINT_COUNT);
    assert.equal(letters.map(glyph => glyph.character).join(''), 'TOPLOW');
    for (const { anchor, afterRing } of letters) {
        assert.ok(afterRing);
        assert.ok(liesOnEdge(vertices, anchor));
    }
    assert.ok(letters[3].anchor[0] < letters[4].anchor[0] && letters[4].anchor[0] < letters[5].anchor[0]);
    assert.ok(letters[1].anchor[1] < 0 && letters[4].anchor[1] > 0);
});

test('rotating the lettering moves both captions along the same connected wave', () => {
    const { vertices, letters } = captureRing({ rotation: 90, rotateText: true }, 1);
    assert.ok(letters[1].anchor[0] > 0 && letters[4].anchor[0] < 0);
    assert.ok(letters.every(glyph => liesOnEdge(vertices, glyph.anchor)));
});

test('the studio is a direct, non-indexed route, not a release or sitemap entry', () => {
    const data = { releases: [{ active: true, slug: 'reels', title: 'A colliding title' }] };
    const page = buildPublicSeo({ pathname: '/reels', data });
    assert.equal(page.status, 200);
    assert.equal(page.indexable, false);
    assert.equal(page.title, 'Reels Studio — MUVS');
    assert.equal(buildPublicSeo({ pathname: '/reels/extra', data }).status, 404);
    assert.doesNotMatch(renderPublicSitemap(data), /muvs\.dev\/reels/);
});
