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

function captureRing(options, clipTime, sourceTime = 0, samples = null) {
    const arcs = [];
    const letters = [];
    let closed = false, stroked = false, anchor;
    const ctx = {
        fillRect() {}, save() {}, restore() {}, rotate() {}, beginPath() {},
        translate(x, y) { anchor = [x, y]; },
        measureText(character) { return { width: character.length * 24, actualBoundingBoxAscent: 32 }; },
        moveTo(x, y) { arcs.push([[x, y]]); },
        lineTo(x, y) { arcs.at(-1).push([x, y]); },
        closePath() { closed = true; },
        stroke() { stroked = true; },
        fillText(character) { letters.push({ character, anchor, afterRing: stroked }); },
    };
    const canvas = { width: 1080, height: 1920, getContext: () => ctx };
    reelPainter(canvas, { ...DEFAULT_REEL, top: 'TOP', bottom: 'LOW', ...options }, samples, 'Arial')(sourceTime, clipTime);
    return { arcs, letters, closed };
}

function insideCut(arcs, [x, y], clearance) {
    const angle = Math.atan2(y, x);
    return arcs.flatMap(arc => arc.slice(1).map((to, i) => [arc[i], to])).every(([from, to]) => {
        const turn = a => Math.atan2(Math.sin(a - angle), Math.cos(a - angle));
        const a = turn(Math.atan2(from[1], from[0])), b = turn(Math.atan2(to[1], to[0]));
        return Math.abs(a) > clearance && Math.abs(b) > clearance && !(a <= 0 && b >= 0);
    });
}

test('arc captions sit on a fixed circle and cut the entire wave underneath, including spaces', () => {
    const opts = { rotation: 71, top: 'T P' };
    const { arcs, letters, closed } = captureRing(opts, .65);
    assert.equal(closed, false);
    assert.equal(arcs.length, 2);
    assert.equal(letters.map(glyph => glyph.character).join(''), 'T PLOW');
    const { radius } = ringGeometry(1080, 1920, DEFAULT_REEL.size, DEFAULT_REEL.centerY);
    for (const { anchor, afterRing } of letters) {
        assert.ok(afterRing);
        assert.ok(Math.abs(Math.hypot(...anchor) - radius) < 1e-8);
        assert.ok(insideCut(arcs, anchor, 12 / radius));
    }
    for (const arc of arcs) {
        assert.ok(Math.abs(Math.hypot(...arc[0]) - radius) < 1e-8);
        assert.ok(Math.abs(Math.hypot(...arc.at(-1)) - radius) < 1e-8);
    }
    assert.ok(letters[3].anchor[0] < letters[4].anchor[0] && letters[4].anchor[0] < letters[5].anchor[0]);
    assert.ok(letters[1].anchor[1] < 0 && letters[4].anchor[1] > 0);
    const silence = captureRing(opts, .65, 0, new Float32Array(4000));
    assert.deepEqual(silence.letters, letters);
    assert.notDeepEqual(silence.arcs, arcs);
    assert.deepEqual(captureRing(opts, .91).letters, letters);
});

test('optional caption rotation moves the cutouts with the lettering', () => {
    const { arcs, letters } = captureRing({ rotation: -90, rotateText: true }, 3);
    assert.ok(letters[1].anchor[0] > 0 && letters[4].anchor[0] < 0);
    assert.ok(letters.every(glyph => insideCut(arcs, glyph.anchor, .03)));
});

test('single captions cut only one arc; blank and straight layouts keep a closed ring', () => {
    for (const missing of ['top', 'bottom']) {
        const { arcs, letters, closed } = captureRing({ [missing]: ' ' }, .3);
        assert.equal(closed, false);
        assert.equal(arcs.length, 1);
        assert.ok(letters.every(glyph => insideCut(arcs, glyph.anchor, .03)));
    }
    for (const options of [{ top: '', bottom: ' ' }, { textLayout: 'straight' }]) {
        const { arcs, closed } = captureRing(options, .3);
        assert.equal(closed, true);
        assert.equal(arcs.length, 1);
        assert.equal(arcs[0].length, POINT_COUNT);
    }
});

test('200 percent really doubles the ring and does not flatten audio motion past the frame', () => {
    const base = captureRing({ size: 100, top: '', bottom: '' }, .3).arcs[0];
    const zoomed = captureRing({ size: 200, top: '', bottom: '' }, .3).arcs[0];
    const radius = ringGeometry(1080, 1920, 200, 50).radius;
    assert.ok(radius > 540);
    assert.ok(zoomed.some(point => Math.abs(Math.hypot(...point) - radius) > 5));
    for (let i = 0; i < POINT_COUNT; i++) {
        assert.ok(Math.hypot(zoomed[i][0] - 2 * base[i][0], zoomed[i][1] - 2 * base[i][1]) < 1e-8);
    }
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
