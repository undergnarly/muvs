import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveInitialHomeEntry } from './homeEntryNavigation.js';

const initialLocation = { key: 'first', pathname: '/', search: '?utm_source=release', hash: '' };
const data = { initialLocation, location: initialLocation, isLoaded: true, siteSettingsReady: true,
    homeEntry: { enabled: true, releaseId: 'ep' }, releases: [{ id: 'ep', title: 'Veiled', slug: 'veiled', active: true }] };

test('initial root waits for CMS without preparing the menu scene, then resolves once data is ready', () => {
    assert.deepEqual(resolveInitialHomeEntry({ ...data, isLoaded: false }), { pending: true, target: null });
    assert.deepEqual(resolveInitialHomeEntry(data), { pending: false, target: '/veiled?utm_source=release' });
    assert.deepEqual(resolveInitialHomeEntry(data), resolveInitialHomeEntry(data), 'StrictMode render must be pure');
});

test('failed initial data, disabled entry and explicit menu bypass are safe menu fallbacks', () => {
    assert.deepEqual(resolveInitialHomeEntry({ ...data, siteSettingsReady: false }), { pending: false, target: null });
    assert.equal(resolveInitialHomeEntry({ ...data, homeEntry: { enabled: false, releaseId: 'ep' } }).target, null);
    assert.equal(resolveInitialHomeEntry({ ...data, location: { ...initialLocation, search: '?menu=1' } }).target, null);
});

test('router return to root, original deep links, hash anchors and in-scene history changes never redirect', () => {
    for (const change of [
        { location: { ...initialLocation, key: 'returned' } },
        { initialLocation: { ...initialLocation, pathname: '/veiled' } },
        { initialLocation: { ...initialLocation, pathname: '/radio' } },
        { initialLocation: { ...initialLocation, pathname: '/admin/settings' } },
        { location: { ...initialLocation, pathname: '/code' } },
        { initialLocation: { ...initialLocation, hash: '#contact' } },
    ]) assert.deepEqual(resolveInitialHomeEntry({ ...data, ...change }), { pending: false, target: null });
});

test('AppRoot gates only its root element and public logo links use the explicit menu escape', () => {
    const app = readFileSync(new URL('../AppRoot.jsx', import.meta.url), 'utf8');
    assert.match(app, /resolveInitialHomeEntry/);
    assert.match(app, /initialHomeLocation\s*=\s*React\.useRef/);
    assert.match(app, /homeEntry\.pending\s*\?\s*null/);
    assert.match(app, /<Navigate\s+replace\s+to=\{homeEntry\.target\}/);
    for (const name of ['StaggeredMenu', 'Logo']) {
        const source = readFileSync(new URL(`../components/layout/${name}.jsx`, import.meta.url), 'utf8');
        assert.match(source, /HOME_MENU_PATH/);
    }
});
