// Equal power for uncorrelated material. Endpoints are genuine solos.
export function crossfade(percent){
  if(percent<=0)return [1,0];
  if(percent>=100)return [0,1];
  const angle=percent*Math.PI/200;
  return [Math.cos(angle),Math.sin(angle)];
}

// offset and steps are in sixteenths. Buffer offsets use the analysis tempo,
// output lengths the transport tempo. Never restart a short memo mid-loop.
export function referenceCue(pattern,step,steps,duration){
  const sourceBpm=pattern.sourceBpm??pattern.bpm;
  const offset=pattern.origin+step*15/sourceBpm;
  if(offset>=duration)return null;
  const rate=pattern.bpm/sourceBpm;
  return {offset,rate,length:Math.min(steps*15/pattern.bpm,(duration-offset)/rate)};
}

export function referenceSource(ctx,destination,buffer,pattern,at,step,steps){
  const cue=referenceCue(pattern,step,steps,buffer.duration);
  if(!cue)return null;
  const node=ctx.createBufferSource();
  node.buffer=buffer;
  node.playbackRate.value=cue.rate;
  const edge=ctx.createGain();
  const end=at+cue.length;
  const fade=Math.min(.003,cue.length/2);
  edge.gain.setValueAtTime(0,at);
  edge.gain.linearRampToValueAtTime(1,at+fade);
  edge.gain.setValueAtTime(1,end-fade);
  edge.gain.linearRampToValueAtTime(0,end);
  node.connect(edge).connect(destination);
  node.start(at,cue.offset);
  node.stop(end);
  return node;
}
