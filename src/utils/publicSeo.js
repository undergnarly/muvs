import { engineeringCv } from '../data/engineeringCv.js';
import { RADIO_PUBLIC, RADIO_STATIONS } from '../data/radio.js';
export { RADIO_PUBLIC };
import { localizedField, sectionLabel, supportedLanguage } from './siteLanguage.js';
import { portfolioSlides, visibleProject, visibleMix } from './portfolio.js';

export const PUBLIC_ORIGIN = 'https://muvs.dev';
export const PUBLIC_ROBOTS = 'index, follow, max-image-preview:large';
export const PRIVATE_ROBOTS = 'noindex, nofollow, noarchive';

const DEFAULT_IMAGE = '/images/menu/music2.webp';
const CORE_NAVIGATION = Object.freeze([
    { title: 'Home', url: '/' }, { title: 'Music', url: '/music' },
    { title: 'Code', url: '/code' }, { title: 'Mixes', url: '/mixes' }, { title: 'About', url: '/about' },
    { title: 'Radio', url: '/radio' },
]);
const RESERVED = new Set(['music', 'mixes', 'code', 'about', 'radio', 'news', 'cv', 'lecture', 'lecture-text', 'ai-2027',
    'admin', 'login', 'projects', 'dubplates', 'work', 'reels', 'test', 'veiled-game', 'api', 'assets', 'uploads', 'images', 'videos', 'fonts',
    'home-old', 'music-old', 'mixes-old', 'code-old', 'about-old', 'news-old', 'cv-old', 'lecture-old', 'lecture-text-old']);
const LEGACY = Object.freeze({ 'home-old': '/', 'music-old': '/music', 'mixes-old': '/mixes', 'code-old': '/code',
    'about-old': '/about', 'news-old': '/news', 'cv-old': '/cv', 'lecture-old': '/lecture', 'lecture-text-old': '/lecture-text' });
const PRIVATE_PATHS = new Set(['/dubplates', '/login', '/projects', '/projects/meditation', '/admin',
    '/admin/studio', '/admin/studio/mastering', '/admin/studio/content', '/admin/studio/calendar', '/admin/studio/padtake', '/admin/studio/dj', '/admin/studio/beatmaker', '/admin/studio/lyrics',
    '/admin/find-work', '/admin/news', '/admin/music', '/admin/dubplates', '/admin/mixes', '/admin/projects', '/admin/about', '/admin/messages', '/admin/settings']);

const string = value => typeof value === 'string' || typeof value === 'number' ? String(value) : '';
const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const hasControl = value => [...value].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
export const normalizePublicSlug = value => string(value).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const itemSlug = item => normalizePublicSlug(item.slug || item.title || item.id);
const releaseSlug = item => normalizePublicSlug(item.slug || item.title);

export function publicPlainText(value, maximum = 1600) {
    return string(value).slice(0, 24000)
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&#(x[0-9a-f]+|\d+);?/gi, (_, code) => {
            const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : parseInt(code, 10);
            return point > 0 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : '';
        })
        .replace(/&(nbsp|amp|quot|apos|lt|gt);/gi, (_, entity) => ({ nbsp: ' ', amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' })[entity.toLowerCase()])
        .replace(/\s+/g, ' ').trim().slice(0, maximum);
}

const escapeHtml = value => string(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const jsonForHtml = value => JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`);
const absolute = pathname => `${PUBLIC_ORIGIN}${pathname}`;

export function safePublicUrl(value) {
    const candidate = string(value).trim();
    if (!candidate || hasControl(candidate) || (!candidate.startsWith('/') && !/^https?:\/\//i.test(candidate))) return null;
    try {
        const url = new URL(candidate, PUBLIC_ORIGIN);
        return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
}

function published(data, key) {
    return (Array.isArray(data[key]) ? data[key] : []).filter(item => item && typeof item === 'object' && item.active !== false)
        .filter(item => key === 'projects' ? visibleProject(item) : key !== 'mixes' || visibleMix(item))
        .slice(0, 1000).sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
}

export function releaseEntries(data) {
    const used = new Set();
    return published(data, 'releases').filter(item => {
        const slug = releaseSlug(item);
        if (!slug || RESERVED.has(slug) || used.has(slug)) return false;
        used.add(slug);
        return true;
    });
}

function entry(item, url, language) {
    return { title: publicPlainText(localizedField(item, 'title', language) || item.name || (language === 'ru' ? 'Без названия' : 'Untitled'), 140),
        description: publicPlainText(localizedField(item, 'description', language) || localizedField(item, 'fullDescription', language) || localizedField(item, 'content', language), 700), url };
}

const cleanImage = value => safePublicUrl(value) || absolute(DEFAULT_IMAGE);

function localizedUrl(path, language) {
    return path + (path.includes('?') ? '&' : '?') + 'lang=' + language;
}

export function buildPublicSeo(options = {}) {
    const requested = supportedLanguage(new URLSearchParams(options.search).get('lang'));
    const page = describePage({ ...options, language: requested || options.language });
    if (!page.indexable || !page.canonical) return page;
    page.alternates = { en: localizedUrl(page.canonical, 'en'), ru: localizedUrl(page.canonical, 'ru'), 'x-default': page.canonical };
    if (requested) {
        page.canonical = page.alternates[requested];
        for (const link of [...page.navigation, ...page.items]) {
            if (link.url?.startsWith('/')) link.url = localizedUrl(link.url, requested);
        }
    }
    if (page.schema) Object.assign(page.schema, { url: page.canonical, inLanguage: page.language });
    return page;
}

function describePage({ pathname = '/', search = '', data = {}, language = 'en', radioPublic = RADIO_PUBLIC } = {}) {
    data = object(data);
    const ru = language === 'ru';
    const settings = object(data.siteSettings);
    const brand = publicPlainText(settings.siteName, 64) || 'MUVS';
    const siteDescription = publicPlainText(ru ? settings.siteDescriptionRu : settings.siteDescription, 220) || (ru ? 'Музыка, миксы и код.' : 'Music, mixes and code.');
    const navigation = CORE_NAVIGATION.filter(item => radioPublic || item.url !== '/radio')
        .map(item => ({ ...item, title: item.url === '/' && ru ? 'Главная' : sectionLabel(item.url.slice(1), item.title, language) }));
    let path;
    try { path = decodeURIComponent(string(pathname).split(/[?#]/, 1)[0]); } catch { path = ''; }
    if (path.length > 1) path = path.replace(/\/+$/, '');
    path = path.toLowerCase();
    const safePath = path.startsWith('/') && !path.startsWith('//') && !/[\s\\]/.test(path) && !hasControl(path) && path.length <= 2048;
    const result = {
        status: 200, kind: 'page', indexable: true, robots: PUBLIC_ROBOTS,
        brand, language, title: `${brand} — ${siteDescription}`, description: siteDescription, heading: brand,
        labels: ru ? { tracks: 'Треки', work: 'Работы', listen: 'Слушать', navigation: 'Навигация по сайту' }
            : { tracks: 'Tracks', work: 'Published work', listen: 'Listen', navigation: 'Site navigation' },
        canonical: absolute('/'), image: cleanImage(settings.socialImage || settings.ogImage || DEFAULT_IMAGE),
        paragraphs: [siteDescription], items: [], navigation, links: [], schema: null,
    };
    const makePrivate = (heading, kind = 'private') => ({ ...result, kind, heading, title: `${heading} — ${brand}`,
        description: heading, paragraphs: [], indexable: false, robots: PRIVATE_ROBOTS, canonical: null, image: null, schema: null });
    const notFound = () => ({ ...makePrivate(ru ? 'Страница не найдена' : 'Page not found', 'notFound'), status: 404,
        description: ru ? 'Эта страница недоступна.' : 'This page is not available.',
        paragraphs: [ru ? 'Эта страница недоступна. Откройте меню, чтобы найти музыку, миксы и проекты.' : 'This page is not available. Use the site navigation to find music, mixes and projects.'] });
    if (!safePath) return notFound();
    if (/^\/(?:admin\/)?work(?:\/[a-z0-9][a-z0-9-]{1,65})?\/?$/.test(path)) return makePrivate('MUVS Work');
    if (path === '/reels') return makePrivate('Reels Studio');
    if (path.startsWith('/reels/')) return notFound();
    if (/^\/(?:admin|login|projects|dubplates)(?:\/|$)/i.test(path)) {
        if (!PRIVATE_PATHS.has(path)) return notFound();
        return makePrivate(/^\/dubplates/i.test(path) ? 'Dubplates' : /^\/projects/i.test(path) ? 'Projects' : 'Admin access');
    }
    if (path === '/test' || Object.hasOwn(LEGACY, path.slice(1))) {
        const legacy = makePrivate(path === '/test' ? 'Preview' : 'Earlier site view', 'legacy');
        legacy.canonical = path === '/test' ? null : absolute(LEGACY[path.slice(1)]);
        return legacy;
    }

    const releases = releaseEntries(data);
    const mixes = published(data, 'mixes');
    const projects = published(data, 'projects');
    const socialUrls = Object.values(object(settings.socialLinks)).map(safePublicUrl).filter(Boolean);
    const website = { '@type': 'WebSite', '@id': absolute('/#website'), name: brand, url: absolute('/') };
    const creator = { '@type': 'Person', '@id': absolute('/#creator'), name: brand, url: absolute('/about'), ...(socialUrls.length ? { sameAs: [...new Set(socialUrls)] } : {}) };
    const releasePath = path === '/veiled-game' ? '/veiled' : path;
    const selectedRelease = path === '/music' ? releases[0] : releases.find(item => `/${releaseSlug(item)}` === releasePath);
    if (selectedRelease) {
        const release = selectedRelease;
        if (path === '/veiled-game') Object.assign(result, { indexable: false, robots: PRIVATE_ROBOTS });
        const releaseTitle = publicPlainText(release.title, 140) || (ru ? 'Релиз без названия' : 'Untitled release');
        const artist = publicPlainText(release.artists, 120) || brand;
        const description = publicPlainText(localizedField(release, 'description', language) || localizedField(release, 'fullDescription', language), 1600);
        const releaseSummary = ru ? `${artist} — ${releaseTitle}.` : `${releaseTitle} by ${artist}.`;
        const tracks = (Array.isArray(release.tracks) ? release.tracks : []).slice(0, 200).filter(track => track && typeof track === 'object');
        Object.assign(result, { kind: 'release', heading: releaseTitle, title: `${releaseTitle} — ${artist}`,
            description: (description || releaseSummary).slice(0, 220), paragraphs: description ? [description] : [releaseSummary],
            canonical: absolute(`/${releaseSlug(release)}`), image: safePublicUrl(release.albumCoverImage) || cleanImage(release.coverImage),
            items: tracks.map(track => ({ title: publicPlainText(track.title || track.name || (ru ? 'Трек без названия' : 'Untitled track'), 140), description: '', url: null })) });
        for (const [field, label] of [['spotifyUrl', 'Spotify'], ['soundcloudUrl', 'SoundCloud'], ['bandcampUrl', 'Bandcamp'], ['youtubeUrl', 'YouTube']]) {
            const url = safePublicUrl(release[field]);
            if (url) result.links.push({ title: `${ru ? 'Слушать на' : 'Listen on'} ${label}`, url });
        }
        result.schema = { '@context': 'https://schema.org', '@type': 'MusicAlbum', name: releaseTitle,
            url: result.canonical, description: result.description, image: result.image,
            byArtist: { '@type': 'Person', name: artist }, ...(tracks.length ? { numTracks: tracks.length,
                track: result.items.map(track => ({ '@type': 'MusicRecording', name: track.title, byArtist: { '@type': 'Person', name: artist } })) } : {}) };
        return result;
    }

    if (path === '/') {
        result.items = releases.map(item => entry(item, `/${releaseSlug(item)}`, language));
        if (siteDescription === 'Music & Code' || (!settings.siteDescriptionRu && ru)) {
            result.description = ru ? 'MUVS — музыкант и разработчик на Бали. Релизы, ритм-игры, сайты, ИИ-аватары и инструменты для артистов.'
                : 'MUVS is a music producer and developer based in Bali. Listen to the records, play a rhythm game or explore websites, AI avatars and tools for artists.';
            result.paragraphs = [result.description];
        }
        result.items.push(...projects.map(item => entry(item, '/code?item=' + itemSlug(item), language)));
    } else if (path === '/music') {
        const heading = sectionLabel('music', 'Music', language);
        Object.assign(result, { heading, title: `${heading} — ${brand}`, canonical: absolute('/music'), paragraphs: [] });
    } else if (path === '/code' || path === '/mixes') {
        const isCode = path === '/code';
        const items = isCode ? projects : mixes;
        const requested = new URLSearchParams(string(search)).get('item');
        const selected = requested ? items.find(item => itemSlug(item) === normalizePublicSlug(requested)) : null;
        const heading = selected ? publicPlainText(localizedField(selected, 'title', language), 140) : sectionLabel(path.slice(1), isCode ? 'Code' : 'Mixes', language);
        const description = selected ? publicPlainText(localizedField(selected, 'description', language) || localizedField(selected, 'fullDescription', language), 1600) : '';
        Object.assign(result, { kind: selected ? 'item' : 'collection', heading, title: `${heading} — ${brand}`,
            canonical: absolute(path + (selected ? `?item=${encodeURIComponent(itemSlug(selected))}` : '')),
            image: cleanImage(selected?.coverImage || selected?.thumbnail || (isCode ? '/images/menu/code2.webp' : '/images/menu/mixes-trans.webp')),
            description: (description || (ru ? `${heading} — ${brand}.` : `${heading} by ${brand}.`)).slice(0, 220), paragraphs: description ? [description] : [],
            items: selected ? [] : items.map(item => entry(item, `${path}?item=${encodeURIComponent(itemSlug(item))}`, language)) });
        if (isCode) {
            result.labels.listen = ru ? 'Сайты и связь' : 'Live work and contact';
            if (selected) {
                const role = publicPlainText(localizedField(selected, 'type', language), 80);
                if (role && role !== heading) result.title = heading + ' · ' + role + ' — ' + brand;
                const full = localizedField(selected, 'fullDescription', language);
                if (typeof full === 'string') {
                    const paragraphs = full.slice(0, 9000).split(/\n\s*\n/).map(p => publicPlainText(p)).filter(Boolean);
                    result.paragraphs = [...new Set([...result.paragraphs, ...paragraphs])];
                }
                for (const slide of [...portfolioSlides(selected, language), { url: selected.liveUrl }]) {
                    const url = safePublicUrl(slide.url);
                    if (!url?.startsWith('https://') || result.links.some(link => link.url === url)) continue;
                    result.links.push({ url, title: publicPlainText(slide.title || heading, 140) + ' · ' + new URL(url).hostname });
                }
                result.mainEntity = { '@type': 'CreativeWork', name: heading, creator,
                    description: result.description, image: result.image, ...(role ? { genre: role } : {}) };
            } else {
                result.description = ru ? 'Разработка сайтов, музыкальных приложений и ИИ-агентов. Кейсы MUVS для артистов, площадок и бизнеса.'
                    : 'Websites, music tools and AI agents by MUVS. Explore live projects for artists, venues and businesses.';
                result.paragraphs = [result.description];
            }
            const chat = safePublicUrl(settings.socialLinks?.telegram);
            if (chat?.startsWith('https://t.me/')) result.links.push({ url: chat, title: ru ? 'Обсудить проект в Telegram' : 'Discuss a project on Telegram' });
        } else if (!items.length) {
            result.description = ru ? 'Диджейские миксы MUVS. Первый микс — в конце декабря.' : 'DJ mixes by MUVS. First mix coming at the end of December.';
            result.paragraphs = [result.description];
        }
    } else if (radioPublic && path === '/radio') {
        const requested = new URLSearchParams(string(search)).get('item');
        const selected = requested ? RADIO_STATIONS.find(station => station.slug === normalizePublicSlug(requested)) : null;
        const heading = selected ? selected.title : sectionLabel('radio', 'Radio', language);
        const description = selected ? publicPlainText(localizedField(selected, 'description', language), 700)
            : (ru ? 'Три эпохи. Одна частота. Рутс-регги, даб, дэнсхолл, олдскульный джангл и современный бас. Скоро.'
                : 'Three eras. One frequency. Roots reggae, dub, dancehall, old-school jungle and modern bass. Coming soon.');
        Object.assign(result, { kind: selected ? 'item' : 'collection', heading, title: `${heading} — ${brand}`,
            canonical: absolute(`/radio${selected ? `?item=${selected.slug}` : ''}`),
            image: cleanImage(selected?.coverImage || RADIO_STATIONS[2].coverImage),
            description: description.slice(0, 220), paragraphs: [description],
            items: selected ? [] : RADIO_STATIONS.map(station => entry(station, `/radio?item=${station.slug}`, language)) });
    } else if (path === '/about') {
        const about = object(data.about);
        const label = sectionLabel('about', 'About', language);
        const heading = publicPlainText(localizedField(about, 'title', language), 140) || `${label} — ${brand}`;
        const description = publicPlainText(localizedField(about, 'content', language), 2000);
        Object.assign(result, { heading, title: `${label} — ${brand}`, canonical: absolute('/about'), image: cleanImage(about.backgroundImage),
            description: (description || `${label} — ${brand}.`).slice(0, 220), paragraphs: description ? [description] : [] });
    } else if (path === '/cv') {
        const cv = engineeringCv(language);
        Object.assign(result, { kind: 'auxiliary', heading: cv.name, title: cv.name + ' — ' + cv.role + ' | ' + brand,
            canonical: absolute(path), description: cv.intro, paragraphs: [cv.role, cv.location, cv.intro],
            image: cleanImage('/images/menu/about-portrait-v1.webp'), indexable: false, robots: PRIVATE_ROBOTS,
            items: cv.projects.map(([title, , description, url]) => ({ title, description, url })) });
    } else if (['/news', '/lecture', '/lecture-text'].includes(path)) {
        const heading = { '/news': 'News', '/lecture': 'Lecture', '/lecture-text': 'Lecture notes' }[path];
        Object.assign(result, { kind: 'auxiliary', heading, title: `${heading} — ${brand}`, canonical: absolute(path),
            description: `${heading} — ${brand}.`, paragraphs: [], indexable: false, robots: PRIVATE_ROBOTS });
        if (path === '/news') result.items = published(data, 'news').map(item => entry(item, null));
    } else return notFound();

    if (result.indexable) result.schema = { '@context': 'https://schema.org', '@type': path === '/about' ? 'AboutPage' : 'WebPage',
        name: result.title, description: result.description, url: result.canonical, isPartOf: website, about: creator,
        ...(result.mainEntity ? { mainEntity: result.mainEntity } : {}),
        ...(result.image ? { primaryImageOfPage: { '@type': 'ImageObject', url: result.image } } : {}) };
    return result;
}

export function renderPublicSeoHead(page) {
    const meta = (name, content, property = false) => `<meta ${property ? 'property' : 'name'}="${escapeHtml(name)}" content="${escapeHtml(content)}" data-muvs-seo="true" />`;
    const tags = [`<title>${escapeHtml(page.title)}</title>`, meta('description', page.description), meta('robots', page.robots)];
    if (page.canonical) tags.push(`<link rel="canonical" href="${escapeHtml(page.canonical)}" data-muvs-seo="true" />`);
    if (page.indexable) {
        for (const [locale, href] of Object.entries(page.alternates || {})) {
            tags.push(`<link rel="alternate" hreflang="${locale}" href="${escapeHtml(href)}" data-muvs-seo="true" />`);
        }
        for (const [name, content] of Object.entries({ 'og:type': page.kind === 'release' ? 'music.album' : 'website', 'og:site_name': page.brand,
            'og:title': page.title, 'og:description': page.description, 'og:url': page.canonical, 'og:image': page.image,
            'og:image:alt': page.heading })) if (content) tags.push(meta(name, content, true));
        for (const [name, content] of Object.entries({ 'twitter:card': 'summary_large_image', 'twitter:title': page.title,
            'twitter:description': page.description, 'twitter:image': page.image, 'twitter:image:alt': page.heading })) if (content) tags.push(meta(name, content));
    }
    if (page.schema) tags.push(`<script type="application/ld+json" data-muvs-seo="true">${jsonForHtml(page.schema)}</script>`);
    return tags.join('\n');
}

export function renderPublicFallback(page) {
    const link = item => `<a href="${escapeHtml(item.url)}">${escapeHtml(item.title)}</a>`;
    const paragraphs = page.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('\n');
    const itemLabel = escapeHtml(page.kind === 'release' ? page.labels.tracks : page.labels.work);
    const items = page.items.length ? `<section aria-label="${itemLabel}"><h2>${itemLabel}</h2><ul>${page.items.map(item => `<li>${item.url ? link(item) : escapeHtml(item.title)}${item.description ? `<p>${escapeHtml(item.description)}</p>` : ''}</li>`).join('')}</ul></section>` : '';
    const links = page.links.length ? `<nav aria-label="${escapeHtml(page.labels.listen)}">${page.links.map(link).join(' · ')}</nav>` : '';
    return `<main id="public-document-fallback" aria-labelledby="public-document-heading"><h1 id="public-document-heading">${escapeHtml(page.heading)}</h1>${paragraphs}${items}${links}<nav aria-label="${escapeHtml(page.labels.navigation)}">${page.navigation.map(link).join(' · ')}</nav></main>`;
}

export function renderPublicRobots() {
    return `User-agent: *\nAllow: /\nSitemap: ${PUBLIC_ORIGIN}/sitemap.xml\n`;
}

export function renderPublicSitemap(data = {}, radioPublic = RADIO_PUBLIC) {
    data = object(data);
    const releases = releaseEntries(data);
    const paths = ['/', '/code', '/mixes', '/about', ...(radioPublic ? ['/radio', ...RADIO_STATIONS.map(station => `/radio?item=${station.slug}`)] : []),
        ...(releases.length ? releases.map(item => `/${releaseSlug(item)}`) : ['/music'])];
    for (const key of ['mixes', 'projects']) for (const item of published(data, key)) {
        const slug = itemSlug(item);
        if (slug) paths.push(`/${key === 'projects' ? 'code' : 'mixes'}?item=${encodeURIComponent(slug)}`);
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[...new Set(paths)].map(path => `<url><loc>${escapeHtml(absolute(path))}</loc></url>`).join('\n')}\n</urlset>\n`;
}
