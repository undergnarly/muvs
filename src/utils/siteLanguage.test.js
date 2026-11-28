import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSiteLanguage, localizedField, sceneFont, CYRILLIC_REGULAR } from './siteLanguage.js';
import { buildPublicSeo, renderPublicFallback } from './publicSeo.js';

test('locale uses visitor country first, with browser language as fallback', () => {
    assert.equal(defaultSiteLanguage('RU', 'en-US'), 'ru');
    assert.equal(defaultSiteLanguage('us', 'ru-RU'), 'en');
    assert.equal(defaultSiteLanguage('XX', 'ru-RU, en;q=0.8'), 'ru');
    assert.equal(defaultSiteLanguage(undefined, 'en, ru;q=0.8'), 'en');
    assert.equal(defaultSiteLanguage('T1', 'ru'), 'ru');
});

test('localization preserves recorded titles and falls back when a translation is blank', () => {
    assert.equal(localizedField({ description: 'Original', descriptionRu: ' ' }, 'description', 'ru'), 'Original');
    assert.equal(sceneFont('Vault EP', '/english.ttf'), '/english.ttf');
    assert.equal(sceneFont('Треки Vault EP', '/english.ttf'), CYRILLIC_REGULAR);
    const data = { releases: [{ title: 'Vault EP', slug: 'veiled', description: 'English', descriptionRu: 'Русский текст', tracks: [{ title: 'Shanti Koto' }] }] };
    const ru = buildPublicSeo({ pathname: '/veiled', data, language: 'ru' });
    assert.equal(ru.heading, 'Vault EP');
    assert.equal(ru.canonical, 'https://muvs.dev/veiled');
    assert.equal(ru.description, 'Русский текст');
    assert.match(renderPublicFallback(ru), /Треки[\s\S]*Shanti Koto[\s\S]*Музыка/);
    assert.equal(buildPublicSeo({ pathname: '/veiled', data }).description, 'English');
});
