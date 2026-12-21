export const lanes = [
  ['kick','Kick',36,'#ff937b'],
  ['snare','Snare',38,'#c1afff'],
  ['hat','Hi-hat',42,'#7cdadd'],
  ['open','Open hat',46,'#8db9ff'],
  ['clap','Clap',39,'#f2a7cf'],
  ['rim','Rim',37,'#f6c770'],
  ['perc','Perc',75,'#b1de83'],
  ['shaker','Shaker',82,'#9ae3bf'],
  ['bass','Bass',43,'#eeb48a'],
];

export function demo(bank) {
  const samples=Object.fromEntries(lanes.map(([lane])=>[lane,bank.find(s=>s.lane===lane)?.id]));
  const notes=[];
  const add=(lane,steps,velocity)=>steps.forEach((step,i)=>notes.push({
    lane,step,offset:step%2 ? .17 : 0,velocity:velocity-(i%2?12:0),
  }));
  add('kick',[0,7,10,16,22,26],115);
  add('snare',[4,12,20,28],108);
  add('hat',[2,5,6,9,11,13,15,18,19,21,22,25,29,31],89);
  add('open',[8,14,24,30],78);
  add('clap',[12,28],71);
  add('rim',[3,23,27],75);
  add('perc',[1,17,25],63);
  return {name:'Garage · Демо',pattern:{notes,samples,bpm:132,quantize:15,bars:2,mute:[],origin:0}};
}

export const position = (note,p) => Math.max(0,note.step+note.offset*(1-p.quantize/100));
export const activeNotes = p => p.notes.filter(n=>!p.mute.includes(n.lane));

function variable(value){
  const bytes=[value&127];
  while((value>>=7)>0)bytes.unshift((value&127)|128);
  return bytes;
}
function chunk(name,data){
  const n=data.length;
  return [...Array.from(name,c=>c.charCodeAt(0)),n>>>24,n>>>16&255,n>>>8&255,n&255,...data];
}
// Standard MIDI file type 1. 480 PPQN, percussion on channel 10, identical loop ends.
export function layerNotes(layer,bpm) {
  const factor=layer.bpm/bpm/1000;
  return layer.notes.map(n=>{
    const start=(n.ms+layer.shift)*factor;
    let key=n.key;
    if(layer.kind==='bass'){
      while(key>52)key-=12;
      while(key<29)key+=12;
    }
    return {key,start,end:start+n.duration*factor};
  });
}

export function midi(pattern){
  const tracks=[];
  const length=pattern.bars*16*120;
  const period=Math.round(60000000/pattern.bpm);
  tracks.push(chunk('MTrk',[0,255,81,3,period>>16,period>>8&255,period&255,
    0,255,88,4,4,2,24,8,...variable(length),255,47,0]));
  const audible=activeNotes(pattern);
  for(const [lane,label,key] of lanes){
    const notes=audible.filter(n=>n.lane===lane);
    if(!notes.length)continue;
    const name=Array.from(label,c=>c.charCodeAt(0));
    const data=[0,255,3,name.length,...name];
    const starts=new Map();
    for(const n of notes){
      const tick=Math.round(120*position(n,pattern));
      starts.set(tick,Math.max(starts.get(tick)||0,n.velocity));
    }
    const hits=[...starts].sort(([a],[b])=>a-b);
    let cursor=0;
    hits.forEach(([tick,v],i)=>{
      const end=Math.min(tick+48,hits[i+1]?.[0]??length);
      const bass=lane==='bass';
      const pitch=bass?(pattern.samples.bass==='sub'?31:36):key;
      data.push(...variable(tick-cursor),bass?144:153,pitch,v,...variable(end-tick),bass?128:137,pitch,0);
      cursor=end;
    });
    tracks.push(chunk('MTrk',[...data,...variable(length-cursor),255,47,0]));
  }
  let channel=1;
  for(const layer of pattern.layers||[]){
    if(layer.muted||!layer.notes.length)continue;
    const data=[0,255,3,layer.kind.length,...Array.from(layer.kind,c=>c.charCodeAt(0)),0,192+channel,layer.kind==='bass'?38:81];
    let cursor=0;
    for(const n of layerNotes(layer,pattern.bpm)){
      const tick=Math.max(cursor,Math.round(n.start*pattern.bpm*8)),end=Math.min(length,Math.round(n.end*pattern.bpm*8));
      if(end<=tick)continue;
      data.push(...variable(tick-cursor),144+channel,n.key,92,...variable(end-tick),128+channel,n.key,0);
      cursor=end;
    }
    tracks.push(chunk('MTrk',[...data,...variable(length-cursor),255,47,0]));
    channel++;
  }
  return new Uint8Array([...chunk('MThd',[0,1,0,tracks.length,1,224]),...tracks.flat()]);
}

export function download(name,blob){
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

export const exercises=[
  ['kick','Кик','бум · бум · бум · бум'],
  ['hat','Хэт','ц · ц · ц · ц'],
  ['snare','Снейр','пф · пф · пф · пф'],
  ['clap','Клэп','кша · кша · кша · кша'],
  ['open','Открытый хэт','тс-с · тс-с · тс-с · тс-с'],
  ['shaker','Шейкер','ш · ш · ш · ш'],
  ['rim','Рим','ка · ка · ка · ка'],
  ['perc','Перкуссия','тук · тук · тук · тук'],
  ['bass','Бас','м-м · м-м · м-м · м-м'],
];
