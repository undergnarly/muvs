const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const chart = import('../src/components/river/rhythm.js');

const lifetime = 3600000;
function player(req, res) {
    let token = /(?:^|;\s*)muvs_oud=([a-f0-9]{48})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    if (!token && res) {
        token = randomBytes(24).toString('hex');
        res.cookie('muvs_oud', token, {
            path: '/api/oud', secure: req.secure, httpOnly: true, sameSite: 'lax', maxAge: 365*86400000,
        });
    }
    return token && createHash('sha256').update(token).digest('hex');
}

// Accept consecutive timed inputs, never a total supplied by the client.
async function streak(taps, elapsed) {
    const {score, beat, windowSec} = await chart;
    if (!Array.isArray(taps) || !taps.length || taps.length > score.length) return 0;
    if (!taps.every(t => Array.isArray(t) && t.length === 2 && Number.isFinite(t[0]))) return 0;
    const first = score.findIndex(n => Math.abs(n.tick*beat - taps[0][0]) <= windowSec);
    if (first < 0 || taps.at(-1)[0] - taps[0][0] > elapsed/1000 + .5) return 0;
    for (const [i,[time,side]] of taps.entries()) {
        const note = score[first+i];
        if (!note || note.side !== side || Math.abs(note.tick*beat - time) > windowSec ||
            (i && time - taps[i-1][0] < .185)) return 0;
    }
    return taps.length;
}

function ranking(rows, id) {
    const item = entry => ({
        name: entry.name, best: entry.best, rank: 1 + rows.findIndex(r => r.best === entry.best),
    });
    const mine = id && rows.find(r => r.id === id);
    return {top: rows.slice(0,3).map(item), me: mine ? item(mine) : null};
}

module.exports = function oud({ dataDir, now = Date.now }) {
    const api = express.Router();
    const file = path.join(dataDir,'oud-scores.json');
    const starts = new Map(), limits = new Map();
    let rows, queue = Promise.resolve();
    async function read() {
        if (!rows) {
            const raw = await fs.readFile(file,'utf8').catch(err => {
                if (err.code === 'ENOENT') return '[]';
                throw err;
            });
            rows ??= JSON.parse(raw);
        }
        return rows;
    }
    // One production API process. Serialize read/modify/rename so two finishes
    // arriving together cannot overwrite a better result or truncate the file.
    function save(id, name, best) {
        const task = queue.then(async () => {
            const list = await read();
            const previous = list.find(r => r.id === id);
            if (previous && best <= previous.best && previous.name === name) return list;
            const updated = list.filter(r => r.id !== id);
            updated.push({id, name, best: Math.max(previous?.best || 0, best)});
            updated.sort((a,b) => b.best - a.best);
            await fs.writeFile(file+'.tmp',JSON.stringify(updated),{mode:0o600});
            await fs.rename(file+'.tmp',file);
            rows = updated;
            return rows;
        });
        queue = task.catch(()=>{});
        return task;
    }

    api.use((req,res,next)=>{
        res.set('Cache-Control','private, no-store');
        if (req.method !== 'POST') return next();
        if (!req.is('application/json') || req.get('Sec-Fetch-Site') === 'cross-site') return res.sendStatus(403);
        const time = now();
        for (const [key,until] of starts) if (until + lifetime < time) starts.delete(key);
        for (const [ip,item] of limits) if (item.until < time) limits.delete(ip);
        const count = limits.get(req.ip) || {until:time+60000, used:0};
        if (++count.used > 90 || limits.size >= 8192) return res.sendStatus(429);
        limits.set(req.ip,count);
        next();
    });
    api.use(express.json({limit:'8kb'}));
    api.get('/',async (req,res)=>res.json(ranking(await read(),player(req))));
    api.post('/start',async (req,res)=>{
        const id = player(req,res);
        if (starts.size >= 8192 && !starts.has(id)) return res.sendStatus(429);
        if (!starts.has(id)) starts.set(id,now());
        res.json(ranking(await read(),id));
    });
    api.post('/best',async (req,res)=>{
        const id = player(req);
        if (!starts.has(id)) return res.sendStatus(403);
        const {name,taps} = req.body || {};
        if (typeof name !== 'string' || !/^[\p{L}\p{M}\p{N} ._'’-]{0,18}$/u.test(name)) return res.sendStatus(400);
        const best = await streak(taps,now()-starts.get(id));
        if (!best) return res.sendStatus(400);
        res.json(ranking(await save(id,name.trim().replace(/ +/g,' '),best),id));
    });
    api.use((err,req,res,next)=>{
        if (res.headersSent) return next(err);
        res.sendStatus([400,413,415].includes(err.status) ? err.status : 503);
    });
    return api;
};
