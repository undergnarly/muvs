import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portfolioSlides, visibleMix, visibleProject } from './portfolio.js';

test('retired work stays out of public navigation, upcoming mixes need no code switch', () => {
    assert.deepEqual(['Fable Labs','VIBE PRODUCTION','MUVS STUDIO'].filter(title => visibleProject({ title })), ['MUVS STUDIO']);
    assert.equal(visibleMix({ id: 8087216343558 }), false);
    assert.equal(visibleMix({ id: 42 }), true);
});

test('website previews link to distinct live destinations, never the game for another site', () => {
    const project = { id: 1770869932578, liveUrl: 'https://muvs.dev/veiled-game',
        gallery: ['/images/code/shanti-koto.jpg', '/uploads/1766555468864-sites4.webp', '/extra.jpg'] };
    const slides = portfolioSlides(project, 'ru');
    assert.equal(slides.length, 5);
    assert.equal(slides[1].url, '');
    assert.equal(new Set(slides.map(i => i.url)).size, 5);
    assert.match(slides[2].caption, /Бали/);
    assert.equal(project.gallery.length, 3);
});
