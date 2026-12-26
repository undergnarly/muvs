import test from 'node:test';
import assert from 'node:assert/strict';
import {makePadVoice} from './padVoice.js';

function instrument(rate = 48000) {
    const hits = [], gains = [];
    const node = {
        connect(next) { return next; },
        disconnect() { this.removed = true; }
    };
    const ctx = {
        sampleRate:rate, currentTime:1, destination:{},
        createBuffer(channels, length, hz) {
            assert.equal(channels, 1);
            assert.equal(hz, rate);
            const pcm = new Float32Array(length);
            return {getChannelData:() => pcm};
        },
        createGain() {
            const gain = {...node, gain:{
                value:1,
                setValueAtTime(value) { this.value = value; },
                linearRampToValueAtTime(value, at) { this.ramp = [value, at]; }
            }};
            gains.push(gain);
            return gain;
        },
        createBufferSource() {
            const source = {...node,
                start(at) { this.at = at; },
                stop(at = ctx.currentTime) { assert.equal(this.until, undefined); this.until = at; }
            };
            hits.push(source);
            return source;
        }
    };
    return {ctx, hits, gains, voice:makePadVoice(ctx)};
}

test('each context reuses a short mono syllable with headroom for accents', () => {
    for (const rate of [22050, 44100, 48000, 96000]) {
        const {voice, hits, gains} = instrument(rate);
        voice.hit(.5);
        voice.hit(2, true);
        assert.deepEqual(hits.map(h => h.at), [1, 2]);
        assert.equal(hits[0].buffer, hits[1].buffer);
        const pcm = hits[0].buffer.getChannelData(0);
        assert.equal(pcm.length, Math.round(rate * .095));
        const peak = Math.max(...pcm.map(Math.abs));
        assert.ok(peak > .5 && peak < .65);
        assert.ok(Math.abs(pcm.at(-1)) < .001);
        assert.ok(gains[1].gain.value < gains[2].gain.value);
        voice.setVolume(0);
        assert.equal(gains[0].gain.value, 0);
        voice.setVolume(1.2);
        assert.equal(gains[0].gain.value, 1);
    }
});

test('cancel a single hit, all hits at or after a cut, or the entire pad', () => {
    const {voice, hits, gains} = instrument();
    const done = voice.hit(1);
    const stop = voice.hit(2);
    voice.hit(3);
    voice.hit(4);
    voice.hit(5);
    hits[0].onended();
    assert.ok(hits[0].removed && gains[1].removed);
    done();
    stop();
    stop();
    voice.cancel(4);
    assert.deepEqual(hits.map(h => h.until), [undefined, 1, undefined, 1, 1]);
    voice.cancel();
    assert.equal(hits[2].until, 1);
    voice.hit(6);
    voice.dispose();
    assert.equal(hits[5].until, 1);
    assert.ok(gains[0].removed);
    voice.hit(7)();
    assert.equal(hits.length, 6);
});

test('a seek fades an active syllable within three milliseconds', () => {
    const {voice, ctx, hits, gains} = instrument();
    voice.hit(1);
    ctx.currentTime = 1.04;
    voice.cancel();
    const end = ctx.currentTime + .003;
    assert.deepEqual(gains[1].gain.ramp, [0, end]);
    assert.equal(hits[0].until, end);
});
