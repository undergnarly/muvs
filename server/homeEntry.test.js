/* global require, process */
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

test('real home-entry API authenticates, validates atomically, preserves independent settings and persists across restart', async () => {
    const source = String.raw`
        const assert = require('node:assert/strict');
        const fs = require('node:fs');
        const os = require('node:os');
        const path = require('node:path');
        const crypto = require('node:crypto');
        const express = require('express');
        const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'muvs-home-entry-test-'));
        process.env.DATA_DIR = folder;
        const pin = crypto.randomBytes(16).toString('hex');
        const salt = crypto.randomBytes(16).toString('hex');
        const fixture = {
            adminSettings: { pinSalt: salt, pinHash: crypto.scryptSync(pin, salt, 64).toString('hex') },
            siteSettings: { siteName: 'Keep', visualEffects: { shadows: { opacity: .91 } }, customFuture: { keep: true }, radioShadows: { all: { custom: false } } },
            releases: [{ id: 123, title: 'Veiled', slug: 'veiled', order: 0 }, { id: 'older', title: 'Older EP', slug: 'older', order: 2 }, { id: 'hidden', title: 'Hidden', active: false }],
            about: { text: 'Keep me' }, stats: { visits: 99 },
        };
        const file = path.join(folder, 'db.json');
        fs.writeFileSync(file, JSON.stringify(fixture));
        let server, ready;
        const originalListen = express.application.listen;
        express.application.listen = function () {
            server = originalListen.call(this, 0, '127.0.0.1');
            server.once('listening', () => ready());
            return server;
        };
        const boot = () => new Promise(resolve => {
            ready = resolve;
            delete require.cache[require.resolve('./index.js')];
            require('./index.js');
        });
        const close = () => new Promise(resolve => server.close(resolve));
        async function main() {
            try {
                await boot();
                let base = 'http://127.0.0.1:' + server.address().port;
                const request = (value, headers = {}) => fetch(base + '/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ key: 'siteSettings', value }) });
                assert.equal((await request({ homeEntry: { enabled: false, releaseId: '' } })).status, 401);
                let response = await fetch(base + '/api/auth/validate-pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
                assert.equal(response.status, 200);
                const cookie = response.headers.get('set-cookie').split(';')[0];
                const save = (value, origin = base) => request(value, { Cookie: cookie, Origin: origin });
                assert.equal((await save({ homeEntry: { enabled: true, releaseId: '' } }, 'https://wrong.invalid')).status, 403);
                const original = fs.readFileSync(file, 'utf8');
                for (const homeEntry of [null, [], 'bad', {}, { enabled: true }, { enabled: 1, releaseId: '' },
                    { enabled: true, releaseId: 123 }, { enabled: true, releaseId: '//evil.invalid' },
                    { enabled: true, releaseId: 'hidden' }, { enabled: true, releaseId: 'deleted' },
                    { enabled: false, releaseId: '', extra: 1 }, JSON.parse('{"enabled":false,"releaseId":"","__proto__":{}}')]) {
                    response = await save({ siteName: 'Must not save', homeEntry, radioShadows: { roots: { custom: true, length: 2 } } });
                    assert.equal(response.status, 400);
                    assert.equal(fs.readFileSync(file, 'utf8'), original);
                }
                response = await save({ homeEntry: { enabled: true, releaseId: ' 123 ' } });
                assert.equal(response.status, 200);
                assert.deepEqual(await response.json(), { success: true, count: 1, homeEntry: { enabled: true, releaseId: '123' } });
                const results = await Promise.all([
                    save({ homeEntry: { enabled: true, releaseId: 'older' } }),
                    save({ radioShadows: { roots: { custom: true, length: 4 } } }),
                    save({ siteName: 'Renamed' }),
                ]);
                assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
                let saved = JSON.parse(fs.readFileSync(file, 'utf8'));
                assert.deepEqual(saved.siteSettings.homeEntry, { enabled: true, releaseId: 'older' });
                assert.equal(saved.siteSettings.radioShadows.roots.length, 4);
                assert.equal(saved.siteSettings.siteName, 'Renamed');
                assert.deepEqual(saved.siteSettings.visualEffects, fixture.siteSettings.visualEffects);
                assert.deepEqual(saved.siteSettings.customFuture, fixture.siteSettings.customFuture);
                for (const key of ['releases', 'about', 'stats', 'adminSettings']) assert.deepEqual(saved[key], fixture[key]);
                await close(); await boot();
                base = 'http://127.0.0.1:' + server.address().port;
                const publicData = await (await fetch(base + '/api/data')).json();
                assert.deepEqual(publicData.siteSettings.homeEntry, { enabled: true, releaseId: 'older' });
                response = await save({ homeEntry: { enabled: false, releaseId: 'older' } });
                assert.equal(response.status, 200);
                saved = JSON.parse(fs.readFileSync(file, 'utf8'));
                assert.deepEqual(saved.siteSettings.homeEntry, { enabled: false, releaseId: 'older' });
                response = await save({ homeEntry: { enabled: true, releaseId: '' } });
                assert.equal(response.status, 200);
                assert.deepEqual((await response.json()).homeEntry, { enabled: true, releaseId: '' });
            } finally {
                if (server?.listening) await close();
                assert.ok(folder.startsWith(path.join(os.tmpdir(), 'muvs-home-entry-test-')));
                fs.rmSync(folder, { recursive: true, force: true });
            }
        }
        main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
    `;
    const result = await promisify(execFile)(process.execPath, ['-e', source], { cwd: process.cwd().endsWith('server') ? process.cwd() : require('node:path').resolve('server'), timeout: 30000, maxBuffer: 1024 * 1024 });
    assert.equal(result.stderr, '');
});
