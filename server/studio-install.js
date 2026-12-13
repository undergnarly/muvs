// One-time authenticated, write-only data migration. Remove after the receipt.
// Cannot read data, issue sessions, replace a catalog or install a different manifest.
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const {createHash, timingSafeEqual, randomUUID} = require('node:crypto');
const manifest = 'c3a430798862b91a9e7fcbd1e6e7a9cb0743eb0053d2c6d428be254ee1e532c2';
const verifier = Buffer.from('a01a9289bf9e134e8a82df1de393b9bc2c18dc7c0df14daa4f00b9552e63580f','hex');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const deadline = Date.parse('2026-12-13T09:30:00Z');
module.exports = function install(dataDir) {
  const router=express.Router();
  const root=path.join(dataDir,'studio');
  const target=path.join(root,'library.json');
  const staged=path.join(root,'.first-library');
  const objects=new Map();
  function approve(buf) {
    if (sha(buf)!==manifest) return false;
    const library=JSON.parse(buf);
    for(const t of library.tracks){
      if(t.setHash)objects.set(t.setHash,['sets',t.setSize]);
      for(const v of t.versions)objects.set(v.media,['media',v.size]);
    }
    return true;
  }
  function store(p,bytes) {
    if(fs.existsSync(p))return sha(fs.readFileSync(p))===sha(bytes);
    const tmp=p+'.'+randomUUID();
    try {
      fs.writeFileSync(tmp,bytes,{flag:'wx',mode:0o600,flush:true});
      fs.linkSync(tmp,p);
    } finally {fs.rmSync(tmp,{force:true});}
    return true;
  }
  router.post('/',(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    const auth=req.get('Authorization')||'';
    if(!req.secure||Date.now()>deadline||!auth.startsWith('Bearer ')||
      !timingSafeEqual(createHash('sha256').update(auth.slice(7)).digest(),verifier))return res.sendStatus(401);
    if(fs.existsSync(target))return res.sendStatus(410);
    if(!req.is('application/octet-stream'))return res.sendStatus(415);
    next();
  },express.raw({type:'application/octet-stream',limit:'16mb',inflate:false}),(req,res)=>{
    if(fs.existsSync(target))return res.sendStatus(410);
    const key=req.get('X-Object');
    if(key==='manifest'){
      if(!approve(req.body))return res.sendStatus(422);
      for(const p of [root,path.join(root,'sets'),path.join(root,'media')])fs.mkdirSync(p,{recursive:true,mode:0o700});
      if(!store(staged,req.body))return res.sendStatus(409);
      return res.status(201).json({digest:manifest,count:objects.size});
    }
    if(!objects.size&&(!fs.existsSync(staged)||!approve(fs.readFileSync(staged))))return res.sendStatus(409);
    if(key==='finish'){
      if(sha(req.body)!==manifest||sha(fs.readFileSync(staged))!==manifest)return res.sendStatus(422);
      for(const [k,[kind,size]] of objects){
        const p=path.join(root,kind,k);
        if(!fs.existsSync(p)||fs.statSync(p).size!==size)return res.sendStatus(409);
      }
      fs.linkSync(staged,target);
      fs.unlinkSync(staged);
      return res.status(201).json({digest:manifest,count:objects.size});
    }
    if(!objects.has(key)||sha(req.body)!==key)return res.sendStatus(422);
    const [kind,size]=objects.get(key);
    if(req.body.length!==size||!store(path.join(root,kind,key),req.body))return res.sendStatus(409);
    res.status(201).json({digest:key});
  });
  router.use((_err,_req,res,_next)=>res.sendStatus(400));
  return router;
};
