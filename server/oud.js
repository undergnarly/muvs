const express = require('express');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const chart = import('../src/components/river/rhythm.js');

const cadence = import('../src/components/river/cadence.js');
const distance = import('../src/components/river/distance.js');
const water = kind => kind==='koto' || kind==='dub';
const kinds = ['koto','grove','duel','dub'];
const validName = name => typeof name==='string' && /^[\p{L}\p{M}\p{N} ._'’-]{0,18}$/u.test(name);
const cleanName = name => name.trim().replace(/ +/g,' ');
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
async function streak(kind, taps, start, elapsed) {
    const duel = kind === 'duel';
    if (duel ? !(await chart).validRun(taps,start) : !(await cadence).validCadence(kind,taps)) return 0;
    const span = duel ? taps.at(-1)[0] - taps[0][0] : taps.at(-1) - taps[0];
    return span > elapsed/1000 + .5 ? 0 : taps.length;
}

// Existing Oud rows keep their best field, identity cookie and file.
// Never interpret an old stroke streak as a distance.
const high = (row,kind) => (kind==='duel' ? row.best :
    water(kind) ? row.metres?.[kind] : row.scores?.[kind]) || 0;
function ranking(rows, id, kind) {
    const leaders = rows.filter(row=>high(row,kind)>0).sort((a,b)=>high(b,kind)-high(a,kind));
    const item = row => ({
        name: row.name, best: high(row,kind),
        rank: 1 + leaders.findIndex(r => high(r,kind) === high(row,kind)),
    });
    const mine = id && leaders.find(r => r.id === id);
    return {top: leaders.slice(0,3).map(item), me: mine ? item(mine) : null};
}
const profile = (rows,id) => rows.find(r=>r.id===id)?.name || '';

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
    function save(id, name, kind, best=0) {
        const task = queue.then(async () => {
            const list = await read();
            const previous = list.find(r => r.id === id);
            const next = {...(previous || {id, name:'', best:0})};
            if (name!==undefined) next.name=cleanName(name);
            if (best <= high(next,kind) && next.name===(previous?.name || '')) return list;
            if (kind==='duel') next.best=Math.max(next.best, best);
            else if (water(kind)) next.metres={...next.metres,[kind]:Math.max(high(next,kind),best)};
            else if (kind) next.scores={...next.scores,[kind]:Math.max(high(next,kind),best)};
            const updated = list.slice();
            if(previous)updated[list.indexOf(previous)]=next;
            else updated.push(next);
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
    api.use(express.json({limit:'24kb'}));
    api.get('/',async (req,res)=>{
        const kind=req.query.kind??'duel';
        if (!kinds.includes(kind)) return res.sendStatus(400);
        res.json(ranking(await read(),player(req),kind));
    });
    api.get('/boards',async (req,res)=>{
        const rows=await read(), id=player(req);
        const boards=Object.fromEntries(kinds.map(k=>[k,ranking(rows,id,k)]));
        res.json({name:profile(rows,id),boards});
    });
    api.post('/start',async (req,res)=>{
        const kind=req.body?.kind??'duel';
        if (!kinds.includes(kind)) return res.sendStatus(400);
        const id = player(req,res);
        if (starts.size >= 8192 && !starts.has(id)) return res.sendStatus(429);
        if (!starts.has(id)) starts.set(id,now());
        const rows=await read();
        res.json({...ranking(rows,id,kind),name:profile(rows,id)});
    });
    api.post('/name',async (req,res)=>{
        const id=player(req), name=req.body?.name;
        if (!starts.has(id)) return res.sendStatus(403);
        if (!validName(name)) return res.sendStatus(400);
        res.json({name:profile(await save(id,name),id)});
    });
    api.post('/best',async (req,res)=>{
        const id = player(req);
        if (!starts.has(id)) return res.sendStatus(403);
        const {name,taps,start,inputs,kind='duel'} = req.body || {};
        if (!kinds.includes(kind) || (name!==undefined && !validName(name))) return res.sendStatus(400);
        const elapsed=now()-starts.get(id);
        let best;
        if(water(kind)){
            if(typeof inputs!=='string' || inputs.length>9000 || inputs.length%4 ||
                !/^[a-zA-Z0-9+/]+={0,2}$/.test(inputs))return res.sendStatus(400);
            best=(await distance).replay(kind,Buffer.from(inputs,'base64'),elapsed/1000);
        }else best=await streak(kind,taps,start,elapsed);
        if (!best) return res.sendStatus(400);
        res.json(ranking(await save(id,name,kind,best),id,kind));
    });
    api.use((err,req,res,next)=>{
        if (res.headersSent) return next(err);
        res.sendStatus([400,413,415].includes(err.status) ? err.status : 503);
    });
    return api;
};
