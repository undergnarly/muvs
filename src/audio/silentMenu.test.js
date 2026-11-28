import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the public menu has no ambient player, transition sounds or sound assets', () => {
    const scene = source('../components/pages/HomeNewPage.jsx');
    assert.doesNotMatch(scene, /MenuSound|menu-sound-control|audio\/menu\//);
    assert.doesNotMatch(source('../AppRoot.jsx'), /MenuSound|audio\/menu\//);
    assert.doesNotMatch(source('../../index.html'), /audio\/menu\//);
    for (const name of ['menu-pad', 'music-transition', 'mixes-transition', 'code-transition', 'about-transition']) {
        assert.equal(existsSync(new URL(`../../public/audio/menu/${name}.mp3`, import.meta.url)), false);
    }
    assert.match(scene, /beginSceneMotion\('hub-item'\)/, 'visual transitions are still triggered');
});
