import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_MENU_PATH, getHomeEntryReleases, normalizeHomeEntry, resolveHomeEntryTarget, validateHomeEntrySettings } from './homeEntry.js';

const releases = [
    { id: 2, title: 'Older EP', slug: 'older', order: 3 },
    { id: 1, title: 'Veiled', slug: 'veiled', order: 0 },
    { id: 3, title: 'Hidden', slug: 'hidden', active: false, order: -1 },
    { id: 4, title: 'Reserved', slug: 'admin', order: -2 },
    { id: 5, title: 'Duplicate', slug: 'veiled', order: 8 },
];

test('absent or malformed home-entry settings remain off and normalization never mutates input', () => {
    assert.equal(HOME_MENU_PATH, '/?menu=1');
    for (const raw of [undefined, null, [], 'yes', true, { enabled: 'true' }, { enabled: true, releaseId: '//evil.invalid' }, { enabled: true, releaseId: 1 }]) {
        assert.deepEqual(normalizeHomeEntry(raw), { enabled: false, releaseId: '' });
    }
    const raw = Object.freeze({ enabled: true, releaseId: ' 1 ' });
    assert.deepEqual(normalizeHomeEntry(raw), { enabled: true, releaseId: '1' });
    assert.equal(raw.releaseId, ' 1 ');
    assert.deepEqual(normalizeHomeEntry({ enabled: true }), { enabled: true, releaseId: '' });
});

test('eligible release choices exactly follow public routes, Music order, active state and duplicate safety', () => {
    assert.deepEqual(getHomeEntryReleases(releases).map(item => item.id), [1, 2]);
    assert.deepEqual(releases.map(item => item.id), [2, 1, 3, 4, 5]);
    assert.deepEqual(getHomeEntryReleases(null), []);
    assert.deepEqual(getHomeEntryReleases([null, {}, { title: 'Русский' }]), []);
});

test('enabled automatic entry uses first eligible Music item while explicit IDs stay pinned', () => {
    assert.equal(resolveHomeEntryTarget({ enabled: true, releaseId: '' }, releases), '/veiled');
    assert.equal(resolveHomeEntryTarget({ enabled: true, releaseId: '2' }, releases), '/older');
    assert.equal(resolveHomeEntryTarget({ enabled: true, releaseId: '1' }, releases), '/veiled');
    assert.equal(resolveHomeEntryTarget({ enabled: false, releaseId: '1' }, releases), null);
    for (const releaseId of ['missing', '3', '4', '5']) {
        assert.equal(resolveHomeEntryTarget({ enabled: true, releaseId }, releases), null, releaseId);
    }
    assert.equal(resolveHomeEntryTarget({ enabled: true, releaseId: '' }, []), null);
});

test('only exact document root redirects; explicit menu bypass and all other paths remain reachable', () => {
    const settings = { enabled: true, releaseId: '1' };
    for (const pathname of ['/veiled', '/music', '/radio', '/admin/settings', '/login', '/dubplates', '//', '/%2f', '', null]) {
        assert.equal(resolveHomeEntryTarget(settings, releases, { pathname }), null, String(pathname));
    }
    assert.equal(resolveHomeEntryTarget(settings, releases, { search: '?menu=1&utm_source=mail' }), null);
    assert.equal(resolveHomeEntryTarget(settings, releases, { search: '?menu=0' }), '/veiled?menu=0');
    assert.equal(resolveHomeEntryTarget(settings, releases, { search: '?utm_source=a%20b&item=old&next=https%3A%2F%2Fevil.invalid' }), '/veiled?utm_source=a+b&next=https%3A%2F%2Fevil.invalid');
});

test('strict admin branch requires exact fields, safe typed IDs and an available target before enabling', () => {
    assert.deepEqual(validateHomeEntrySettings({ enabled: true, releaseId: ' 1 ' }, releases), { enabled: true, releaseId: '1' });
    assert.deepEqual(validateHomeEntrySettings({ enabled: true, releaseId: '' }, releases), { enabled: true, releaseId: '' });
    assert.deepEqual(validateHomeEntrySettings({ enabled: false, releaseId: 'deleted' }, []), { enabled: false, releaseId: 'deleted' });
    for (const value of [null, [], '', {}, { enabled: true }, { releaseId: '' }, { enabled: 1, releaseId: '' }, { enabled: true, releaseId: 1 },
        { enabled: true, releaseId: '//evil' }, { enabled: false, releaseId: 'a\nb' }, { enabled: false, releaseId: 'x'.repeat(129) },
        { enabled: true, releaseId: '', extra: 1 }, JSON.parse('{"enabled":false,"releaseId":"","__proto__":{}}')]) {
        assert.throws(() => validateHomeEntrySettings(value, releases), TypeError);
    }
    for (const releaseId of ['deleted', '3', '4', '5']) assert.throws(() => validateHomeEntrySettings({ enabled: true, releaseId }, releases), /available/i);
    assert.throws(() => validateHomeEntrySettings({ enabled: true, releaseId: '' }, []), /available/i);
});
