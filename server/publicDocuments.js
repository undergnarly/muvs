const fs = require('node:fs/promises');
const path = require('node:path');

const { playlist, installVeiledAudio } = require('./veiledAudio');
const publicSeo = import('../src/utils/publicSeo.js');
const siteLanguage = import('../src/utils/siteLanguage.js');
const homeEntryHelpers = import('../src/utils/homeEntry.js');
const NOINDEX = 'noindex, nofollow, noarchive';
const NO_CACHE = 'no-store, max-age=0';
const FALLBACK_STYLE = '<style data-muvs-document="true">#public-document-fallback{max-width:900px;margin:auto;padding:56px 24px;color:#222;line-height:1.65;font-family:system-ui,sans-serif}#public-document-fallback h1,#public-document-fallback h2{margin:0 0 20px}#public-document-fallback p,#public-document-fallback ul,#public-document-fallback nav{margin:0 0 24px}#public-document-fallback a{color:#263d10;text-decoration:underline;text-underline-offset:3px}#public-document-fallback ul{padding-left:24px}#public-document-fallback li{margin:0 0 16px}</style><noscript><style>#splash-screen{display:none!important}html,body{height:auto!important;overflow:auto!important}</style></noscript>';

function originalDocumentUrl(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.length > 4096
        || value.includes('\\') || [...value].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) return null;
    try {
        const url = new URL(value, 'https://muvs.dev');
        if (url.origin !== 'https://muvs.dev' || url.hash || /^\/(?:api|assets|uploads|images|videos|fonts)(?:\/|$)/i.test(url.pathname)) return null;
        return url;
    } catch { return null; }
}

function renderPublicDocument(template, page, helpers) {
    const closingHead = template.toLowerCase().indexOf('</head>');
    if (closingHead < 0 || !/<div\b[^>]*\bid=["']root["'][^>]*>\s*<\/div>/i.test(template)) throw new Error('Public document template is incomplete');
    const originalHead = template.slice(0, closingHead);
    const language = page.language === 'ru' ? 'ru' : 'en';
    const head = originalHead
        .replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '')
        .replace(/<meta\b(?=[^>]*\b(?:name|property)=["'](?:description|robots|og:[^"']+|twitter:[^"']+)["'])[^>]*>/gi, '')
        .replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>/gi, '')
        .replace(/<script\b(?=[^>]*\btype=["']application\/ld\+json["'])[^>]*>[\s\S]*?<\/script>/gi, '');
    return `${head}${helpers.renderPublicSeoHead(page)}\n${FALLBACK_STYLE}\n${template.slice(closingHead)}`
        .replace(/<html\b([^>]*)>/i, (_, attributes) => `<html${attributes.replace(/\s+(?:lang|data-site-language)=["'][^"']*["']/gi, '')} lang="${language}" data-site-language="${language}">`)
        .replace(/(<div\b[^>]*\bid=["']root["'][^>]*>)\s*(<\/div>)/i,
            (_, opening, closing) => `${opening}${helpers.renderPublicFallback(page)}${closing}`);
}

function installPublicDocuments(app, { getPublicData, distDir, audioDir } = {}) {
    if (!app || typeof app.get !== 'function' || typeof getPublicData !== 'function' || !distDir) throw new TypeError('Public documents require an app, a public data getter and a built directory');
    const indexFile = path.resolve(distDir, 'index.html');
    let templatePromise;
    const getTemplate = () => {
        if (!templatePromise) templatePromise = fs.readFile(indexFile, 'utf8').catch(error => { templatePromise = null; throw error; });
        return templatePromise;
    };
    const document = async (req, res) => {
        res.set('Cache-Control', NO_CACHE);
        res.set('X-Content-Type-Options', 'nosniff');
        const original = originalDocumentUrl(req.get('X-Muvs-Document-Uri'));
        if (!original) return res.status(404).set('X-Robots-Tag', NOINDEX).type('text/plain').send('Not found');
        try {
            if (/^\/ai-2027\/?$/.test(original.pathname)) {
                const html = await fs.readFile(path.resolve(distDir, 'ai-2027.html'), 'utf8');
                return res.set('Content-Language', 'ru').type('text/html').send(html);
            }
            const experience = /^\/(game[235]?)\/?$/.exec(original.pathname);
            if (experience) {
                const html = await fs.readFile(path.resolve(distDir, experience[1], 'index.html'), 'utf8');
                return res.set('X-Robots-Tag', NOINDEX).type('text/html').send(html);
            }
            const helpers = await publicSeo;
            if (!helpers.RADIO_PUBLIC && /^\/radio\/*$/i.test(original.pathname)) {
                return res.redirect(302, '/?menu=1');
            }
            if (original.pathname === '/robots.txt') return res.type('text/plain').send(helpers.renderPublicRobots());
            const data = await getPublicData();
            if (original.pathname === '/sitemap.xml') return res.type('application/xml').send(helpers.renderPublicSitemap(data));
            const { resolveHomeEntryTarget } = await homeEntryHelpers;
            const target = resolveHomeEntryTarget(data.siteSettings?.homeEntry, data.releases, original);
            if (target) return res.redirect(302, target);
            const { defaultSiteLanguage, supportedLanguage } = await siteLanguage;
            const language = supportedLanguage(original.searchParams.get('lang'))
                || defaultSiteLanguage(req.get('CF-IPCountry'), req.get('Accept-Language'));
            res.vary('CF-IPCountry').vary('Accept-Language').set('Content-Language', language);
            const page = helpers.buildPublicSeo({ pathname: original.pathname, search: original.search, data, language });
            if (!page.indexable) res.set('X-Robots-Tag', NOINDEX);
            if (page.status === 200 && /^\/veiled-game\/*$/i.test(original.pathname)) {
                const tracks = playlist(data, helpers, Boolean(audioDir));
                const json = JSON.stringify(tracks).replace(/</g, '\\u003c');
                const appPage = await fs.readFile(path.resolve(distDir, 'veiled-game.html'), 'utf8');
                return res.type('text/html').send(appPage.replace(
                    /(<script id="playlist" type="application\/json">)\[\](<\/script>)/,
                    (_, open, close) => open + json + close));
            }
            const html = renderPublicDocument(await getTemplate(), page, helpers);
            return res.status(page.status).type('text/html').send(html);
        } catch {
            return res.status(503).set('X-Robots-Tag', NOINDEX).type('text/plain').send('The site is temporarily unavailable. Please try again shortly.');
        }
    };
    if (audioDir) installVeiledAudio(app, audioDir, async () => playlist(await getPublicData(), await publicSeo, true));
    app.get('/api/public-document', document);
    return { indexFile };
}

module.exports = { installPublicDocuments, originalDocumentUrl, renderPublicDocument };
