import assert from 'node:assert/strict';
import test from 'node:test';
import { mediaFiles, patchRelease, trackOrder } from './publish-veiled-website.mjs';

const paths = Object.fromEntries(mediaFiles.map(file => [file, file.endsWith('.mp3') ? `/uploads/audio/${file}` : `/uploads/${file}`]));
const data = () => ({
    siteSettings: { untouched: true },
    releases: [{
        id: '1780980196268', title: 'Veiled', slug: 'veiled', coverImage: '/uploads/statue.webp', releaseDate: '29/11/26',
        tracks: trackOrder.map(([id]) => ({ id, audioFile: '/old' })).reverse(),
    }, { title: 'Other release' }],
});

test('only Veiled gets the square album cover and four ordered master streams', () => {
    const source = data();
    const original = JSON.stringify(source);
    const { release, db } = patchRelease(source, paths);
    assert.deepEqual(release.tracks.map(track => track.title), ['Shanti Koto', 'Veiled', 'Oud 2810', 'Javanese Dub']);
    assert.deepEqual(release.tracks.map(track => track.audioFile), mediaFiles.slice(1).map(file => paths[file]));
    assert.equal(release.albumCoverImage, '/uploads/veiled-album.jpg');
    assert.equal(release.coverImage, source.releases[0].coverImage);
    assert.equal(release.releaseDate, source.releases[0].releaseDate);
    assert.deepEqual(db.siteSettings, source.siteSettings);
    assert.deepEqual(db.releases[1], source.releases[1]);
    assert.equal(JSON.stringify(source), original);
    assert.deepEqual(patchRelease(db, paths).db, db);
});

test('missing media or a different track list prevents any change', () => {
    assert.throws(() => patchRelease(data(), { ...paths, '03-oud-2810.mp3': undefined }), /missing audio/);
    const source = data();
    source.releases[0].tracks[0].id = 'other-track';
    assert.throws(() => patchRelease(source, paths), /Unexpected track/);
});
