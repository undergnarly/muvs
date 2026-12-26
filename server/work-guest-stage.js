'use strict';
// Template for a single media delivery. No arbitrary writes, no ability to
// overwrite, enumerate or read assets, no edits to the Work project. Every
// range is pinned by size and SHA before it is allowed to reach the disk.
const path = require('node:path');
const fs = require('node:fs');
const {createHash,timingSafeEqual} = require('node:crypto');
const express = require('express');
const release = {"batch":"e4333b0371980f41abcc","part":3145728,"until":1798321023116,"auth":"00e7042b23ae250959f6fc7ef23e4f5ac8ccf5a8bdb67b9d4598ca2e008f5d60","files":{"e1ff2ef9778d07df39da076322ec308aab7a3ee79a9bac66dab48f35718af07e":{"n":3202605,"parts":["e2169a83667a4e69c9387c27969a678596ad1cc5bdae42642cc8924d896e6710","f5b9144ecc9e4de22f8d6b08c91830e60e1ec8ff33ade435d503b831ee5e79a3"]},"a2212911f117cd6be2fdfea82c5eab7a1165c6ab7275a3224c47fc834011b900":{"n":27928365,"parts":["f3524bbb7d67e99f22fb5a0c8b8a220a9bb0330d0125b1112c163f4c276ea1f5","5f4b11b5c55a9c2655b5c194bac70823d7522f961d70bf7f679bd801b9d69c18","4baf3e6dcbb3ea789632cad02ad33611d1d547f35809b7b333b46fc5d872b6c7","1969468bba8bebb31b015e032941f4f47cd54dbb046e7ef6d2940b067344650a","ad7bdb4eb2aef28ed740c8beb0413deab5cbd94eaae20556c4c433e33ccbcb73","46ff3febab6d8b1eb3f97157e7570993c354ab2081a3d3e117376cd1ea4a9cdf","25ebd119def24dd8b6836bab7a4d39f06a8fd3726a8c4c241107a6ce363900d8","7e6b5e0e8c54baf11bd5acd5b31b7af6313def778223024ccdf2828cae3c04bb","5ddd466b3610d43e479c1fb4d8ecd3712153f2adfdd2d66e2911f4b123d1d16e"]}}};
const prefix = '/guide-source-' + release.batch;
const digest = b=>createHash('sha256').update(b).digest();
const checksum = b=>digest(b).toString('hex');
const active = new Set();
module.exports = ({api, assets}) => {
  const allow = (req,res,next)=>{
    const password = req.get('X-Work-Delivery') || '';
    if(Date.now() >= release.until || !/^[0-9a-f]{64}$/.test(password) ||
       !timingSafeEqual(digest(password),Buffer.from(release.auth,'hex')))return res.sendStatus(404);
    res.set('Cache-Control','no-store');
    next();
  };
  const locate = (h,pending=false)=>path.join(assets,(pending?'.cue-'+release.batch+'-':'')+h);
  const offset = h=>{
    const mp=release.files[h];
    const current=fs.lstatSync(locate(h),{throwIfNoEntry:false});
    if (current) return current.isFile() && current.size===mp.n ? -1 : -2;
    const temp=fs.lstatSync(locate(h,true),{throwIfNoEntry:false});
    if (!temp) return 0;
    return temp.isFile() && temp.nlink===1 && temp.size<=mp.n && temp.size%release.part===0 ? temp.size : -2;
  };
  api.get(prefix,allow,(_req,res)=>{
    res.json(Object.fromEntries(Object.keys(release.files).map(h=>[h,offset(h)])));
  });
  const source=(req,res,next)=>{
    const h=req.params.h;
    if (!/^[a-f0-9]{64}$/.test(h)||!Object.hasOwn(release.files,h))return res.sendStatus(404);
    const start=Number(req.params.index), spec=release.files[h];
    if(!/^(?:0|[1-9][0-9]{0,9})$/.test(req.params.index)||!Number.isSafeInteger(start)||start>=spec.n||
      start%release.part!==0||active.has(h)||offset(h)!==start)return res.sendStatus(409);
    if(!req.is('application/octet-stream')||Number(req.get('Content-Length'))!==Math.min(release.part,spec.n-start))
      return res.sendStatus(400);
    next();
  };
  api.put(prefix+'/:h/:index',allow,source,express.raw({limit:release.part,inflate:false}),async(req,res,next)=>{
    const h=req.params.h, start=Number(req.params.index), spec=release.files[h];
    if(!Buffer.isBuffer(req.body)||checksum(req.body)!==spec.parts[start/release.part])return res.sendStatus(422);
    if(active.has(h)||offset(h)!==start)return res.sendStatus(409);
    active.add(h);
    const temp=locate(h,true);
    try {
      fs.appendFileSync(temp,req.body,{mode:0o600,flag:start?'a':'wx'});
      const end=start+req.body.length;
      if(end===spec.n){
        const hash=createHash('sha256');
        for await(const chunk of fs.createReadStream(temp))hash.update(chunk);
        if(hash.digest('hex')!==h)return res.sendStatus(422);
        // Link only to an unoccupied content address. Existing assets are immutable.
        fs.linkSync(temp,locate(h));
        fs.unlinkSync(temp);
      }
      res.json({offset:offset(h)});
    }catch(e){next(e)}finally{active.delete(h)}
  });
};
