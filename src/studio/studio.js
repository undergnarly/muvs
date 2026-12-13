export const statuses = {listen:'Послушать',maybe:'В резерв',develop:'Развивать',mix:'Сведение',ready:'Готово',shelve:'Отложить'};
export const priorities = {high:'Высокий',normal:'Обычный',low:'Низкий'};
export const pad = n => String(n).padStart(2,'0');
export const clock = n => Number.isFinite(n) ? Math.floor(n/60)+':'+pad(Math.floor(n)%60) : '—';
export const date = (d, year=true) => d ? new Date(d).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:year?'2-digit':undefined,timeZone:'Asia/Singapore'}) : 'С сайта';
export const stamp = d => d ? date(d)+' · '+new Date(d).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Singapore'}) : 'На сайте';
export const primary = t => t?.versions.find(v=>v.id===t.preferred) || t?.versions[0];
export const versionName = (t,v) => v?.local ? 'REF' : v?'v'+pad(t.versions.length-t.versions.findIndex(i=>i.id===v.id)):'—';
export const openNotes = t => (t.notes||[]).filter(n=>!n.done);
export const uuid = () => crypto.randomUUID();
export const source = v => v.local || '/api/studio/media/'+v.media;
export async function request(path='',method='GET',data) {
    const body=data instanceof FormData?data:data==null?undefined:JSON.stringify(data);
    const res=await fetch('/api/studio'+path,{method, body,cache:'no-store',headers:{
        'X-Muvs-Studio':'1',...(body && typeof body==='string'?{'Content-Type':'application/json'}:{})
    }});
    if(res.status===401){window.dispatchEvent(new Event('studio-expired'));throw new Error('Войди снова');}
    const v=await res.json().catch(()=>null);
    if(!res.ok||!v)throw new Error(v?.error||'Нет ответа от студии. Повтори позже.');
    return v;
}
export async function fileHash(file) {
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
}
// Local references stay on this device. Low-resolution envelope for scrubbing.
export async function reference(file) {
    if(file.size>130*1024*1024)throw new Error('Референс больше 130 МБ');
    const ctx=new AudioContext();
    try{
        const data=await ctx.decodeAudioData(await file.arrayBuffer());
        const samples=data.getChannelData(0), stride=Math.max(1,Math.floor(samples.length/480));
        const peaks=Array.from({length:480},(_,i)=>{
            let p=0;
            for(let j=i*stride;j<(i+1)*stride;j+=3)p=Math.max(p,Math.abs(samples[j]));
            return p;
        });
        const peak=Math.max(.001,...peaks);
        return {id:'local',local:URL.createObjectURL(file),name:file.name,duration:data.duration,wave:peaks.map(n=>Math.round(100*(n/peak)**.64))};
    }finally{await ctx.close();}
}
