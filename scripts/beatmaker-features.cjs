// Offline only. See docs/STUDIO.md for attribution, splits and reproduction.
const {createRequire}=require('node:module');
const yauzl=createRequire(require.resolve('../server/package.json'))('yauzl');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {pipeline}=require('node:stream/promises');
const {promisify}=require('node:util');
const {decode}=require('../server/beatmaker/audio');
const {detect}=require('../server/beatmaker/analysis');

async function main(){
  const zip=await promisify(yauzl.open)(process.argv[2],{lazyEntries:true,autoClose:false});
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'avp-'));
  const file=path.join(temp,'recording.wav');
  const entries=new Map();
  try{
    await new Promise((done,reject)=>{
      zip.on('error',reject).on('end',done).on('entry',e=>{
        if(/\/P\d+_.*\.(wav|csv)$/i.test(e.fileName))entries.set(e.fileName,e);
        zip.readEntry();
      });
      zip.readEntry();
    });
    const read=promisify(zip.openReadStream.bind(zip));
    const rows=[];
    for(const [name,e] of entries){
      if(!name.endsWith('.wav'))continue;
      const lines=await read(entries.get(name.replace(/wav$/,'csv')));
      let data='';
      for await(const chunk of lines)data+=chunk;
      const labels=data.trim().split(/\r?\n/).map(l=>{
        const [time,code]=l.split(',');
        return [+time,code.trim()];
      });
      await pipeline(await read(e),fs.createWriteStream(file));
      const hits=detect(await decode(file,'audio/wav',180));
      const seen=new Set();
      const pairs=hits.map(h=>{
        let best=.05,found=-1;
        labels.forEach(([time],i)=>{
          const delta=Math.abs(h.time-time);
          if(delta<best&&!seen.has(i)){best=delta;found=i;}
        });
        if(found>=0)seen.add(found);
        return [labels[found]?.[1]||null,h.features.map(v=>+v.toFixed(5))];
      });
      rows.push({name,person:Number(name.match(/\/P(\d+)_/)[1]),total:labels.length,pairs});
    }
    console.log(JSON.stringify(rows));
  }finally{zip.close();fs.rmSync(file,{force:true});fs.rmdirSync(temp);}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
