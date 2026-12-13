import React, {useEffect,useRef,useState} from 'react';
import {Check, Circle, CircleCheck, Clock3, Download, Mic, Paperclip, Play, Send, Square, Upload, X} from 'lucide-react';
import {clock,stamp,source,versionName} from './studio';
import {analyzeBlob} from './spectrum';

function SetLink({hash,children}){
    return <a className="s-set" href={'/api/studio/sets/'+hash} title="Скачать файл проекта Live"><Download/>{children||'ALS'}</a>;
}
function MessageText({text,v,t,goto}){
    const paragraphs=String(text||'').split(/\n+|(?<=[.!?])\s+(?=(?:На |С |В |После |Проверь|Сравни|Послушай|Около |При |К |Убрал|Укоротил|Сохранил|Вместо |Мастер|Сейчас |Для ))/);
    return paragraphs.filter(Boolean).map((para,j)=><p key={j}>{para.split(/\b(\d{1,3}:[0-5]\d)\b/).map((part,i)=>{
        if(i%2===0||!v)return part;
        const [min,sec]=part.split(':').map(Number),at=min*60+sec;
        return at<v.duration?<button className="s-cue" key={i} onClick={()=>goto(v,at)}
            aria-label={'Слушать '+versionName(t,v)+' с '+part}>{part}</button>:part;
    })}</p>);
}
function Conversation({t,goto,busy,update,pause}){
    const messages=(t.notes||[]).flatMap(n=>[
        {n,date:n.date},
        ...t.versions.filter(v=>v.nightNotes?.includes(n.id)||v.id===n.review).map(v=>({n,v,date:v.uploadedAt||v.date}))
    ]).sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)||Date.parse(b.n.date)-Date.parse(a.n.date));
    const go=id=>document.getElementById(id)?.scrollIntoView({block:'center'});
    return <div className="s-conversation">
        {messages.length>0&&<div className="s-between s-thread-head"><b>Обсуждение</b><small>Сначала новые · Сингапур</small></div>}
        {messages.map(({n,v,date})=>{
            const origin=t.versions.find(x=>x.id===n.version);
            const base=v&&t.versions.find(x=>x.id===v.basedOn);
            const current=v&&v.id===n.review;
            const id=v?'reply-'+n.id+'-'+v.id:'note-'+n.id;
            const resolve=done=>update('/notes/'+n.id,'PATCH',{done});
            const reply=v?.replies?.find(r=>r.id===n.id)?.text||v?.changes;
            return <article key={id} id={id} className={'s-note s-message '+(v?'s-reply':'s-author')}>
                <div className="s-between s-message-head">
                    <b><i/>{v?'Codex':'Никита'}</b>
                    <time dateTime={date}>{stamp(date)}</time>
                </div>
                {v?<><button className="s-quote" onClick={()=>go('note-'+n.id)}>
                    <small>В ответ Никите · {stamp(n.date)}</small>
                    <span>{n.text||n.brief||'Голосовая заметка'}</span>
                </button>
                <div className="s-message-version"><strong>{base&&versionName(t,base)+' → '}{versionName(t,v)}</strong> · {v.name}</div>
                <MessageText text={reply||'Готова новая версия.'} {...{v,t,goto}}/>
                <div className="s-row s-result">
                    <button className="s-chip" onClick={()=>goto(v,0)}><Play/>Слушать {versionName(t,v)}</button>
                    {v.setHash&&<SetLink hash={v.setHash}>.als · {versionName(t,v)}</SetLink>}
                    {v.finishedAt&&<small>Сет готов · {stamp(v.finishedAt)}</small>}
                </div>
                {current&&!n.done&&<div className="s-row s-decide">
                    <button className="s-resolve" disabled={busy} onClick={()=>resolve(true)}><CircleCheck/>Принять</button>
                    <button className="s-quiet" disabled={busy} onClick={()=>resolve(false)}>Вернуть в очередь</button>
                </div>}
                {current&&n.done&&<small className="s-done">Принято Никитой</small>}
                </>:<>
                <div className="s-message-version">{origin&&n.time!=null?
                    <button className="s-at" onClick={()=>goto(origin,n.time)}><Play/>{versionName(t,origin)} · {clock(n.time)}</button>:
                    <b>{origin?versionName(t,origin):'К треку'}</b>}</div>
                <MessageText text={n.text} v={origin} {...{t,goto}}/>
                {n.media&&<audio preload="none" controls src={source(n)} onPlay={pause}/>}
                {n.brief&&<details><summary>{n.deferred?'Отложено':'План правки'}</summary><p>{n.brief}</p></details>}
                {n.question&&!n.done&&<p className="s-ask">Codex · {n.question}</p>}
                {!n.done&&t.night?.notes.includes(n.id)&&<small>В работе до {stamp(t.night.until)}</small>}
                <div className="s-row s-result">
                    {n.review&&<button className="s-quiet" onClick={()=>go('reply-'+n.id+'-'+n.review)}>К ответу ↑</button>}
                    {(n.done||!n.review)&&<button disabled={busy} onClick={()=>resolve(!n.done)} className="s-resolve">{n.done?<><CircleCheck/> Вернуть</>:<><Circle/> Закрыть</>}</button>}
                    {!n.done&&!n.review&&(n.question||n.deferred)&&<button className="s-chip" disabled={busy} onClick={()=>resolve(false)}>Вернуть в очередь</button>}
                </div>
                </>}
            </article>;
        })}
    </div>;
}
function MediaNote({file,onPlay}) {
    const preview=useRef();
    useEffect(()=>{const link=URL.createObjectURL(file);preview.current.src=link;return()=>URL.revokeObjectURL(link);},[file]);
    return <audio ref={preview} controls preload="metadata" onPlay={onPlay}/>;
}
export function Notes({t,current,time,update,busy,fail,pause,goto}) {
    const rec=useRef(),stream=useRef(),live=useRef(true),attach=useRef(),nativeCapture=useRef(),timer=useRef();
    const [value,setValue]=useState(''),[anchor,setAnchor]=useState(null),[voice,setVoice]=useState(null);
    const [recording,setRecording]=useState(false),[starting,setStarting]=useState(false),[untimed,setUntimed]=useState(false);
    const [msg,setMsg]=useState('');
    const stopMic=()=>{clearTimeout(timer.current);stream.current?.getTracks().forEach(k=>k.stop());};
    useEffect(()=>{live.current=true;return()=>{live.current=false;if(rec.current?.state==='recording')rec.current.stop();stopMic();};},[]);
    const spot=()=>({version:current&&!current.local?current.id:'',time:current&&!current.local?+time.toFixed(2):null});
    const capture=()=>{if(!anchor)setAnchor(spot());};
    function addFile(f) {
        if(!f)return;
        if(f.size>16*1024*1024){fail('Запись должна быть до 16 МБ');return;}
        capture();setVoice(f);setMsg('');
    }
    async function record() {
        if(recording){if(rec.current?.state==='recording')rec.current.stop();return;}
        capture();pause();setMsg('');setStarting(true);
        try {
            if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error();
            const mic=await navigator.mediaDevices.getUserMedia({audio:true});
            if(!live.current){mic.getTracks().forEach(tr=>tr.stop());return;}
            stream.current=mic;
            const r=new MediaRecorder(mic,{audioBitsPerSecond:96000}),chunks=[];
            rec.current=r;
            r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
            r.onstop=()=>{
                stopMic();
                if(live.current){
                    setRecording(false);
                    if(chunks.length)setVoice(new Blob(chunks,{type:r.mimeType||chunks[0].type}));
                    else setMsg('Не удалось записать звук. Попробуй ещё раз.');
                }
            };
            r.onerror=()=>{stopMic();setRecording(false);setMsg('Не удалось записать. Можно приложить файл.');};
            r.start();setRecording(true);
            timer.current=setTimeout(()=>{if(r.state==='recording')r.stop();},300000);
        }catch{stopMic();setMsg('Микрофон недоступен. Разреши доступ к нему или приложи запись из диктофона.');}
        finally{setStarting(false);}
    }
    async function send(){
        const pos=anchor||spot(),body=new FormData();
        body.set('text',value.trim());body.set('version',pos.version);
        if(pos.time!=null&&!untimed)body.set('time',String(pos.time));
        if(voice)body.set('voice',voice,'voice');
        const saved=await update('/notes','POST',body);
        if(saved){setValue('');setAnchor(null);setVoice(null);setUntimed(false);setMsg('');}
    }
    const pos=anchor||spot(),onVersion=t.versions.find(v=>v.id===pos.version);
    return <div className="s-panel">
        <div className="s-compose" data-draft={!!(value.trim()||voice||recording||starting)}>
            <div className="s-between"><button className="s-at" onClick={()=>{setAnchor(spot());setUntimed(false);}} title="Взять текущее время">
                <Clock3/>{onVersion?versionName(t,onVersion)+(untimed?'':' · '+clock(pos.time)):'К треку'}</button>
                {onVersion&&<label><input type="checkbox" checked={!untimed} onChange={e=>setUntimed(!e.target.checked)}/> Таймкод</label>}
            </div>
            <textarea aria-label="Новая заметка" placeholder="Что оставить, что изменить…" maxLength={6000} rows="2" value={value} onChange={e=>{capture();setValue(e.target.value);}} onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'&&(value.trim()||voice)&&!busy&&!recording)send();}}/>
            {voice&&<div className="s-row"><MediaNote file={voice} onPlay={pause}/><button className="s-icon" title="Убрать запись" onClick={()=>setVoice(null)}><X/></button></div>}
            <div className="s-between"><div className="s-row">
                <button className={'s-chip '+(recording?'s-recording':'')} onClick={record} disabled={starting||busy||!!voice}>{recording?<><Square/> Стоп</>:<><Mic/> Голос</>}</button>
                <button className="s-icon" disabled={recording||busy} title="Приложить запись диктофона" onClick={()=>attach.current.click()}><Paperclip/></button>
                <input type="file" accept="audio/*,.m4a,.webm" hidden ref={attach} onChange={e=>{addFile(e.target.files[0]);e.target.value='';}}/>
            </div><button className="s-lime" disabled={busy||recording||starting||(!voice&&!value.trim())} onClick={send}><Send/>Сохранить</button></div>
        </div>
        {msg&&<><p role="alert">{msg}</p>
            <input type="file" accept="audio/*" capture="user" hidden ref={nativeCapture} onChange={e=>{addFile(e.target.files[0]);e.target.value='';}}/>
            <button className="s-chip" onClick={()=>nativeCapture.current.click()}><Mic/> Запись с устройства</button></>}
        <Conversation {...{t,goto,busy,update,pause}}/>
        {t.review&&<article className="s-review"><span className="s-kicker">{t.cue!=null?'По фрагменту':'По сету Live'}</span><p>{t.review}</p></article>}
    </div>;
}
function UploadVersion({t,busy,fail,update,pick}){
    const [audio,setAudio]=useState(null),[set,setSet]=useState(null);
    async function send(e) {
        e.preventDefault();const form=e.currentTarget;
        if(!audio||!audio.name.toLowerCase().endsWith('.mp3'))return fail('Для публикации рендера нужен MP3');
        if(audio.size+(set?.size||0)>92*1024*1024||audio.size>70*1024*1024||set?.size>70*1024*1024)return fail('Максимум 70 МБ на файл и 92 МБ вместе');
        const body=new FormData(form);
        body.set('audio',audio,'audio.mp3');
        if(set){body.set('set',set,'project.als');body.set('setName',set.name);}
        const updated=await update('/versions','POST',body);
        if(updated){setAudio(null);setSet(null);form.reset();pick('A',updated.versions[0],0,false);}
    }
    return <form className="s-versionform" onSubmit={send}>
        <div className="s-row">
            <label className="s-choose"><Upload/>{audio?.name||'Выбрать MP3'}<input aria-label="MP3" type="file" accept=".mp3,audio/mpeg" onChange={e=>setAudio(e.target.files[0])}/></label>
            <label className="s-choose"><Paperclip/>{set?.name||'Приложить .als'}<input aria-label="Сет ALS" type="file" accept=".als" onChange={e=>setSet(e.target.files[0])}/></label>
        </div>
        <input name="name" maxLength="130" placeholder={'Название версии · v'+(t.versions.length+1)}/>
        <textarea name="changes" maxLength="2000" rows="2" placeholder="Что поменялось в аранжировке и звуке?"/>
        <div className="s-between"><small>MP3 до 70 МБ. Сет без сэмплов. Вместе до 92 МБ.</small>
            <button className="s-lime" disabled={busy||!audio}>{busy?'Загрузка…':'Новая версия'}</button></div>
    </form>;
}
function CompareBands({a,b,fail}){
    const [cache,setCache]=useState({}),[loading,setLoading]=useState(false);
    const one=a.spectrum||cache[a.id],two=b.spectrum||cache[b.id];
    async function compare(){
        setLoading(true);
        try{
            for(const v of [a,b]){
                if(v.spectrum||cache[v.id])continue;
                const result=await fetch(source(v),{cache:'no-store'});
                if(!result.ok)throw new Error();
                const {spectrum}=await analyzeBlob(await result.blob());
                setCache(old=>({...old,[v.id]:spectrum}));
            }
        }catch{fail('Не удалось разобрать аудио для сравнения');}
        finally{setLoading(false);}
    }
    return <details className="s-spectrum"><summary>Сравнить частотный баланс A и B</summary>
        {one&&two?<div className="s-bands">
            <small>Доля энергии в моно · A зелёный, B сиреневый</small>
            {['25–80 Гц','80–250 Гц','250 Гц–1 кГц','1–4,5 кГц','4,5–12 кГц'].map((label,i)=>
                <div key={label}><span>{label}</span><section><i><b style={{width:one[i]+'%'}}/></i><i><b style={{width:two[i]+'%'}}/></i></section>
                    <small>{one[i]} / {two[i]} %</small></div>)}
        </div>:<button className="s-chip" disabled={loading} onClick={compare}>{loading?'Считаю…':'Загрузить звук для сравнения'}</button>}
    </details>;
}
export function Versions(props){
    const {t,current,va,vb,busy,patch,pick,update}=props;
    const [confirm,setConfirm]=useState('');
    const diff=(a,b,unit)=>Number.isFinite(a)&&Number.isFinite(b)?(a>b?'+':'')+(a-b).toFixed(1)+' '+unit:'—';
    async function bind(id){
        if(await update('/versions/'+id+'/pair','POST',{revision:t.revision||0,setHash:t.setHash}))setConfirm('');
    }
    return <div className="s-panel">
        {va&&vb&&<div className="s-delta">
            <div><b>A · {versionName(t,va)}</b><small>{va.name}</small></div>
            <div><b>B · {versionName(t,vb)}</b><small>{vb.name}</small></div>
            <div><b>Разница A − B</b><small>{diff(va.duration,vb.duration,'сек')}{Number.isFinite(vb.lufs)&&' / '+diff(va.lufs,vb.lufs,'LU')}</small></div>
        </div>}
        {va&&vb&&<CompareBands a={va} b={vb} fail={props.fail}/>}
        <UploadVersion {...props}/>
        {t.setHash&&<div className="s-snapshot"><div><b>Снимок Live {t.live}</b><p>{t.setName} · {stamp(t.setDate)}</p><small>Сет на момент описи. Связь с ранними MP3 требует проверки.</small></div><SetLink hash={t.setHash}/></div>}
        {t.versions.map(v=><article key={v.id} className={'s-version '+(v===current?'on':'')}>
            <div className="s-between"><span className="s-row"><b>{versionName(t,v)}</b>{stamp(v.date)}{v.id===t.preferred&&<small>Основная</small>}</span>
                <div className="s-row">{['A','B'].map(k=><button key={k} className={'s-chip '+((k==='A'?va:vb)===v?'lit':'')} disabled={k==='B'&&v===va} onClick={()=>pick(k,v)}>{k}</button>)}</div></div>
            <h4>{v.name}</h4>
            {v.basedOn&&<small>Основа · {versionName(t,t.versions.find(x=>x.id===v.basedOn))}{v.finishedAt&&' · Работа завершена '+stamp(v.finishedAt)}</small>}
            <p>{clock(v.duration)} · {v.lufs??'—'} LUFS-I · {v.origin} · {v.check}</p>
            {v.changes&&<p>{v.changes}</p>}
            <div className="s-row"><a className="s-set" href={source(v)} download={v.name+'.mp3'}><Download/> MP3</a>
                {v.setHash&&<SetLink hash={v.setHash}>{v.pairedByOwner?'ALS подтверждён':'ALS этой версии'}</SetLink>}
                {t.setHash&&!v.setHash&&<button className="s-chip" disabled={busy} onClick={()=>setConfirm(v.id)}>Связать со снимком</button>}
                {v.candidateHash&&!v.setHash&&<small>Дата близка к снимку</small>}
                {t.preferred!==v.id&&<button className="s-chip" disabled={busy} onClick={async()=>{if(await patch({preferred:v.id}))pick('A',v);}}>Сделать основной</button>}
            </div>
            {confirm===v.id&&!v.setHash&&<div className="s-review">
                <p>Это рендер из «{t.setName}» от {stamp(t.setDate)}? Подтверждай только после сверки с Live. Пара сохранится в истории.</p>
                <div className="s-row"><button className="s-chip" onClick={()=>setConfirm('')}>Отмена</button><button disabled={busy} className="s-lime" onClick={()=>bind(v.id)}>Подтвердить пару</button></div>
            </div>}
        </article>)}
    </div>;
}
function Confirm({busy,done}){
    return <button disabled={busy} className="s-lime"><Check/>{done?'Сохранено':'Сохранить'}</button>;
}
export function Structure({t,patch,busy,seek}){
    const [done,setDone]=useState(false);
    const [original,setOriginal]=useState(null);
    const marks=t.markers||[];
    async function save(e){
        e.preventDefault();
        if(original!==null&&original!==(t.structure||'')&&!window.confirm('План уже изменён на другом устройстве. Заменить его этим текстом?'))return;
        if(await patch({structure:e.target.elements.structure.value})){setOriginal(null);setDone(true);}
    }
    return <form className="s-panel s-fields" data-draft={original!==null} onChange={()=>{setDone(false);setOriginal(original??t.structure??'');}} onSubmit={save}>
        {marks.length?<><h3>Метки из Live</h3><div className="s-row">{marks.map((m,i)=><button type="button" className="s-chip" key={i} onClick={()=>seek(m.seconds)}>{clock(m.seconds)} · {m.name}</button>)}</div>
            <p>Время рассчитано от начала основного участка. Границы рендера могут отличаться.</p></>:<p>В основном участке нет меток Live.</p>}
        <label>План аранжировки<textarea name="structure" rows="7" maxLength={12000} defaultValue={t.structure||''} placeholder={'0:00  Вступление\n0:32  Первая тема\n1:04  Переход и смена грува'}/></label>
        <Confirm busy={busy} done={done}/>
    </form>;
}
export function Details({t,current:v,patch,busy}){
    const [done,setDone]=useState(false);
    const [original,setOriginal]=useState(null);
    const snapshot=JSON.stringify([t.workingTitle||t.name,t.finalTitle,t.key,t.bpm,t.tags]);
    const save=async e=>{
        e.preventDefault();const p=Object.fromEntries(new FormData(e.currentTarget));
        p.bpm=p.bpm?Number(p.bpm):null;
        if(original!==null&&snapshot!==original&&!window.confirm('Данные трека изменились на другом устройстве. Заменить их этой версией?'))return;
        if(await patch(p)){setOriginal(null);setDone(true);}
    };
    const specs=[['Длина MP3',v&&clock(v.duration)],['LUFS-I',v?.lufs],['Пик отсчётов',v?.peak!=null?v.peak+' dBFS':null],['Битрейт',v?.bitrate&&v.bitrate+' кбит/с'],['Частота',v?.sampleRate&&v.sampleRate+' Гц'],['Каналы',v?.channels],['Live',t.live],['Дорожки с клипами',t.channels],['Клипы',t.clips],['Такты при 4/4',t.bars],['Время работы',t.activeSeconds!=null?Math.floor(t.activeSeconds/3600)+' ч '+Math.floor(t.activeSeconds/60%60)+' м':null],['Пути к проверке',t.missing]];
    return <div className="s-panel"><form className="s-fields" key={t.id} data-draft={original!==null} onSubmit={save} onChange={()=>{setOriginal(original??snapshot);setDone(false);}}>
        <div className="s-row"><label>Рабочее название<input name="workingTitle" maxLength="120" defaultValue={t.workingTitle||t.name} required/></label>
            <label>Финальное название<input name="finalTitle" maxLength="120" defaultValue={t.finalTitle} placeholder="Пока не выбрано"/></label></div>
        <div className="s-row"><label>BPM<input type="number" name="bpm" min="1" max="999" step="any" defaultValue={t.bpm??''}/></label>
            <label>Тональность<input name="key" maxLength="30" defaultValue={t.key} placeholder="Например, F minor"/></label></div>
        <label>Жанры и теги<input name="tags" maxLength="300" defaultValue={t.tags} placeholder="UKG, dub, breaks…"/></label>
        <Confirm busy={busy} done={done}/>
    </form>
    <dl className="s-spec">{specs.filter(([,value])=>value!=null).map(([k,value])=><div key={k}><dt>{k}</dt><dd>{value}</dd></div>)}</dl>
    {v?.spectrum&&<div className="s-bands"><h4>Энергия по полосам · моно</h4>{['25–80 Гц','80–250 Гц','250 Гц–1 кГц','1–4,5 кГц','4,5–12 кГц'].map((name,i)=><div key={i}><span>{name}</span><i><b style={{width:v.spectrum[i]+'%'}}/></i><small>{v.spectrum[i]}%</small></div>)}</div>}
    {t.plugins?.length>0&&<details><summary>Плагины из сета · {t.plugins.length}</summary><p>{t.plugins.join(' · ')}</p></details>}
    </div>;
}
