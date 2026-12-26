'use strict';
// Template for a single media delivery. No arbitrary writes, no ability to
// overwrite, enumerate or read assets, no edits to the Work project. Every
// range is pinned by size and SHA before it is allowed to reach the disk.
const path = require('node:path');
const fs = require('node:fs');
const {createHash,timingSafeEqual} = require('node:crypto');
const express = require('express');
const release = {"batch":"3c4428951b0cb8c3df92","part":3145728,"until":1798299554910,"auth":"0f71bfc492cd01312e0fd25dccd192bba0bf52d47fab52485568fd87c7769d8d","files":{"f33206f1f90021de3398485534826e2c58b9682764631b5018761f60d387a458":{"n":25882848,"parts":["26dd2054a0eaf7ae582dbf7e03217ea209ed00798c80596a371cf9accabde09c","f8a3f0dd15a7f37e26bed590325a6a79882daefdfa154fe4835d5d5424674468","d5550740879499474e4e2c4e7684d71ae372638bfe59a5ddf70eb829a34a1946","76c7f995a10eb5c6f7b7a137e10de508aa2b08566c731c59b0d4701e6302651f","926be6b4fb2f26fd6c5b4d649398750019ae59b296159744d977046473d2632b","9c5bfcf33ae1a7ea9c4352bf75f04f7c4ae85a87721db7b7810d9b5cc4175fdc","116f17437ac5ef37473a1d965d026abb51da0eebfe2444eadf8c3833e03ecfa5","561031c6434729f8728474cfcd3ab80830e1d31b0a42bed1e2efdfa049dadeac","4ef2ecc6979d838a770fc8b2216716a2181edf100e67022d2a1370c8a1b0aef0"]},"e033bf23dc90ba648d0e73b70c48f6d10b111083874f9c1c3e70854619132f29":{"n":1692324,"parts":["e033bf23dc90ba648d0e73b70c48f6d10b111083874f9c1c3e70854619132f29"]},"573f90695cf02fb5e8aedfe5f2fe7b1be11369f6e0d50efb3ef3eff3f9fd71cb":{"n":5664744,"parts":["198be4d6030f7ec4896e48d24c842292c30566f7dc209e04290310ea3adf089e","1046505ba7138b8afe82e21243499e7aab1b3dba275ab09886a84815936f1f64"]}}};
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
