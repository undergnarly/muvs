const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { installPublicDocuments } = require('./publicDocuments');

async function harness(t, options = {}) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'muvs-public-documents-'));
    await fs.writeFile(path.join(dir, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Muvs</title><script type="module" src="/assets/index-fake.js"></script></head><body><div id="splash-screen">LOADING</div><div id="root"></div></body></html>');
    const state = { data: { siteSettings: { siteName: 'MUVS', siteDescription: 'Music & Code' }, releases: [{ title: 'Veiled', slug: 'veiled', description: 'Four tracks.', artists: 'MUVS', coverImage: '/uploads/veiled.webp' }], projects: [], mixes: [] }, reads: 0 };
    const app = express();
    app.get('/api/ping', (_, res) => res.json({ ok: true }));
    installPublicDocuments(app, { distDir: dir, audioDir: dir, getPublicData: () => { state.reads++; return options.fail ? Promise.reject(new Error('Private failure')) : state.data; } });
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        assert.ok(dir.startsWith(path.join(os.tmpdir(), 'muvs-public-documents-')));
        await fs.rm(dir, { recursive: true, force: true });
    });
    return { dir, state, origin, get: (uri, init = {}) => fetch(`${origin}/api/public-document`, { ...init, headers: { 'X-Muvs-Document-Uri': uri, ...init.headers } }) };
}

test('one original-URI endpoint returns fresh escaped CMS metadata and fallback, while existing APIs stay untouched', async t => {
    const h = await harness(t);
    const response = await h.get('/veiled?utm_source=friend');
    assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /text\/html/);
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
    const html = await response.text();
    assert.match(html, /<title>Veiled — MUVS<\/title>/); assert.match(html, /https:\/\/muvs.dev\/veiled/);
    assert.match(html, /<h1[^>]*>Veiled<\/h1>/); assert.match(html, /Four tracks\./); assert.match(html, /<noscript>/);
    assert.match(html, /src="\/assets\/index-fake.js"/); assert.equal((html.match(/<title>/g) || []).length, 1);
    h.state.data.releases[0].description = 'Updated live in the admin.';
    assert.match(await (await h.get('/veiled')).text(), /Updated live in the admin\./);
    h.state.data.releases.push({ title: 'New EP', slug: 'new-ep', active: true });
    assert.equal((await h.get('/new-ep')).status, 200);
    assert.deepEqual(await (await fetch(`${h.origin}/api/ping`)).json(), { ok: true });
});

test('unknown routes have true 404 HTML and private routes have raw noindex without catalog disclosure', async t => {
    const h = await harness(t);
    const missing = await h.get('/not-found-at-all');
    assert.equal(missing.status, 404); assert.match(await missing.text(), /Page not found/);
    for (const uri of ['/dubplates', '/admin', '/admin/find-work', '/admin/settings', '/login', '/projects/meditation', '/test', '/music-old']) {
        const response = await h.get(uri); const html = await response.text();
        assert.equal(response.status, 200); assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
        assert.match(html, /name="robots" content="noindex, nofollow, noarchive"/);
        assert.ok(!html.includes('Four tracks.')); assert.ok(!html.includes('og:image'));
    }
});

test('AI 2027 has an independent Russian document and keeps month links out of the CMS', async t => {
    const h = await harness(t, { fail: true });
    await fs.writeFile(path.join(h.dir, 'ai-2027.html'), '<html lang="ru"><title>AI 2027</title></html>');
    for (const path of ['/ai-2027', '/ai-2027/', '/ai-2027?month=2027-01']) {
        const response = await h.get(path);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('content-language'), 'ru');
        assert.match(response.headers.get('cache-control'), /no-store/);
        assert.match(await response.text(), /<title>AI 2027<\/title>/);
    }
    assert.equal(h.state.reads, 0);
    const regular = await harness(t);
    assert.equal((await regular.get('/ai-2027/missing')).status, 404);
});

test('all Veiled experiences serve their own documents without the main site or a CMS read', async t => {
    const h = await harness(t, { fail: true });
    const mixerMarkers = { game: 'id="mix-pad"', game2: 'Veiled · Rhythm Mixer', game3: 'Veiled · Drop Ride', game5: 'Veiled · Slipstream' };
    for (const mixer of Object.keys(mixerMarkers)) {
        const dir = path.join(h.dir, mixer);
        await fs.mkdir(dir);
        await fs.copyFile(path.join(__dirname, mixer === 'game5' ? '..' : '../public', mixer, 'index.html'), path.join(dir, 'index.html'));
    }
    for (const uri of Object.keys(mixerMarkers).flatMap(id => [`/${id}`, `/${id}/?utm_source=share`])) {
        const response = await h.get(uri);
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
        assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
        const html = await response.text();
        assert.ok(html.includes(mixerMarkers[uri.split('/')[1]]));
        assert.doesNotMatch(html, /id="splash-screen"/);
    }
    assert.equal(h.state.reads, 0);
});

test('HTML and fallback share the selected locale without changing the release URL', async t => {
    const h = await harness(t);
    h.state.data.releases[0].descriptionRu = 'Четыре трека.';
    const fromRussia = await h.get('/veiled', { headers: { 'CF-IPCountry': 'RU', 'Accept-Language': 'en' } });
    assert.equal(fromRussia.headers.get('content-language'), 'ru');
    assert.match(fromRussia.headers.get('vary'), /CF-IPCountry, Accept-Language/);
    const ru = await fromRussia.text();
    assert.match(ru, /<html lang="ru" data-site-language="ru">/);
    assert.match(ru, /Четыре трека\./);
    assert.match(ru, /https:\/\/muvs.dev\/veiled/);
    const elsewhere = await h.get('/veiled', { headers: { 'CF-IPCountry': 'ID', 'Accept-Language': 'ru' } });
    assert.equal(elsewhere.headers.get('content-language'), 'en');
    assert.match(await elsewhere.text(), /Four tracks\./);
    const missingCountry = await h.get('/veiled', { headers: { 'Accept-Language': 'ru' } });
    assert.equal(missingCountry.headers.get('content-language'), 'ru');
});

test('robots and sitemap have correct formats, active URLs only, and do not advertise hidden listening routes', async t => {
    const h = await harness(t);
    const robots = await h.get('/robots.txt'); const text = await robots.text();
    assert.equal(robots.status, 200); assert.match(robots.headers.get('content-type'), /text\/plain/);
    assert.match(text, /Sitemap: https:\/\/muvs.dev\/sitemap.xml/); assert.ok(!text.includes('dubplates'));
    const sitemap = await h.get('/sitemap.xml'); const xml = await sitemap.text();
    assert.equal(sitemap.status, 200); assert.match(sitemap.headers.get('content-type'), /application\/xml/);
    assert.match(xml, /<loc>https:\/\/muvs.dev\/veiled<\/loc>/); assert.ok(!xml.includes('dubplates')); assert.ok(!xml.includes('<html'));
});

test('HEAD has the same status and headers without a response body; HTML failure does not silently serve an empty 200', async t => {
    const h = await harness(t);
    const head = await h.get('/veiled', { method: 'HEAD' });
    assert.equal(head.status, 200); assert.equal(await head.text(), ''); assert.match(head.headers.get('content-type'), /text\/html/);
    assert.equal((await h.get('/missing', { method: 'HEAD' })).status, 404);
    const failing = await harness(t, { fail: true });
    const response = await failing.get('/veiled');
    assert.equal(response.status, 503); assert.ok(!(await response.text()).includes('Private failure'));
});

test('external, malformed, API and control-character original URI values cannot bypass the document allowlist', async t => {
    const h = await harness(t);
    for (const uri of ['https://evil.invalid/veiled', '//evil.invalid/veiled', '/api/data', '/uploads/file.wav', '/assets/main.js', '/\\evil', '/veiled#fragment']) {
        const response = await h.get(uri);
        assert.equal(response.status, 404, uri); assert.equal(await response.text(), 'Not found');
    }
    const noHeader = await fetch(`${h.origin}/api/public-document`);
    assert.equal(noHeader.status, 404); assert.equal(h.state.reads, 0);
});

test('HTML quote/script injection is escaped and fixed canonical URLs never trust request Host', async t => {
    const h = await harness(t);
    h.state.data.releases[0].title = 'Veiled & "><script>boom()</script>';
    h.state.data.releases[0].description = 'A real album </script><script>bad()</script>';
    const response = await h.get('/veiled', { headers: { Host: 'untrusted.example' } });
    const html = await response.text();
    assert.equal(response.status, 200); assert.ok(!html.includes('<script>boom()')); assert.ok(!html.includes('<script>bad()'));
    assert.match(html, /https:\/\/muvs.dev\/veiled/); assert.ok(!html.includes('untrusted.example'));
});

test('release entry redirects only root documents with a temporary uncached same-origin target and preserves campaign query', async t => {
    const h = await harness(t);
    h.state.data.releases[0].id = 123;
    h.state.data.siteSettings.homeEntry = { enabled: true, releaseId: '123' };
    const response = await h.get('/?utm_source=launch&item=discard', { redirect: 'manual', headers: { Host: 'untrusted.example' } });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/veiled?utm_source=launch');
    assert.equal(response.headers.get('cache-control'), 'no-store, max-age=0');
    const head = await h.get('/', { method: 'HEAD', redirect: 'manual' });
    assert.equal(head.status, 302); assert.equal(head.headers.get('location'), '/veiled'); assert.equal(await head.text(), '');
    for (const uri of ['/radio', '/radio?item=y2k', '/RADIO/']) {
        const paused = await h.get(uri, { redirect: 'manual' });
        assert.equal(paused.status, 302);
        assert.equal(paused.headers.get('location'), '/?menu=1');
    }
    for (const uri of ['/?menu=1', '/?menu=1&utm_source=owner', '/veiled', '/music', '/admin/settings', '/login', '/dubplates']) {
        const direct = await h.get(uri, { redirect: 'manual' });
        assert.equal(direct.status, 200, uri); assert.equal(direct.headers.get('location'), null, uri);
    }
    assert.match(await (await h.get('/sitemap.xml')).text(), /<loc>https:\/\/muvs.dev\/veiled<\/loc>/);
    assert.match(await (await h.get('/robots.txt')).text(), /User-agent/);
});

test('disabled, deleted, inactive, malformed and empty entry targets safely restore the root menu without changing stored settings', async t => {
    const h = await harness(t);
    h.state.data.releases[0].id = 123;
    for (const homeEntry of [{ enabled: false, releaseId: '123' }, { enabled: true, releaseId: 'deleted' },
        { enabled: true, releaseId: '//evil.invalid' }, { enabled: 'true', releaseId: '123' }]) {
        h.state.data.siteSettings.homeEntry = homeEntry;
        const response = await h.get('/', { redirect: 'manual' });
        assert.equal(response.status, 200); assert.equal(response.headers.get('location'), null);
        assert.deepEqual(h.state.data.siteSettings.homeEntry, homeEntry);
    }
    h.state.data.siteSettings.homeEntry = { enabled: true, releaseId: '' };
    h.state.data.releases[0].active = false;
    assert.equal((await h.get('/', { redirect: 'manual' })).status, 200);
    h.state.data.releases = [];
    assert.equal((await h.get('/', { redirect: 'manual' })).status, 200);
});

test('Veiled Game delivers only the current public playlist in a standalone document', async t => {
    const h = await harness(t);
    await fs.writeFile(path.join(h.dir, 'veiled-game.html'),
        '<html><title>Veiled</title><script id="playlist" type="application/json">[]</script><main id="stage"></main></html>');
    h.state.data.releases[0].tracks = [
        { id: 'veiled-mantras', title: 'Oud </script><script>bad()</script>', audioFile: '/uploads/audio/oud.mp3', note: 'not-for-page' },
        { id: 'rejected', audioFile: '//unrelated.example/audio.mp3' },
    ];
    for (const url of ['/veiled-game', '/veiled-game/?track=oud']) {
        const response = await h.get(url);
        const html = await response.text();
        assert.equal(response.status, 200);
        assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive');
        assert.ok(html.includes('id="stage"'));
        assert.doesNotMatch(html,/splash-screen|index-fake|not-for-page|bad\(\)|unrelated.example|Four tracks/);
        const tracks=JSON.parse(html.match(/application\/json">(.+?)<\/script>/)[1]);
        assert.deepEqual(tracks,[{id:'veiled-mantras',title:'Oud',audioFile:'/uploads/audio/oud.mp3'}]);
    }
    h.state.data.releases[0].active=false;
    assert.equal((await h.get('/veiled-game')).status,404);
    assert.doesNotMatch(await (await h.get('/veiled-game')).text(),/oud\.mp3/);
});

test('Veiled audio drops the ID3 artwork without changing MP3 frames or seek offsets', async t => {
    const h=await harness(t);
    const name='01-shanti-koto-e103e04a35e1.mp3';
    const release=h.state.data.releases[0];
    release.tracks=[{title:'Shanti Koto',audioFile:'/uploads/audio/'+name}];
    const tag=Buffer.concat([Buffer.from('ID3'),Buffer.from([3,0,0,0,0,1,2]),Buffer.alloc(130,65)]);
    const frames=Buffer.concat([Buffer.from([255,251,224,0]),Buffer.alloc(300,27)]);
    const original=Buffer.concat([tag,frames]);
    const file=path.join(h.dir,name);
    await fs.writeFile(file,original);
    await fs.writeFile(path.join(h.dir, 'veiled-game.html'),
        '<script id="playlist" type="application/json">[]</script>');
    const html=await (await h.get('/veiled-game')).text();
    const [track]=JSON.parse(html.match(/application\/json">(.+?)<\/script>/)[1]);
    // nginx routes static extensions before the /api/ proxy.
    assert.equal(track.stream,'/api/veiled-audio/01-shanti-koto-e103e04a35e1');
    const uri=h.origin+track.stream;
    const all=await fetch(uri);
    assert.equal(all.status,200);
    assert.deepEqual(Buffer.from(await all.arrayBuffer()),frames);
    for(const [range,start,end] of [['0-1',0,1],['120-',120,303],['-32',272,303]]) {
        const response=await fetch(uri,{headers:{Range:'bytes='+range}});
        assert.equal(response.status,206);
        assert.equal(response.headers.get('content-range'),`bytes ${start}-${end}/304`);
        assert.deepEqual(Buffer.from(await response.arrayBuffer()),frames.subarray(start,end+1));
    }
    assert.equal((await fetch(uri,{method:'HEAD'})).headers.get('content-length'),'304');
    assert.equal((await fetch(uri,{headers:{Range:'bytes=400-'}})).status,416);
    assert.deepEqual(await fs.readFile(file),original);
    await fs.writeFile(file,frames);
    assert.deepEqual(Buffer.from(await (await fetch(uri)).arrayBuffer()),frames);
    assert.equal((await fetch(h.origin+'/api/veiled-audio/index.html')).status,404);
    release.active=false;
    assert.equal((await fetch(uri)).status,404);
});
