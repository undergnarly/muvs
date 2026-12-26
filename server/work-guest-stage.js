'use strict';
// Template for a single media delivery. No arbitrary writes, no ability to
// overwrite, enumerate or read assets, no edits to the Work project. Every
// range is pinned by size and SHA before it is allowed to reach the disk.
const path = require('node:path');
const fs = require('node:fs');
const {createHash,timingSafeEqual} = require('node:crypto');
const express = require('express');
const release = {"batch":"e5f9039d5d8ad10eecc6","part":3145728,"until":1798310563292,"auth":"fed6a520f8402952958e7c250409556f9b38d362c2fe244622c34054b3f96aa5","files":{"db731a743457479f01864ba27cec0d9a757f778c27bae9d60893a42294c8461d":{"n":30283245,"parts":["7597d0081dd223b310c6b78910c41991ba9c30e229b80e3d22437426624d3e00","8b7ccbbe52242e5ad17bafb800b6dfc17365549abd030b30420be9929976ae6c","68d14d3ef4a1e02ef54d14bafaff2d81b890c36bef78bc29849e24e960e05c29","47d23c70242530efe7da1ef2a9c3b9242531bcdb137e56a0d1f3ae42d7d07508","e2f926daab5ecc543061e98dedfab8f616533e65e0673fca82bd511fe30ea51d","db616ea079d7bb03db5e0b4815a8662ef7cb7f50f6dd542131779f61799fd2ff","74042997f36dfd70f77962072990497c3998465a95404a1faa5ff7f1efbb4594","69fa0e0b3a73ae8915572a6f63a19ed6b88a76e20ed363eeabc6a7bd06fa556c","a835e8f036399c56e0c2a88bbab9cafcf54728a5e2a6af68eed96f640ea56f13","055b1fd04d518613dc0015b701c66e82b07de1e442d19610f75779c590139e97"]},"73bcb5871112a4133eda13924d82feef7fb0edd3a6a91170e7f5dd876405d199":{"n":29370285,"parts":["fd0a7af7fc4ae990e595bf3965af9de04b3b95f3b551adc37b2cd860a9f93bf7","b5ef33c90bf36123c523775932da02c225c00ac20faa039820861f6d62f90fb7","00118ea404837e1b05b753b8ea28f756a456117c413ce918a7dfb57cf6028917","97031f75c91128f79e28384cd4197fe3c7b235c913a8830cdb7de1918371649a","9f84ce7fcb2b17c5182f5b13da3bc4886706b6dc6a25dfc1dcc1c7ed23b4dea0","7dfc5f0e12283b53c3d384d306a9a1c70186979afadf9dd46e77cc5dec2cb128","13402fd1147d167dd8bfa10c7d49f168598f4af9586ba16822d8a18fe508c3c2","9dacb51131be6474ed2a38a719a7b4337da4f3504ac16aa4963621d8ab1cdf92","f8345e5ae0a8536d8b6eca0c7c73e3285821db337dcae7250da661e49f7c7122","87712c44a54df34268fa5c9c800b5468ae83d0d6c85c9b1c2d4ceaee1e87b96b"]},"10199c0735365f233d21a04f63748de15667aa89bbc88064392f0b2c8653abfb":{"n":32203245,"parts":["9c57d8ea20fb3761f08408fc06cd061f28d34c6f5d6ad9ec8d3de171daf4bdb6","8b7ccbbe52242e5ad17bafb800b6dfc17365549abd030b30420be9929976ae6c","68d14d3ef4a1e02ef54d14bafaff2d81b890c36bef78bc29849e24e960e05c29","47d23c70242530efe7da1ef2a9c3b9242531bcdb137e56a0d1f3ae42d7d07508","d57d1dd849389047a18dadc188451df99522342ad3e76be5735a79aae5ae156c","32aab041ceb33c93d548d4820a74c90433f2b8c8c09d7f2f9aa3af84d1819c6c","ce16ed8f214fc42949c783e0f6c886566e95202970ade5e6ba7601a4f139ea6d","a631737b64303f6959c24febcb9a892b2233be92c9ca6e72629ab730376a5ee2","39344c9ba119e043bbafc0ce6aec384fcb6ae1dac3a19fdef83d01d69d4457f5","221fdecebff23c69a8bcb90edd9af2f076062e5623605b085fa44df8610d6b21","4059aef3142bca219c36dd0f4ba09445063fd3f71e9b842d2ae9c498519020de"]},"1cbddf87a865c2af6e4a6689235fb649689831b9cb8598671707a0ab81e63c66":{"n":31290285,"parts":["b7bb1f968b7ead8b38c6aac6c21f5f8df1ddc6a804819bf92758e133d77aa708","b5ef33c90bf36123c523775932da02c225c00ac20faa039820861f6d62f90fb7","00118ea404837e1b05b753b8ea28f756a456117c413ce918a7dfb57cf6028917","97031f75c91128f79e28384cd4197fe3c7b235c913a8830cdb7de1918371649a","894e5850c1f5f4b03ca96260a196cf6f60dc219a90bc2b95a27c140dd9d3c314","13babcfe8c523197333e529c31bdf0c1054e33d675c3eae77895147d3abf6e31","4feffca4f6b2f2a84f5769d2f604b6637dd567885b63caa1c23fb8415e209a76","c26fbe9b62ed8ccc12b76db46a33d1d9648c250c1c4dba902d29fa016f54ba0d","634d50cff17c38f6fba46dd1cb29cc8f0b7335996db71319be621178a36a3647","aa9dd2a60074fda2ac47a7f69c8ebd3eb32a907580945eaf5600c1666b211402"]}}};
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
