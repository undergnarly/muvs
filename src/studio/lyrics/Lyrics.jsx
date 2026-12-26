import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, AudioLines, Check, Copy, Download, FileUp, Flag, FolderPlus, Languages, MessageSquare, Pencil, Plus, Search, Type} from 'lucide-react';
import {request} from '../studio.js';
import {excerpt, fold, inspectFiles, MAX_TEXT, MAX_TITLE} from './library';
import Rehearsal from './Rehearsal.jsx';
import Modal from './Modal.jsx';
import LineEditor from './LineEditor.jsx';
import {collection} from './projects.js';
import {ProjectCards, ProjectDetail, ProjectDialog, VersionRow} from './ProjectViews.jsx';
import './lyrics.css';

function Editor({base, project, done, cancel, lock}) {
    const [title,setTitle] = useState(base.title || '');
    const [text,setText] = useState(base.text || '');
    const [saving,setSaving] = useState(false);
    const [error,setError] = useState(null);
    const dirty = text !== (base.text || '') || title !== (base.title || '');
    const invalid = !title.trim() || !text.trim() || title.length>MAX_TITLE || text.length>MAX_TEXT;
    const close = () => {
        if (!saving && (!dirty || window.confirm('Закрыть без сохранения изменений?'))) cancel();
    };
    async function save(copy = false) {
        if (saving || invalid) return;
        setSaving(true);
        const updating = base.id && !copy;
        try {
            const result = updating ?
                await request('/lyrics/'+base.id,'PUT',{title,text,revision:base.revision}) :
                await request('/lyrics','POST',{title:copy?title.slice(0,170)+' · копия':title,text,projectId:project?.id});
            done(result);
        } catch (err) { setError(err); setSaving(false); }
    }
    return <Modal title={base.id?'Править текст':project?'Новая версия':'Новый текст'} {...{close,lock}} dirty={dirty || saving}>
        <form onSubmit={e=>{e.preventDefault();save();}}>
            <input name="title" aria-label="Название" placeholder={project?'Название версии':'Название'} required maxLength={MAX_TITLE}
                disabled={saving} value={title} onChange={e=>setTitle(e.target.value)}/>
            <textarea name="text" aria-label="Текст песни" placeholder="Напиши или вставь текст…" required
                disabled={saving} value={text} onChange={e=>setText(e.target.value)}/>
            {base.rehearsal && <small>Эти изменения останутся в тексте. Чтобы исправить и репетицию, нажми на отдельную строку в режиме чтения.</small>}
            {error && <p role="alert">{error.message}</p>}
            <div className="ly-bar">
                {error?.status===409 ?
                    <button className="s-secondary" type="button" disabled={saving||invalid} onClick={()=>save(true)}>Сохранить копию</button> :
                    <small className={text.length>MAX_TEXT?'ly-error':''}>{text.length.toLocaleString('ru')} / 80 000</small>}
                <button type="submit" className="s-lime" disabled={saving || invalid || !dirty}>{saving?'Сохраняю…':'Сохранить'}</button>
            </div>
        </form>
    </Modal>;
}

function ImportFiles({entries,done,cancel,lock}) {
    const [progress,setProgress] = useState(null);
    const [skips,setSkips] = useState(new Set());
    const [report,setReport] = useState(null);
    const valid = entries.filter(x=>x.doc && !skips.has(x));
    const close = () => { if (report) done(report.saved); else if (progress===null) cancel(); };
    async function submit() {
        if (!valid.length || progress!==null) return;
        const saved=[], errors=[];
        setProgress(0);
        for (const row of valid) {
            try {
                const {item}=await request('/lyrics','POST',row.doc);
                saved.push(item);
            } catch (err) {
                errors.push({name:row.name,error:err.message});
                if (err.status===401 || !err.status) break;
            }
            setProgress(saved.length+errors.length);
        }
        if (errors.length) setReport({saved,errors});
        else done(saved);
    }
    return <Modal title="Импорт текстов" {...{lock, close}} dirty={progress!==null && !report}>
        {report?<p>Сохранено {report.saved.length} из {valid.length}. Остальные файлы можно выбрать ещё раз.</p>:
            <p>Один файл — один текст. Название берётся из имени файла. Из LRC и SRT загрузятся слова без таймкодов.</p>}
        <div className="ly-files">{(report?.errors || entries).map((entry,i)=>
            <label key={i}>{entry.doc && <input type="checkbox" checked={!skips.has(entry)} disabled={progress!==null}
                onChange={() => {const s=new Set(skips);if(s.has(entry)) s.delete(entry); else s.add(entry);setSkips(s);}}/>}
                <span>{entry.name}<small>{entry.error || excerpt(entry.doc.text)}</small></span>
            </label>)}</div>
        {report || !valid.length ? <button className="s-secondary" onClick={close}>Закрыть</button> :
            <button className="s-lime" onClick={submit} disabled={progress!==null}>
                {progress===null?'Добавить ('+valid.length+')':'Сохраняю '+progress+' из '+valid.length}</button>}
    </Modal>;
}

function Reader({item,edit,editLine,back,play,rhythm,project}) {
    const [large,setLarge]=useState(false);
    const [translated,setTranslated]=useState(true);
    const [filter,setFilter]=useState(null);
    const annotations=Object.values(item.annotations || {});
    const hasRu=annotations.some(row=>row.ru);
    const pending=annotations.filter(row=>row.needsEdit===true).length;
    const kept=annotations.filter(row=>row.needsEdit===false).length;
    const filtered=filter!==null && (filter ? pending : kept)>0;
    let number=0;
    const [copy,setCopy]=useState('');
    const timer=useRef(null);
    useEffect(()=>()=>clearTimeout(timer.current),[]);
    const copyText=async()=>{
        try { await navigator.clipboard.writeText(item.text); setCopy('Скопировано'); }
        catch { setCopy('Выдели текст и скопируй вручную'); }
        clearTimeout(timer.current);
        timer.current=setTimeout(()=>setCopy(''),2300);
    };
    function download(){
        const a=document.createElement('a');
        a.href=URL.createObjectURL(new Blob([item.text],{type:'text/plain;charset=utf-8'}));
        a.download=item.title.replace(/[\\/:*?"<>|]/g,'-')+'.txt';
        a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),15000);
    }
    return <article className="ly-reader">
        <div className="ly-bar ly-actions">
            <button className="ly-back" onClick={back}><ArrowLeft/>{project?'Версии':'Тексты'}</button>
            <button className="ly-icon" title="Крупный шрифт" aria-pressed={large} onClick={()=>setLarge(!large)}><Type/></button>
            <button className="ly-icon" title="Копировать" onClick={copyText}>{copy==='Скопировано'?<Check/>:<Copy/>}</button>
            <button className="ly-icon" title="Скачать TXT" onClick={download}><Download/></button>
            <button className="s-secondary" onClick={edit}><Pencil/>Править</button>
        </div>
        {copy&&<div className="ly-feedback" role="status">{copy}</div>}
        <div className="ly-title">
            <h2>{item.title}</h2>
            <div className="ly-tools">
                {item.rehearsal&&<button className="s-lime" onClick={play}><AudioLines/>Репетиция</button>}
                <button className={item.rehearsal?'s-secondary':'s-lime'} aria-label="Открыть ритм" onClick={rhythm}><AudioLines/>Ритм</button>
                {hasRu&&<button className="s-secondary" aria-pressed={translated} onClick={()=>setTranslated(!translated)}>
                    <Languages/>Перевод</button>}
            </div>
        </div>
        {(kept+pending)>0&&<div className="ly-tools ly-review" aria-label="Показать отмеченные строки">
            {kept>0&&<button className="s-secondary ly-keep" aria-pressed={filter===false} onClick={()=>setFilter(filter===false?null:false)}>
                <Check/>Оставить · {kept}</button>}
            {pending>0&&<button className="s-secondary ly-pending" aria-pressed={filter===true} onClick={()=>setFilter(filter===true?null:true)}>
                <Flag/>Переписать · {pending}</button>}
        </div>}
        <div className={'ly-lines'+(large?' ly-big':'')}>{item.text.split(/\r?\n/).map((line,i)=>{
            if (!line.trim()) return filtered ? null : <div key={i} className="ly-space"/>;
            if (/^\[.{1,100}\]$/.test(line.trim())) return filtered ? null : <b key={i}>{line.trim().slice(1,-1)}</b>;
            const n=++number, mark=item.annotations?.[i];
            if (filtered && mark?.needsEdit!==filter) return null;
            return <button key={i} type="button" className="ly-verse" onClick={()=>editLine(i,n)}
                aria-haspopup="dialog" title={'Править строку '+n}>
                <span><span>{line}</span>
                    {translated&&mark?.ru&&<span className="ly-ru" lang="ru">{mark.ru}</span>}
                    {mark?.needsEdit===true&&<span className="ly-flag"><Flag/>Переписать</span>}
                    {mark?.needsEdit===false&&<span className="ly-flag ly-kept"><Check/>Оставить</span>}
                </span>
                {mark?.note?<MessageSquare className="ly-has-note" aria-label="Есть заметка"/>:<Pencil aria-hidden="true"/>}
            </button>;
        })}</div>
    </article>;
}

export default function Lyrics({lock}) {
    const [items,setItems]=useState(null);
    const [projects,setProjects]=useState([]);
    const [route,setRoute]=useState(()=>location.hash.slice(1));
    const [query,setQuery]=useState('');
    const [notice,setNotice]=useState('');
    const [error,setError]=useState('');
    const [modal,setModal]=useState(null);
    const [reading,setReading]=useState(false);
    const input=useRef(null), generation=useRef(0);
    const load=useCallback(async()=>{
        const index=++generation.current;
        try {
            const result=await request('/lyrics');
            if(index===generation.current){setItems(result.items);setProjects(result.projects||[]);setError('');}
        } catch(err){ if(index===generation.current)setError(err.message); }
    },[]);
    useEffect(()=>{
        const sync=()=>{setRoute(location.hash.slice(1)); window.scrollTo(0,0);};
        const refresh=()=>{if(!document.hidden && !modal)load();};
        const start=setTimeout(refresh,0);
        window.addEventListener('hashchange',sync);
        document.addEventListener('visibilitychange',refresh);
        return ()=>{clearTimeout(start);window.removeEventListener('hashchange',sync);document.removeEventListener('visibilitychange',refresh);};
    },[load,modal]);
    function go(path,replace=false) {
        const url=location.pathname+location.search+(path?'#'+path:'');
        if (replace) history.replaceState(null,'',url);
        else history.pushState(null,'',url);
        setRoute(path);
        window.scrollTo(0,0);
    }
    function imported(saved){
        setModal(null);
        if(!saved.length) return;
        generation.current++;
        setItems(old=>[...saved.slice().reverse(), ...old.filter(item=>!saved.some(x=>x.id===item.id))]);
        setQuery('');setError('');
        setNotice('Добавлено текстов — '+saved.length);
        go('',true);
    }
    function done({project,item}) {
        generation.current++;
        setModal(null);setError('');setNotice('');setQuery('');
        if(project) setProjects(old=>[project,...old.filter(p=>p.id!==project.id)]);
        if(item) setItems(old=>[item,...old.filter(t=>t.id!==item.id)]);
        const next=item?item.id:'project/'+project.id;
        go(next,next===route);
    }
    function updateLine(saved) {
        generation.current++;
        setItems(old=>old.map(t=>t.id===saved.id ? saved : t));
        setError('');
        setModal(null);
    }
    async function pick(e){
        const files=Array.from(e.target.files);
        e.target.value='';
        if(!files.length)return;
        setReading(true);
        try {setModal({entries:await inspectFiles(files,items)});}
        finally {setReading(false);}
    }
    const [id,mode]=route.split('/');
    const {groups,loose,allGroups,allLoose}=useMemo(()=>collection(items||[],projects,query),[items,projects,query]);
    const group=id==='project'?allGroups.find(g=>g.project.id===mode):null;
    const item=id?items?.find(x=>x.id===id):null;
    const project=item?projects.find(p=>p.versionIds.includes(id)):null;
    const play=()=>go(item.id+'/play');
    const back=()=>go(project?'project/'+project.id:'',true);
    const cancel=()=>setModal(null);
    return <main className={'ly-main'+(id?' ly-open':'')}>
        {!id && <section className="ly-library" aria-label="Библиотека текстов">
            <div className="ly-bar"><h1>Тексты</h1>
                <button className="s-lime" disabled={!items||reading} onClick={()=>setModal({projectAction:{kind:'new'}})}>
                    <FolderPlus/>Новый проект</button></div>
            <div className="ly-library-tools">
            <label className="ly-search"><Search/><input type="search" aria-label="Поиск по названию или строке" value={query}
                onChange={e=>setQuery(e.target.value)} placeholder="По треку, версии или строке"/></label>
            <input ref={input} type="file" accept=".txt,.md,.srt,.lrc,text/plain,text/markdown,application/x-subrip" multiple hidden onChange={pick}/>
            <button className="s-secondary" disabled={!items||reading} onClick={()=>setModal({base:{}})}><Plus/>Новый текст</button>
            <button className="s-secondary" disabled={!items||reading} title="TXT, MD, LRC, SRT" onClick={()=>input.current.click()}><FileUp/>{reading?'Читаю файлы…':'Загрузить файлы'}</button>
            </div>
            {notice && <p role="status">{notice}</p>}
            {items&&!groups.length&&!loose.length&&<p>{fold(query)?'Совпадений нет. Попробуй другую строку.':'Создай проект для версий трека или загрузи тексты из файлов.'}</p>}
            {groups.length>0&&<><h3>Проекты <span>{groups.length}</span></h3>
                <ProjectCards groups={groups} open={go} term={fold(query)}/></>}
            {loose.length>0&&<><h3>Без проекта <span>{loose.length}</span></h3>
                {loose.map(t=><VersionRow item={t} key={t.id} open={go} term={fold(query)}/>)}</>}
        </section>}
        {error&&<div className="ly-alert" role="alert">{error}<button className="s-secondary" onClick={load}>Обновить</button></div>}
        {!items&&!error&&<p className="ly-notice">Загружаю тексты…</p>}
        {id&&items&&!item&&!group&&<div className="ly-notice">{id==='project'?'Проект не найден.':'Текст не найден.'}<button className="s-secondary" onClick={back}>Все тексты</button></div>}
        {group&&<ProjectDetail group={group} open={go} back={back} show={setModal} hasLoose={!!allLoose.length}/>}
        {item&&<Reader key={item.id} item={item} back={back} play={play} rhythm={()=>go(item.id+'/rhythm')} project={project} edit={()=>setModal({base:item,project})}
            editLine={(index,number)=>setModal({line:{item,index,number}})}/>}
        {item&&(mode==='rhythm'||(item.rehearsal&&mode==='play'))&&<Rehearsal key={'rehearsal-'+item.id} item={item}
            initialRhythm={mode==='rhythm'} bpm={project?.bpm} onClose={()=>go(item.id,true)} onSaved={updateLine} onConflict={load} lock={lock}/>}
        {modal?.line&&<LineEditor {...modal.line} done={updateLine} onConflict={load} {...{cancel,lock}}/>}
        {modal?.base&&<Editor base={modal.base} project={modal.project} {...{done,cancel,lock}}/>}
        {modal?.projectAction&&<ProjectDialog {...modal.projectAction} loose={allLoose} {...{done,cancel,lock}}/>}
        {modal?.entries&&<ImportFiles entries={modal.entries} done={imported} {...{cancel,lock}}/>}
    </main>;
}
