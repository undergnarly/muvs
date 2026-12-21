const {parentPort,workerData}=require('node:worker_threads');
const model=require('./avp.json');
const {detect,arrange,match}=require('./analysis');

// AVP trained classes. Claps and rim variations can also be assigned by hand.
function classify({features,...hit}) {
  const {mean,scale,w,b,out,bias}=model;
  const layer=(x,weights,offset)=>offset.map((v,j)=>x.reduce((a,z,k)=>a+z*weights[k][j],v));
  const hidden=layer(features.map((v,i)=>(v-mean[i])/scale[i]),w,b).map(Math.tanh);
  const logits=layer(hidden,out,bias);
  const max=Math.max(...logits.slice(0,4));
  if(Math.exp(logits[4]-max)/logits.reduce((s,v)=>s+Math.exp(v-max),0)>=.62)return null;
  logits.pop();
  const lane=['kick','snare','hat','open'][logits.indexOf(max)];
  const confidence=Math.round(100/logits.reduce((s,v)=>s+Math.exp(v-max),0));
  return {...hit,lane,confidence};
}
const {identify}=require('./personal');
const {pcm,bpm,bank,click,profiles}=workerData;
if(workerData.kind){
  const notes=workerData.kind==='voice'?[]:require('./melody')(pcm);
  const level=pcm.reduce((v,x)=>Math.max(Math.abs(x),v),0);
  parentPort.postMessage({notes,level});
}else{
const hits=detect(pcm).map(h=>{
  const personal=identify(h,profiles);
  return personal?{...h,...personal,personal:true}:classify(h);
}).filter(Boolean);
const samples=match(hits,bank);
const peaks=[];
for(let i=0;i<pcm.length;i+=160) {
  let v=0;
  for(let j=i;j<Math.min(i+160,pcm.length);j++)v=Math.max(v,Math.abs(pcm[j]));
  peaks.push(Math.min(255,Math.round(255*v)));
}
const origin=click?0:hits[0]?.time||0;
const detected=hits.map(({time,lane,velocity,confidence,personal})=>({time,lane,velocity,confidence,personal}));
parentPort.postMessage({peaks,detected,pattern:{...arrange(detected,bpm,origin),samples,mute:[],quantize:0,layers:[]}});
}
