import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodePitchWave, pitchFrame, pitchWavePath, pitchWaveSource } from './albumPitchWave.js';
import { skyWave } from '../components/river/skyWave.js';

test('wave data interpolates by audio time, clamps at the ends, and rejects damaged input', () => {
    const file = new ArrayBuffer(12 + 16 * 2);
    const view = new DataView(file);
    view.setUint32(0, 0x50573031);
    view.setUint16(4, 24, true);
    view.setUint16(6, 16, true);
    view.setUint32(8, 2, true);
    new Uint8Array(file, 12, 16).fill(128);
    new Uint8Array(file, 28, 16).fill(228);
    const wave = decodePitchWave(file);
    const strip = new Uint8ClampedArray(128);
    assert.equal(pitchFrame(wave, 1 / 48, strip), strip);
    assert.equal(strip[15], 178);
    assert.equal(strip[16], 0);
    assert.match(pitchWavePath(wave, -1), /^M0.0 32.0/);
    assert.match(pitchWavePath(wave, 1 / 48), /^M0.0 20.3/);
    assert.match(pitchWavePath(wave, 1e6), /^M0.0 8.5/);
    assert.throws(() => decodePitchWave(file.slice(0, -1)), /length/);
    assert.equal(pitchWaveSource('https://example.com/uploads/audio/01-shanti-koto-32a81c058329.mp3'), '');
    assert.equal(pitchWaveSource('/uploads/audio/no-wave.mp3'), '');
});

test('the game keeps a level line when pitch data is missing', () => {
    const sky = skyWave('');
    assert.equal(sky.update(12, false), false);
    assert.equal(sky.count, 2);
    assert.ok(sky.pixels.every(value => value === 128));
});

test('all Veiled masters have real, bounded oscillograms that change across a track', () => {
    const published = [
        ['04-javanese-dub-42f2c8ece092', 168],
        ['03-oud-2810-0ca589d1a9b2', 166.286],
        ['02-veiled-4aca9d573111', 303.429],
        ['01-shanti-koto-e103e04a35e1', 193.714],
        ['01-shanti-koto-32a81c058329', 194.6],
        ['02-veiled-d8901b0c9bf2', 308.6],
        ['03-oud-2810-17ae14780b03', 168.1],
        ['04-javanese-dub-a11267a2a093', null],
    ];
    for (const [name, duration] of published) {
        const src = pitchWaveSource(`/uploads/audio/${name}.mp3`);
        const bytes = readFileSync(new URL(`../../public${src}`, import.meta.url));
        const wave = decodePitchWave(Uint8Array.from(bytes).buffer);
        assert.ok(bytes.length < 500000);
        if (duration) assert.ok(Math.abs(wave.frames / wave.fps - duration) < .7);
        assert.notEqual(pitchWavePath(wave, 20), pitchWavePath(wave, 25));
    }
});
