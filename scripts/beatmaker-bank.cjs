// Build a private, portable bank outside the public site and source control.
// node scripts/beatmaker-bank.cjs <Ableton Imported folder> <new private bank directory>
const fs=require('node:fs');
const path=require('node:path');
const {decode}=require('../server/beatmaker/audio');
const {detect}=require('../server/beatmaker/analysis');
const [source,destination]=process.argv.slice(2);
const groups={
  kick:['Kick',1,3,5,8,11,14,17,21],
  snare:['Snare',1,2,3,4,5,6,7,8,9],
  hat:['Hat',1,4,6,8,12,16,20,24,28],
  open:['OpenHat',1,4,6,9,12,15,17],
  perc:['Perc',1,3,5,7,9],
  rim:['Rimshot',1,4,7,10,13],
};
async function main(){
  if(!destination)throw Error('Expected source and output directories');
  fs.mkdirSync(destination,{mode:0o700});
  const samples=[];
  async function add(lane,name,file) {
    const id=lane+'-'+String(1+samples.filter(s=>s.lane===lane).length).padStart(2,'0');
    const wav=path.join(source,file+'.wav');
    const pcm=await decode(wav,'audio/wav',4);
    const hit=detect(pcm)[0];
    if(!hit)throw Error('Silent one-shot: '+file);
    fs.copyFileSync(wav,path.join(destination,id+'.wav'),fs.constants.COPYFILE_EXCL);
    samples.push({id,lane,name,tone:hit.tone.map(v=>+v.toFixed(4))});
  }
  for(const [lane,[prefix,...numbers]] of Object.entries(groups)){
    for(const n of numbers) {
      const name=prefix+'_'+String(n).padStart(2,'0');
      await add(lane,'GHST '+String(n).padStart(2,'0'),'GS_GHST_'+name);
    }
  }
  await add('clap','GHST Snap','GS_GHST_Snap');
  for(const n of [1,3,4,6])await add('clap','KDR3 0'+n,'KDR3_Clap_0'+n);
  await add('shaker','Lex 04','Lex Shaker 4');
  for(const [id,hz,decay] of [['sub',49,.3],['pluck',65.41,.13]]){
    const pcm=new Float32Array(16000);
    for(let i=0;i<pcm.length;i++){
      const t=i/16000;
      pcm[i]=Math.min(1,i/105,(16000-i)/300)*Math.exp(-t/decay)*
        (.75*Math.sin(t*2*Math.PI*hz)+.18*Math.sin(t*4*Math.PI*hz));
    }
    fs.writeFileSync(path.join(destination,id+'.wav'),require('../server/beatmaker/audio').preview(pcm));
    samples.push({id,lane:'bass',name:id==='sub'?'Sub G1':'Pluck C2',tone:detect(pcm)[0].tone});
  }
  fs.writeFileSync(path.join(destination,'bank.json'),JSON.stringify(samples));
  console.log(samples.length,'one-shots');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
