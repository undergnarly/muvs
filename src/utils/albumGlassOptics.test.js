import assert from 'node:assert/strict';
import test from 'node:test';
import { glassDisplacement, GLASS_CHANNEL_SCALES, ALBUM_GLASS_PRESET, albumGlassStyle } from './albumGlassOptics.js';

test('the flat centre and the boundary are neutral, and the left and right rims refract inwards', () => {
    const sample = (x, y) => glassDisplacement(560, 240, ALBUM_GLASS_PRESET.cornerRadius, x, y);
    assert.deepEqual(sample(280, 120), [0, 0]);
    assert.deepEqual(sample(280, 0), [0, 0]);
    assert.deepEqual(sample(2, 2), [0, 0]);
    const left = sample(16, 120);
    const right = sample(544, 120);
    assert.ok(left[0] > 0.4);
    assert.ok(Math.abs(left[0] + right[0]) < 1e-9);
    assert.equal(left[1], 0);
    assert.equal(right[1], 0);
    assert.ok(sample(15, 15).every(value => value > 0));
    assert.ok(GLASS_CHANNEL_SCALES[0] > GLASS_CHANNEL_SCALES[1]);
    assert.ok(GLASS_CHANNEL_SCALES[1] > GLASS_CHANNEL_SCALES[2]);
});

test('the material uses the owner’s playground preset', () => {
    assert.equal(ALBUM_GLASS_PRESET.blurAmount, 0.04);
    assert.equal(ALBUM_GLASS_PRESET.refraction, 1.38);
    assert.equal(ALBUM_GLASS_PRESET.chromAberration, 0.165);
    assert.equal(albumGlassStyle['--ap-radius'], '35px');
    assert.equal(albumGlassStyle['--ap-glass-shadow-spread'], '5px');
});
