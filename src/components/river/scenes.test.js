import test from 'node:test';
import assert from 'node:assert/strict';
import { gameEntry, trackScene } from './scenes.js';

test('Veiled links go to the matching game artwork even if the EP is reordered', () => {
    const ep = { slug: 'veiled', tracks: ['veiled-title-track', 'veiled-javanese-dub', 'veiled-shanti-roko', 'veiled-mantras'].map(id => ({ id })) };
    assert.deepEqual(ep.tracks.map((_, i) => gameEntry(ep, i).kind), ['grove', 'dub', 'koto', 'duel']);
    assert.equal(gameEntry(ep, 3).href, '/veiled-game?track=duel&from=release');
    assert.equal(trackScene('new-id', 0), 'koto');
    assert.equal(gameEntry(ep, 9), null);
    assert.equal(gameEntry(null, 0), null);
    assert.equal(gameEntry({ ...ep, slug: 'another' }, 0), null);
});
