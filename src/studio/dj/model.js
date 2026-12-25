export const uid=()=>crypto.randomUUID();
export const blank=()=>({id:uid(),artist:'',title:'',key:'',bpm:0,energy:0,seek:0,duration:0,source:'',media:'',url:'',reference:'',note:''});
export const position=c=>({id:uid(),pick:c.id,choices:[c],bars:64,locked:false,mood:'',note:''});
export const selected=s=>s?.choices.find(c=>c.id===s.pick);
export const identity=c=>c.media||[c.artist,c.title].join('/').toLowerCase().trim();
export const stamp=n=>[Math.floor(Math.round(n)/60),Math.round(n)%60].map(v=>String(v).padStart(2,'0')).join(':');
export const audioUrl=c=>c?.media?'/api/studio/'+(c.source==='dj'?'dj/':'')+'media/'+c.media:'';
export const safeUrl=v=>/^https?:\/\//i.test(v||'')?v:undefined;
export const artistKey=c=>c.artist.trim().toLowerCase();

export function timeline(mix) {
    let time=0,unknown=false;
    const artists=new Set();
    const rows=mix.slots.map((s,i)=>{
        const c=selected(s), artist=artistKey(c), duplicate=artists.has(artist)&&artist!=='muvs';
        artists.add(artist);
        const tempo=s.tempo||mix.bpm;
        const length=s.bars?s.bars*240/tempo:c.duration*(c.bpm||tempo)/tempo;
        const row={s,i,c,tempo,time,length,duplicate,unknown};
        if(!length)unknown=true;
        time+=length;
        return row;
    });
    return {rows,time,unknown};
}

export function nextReview(slots,id){
    const i=slots.findIndex(s=>s.id===id);
    const remaining=i<0?slots:[...slots.slice(i+1),...slots.slice(0,i)];
    return remaining.find(s=>!s.locked&&!s.needsMore)?.id;
}

export function move(items,from,to) {
    const result=[...items];
    if(from<0||to<0||from>=items.length||to>=items.length)return items;
    result.splice(to,0,...result.splice(from,1));
    return result;
}

export function libraryOf(db,mixes,collection) {
    const map=new Map(), waves=new Map();
    const tracks=[...db.tracks].sort((a,b)=>Number(b.collection===collection)-Number(a.collection===collection));
    for(const t of tracks) for(const [index,v] of t.versions.entries()) {
        if(!v.media)continue;
        const release=db.collections.find(r=>r.id===t.collection)?.name;
        const title=t.finalTitle||t.name||t.workingTitle||v.name;
        for(const item of [v,v.masterPreview].filter(a=>a?.media)) {
            const name=title+' · v'+(t.versions.length-index)+(item===v?'':' · Master');
            const c={...blank(),id:item.media,artist:'MUVS',title:name.slice(0,220),source:'studio',
                media:item.media,duration:Number(item.duration)||0,bpm:parseFloat(t.bpm)||0,key:String(t.key||''),
                note:[release,v.name].filter(Boolean).join(' · ')};
            map.set(identity(c),c);
            waves.set(item.media,item.wave||[]);
        }
    }
    for(const m of mixes) for(const s of m.slots) for(const c of s.choices) {
        if(!map.has(identity(c)))map.set(identity(c),c);
    }
    return {catalog:[...map.values()],waves};
}

function harmonic(key) {
    if(key.includes('?'))return '';
    return key.toLowerCase().match(/\b(?:1[0-2]|[1-9])[md]\b/)?.[0]||key.toLowerCase().trim();
}
export function matches(c,target,tempo) {
    const labels=[];
    let score=0;
    if(target && artistKey(c)===artistKey(target)) {score+=5;labels.push('артист');}
    if(target && harmonic(c.key) && harmonic(c.key)===harmonic(target.key)){score+=4;labels.push('тональность');}
    if(target?.energy && c.energy && Math.abs(c.energy-target.energy)<=1){score+=2;labels.push('энергия');}
    if(c.bpm && Math.abs(c.bpm-tempo)<=tempo*.04){score+=2;labels.push('темп');}
    return {score,labels};
}

export function download(name,data,type='text/plain') {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'}));
    a.download=name.replace(/[\\/:*?"<>|]/g,'_');
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}

export function tracklist(mix) {
    const {rows,time,unknown}=timeline(mix);
    return [mix.name+' · '+tempoLabel(mix)+' BPM · '+(unknown?'≈ ':'')+stamp(time),'',
        ...rows.map(({s,c,time,unknown})=>(unknown?'~':'')+stamp(time)+'  '+
            (s.needsMore?'[Искать ещё 3] '+s.mood:c.artist+' — '+c.title))].join('\r\n');
}

// A package starts with a 4-byte LE length, UTF-8 manifest, then sequential
// audio blobs. Slice one file at a time. Retrying reuses uploaded hashes.
export async function unpack(file,assets,upload,progress) {
    let mix;
    if(file.name.toLowerCase().endsWith('.json')){
        if(file.size>1500000)throw Error('Слишком большой JSON');
        mix=JSON.parse(await file.text());
    } else {
        const n=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
        if(n>1500000||n+4>file.size)throw Error('Повреждён заголовок DJ-микса');
        const doc=JSON.parse(await file.slice(4,n+4).text());
        if(doc.format!=='muvsdj-1'||!Array.isArray(doc.audio)||doc.audio.length>250)throw Error('Неверный формат микса');
        mix=doc.mix;
        let offset=4+n;
        for(const [i,item] of doc.audio.entries()){
            if(!Number.isInteger(item.bytes)||item.bytes<=0||item.bytes>96*1024*1024||
                item.bytes+offset>file.size||!/^[0-9a-f]{64}$/.test(item.hash))throw Error('Повреждены данные аудио');
            progress('Загрузка аудио · '+(i+1)+' / '+doc.audio.length);
            if(!assets.has(item.hash)) {
                const result=await upload(file.slice(offset,offset+item.bytes));
                if(result.media!==item.hash)throw Error('Ошибка проверки аудио');
            }
            offset+=item.bytes;
        }
    }
    if(!mix?.name||!Array.isArray(mix.slots))throw Error('Выбери файл микса MUVS');
    return {...mix,id:uid(),revision:0};
}

export function tempoLabel(mix) {
    const bpms=mix.slots.map(s=>s.tempo||mix.bpm);
    const min=Math.min(...bpms),max=Math.max(...bpms);
    return !bpms.length?String(mix.bpm):min===max?String(min):min+'–'+max;
}

export function confirmedList(mix){
    const rows=timeline(mix).rows.filter(r=>r.s.locked);
    return [mix.name+' · Подтверждено '+rows.length+' / '+mix.slots.length,'',
        ...rows.map(({c,i,time,tempo,unknown})=>[String(i+1).padStart(2,'0'),(unknown?'~':'')+stamp(time),
            c.artist+' — '+c.title,(c.bpm||'—')+' → '+tempo+' BPM',c.key].join('  '))].join('\r\n');
}

export function transition(from,to){
    const wheel=c=>/^(1[0-2]|[1-9])([AB])$/i.exec(c.key?.trim());
    const a=wheel(from),b=wheel(to);
    if(!a||!b)return 'На слух';
    const delta=Math.abs(+a[1]-b[1]);
    return !delta||([1,11].includes(delta)&&a[2].toUpperCase()===b[2].toUpperCase())?'По кругу':'Через ударные';
}
