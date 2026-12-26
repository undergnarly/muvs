'use strict';
// Template for a single media delivery. No arbitrary writes, no ability to
// overwrite, enumerate or read assets, no edits to the Work project. Every
// range is pinned by size and SHA before it is allowed to reach the disk.
const path = require('node:path');
const fs = require('node:fs');
const {createHash,timingSafeEqual} = require('node:crypto');
const express = require('express');
const release = {"batch":"5d366bdf1f539b80fdc1","part":3145728,"until":1798306354749,"auth":"2d6d7d48a314a0251712d2dea6f514ca085d1cec19e4ce5c19009cd93f80da13","files":{"03fe5023797fd1e2b18e6cd316f203ee068b68b8503f43769563ec65395c8ca9":{"n":30283245,"parts":["4fc2b4b30e47742384907cf5e6273b14a763b9d38448a89c2f83fe4cf2e45f70","8b7ccbbe52242e5ad17bafb800b6dfc17365549abd030b30420be9929976ae6c","68d14d3ef4a1e02ef54d14bafaff2d81b890c36bef78bc29849e24e960e05c29","47d23c70242530efe7da1ef2a9c3b9242531bcdb137e56a0d1f3ae42d7d07508","881ea69ffcaa9159c7660580681072b8c8e82cd2d742b4bce1361e45f73961aa","e9ae75ae452c064d93337db524e214b3c1c012b5a08de3dc0b3458da6eb80c1e","60a72b5f3a89aa1a667d45a19cb7da69f4c79eb9950682f6b15bd6ed5e8f4f2b","cd45ac61c94ec2d8e999a17ed2874bf76c9aa13870d8b4a80cb092dab28f1b93","dcd0e5cecee701a0a2a383a21b95003773d31c6c9a44b14ef3db096ac132dd58","3ff5d0b03ab300c8fdfd3226f76531b01c8a22a384c738de1d4a307d71625e01"]},"68aac12a3b7b11ea83c99641a6a8003706db2ee9a2ff1d55a96cf21999ae721c":{"n":29370285,"parts":["9dd8284dc0b41ff4d08a93e8cd520a762f03a7d181f86aab81cd501391eb28a8","b5ef33c90bf36123c523775932da02c225c00ac20faa039820861f6d62f90fb7","00118ea404837e1b05b753b8ea28f756a456117c413ce918a7dfb57cf6028917","97031f75c91128f79e28384cd4197fe3c7b235c913a8830cdb7de1918371649a","64cd869b73df8fef6d1a7b2d33ec394227b6578d1cbb1f845e2ac913334335b1","b188813bf897eee27e5d0337fa3d76c43493d55e72187179f11b9989fb15f8dd","a2a8bc8d5dbcf2f0f55065a14d9e1fda3c5c03b24aaf16be06dce68f113b64f9","7c6bb6fa6883687fa1f4886a13917e61927490c6899afe89ef748fefd5b49474","622a346069c28eb1464af6fc1f5e720832631e7db2ac43a91c11590ca02d54bd","ab93342acec8d4f639fcdc7d39e5fa0c6b8402eac14341ca73f3779233facfaa"]},"d4d3e0fdc507cfe5fb514dcd0744aadad031eb2d9fff2c1897bc4b0890c28c41":{"n":32203245,"parts":["332f367996d070a82605cf7bacecc636f6b18b3582a82be05067926c0b5d4c6d","8b7ccbbe52242e5ad17bafb800b6dfc17365549abd030b30420be9929976ae6c","68d14d3ef4a1e02ef54d14bafaff2d81b890c36bef78bc29849e24e960e05c29","47d23c70242530efe7da1ef2a9c3b9242531bcdb137e56a0d1f3ae42d7d07508","35586df49602bdad29fc68f2a6aa04353125d5b41d6fe442109ec3fbbadb0119","1dd4b9f04c08193b0f30392c4e152620dc08b07788b3b1892f74b62f5975c366","d158a606f9b2db12a74d1bebc453c34ed5d0ba061093fedd9f3d8d9b49cc4dfa","13dab41cc2fb90e7719859a065033e49859c28c53465ab8c0c89463103ac584e","c221f8d1148b733e4fec860f490ff9bf93a68475095510156d5e40977d420468","71c04dbcc4d8ec6f5efcb3fa8ab287f53d81c14bdc882e097262ef05c3d5ace3","f5ff188436ebc3081d5fcdd454d24437ffc05f1b029e0f45832de93fdbbabc6b"]},"17990fd35cb5ab9be87e3bc16e78bfcdc670d18ec5f06edbcb77ae22bcf8a5d4":{"n":31290285,"parts":["3b13a49ede7d1764cafa21d58bf07cef31c3006d3f292a8e9b2fcc007c47b7e8","b5ef33c90bf36123c523775932da02c225c00ac20faa039820861f6d62f90fb7","00118ea404837e1b05b753b8ea28f756a456117c413ce918a7dfb57cf6028917","97031f75c91128f79e28384cd4197fe3c7b235c913a8830cdb7de1918371649a","9cb750c10000c4668a85155f84cc465bdf1abb76ec9a0becdfae4dec87429a76","ee65ceecd153fee6d668de1f3a20356c472d03384adfbf961adcb684404f6175","2a531bc15d9c5ec82a6abce8d85653724709f994b8b51eef1f7e2873f9fba773","545631d9480cbd90c89fa307ee76fb8638470a1d64dd5446d5c4b3f052bc5b65","905214bf83042cbdcfd40f684edd4b38a5f1537920d552eda610e25a6f1f21bf","7d78c7d6d280d355d5f0cc4014d4c1a2693b2b557ff66194149490a5721b936e"]}}};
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
