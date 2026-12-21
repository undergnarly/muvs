const {mean,scale}=require('./avp.json');
const {detect}=require('./analysis');

// Keep only spectral shape and decay. Relative loudness and the gap from
// the previous hit depend on the phrase and should not act as a voice ID.
function vector(hit){
  return hit.features.slice(0,56).map((v,i)=>+((v-mean[i])/scale[i]).toFixed(3));
}
function distance(a,b) {
  return Math.sqrt(a.reduce((s,v,i)=>s+(v-b[i])**2,0)/a.length);
}
function examples(pcm) {
  const hits=detect(pcm).sort((a,b)=>b.level-a.level);
  const selected=[];
  for(const h of hits){
    if(h.level<hits[0].level*.1||selected.some(x=>Math.abs(x.time-h.time)<.18))continue;
    selected.push(h);
    if(selected.length===4)break;
  }
  return selected.map(vector);
}
function identify(hit,profiles) {
  const x=vector(hit);
  const ranked=Object.entries(profiles).map(([lane,points])=>{
    const ds=points.map(p=>distance(x,p)).sort((a,b)=>a-b);
    const radii=points.map(a=>Math.min(...points.filter(b=>a!==b).map(b=>distance(a,b)))).sort((a,b)=>a-b);
    const threshold=Math.min(.97,Math.max(.43,radii[Math.floor(radii.length/2)]*1.65));
    return {lane,score:.75*ds[0]+.25*ds[1],nearest:ds[0],threshold};
  }).sort((a,b)=>a.score-b.score);
  const [best,second]=ranked;
  if(!best || best.score>best.threshold || best.score>(second?.score??.84)*.92)return null;
  return {lane:best.lane,confidence:Math.max(35,Math.round(99-48*best.nearest/best.threshold))};
}
module.exports={identify,examples};
