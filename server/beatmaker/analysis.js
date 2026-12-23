// 16 kHz mono. A 16 ms Hann window moves in 5 ms hops.
// Pool bins by frequency before measuring changes so pitched releases don't retrigger.
const edges = [2,3,5,7,10,14,20,27,36,48,62,78,100,128];
const bins = edges.length;
const band = Array.from({length:128},(_,i)=>edges.findIndex(end=>i<end));
const rev = Array.from({length:256},(_,i)=>parseInt(i.toString(2).padStart(8,'0').split('').reverse().join(''),2));
const cos = rev.map((_,i)=>Math.cos(i*Math.PI/128));
const sin = rev.map((_,i)=>Math.sin(i*Math.PI/128));
function spectrum(pcm) {
  const frames = [], x = new Float64Array(256), y = new Float64Array(256);
  for(let p=0;p<pcm.length;p+=80) {
    for(let j=0;j<256;j++) x[rev[j]]=(pcm[p+j-128]||0)*(1-cos[j])/2;
    y.fill(0);
    for(let size=1;size<256;size*=2) {
      for(let block=0;block<256;block+=size*2) {
        for(let j=0;j<size;j++) {
          const a=block+j, b=a+size, k=j*128/size;
          const r=x[b]*cos[k]+y[b]*sin[k], i=y[b]*cos[k]-x[b]*sin[k];
          x[b]=x[a]-r; y[b]=y[a]-i; x[a]+=r; y[a]+=i;
        }
      }
    }
    const f=new Float32Array(bins);
    for(let j=1;j<128;j++) f[band[j]]+=x[j]*x[j]+y[j]*y[j];
    frames.push(f);
  }
  return frames;
}
const sum = a => a.reduce((s,x)=>s+x,0);
const quantile = (a,p) => [...a].sort((x,y)=>x-y)[Math.floor((a.length-1)*p)]||0;
function describe(frames, i, end=i+44) {
  const pooled=(a,b)=>{
    const s=new Float32Array(bins);
    for(let t=Math.max(i+a,0);t<Math.min(frames.length,i+b,end);t++)
      for(let k=0;k<bins;k++) s[k]+=frames[t][k];
    return s;
  };
  const first=pooled(-1,5),body=pooled(5,16),tail=pooled(16,44);
  const full=pooled(-1,44), power=sum(full)+1e-12;
  const log = v=>Math.log(1e-6+v/power);
  const features=[...first,...body,...tail,...full].map(log);
  // Contrast to the previous 55 ms and decay distinguish breaths and secondary peaks.
  const before=pooled(-12,-1);
  features.push(log(sum(before)),log(sum(first)),log(sum(body)),log(sum(tail)));
  for(const t of [-6,-3,0,3,6,9,12,16,20,24,32,40])features.push(log(sum(pooled(t,t+3))));
  const tone=[sum(full.slice(0,4)),sum(full.slice(4,8)),sum(full.slice(8)),sum(tail)].map(v=>Math.sqrt(v/power));
  return {features,tone,level:Math.sqrt(power)};
}

function detect(pcm) {
  const frames=spectrum(pcm);
  const novelty=frames.map((f,i)=>{
    let v=0;
    for(let k=0;k<bins;k++) {
      const previous=Math.max(frames[i-3]?.[k]||0,frames[i-5]?.[k]||0,frames[i-8]?.[k]||0);
      v+=Math.max(0,Math.sqrt(f[k])-1.2*Math.sqrt(previous));
    }
    return v;
  });
  const peak=Math.max(0,...novelty);
  if(peak<.03)return [];
  const floor=Math.max(.012,peak*.019,quantile(novelty,.5)*3.2);
  const onsets=[];
  for(let i=0;i<frames.length;i++){
    const v=novelty[i];
    if(v<floor || v<Math.max(...novelty.slice(Math.max(0,i-9),i+10))) continue;
    const local=novelty.slice(Math.max(0,i-35),i+30);
    if(v<quantile(local,.5)*3+quantile(local,.9)*.36)continue;
    let start=i;
    while(start>0 && start>i-5 && novelty[start-1]>v*.15)start--;
    const last=onsets.at(-1);
    if(last && start-last.start<14) {
      if(last.v>=v)continue;
      onsets.pop();
    }
    onsets.push({start,v});
  }
  const hits=onsets.map(({start},i)=>({
    time:start/200,...describe(frames,start,onsets[i+1]?.start)
  }));
  const loud=quantile(hits.map(h=>h.level),.94)||1;
  return hits.map((h,i)=>{
    const ratio=h.level/loud;
    const prev=onsets[i-1];
    const speed=prev?Math.min(.5,h.time-hits[i-1].time):.5;
    h.features.push(Math.log(ratio+.0001), Math.log(onsets[i].v/peak), Math.log(speed));
    return {...h,velocity:Math.min(127,Math.round(32+86*Math.sqrt(ratio)))};
  });
}

// Fit a straight 16th grid. Prefer common half/double-time interpretations
// when the recording has only a few attacks. Keep the original residual on every hit.
function tempo(hits) {
  if(hits.length<3)return 130;
  let best=Infinity,chosen=130;
  for(let bpm=65;bpm<=185;bpm++){
    let cost=.09*Math.abs(Math.log(bpm/126));
    let pairs=0,loss=0;
    for(let i=1;i<hits.length;i++){
      for(let j=Math.max(0,i-8);j<i;j++){
        const delta=(hits[i].time-hits[j].time)*bpm/15;
        if(delta>35)continue;
        const nearest=Math.round(delta);
        loss+=Math.min(.36,Math.abs(delta-nearest))+(nearest%2 ? .04 : 0)+(nearest%4 ? .02 : 0);
        pairs++;
      }
    }
    cost+=loss/Math.max(1,pairs);
    if(cost<best){best=cost;chosen=bpm;}
  }
  return chosen;
}
function arrange(hits,bpm,origin=hits[0]?.time||0) {
  bpm=bpm||tempo(hits);
  const notes=hits.map(({time,lane,velocity,confidence})=>{
    const raw=(time-origin)*bpm/15, step=Math.max(0,Math.round(raw));
    return {lane,step,velocity,offset:Math.round((raw-step)*1000)/1000,confidence};
  });
  return {origin,bpm,sourceBpm:bpm,notes,bars:1+Math.floor((notes.at(-1)?.step||0)/16)};
}
function match(hits,bank) {
  const samples={};
  for(const lane of new Set(bank.map(s=>s.lane))){
    const all=bank.filter(s=>s.lane===lane);
    const frequent=all.filter(s=>s.group==='frequent'&&s.uses>0);
    const options=frequent.length?frequent:all;
    const group=hits.filter(h=>h.lane===lane);
    // Mean distance keeps the frequency preference independent of take length.
    // Similar hits lean towards the most reused sound. Preserve the old
    // nearest-timbre rule for bass and banks without a personal selection.
    const most=frequent.reduce((n,s)=>Math.max(n,s.uses),0);
    const score=s=>{
      const distance=sum(group.map(h=>sum(s.tone.map((x,k)=>(x-h.tone[k])**2))));
      return distance/Math.max(1,group.length)+(most ? .07*(1-Math.sqrt(s.uses/most)) : 0);
    };
    samples[lane]=options.map(s=>[s.id,score(s)]).sort((a,b)=>a[1]-b[1])[0][0];
  }
  return samples;
}
module.exports={detect,describe,spectrum,arrange,match};
