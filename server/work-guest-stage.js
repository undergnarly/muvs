'use strict';
// Template for a single media delivery. No arbitrary writes, no ability to
// overwrite, enumerate or read assets, no edits to the Work project. Every
// range is pinned by size and SHA before it is allowed to reach the disk.
const path = require('node:path');
const fs = require('node:fs');
const {createHash,timingSafeEqual} = require('node:crypto');
const express = require('express');
const release = {"batch":"bbf0badb110c62a9d736","part":3145728,"until":1798255407486,"auth":"a999819caa3ea2bbe9660ca261abc5c30369ca22f82b4717bb8f12b8bcd9a8e8","files":{"15bb22edfe7efdcff8cc102c3fb8142ec5084125fb48919dc8d81ce6d58f7a3c":{"n":36196524,"parts":["1b7bd7248b0c2fef8e04fabbf40eb70cf51d45a73f093fd1f693d806ebfabffd","0ad134bfc740b3fcd0fa40f4fa46c7ea182a6a7782fad8ac20a7a00ec60cc1e2","dbf2532c05bcd572d1378f7a468e19413f31f0b1ee486d5557de0b945971aac2","9de4ba2cc68560c4da44119dab8acc078a89db95c276a3b9a0b5991a331c3cdd","7df1c75aba08467c61c468dd6d119101b6b52259d7bcf6158f0a1c4e2eb49800","9e550621cb2b870751898a5defdf6e555b0ca9cbbc52e2829e5968041c5f1868","a80c3bf5e77bac180c7d7c94da64360085a98d673009b88267572783a7bc66b4","8bc455d52e27111c5f3c59aa08e239da4573de7d4f7700321fc545767cb473f4","e5f17315efc3a153288f9eb43405f6b2f38d31b0eb0dd71201eae419bec2e403","20e6bde1e33394a034785eac447b2f550d60e9598d966ac524372f94bb14193c","39b4119b8f6b27daf876baa2e8f10b5c8486b743f0da23efb8db63e2bf492aa9","c51d8b6dd305795897f948454cd4e3eb71bce166bd6b1bf8db2cfca673355fc5"]},"4aa44230e39c5ac149e105c7ad65eeff3fdda3ec36dcc21548d30e2280c3d7de":{"n":36097344,"parts":["7be215a88de5f65ea22dec40687ca1d61a510bbbd7cff38e3769d1b7cec9eedc","c2768aa1dcd35b2a00e2c60499f83d3f83cea32bca379a64656125d42a5e3877","98a239f133e8f99a7600e2fffa935135462ef80161df9c2292f5542d70e1e6a9","bef70308c7b3d0fff8891c6c04f79fa57accc16c40309aae7c6c46d73dd55317","124ad07b8bd0f6e0184382b4eea84e01d9a7abaf9f0dc3fccbb99acd2665426f","6a850d7aaebec2f6c6c74e3a05ee9f3eecaa845224a34225726227b9e0425e5d","a71eb9dcec1bba371dd15adc92a6f5fb3c8de98a488c5951bbe3dcb544f6c07e","4f22a645056bb99f66aa20136106f856d334c6bb23b108cd493428187f72ed7d","19aba1f116541469fe53eebdd7cce4f0325b59910fdc9d40892dfec7dc660279","4b65ae090cea1750a109482fd598df648d1b1f5da11f89c7730ae347f3c02bfe","9c0cf00f8fe862d0633f735b7b1b62869aaf2d3534e2fe62fee265df9cbbe832","c0be1e850d697d41bc0f475550a860a3a3b347fd6c9e9ab6c378d1ffe3282d08"]},"b4387815cb948b3ad409a9198d53b3e976a1f56eecd5a3b2d39b9e5cfcf796d1":{"n":27490608,"parts":["5fddb37086ad0a1f33cf5bbd725d7540429864f30e46dfa67133ee627e5ffb3e","cd04e16d5399bf130708f2343b27c210a118cb3a5bd7b5f004a42d166c411f3a","2802d104c41998e18b428f20ee25e2ee797e69a8bccbb7fe6eb3d56a1770a3ee","96e15ff6978241ea1f67e07a0c5aadfa66661199380b3c45d17db559eba530c4","ccd947d6ad0fe4089ab9e091d829ccd672fee3e3da5c0093fa18c9af7022a93c","778d84a17af5dd4e1a688add6aa01cf80e2d5afa8834818ac887bf73bdab00fa","eba4fcc1fa24ea1702057f6d32a018e2a27d640cee27a5fc4c1e97479f1c17dd","cf7b211aa4c9f45e0a9cbb41471df17bd8556852240bb67ac1ce0453c51baa07","d36a3f97f5369a6ea8724275c27f146a751947efaa154ef7fdef4cf95a6cc70b"]},"2924ecd007404e897af7a06ca2a8f9b314d1d8096d136cc463d32a5184faf386":{"n":25503876,"parts":["e0b6b4d34ab9685af27ee13f75226be05a50322ec84b15bcd13c2b545016583a","90a4f8b115b8a0a487c7948cadf346ea4246afe442db297d04d01382c5e3c772","bc30ff7dd63bed5bd8e90c31c415d7e4113b725b76707b6864cf27dc5fea3089","efef6f7d709de5b0f155e25adab77dfe376d2bad8a336093e3b5c4e75e2ddf1d","f1de2c8d51e89cf8c0b273a6fee3a657f9aa5e9d9353d822a8680286cf2d1e71","75b8df8aa3ca8d7ecfae577f18b23ede1a52cc444fc56e4ac6b87cd759aded27","44692cf4ca5a1101e281e1ea10132e779ba328545a04dfb22586a8f8a181facf","a7bbe13e14f0bb3a8c27314e6e215a4d346d6f80b3f30763800c0d8bb7146b08","c189a5830c4b1916875e80af12a58de50d1635a51f0343a2936754315a31d5a8"]},"e880e5282e77a3f8f5b4eae5f7ceaf5991d466a07fd4965daeee7885bdf2cfdb":{"n":1390608,"parts":["e880e5282e77a3f8f5b4eae5f7ceaf5991d466a07fd4965daeee7885bdf2cfdb"]},"292adca1ea41c5ef5583bc918d17d20c497b9d6881fc91687582c61671877b11":{"n":3918132,"parts":["01ad70bb3a6669d2df1068810a0e496e58b26774f11f54e26661e3a2cd9c4d9f","47a3187ce3c96f1276b57be95e34b854cb9eead03407c8631ebba1a45c5dfada"]},"f3b442fe93191bf7a76291f9bb822d748bcf1f9c7e1cd7c5e36328aedf77fedd":{"n":2001348,"parts":["f3b442fe93191bf7a76291f9bb822d748bcf1f9c7e1cd7c5e36328aedf77fedd"]},"e2815da31f89bf1e5cdf23a183db599777da6ad718b74923b04fe870ea71fbde":{"n":34051104,"parts":["ecf25797cf227418a2e394b339949ad33e6315dd70e35ce16e99786d8722eced","33ac036d852e5a7a981cd4393f6f0609b83eb66d135541e5e21ab41cbe8c9c9e","9237bd43f728a48b93ac710c4320af9463d9790211dce2ac97d4f7498e96c069","f980afbbd12028abf385230c51fb4da95d0c695cbef169e48e723d7e17455479","23ca95e698edd3af89cd1542e5e9bcfc655ed0ec587bd200e11742dd1e366406","73d1aa0212ef74830186ecf1d58a1dd1cd8f799905b692d082d89a890e500fa5","da60e8fff47bd3c9d217c63ac6c24bba3bc14e63f1924825fac93eac0c4d8858","731062f5dd3f3b637b4c5a259fc02947271ac480243206e8b3f2ab72766e5163","90266c4410cc8dabc9b58958b88b9c4db02852482fd2798c04a4207cdaa43c1d","de5289b26ba8e657873c89dd23e45117b63ad72b76eb96c7ef55c78928aeea18","80a762fd0f83ff2847f29f2aa16b26d98c3a33f15a8ccc8b57984e596ea3fcc2"]},"1afce2009784bf8966232ed8be33c7be597b768649ebf73c67e4defc09de3472":{"n":1036692,"parts":["1afce2009784bf8966232ed8be33c7be597b768649ebf73c67e4defc09de3472"]},"b002e80c9deaa431c7b53513e0fe03ade71de7ad2f50581c3adf09c7763f5be3":{"n":8429256,"parts":["7e231214a5dd62fd8a0ce38ec19f68d4cc84668efd3b271d66ca41fcccf910a3","02f56f10c2ca3e1192e66c3f847dcb38a6e18b0d0e3e454bbda96043bc77f0aa","b7a15493aba54cc15087ad0ca53796c0eed03410ec8f239cd478bf214882b3d0"]},"e86b01728ec8026ae1d8d995e50b4e8d7c0e88bd1837ff8547bfa588b6c87fa5":{"n":21328365,"parts":["f43ce933d47f23633d792ca98b2936acae17809fcc86eef74038248ec5305aff","5f4b11b5c55a9c2655b5c194bac70823d7522f961d70bf7f679bd801b9d69c18","634aed87b688de8efcb15e03c8fb41d2e6d8aaa159de0b28c2f2167065c93275","69ba269adadb9456346fb3c573d7533e421ec5a844ab877dfdef7f0c13cf2f35","9217f2ad25be816eb35ca416a06d7508e5f3b0f1116e619c914e123ae3df3f9c","b118978739174b0018bda9970f8be4012f561c1ef8f72e8c614693f5b9509c45","43763519c07cc95f8ce79a1551adb3baa4c457c64e9947d923bdb7e7d29a19e0"]}}};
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
