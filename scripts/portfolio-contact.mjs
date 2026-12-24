import { editPortfolio } from './portfolio-2026.mjs';

editPortfolio(db => {
    const social = db.siteSettings?.socialLinks;
    if (!social || social.telegram !== 'https://t.me/muvs_dev') throw Error('Contact changed; review first');
    social.telegram = 'https://t.me/muvs_music';
    const test = db.mixes.find(m => String(m.id) === '8087216343558' && m.title === 'Test');
    if (test) test.active = false;
    for (const p of db.projects) {
        if (/^(Fable Labs|Vibe Production)$/i.test(p.title)) p.active = false;
    }
}, 'before-contact-20261225.json');
