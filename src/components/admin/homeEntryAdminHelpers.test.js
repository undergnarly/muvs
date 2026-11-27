import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { buildHomeEntryPatch, homeEntryDraftEqual, validateHomeEntryDraft } from './homeEntryAdminHelpers.js';

const releases = [
    { id: 1, title: 'Veiled', slug: 'veiled', active: true, order: 0 },
    { id: 2, title: 'Hidden', slug: 'hidden', active: false, order: 1 },
];

test('home entry drafts compare canonical fields without changing their input', () => {
    const a = { enabled: false, releaseId: '', unrelated: 'ignored' };
    assert.equal(homeEntryDraftEqual(a, undefined), true);
    assert.equal(homeEntryDraftEqual({ enabled: true, releaseId: '1' }, { enabled: true, releaseId: '1' }), true);
    assert.equal(homeEntryDraftEqual({ enabled: true, releaseId: '1' }, { enabled: false, releaseId: '1' }), false);
    assert.equal(a.unrelated, 'ignored');
});

test('enabled automatic and pinned active releases are valid and produce only their managed branch', () => {
    for (const releaseId of ['', '1']) {
        const draft = { enabled: true, releaseId };
        assert.equal(validateHomeEntryDraft(draft, releases), null);
        assert.deepEqual(buildHomeEntryPatch(draft, releases), { homeEntry: draft });
    }
});

test('missing, inactive and no-release enabled choices cannot be submitted', () => {
    for (const [releaseId, available] of [['missing', releases], ['2', releases], ['', []]]) {
        const draft = { enabled: true, releaseId };
        assert.ok(validateHomeEntryDraft(draft, available));
        assert.throws(() => buildHomeEntryPatch(draft, available), /Invalid home entry/);
    }
});

test('turning the feature off is always possible even after a saved target disappears', () => {
    const draft = { enabled: false, releaseId: 'missing' };
    assert.equal(validateHomeEntryDraft(draft, []), null);
    assert.deepEqual(buildHomeEntryPatch(draft, []), { homeEntry: draft });
});

test('the dedicated form has linked controls and main settings omit its managed branch', async () => {
    const source = await fs.readFile(new URL('./HomeEntrySettings.jsx', import.meta.url), 'utf8');
    const settings = await fs.readFile(new URL('./AdminSettings.jsx', import.meta.url), 'utf8');
    assert.match(source, /aria-describedby=/);
    assert.match(source, /aria-invalid=/);
    assert.match(source, /role=\{feedback\?\.kind === 'error' \? 'alert' : 'status'\}/);
    assert.match(source, /if \(!siteSettingsReady\)/);
    assert.match(source, /if \(inFlight\.current \|\| !dirty\) return/);
    assert.match(settings, /delete nextSettings\.homeEntry/);
    assert.ok(settings.indexOf('<HomeEntrySettings />') < settings.indexOf('<VisualEffectsSettings />'));
});
