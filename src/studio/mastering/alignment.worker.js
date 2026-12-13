// Adapted from Nikita’s MUVS A/B. Estimate delay and K-weighted energy from both channels.
'use strict';
const prints=new Map();
function analyse(key,channels,fs) {
  const pcm=channels.map(b=>new Float32Array(b)), len=pcm[0].length;
  const hop=Math.round(fs/50), fineHop=Math.round(fs/4000), blocks=Math.ceil(len/hop), waveN=Math.min(1280,Math.max(1,Math.ceil(len/32)));
  const energy=new Float64Array(blocks), fine=new Float32Array(Math.ceil(len/fineHop)), peak=new Float32Array(waveN);
  let rawPeak=0;
  const k=Math.tan(Math.PI*1681.974450955533/fs), v=Math.pow(10,3.999843853973347/20), q=.7071752369554196, m=Math.pow(v,.4996667741545416), den=1+k/q+k*k;
  const c0=(v+m*k/q+k*k)/den,c1=2*(k*k-v)/den,c2=(v-m*k/q+k*k)/den,a1=2*(k*k-1)/den,a2=(1-k/q+k*k)/den;
  const h=Math.tan(Math.PI*38.13547087602444/fs), hq=.5003270373238773, hd=1+h/hq+h*h, d1=2*(h*h-1)/hd,d2=(1-h/hq+h*h)/hd;
  for(let ch=0;ch<pcm.length;ch++){
    const p=pcm[ch];let s1=0,s2=0,s3=0,s4=0,si=0,fi=0,j=0,fj=0,en=0,sm=0,wi=0,wb=Math.ceil(len/waveN),wp=0;
    for(let i=0;i<len;i++){
      const x=p[i],abs=Math.abs(x); if(abs>wp)wp=abs;if(abs>rawPeak)rawPeak=abs;
      const y=c0*x+s1;s1=c1*x-a1*y+s2;s2=c2*x-a2*y;
      const z=y+s3;s3=-2*y-d1*z+s4;s4=y-d2*z;en+=z*z;sm+=x;
      if(++j===hop||i===len-1){energy[si++]+=en/j;en=0;j=0}
      if(++fj===fineHop||i===len-1){fine[fi++]+=sm/(fj*pcm.length);sm=0;fj=0}
      if(i+1===wb||i===len-1){if(wp>peak[wi])peak[wi]=wp;wi++;wb=Math.ceil((wi+1)*len/waveN);wp=0}
    }
  }
  const env=new Float32Array(blocks);
  for(let i=2;i<blocks;i++)env[i]=Math.max(-4,Math.min(4,Math.log(1e-9+energy[i])-Math.log(1e-9+energy[i-2])));
  prints.set(key,{env,fine,rate:fs/fineHop});
  return {energy,peak,rawPeak,duration:len/fs,step:hop/fs};
}
function coarse(a,b) {
  const small=Math.min(a.length,b.length),need=Math.min(small,Math.max(Math.min(375,small),Math.floor(small*.64)));
  const lo=need-a.length,hi=b.length-need;
  let best=-1,shift=0;
  for(let d=lo;d<=hi;d++){
    const s=Math.max(2,-d+2),e=Math.min(a.length,b.length-d)-2,step=Math.max(1,Math.floor((e-s)/240));
    let xy=0,xx=0,yy=0;
    for(let j=s;j<e;j+=step){const x=a[j],y=b[j+d];xy+=x*y;xx+=x*x;yy+=y*y}
    const score=xy/Math.sqrt(xx*yy+1e-14);
    if(score>best){best=score;shift=d}
  }
  return shift/50;
}
function fineAlign(x,y,rate,approx,radius) {
  const est=Math.round(approx*rate), span=Math.ceil(radius*rate);
  const start=Math.max(0,-est)+span+4, end=Math.min(x.length,y.length-est)-span-4;
  const w=Math.min(Math.round(.30*rate),Math.floor((end-start)/5));
  if(w<64)return {offset:0,score:0};
  const anchors=[];
  for(const ratio of [.15,.39,.62,.85]){
    const mid=Math.round(start+(end-start-w)*ratio);
    let loud=0,pick=mid;
    for(let i=Math.max(start,mid-w);i<Math.min(end-w,mid+w);i+=Math.max(1,Math.floor(w/3))){let rms=0;for(let j=0;j<w;j+=10)rms+=x[i+j]*x[i+j];if(rms>loud){loud=rms;pick=i}}
    if(loud>1e-8) anchors.push(pick);
  }
  if(!anchors.length)return {offset:0,score:0};
  let best=0,shift=est;
  for(let d=est-span;d<=est+span;d++){
    let sum=0;
    for(const p of anchors){let xx=0,yy=0,xy=0;for(let j=0;j<w;j+=2){const a=x[p+j],b=y[p+j+d];xx+=a*a;yy+=b*b;xy+=a*b}
      sum+=xy/Math.sqrt(xx*yy+1e-16)}
    const score=Math.abs(sum)/anchors.length;
    if(score>best){best=score;shift=d}
  }
  return {offset:shift/rate,score:best};
}
self.onmessage=({data:m})=>{
 try{
  if(m.type==='analyse'){
    const data=analyse(m.key,m.channels,m.fs);self.postMessage({id:m.id,data},[data.energy.buffer,data.peak.buffer]);
  }else if(m.type==='align'){
    const a=prints.get(m.base),b=prints.get(m.other);if(!a||!b)throw new Error('Нет данных для синхронизации');
    let r=fineAlign(a.fine,b.fine,a.rate,0,.028);
    if(r.score<.82){const pos=coarse(a.env,b.env);const second=fineAlign(a.fine,b.fine,a.rate,pos,.055);if(second.score>r.score)r=second}
    if(r.score<.50)r={offset:0,score:r.score,reliable:false};else r.reliable=true;
    self.postMessage({id:m.id,data:r});
  }else if(m.type==='drop'){for(const k of m.keys)prints.delete(k)}
 }catch(e){self.postMessage({id:m.id,error:e.message||String(e)})}
};
