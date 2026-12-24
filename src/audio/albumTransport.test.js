import assert from 'node:assert/strict';
import test from 'node:test';
import { createAlbumTransport } from './albumTransport.js';

class FakeAudio extends EventTarget {
    paused = true;
    duration = 100;
    currentTime = 0;
    writes = [];
    muted = false;

    set src(value) {
        this.writes.push(value);
        this.currentTime = 0;
        this.dispatchEvent(new Event('durationchange'));
    }

    removeAttribute() { this.writes.push(''); }
    load() {}
    pause() {
        if (this.paused) return;
        this.paused = true;
        this.dispatchEvent(new Event('pause'));
    }
    play() {
        this.paused = false;
        this.ended = false;
        this.dispatchEvent(new Event('play'));
        return Promise.resolve();
    }
}

const veiled = { id: 'veiled', tracks: [{ audioFile: '/one.mp3' }, { title: 'Placeholder' }, { audioFile: '/two.mp3' }] };
const other = { id: 'other', tracks: [{ audioFile: '/other.mp3' }] };

test('game takes the running element without seeking or leaving two auto-advance owners', () => {
    const audio = new FakeAudio();
    const player = createAlbumTransport({ createAudio: () => audio });
    player.followScene(veiled);
    assert.equal(player.takePlayingAudio(0), null);
    player.toggle();
    player.seek(.42);
    assert.equal(player.takePlayingAudio(1), null);
    assert.equal(player.takePlayingAudio(0), audio);
    player.dispose();
    assert.equal(audio.currentTime, 42);
    assert.equal(audio.paused, false);
    audio.ended = true;
    audio.dispatchEvent(new Event('ended'));
    assert.deepEqual(audio.writes, ['/one.mp3']);
});

test('only explicit playback retains a release and its exact position over scene changes', () => {
    const audio = new FakeAudio();
    let created = 0;
    let claims = 0;
    const player = createAlbumTransport({ createAudio: () => { created++; return audio; }, acquireFocus: () => claims++ });
    player.followScene(null);
    assert.equal(created, 0);
    player.followScene(veiled);
    assert.equal(player.snapshot().retained, false);
    player.toggle();
    player.seek(.27);
    player.followScene(null);
    player.followScene(other);
    player.followScene(veiled);
    assert.equal(player.snapshot().release, veiled);
    assert.equal(player.snapshot().playing, true);
    assert.equal(player.snapshot().current, 27);
    assert.equal(player.audioTime(), 27);
    assert.equal(created, 1);
    assert.equal(claims, 1);
    assert.deepEqual(audio.writes, ['/one.mp3']);
    player.chooseRelease(other);
    assert.equal(player.snapshot().release, other);
    assert.equal(player.snapshot().playing, false);
    assert.equal(player.snapshot().retained, false);
});

test('autoplay advances at the end, pause retains a resumable position, and dismissal clears the source', () => {
    const audio = new FakeAudio();
    const player = createAlbumTransport({ createAudio: () => audio });
    player.followScene(veiled);
    player.toggle();
    audio.ended = true;
    audio.paused = true;
    audio.dispatchEvent(new Event('ended'));
    assert.equal(player.snapshot().index, 1);
    assert.equal(player.snapshot().playing, true);
    assert.deepEqual(audio.writes, ['/one.mp3', '/two.mp3']);
    player.followScene(null);
    player.seek(.42);
    player.pause();
    assert.equal(player.snapshot().playing, false);
    assert.equal(player.snapshot().retained, true);
    assert.equal(player.audioTime(), 42);
    player.toggle();
    assert.equal(player.audioTime(), 42);
    player.dismiss();
    assert.equal(player.snapshot().retained, false);
    assert.equal(player.snapshot().release, null);
    assert.equal(audio.writes.at(-1), '');
});
