import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareVaultEp } from './prepare-vault-ep.mjs';

test('release preparation is limited, repeatable and keeps cover, tracks, and home entry intact', () => {
    const data = {
        siteSettings: { homeEntry: { mode: 'menu' } },
        releases: [{ id: 1780980196268, slug: 'veiled', title: 'Veiled', description: 'Veiled is a four-track journey', coverImage: '/uploads/existing.webp',
            tracks: [{ id: 1, title: 'Shanti Roko', audioFile: '/uploads/existing.mp3' }, { title: 'Veiled' }, { title: 'Mantras' }, { title: 'Javanese Dub' }] }],
    };
    const { db, release } = prepareVaultEp(data);
    assert.equal(release.title, 'Vault EP');
    assert.equal(data.releases[0].title, 'Veiled');
    assert.equal(release.slug, 'veiled');
    assert.equal(release.coverImage, data.releases[0].coverImage);
    assert.deepEqual(release.tracks[0], { id: 1, title: 'Shanti Koto', audioFile: '/uploads/existing.mp3' });
    assert.deepEqual(db.siteSettings, data.siteSettings);
    assert.deepEqual(prepareVaultEp(db).db, db);
    assert.throws(() => prepareVaultEp({ releases: [] }), /Expected/);
});
