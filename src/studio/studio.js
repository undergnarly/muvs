import {analyzeBlob} from './spectrum';
export const statuses = {listen:'Послушать',maybe:'В резерв',develop:'Развивать',mix:'Сведение',ready:'Готово',shelve:'Отложить'};
export const priorities = {high:'Высокий',normal:'Обычный',low:'Низкий'};
export const pad = n => String(n).padStart(2,'0');
export const clock = n => Number.isFinite(n) ? Math.floor(n/60)+':'+pad(Math.floor(n)%60) : '—';
export const date = (d, year=true) => d ? new Date(d).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:year?'2-digit':undefined,timeZone:'Asia/Singapore'}) : 'С сайта';
export const stamp = d => d ? date(d)+' · '+new Date(d).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Singapore'}) : 'На сайте';
export const primary = t => t?.versions.find(v=>v.id===t.preferred) || t?.versions[0];
export const versionName = (t,v) => v?.local ? 'REF' : v?'v'+pad(t.versions.length-t.versions.findIndex(i=>i.id===v.id)):'—';
export const openNotes = t => (t.notes||[]).filter(n=>!n.done);
export const source = v => v.local || '/api/studio/media/'+v.media;
export async function request(path='',method='GET',data) {
    const body=data instanceof FormData?data:data==null?undefined:JSON.stringify(data);
    const res=await fetch('/api/studio'+path,{method, body,cache:'no-store',headers:{
        'X-Muvs-Studio':'1',...(body && typeof body==='string'?{'Content-Type':'application/json'}:{})
    }});
    if(res.status===401){window.dispatchEvent(new Event('studio-expired'));throw new Error('Войди снова');}
    const v=await res.json().catch(()=>null);
    if(!res.ok||!v)throw Object.assign(new Error(v?.error||'Нет ответа от студии. Повтори позже.'),{status:res.status});
    return v;
}
export async function reference(file) {
    const analysis=await analyzeBlob(file);
    return {id:'local',local:URL.createObjectURL(file),name:file.name,...analysis};
}
