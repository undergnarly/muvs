import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_COUNTDOWN, barsRemaining, countdownFrames, countdownPainter, countdownTiming } from './countdown.js';

test('16 bars at 140 BPM change on each downbeat and finish without a zero card', () => {
    const timing = countdownTiming(140, 16);
    assert.equal(timing.duration, 192 / 7);
    assert.equal(barsRemaining(timing, 0), 16);
    for (let bar = 1; bar < 16; bar++) {
        assert.equal(barsRemaining(timing, bar * 240 / 140 - .00001), 17 - bar);
        assert.equal(barsRemaining(timing, bar * 240 / 140), 16 - bar);
    }
    assert.equal(barsRemaining(timing, timing.duration - .00001), 1);
    assert.equal(barsRemaining(timing, timing.duration), 0);
    assert.equal(barsRemaining(timing, timing.duration + 10), 0);
});

test('export includes every number at all supported frame rates and matches the music to within one frame', () => {
    for (const [bpm, bars] of [[140, 16], [300, 1], [92.14, 25], [100, 50], [30, 15], [300, 64]]) {
        const timing = countdownTiming(bpm, bars);
        for (const fps of [24, 25, 30]) {
            const frames = countdownFrames(timing, fps);
            assert.ok(Math.abs(frames.count / fps - timing.duration) <= .5 / fps + 1e-8);
            const sequence = [...new Set(Array.from({ length: frames.count }, (_, i) => barsRemaining(timing, i / fps)))];
            assert.deepEqual(sequence, Array.from({ length: bars }, (_, i) => bars - i));
            for (let n = bars; n > 1; n--) {
                const firstNext = Array.from({ length: frames.count }, (_, i) => i).find(i => barsRemaining(timing, i / fps) === n - 1);
                const elapsed = (bars - n + 1) * 240 / bpm;
                assert.ok(firstNext / fps >= elapsed - 1e-8 && firstNext / fps < elapsed + 1 / fps);
            }
        }
    }
});

test('tempo and bar inputs are normalized, and long settings cannot create truncated exports', () => {
    assert.deepEqual(countdownTiming(undefined, undefined), countdownTiming(140, 16));
    assert.deepEqual(countdownTiming(140.126, 6.7), countdownTiming(140.13, 7));
    assert.deepEqual(countdownTiming(1, 80), countdownTiming(30, 64));
    assert.throws(() => countdownFrames(countdownTiming(30, 64), 30), /2 минут/);
    assert.equal(countdownFrames(countdownTiming(30, 15), 30).count, 3600);
});

test('the canvas holds each number, honors ink and chroma, and clears when the timer ends', () => {
    const changes = [];
    const ctx = {
        measureText: str => ({ width: str.length * 24, actualBoundingBoxAscent: 36, actualBoundingBoxLeft: 14, actualBoundingBoxRight: 18 }),
        fillRect() { changes.push(this.fillStyle); },
        fillText(value, x, y) { changes.push({ value, x, y, color: this.fillStyle, font: this.font }); },
    };
    const timing = countdownTiming(120, 2);
    const paint = countdownPainter({ width: 320, height: 240, getContext: () => ctx }, { ...DEFAULT_COUNTDOWN, ring: false }, timing, 'Example');
    paint(0, true);
    paint(1, true);
    paint(2);
    paint(4);
    assert.deepEqual(changes, ['#252b2b', { value: '2', x: 158, y: 138, color: '#ffffff', font: '600 115.2px "Example", Arial, sans-serif' },
        '#7fff00', { value: '1', x: 158, y: 138, color: '#ffffff', font: '600 115.2px "Example", Arial, sans-serif' }, '#7fff00']);
});

test('the ring drains clockwise from the top independently of the bar number', () => {
    const arcs = [], numbers = [];
    const ctx = {
        measureText: value => ({ width: value.length * 24, actualBoundingBoxAscent: 36 }),
        fillRect() {}, beginPath() {}, stroke() {},
        fillText(value) { numbers.push(value); },
        arc(x, y, radius, start, end) { arcs.push({ x, y, radius, start, end }); },
    };
    const timing = countdownTiming(120, 4);
    const paint = countdownPainter({ width: 320, height: 240, getContext: () => ctx }, DEFAULT_COUNTDOWN, timing, 'Example');
    for (const t of [0, 1, 2, 4, 6, 8]) paint(t);
    assert.deepEqual(numbers, ['4', '4', '3', '2', '1']);
    assert.deepEqual(arcs.map(({ start }) => start / Math.PI), [-.5, -.25, 0, .5, 1]);
    assert.ok(arcs.every(({ x, y, radius, end }) => x === 160 && y === 120 && radius > 0 && end === 1.5 * Math.PI));
});

test('ring thickness matches its output scale, leaves digits alone and still tapers at the drop', () => {
    function paintAt(width, height, ringWidth) {
        const lines = [], text = [];
        const ctx = {
            measureText: value => ({ width: value.length * 24, actualBoundingBoxAscent: 36 }),
            fillRect() {}, beginPath() {}, arc() {},
            stroke() { lines.push(this.lineWidth); },
            fillText(value, x, y) { text.push([value, x, y, this.font]); },
        };
        const timing = countdownTiming(140, 16);
        const paint = countdownPainter({ width, height, getContext: () => ctx }, { ...DEFAULT_COUNTDOWN, ringWidth }, timing, 'Example');
        paint(0);
        paint(timing.duration - .00001);
        paint(timing.duration);
        return { lines, text };
    }
    const thin = paintAt(1080, 1920, 1);
    const thick = paintAt(1080, 1920, 32);
    assert.equal(thin.lines[0], 1);
    assert.equal(thick.lines[0], 32);
    assert.deepEqual(thin.text, thick.text);
    assert.equal(paintAt(540, 960, 32).lines[0], 16);
    assert.equal(paintAt(1920, 1080, 24).lines[0], 24);
    assert.equal(thick.lines.length, 2);
    assert.ok(thick.lines[1] < 1 && thick.lines[1] > 0);
});
