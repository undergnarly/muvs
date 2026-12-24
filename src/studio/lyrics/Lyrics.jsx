import React, {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {ArrowLeft, AudioLines, Check, ChevronRight, Copy, Download, FileUp, Pencil, Plus, Search, Type, X} from 'lucide-react';
import {request, date} from '../studio';
import {excerpt, fold, inspectFiles, MAX_TEXT, MAX_TITLE} from './library';
import Rehearsal from './Rehearsal.jsx';
import './lyrics.css';

function Modal({title, children, close, lock, dirty}) {
    const dialog = useRef(null);
    useLayoutEffect(() => {
        const el = dialog.current;
        el.showModal();
        lock(true);
        return () => { el.close(); lock(false); };
    }, [lock]);
    useEffect(() => {
        if (!dirty) return;
        const warn = e => { e.preventDefault(); e.returnValue = true; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    return <dialog className="ly-modal" aria-label={title} ref={dialog}
        onCancel={e => {e.preventDefault(); close();}}>
        <div className="ly-bar"><h2>{title}</h2>
            <button className="ly-icon" aria-label="Закрыть" onClick={close}><X/></button>
        </div>{children}
    </dialog>;
}

function Editor({base, done, cancel, lock}) {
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
            const {item} = updating ?
                await request('/lyrics/'+base.id,'PUT',{title,text,revision:base.revision}) :
                await request('/lyrics','POST',{title:copy?title.slice(0,170)+' · копия':title,text});
            done(item);
        } catch (err) { setError(err); setSaving(false); }
    }
    return <Modal title={base.id?'Править текст':'Новый текст'} {...{close,lock}} dirty={dirty || saving}>
        <form onSubmit={e=>{e.preventDefault();save();}}>
            <input name="title" aria-label="Название" placeholder="Название" required maxLength={MAX_TITLE}
                disabled={saving} value={title} onChange={e=>setTitle(e.target.value)}/>
            <textarea name="text" aria-label="Текст песни" placeholder="Напиши или вставь текст…" required
                disabled={saving} value={text} onChange={e=>setText(e.target.value)}/>
            {base.rehearsal && <small>В репетиции останутся слова и таймкоды исходного дубля.</small>}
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

function Reader({item,edit,back,play}) {
    const [large,setLarge]=useState(false);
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
            <button className="ly-back" onClick={back}><ArrowLeft/>Тексты</button>
            <button className="ly-icon" title="Крупный шрифт" aria-pressed={large} onClick={()=>setLarge(!large)}><Type/></button>
            <button className="ly-icon" title="Копировать" onClick={copyText}>{copy==='Скопировано'?<Check/>:<Copy/>}</button>
            <button className="ly-icon" title="Скачать TXT" onClick={download}><Download/></button>
            <button className="s-secondary" onClick={edit}><Pencil/>Править</button>
        </div>
        {copy&&<div className="ly-feedback" role="status">{copy}</div>}
        <div className="ly-title">
            <h2>{item.title}</h2>
            {item.rehearsal&&<button className="s-lime" onClick={play}><AudioLines/>Репетиция</button>}
        </div>
        <div className={'ly-lines'+(large?' ly-big':'')}>{item.text.split(/\r?\n/).map((line,i)=>
            /^\[.{1,100}\]$/.test(line.trim()) ? <b key={i}>{line.trim().slice(1,-1)}</b> : <div key={i}>{line||'\u00a0'}</div>
        )}</div>
    </article>;
}

export default function Lyrics({lock}) {
    const [items,setItems]=useState(null);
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
            if(index===generation.current){setItems(result.items);setError('');}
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
    function add(saved,imported=false){
        setModal(null);
        if(!saved.length) return;
        generation.current++;
        setItems(old=>[...saved.slice().reverse(), ...old.filter(item=>!saved.some(x=>x.id===item.id))]);
        setQuery('');setError('');
        setNotice(imported?'Добавлено текстов — '+saved.length:'');
        go(imported?'':saved[0].id, saved[0].id===route);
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
    const term=fold(query);
    const visible=(items||[]).filter(t=>!term||fold(t.title+' '+t.text).includes(term));
    const item=id?items?.find(x=>x.id===id):visible[0];
    const play=()=>go(item.id+'/play');
    const back=()=>go('',true);
    const cancel=()=>setModal(null);
    return <main className={'ly-main'+(id?' ly-open':'')}>
        <section className="ly-library" aria-label="Библиотека текстов">
            <div className="ly-bar"><h1>Тексты {items&&<span>{items.length}</span>}</h1>
                <button className="s-lime" disabled={!items||reading} onClick={()=>setModal({base:{}})}><Plus/>Новый текст</button></div>
            <label className="ly-search"><Search/><input type="search" aria-label="Поиск по названию или строке" value={query}
                onChange={e=>setQuery(e.target.value)} placeholder="По названию или строке"/></label>
            <input ref={input} type="file" accept=".txt,.md,.srt,.lrc,text/plain,text/markdown,application/x-subrip" multiple hidden onChange={pick}/>
            <button className="ly-upload" disabled={!items||reading} onClick={()=>input.current.click()}><FileUp/>{reading?'Читаю файлы…':'Загрузить файлы'}<small>TXT, MD, LRC, SRT</small></button>
            {notice && <p role="status">{notice}</p>}
            {items&&!visible.length&&<p>{term?'Совпадений нет. Попробуй другую строку.':'Вставь первый текст или выбери несколько файлов сразу.'}</p>}
            {visible.map(t=><div className={'ly-item'+(item===t?' active':'')} key={t.id}>
                <button className="ly-row" onClick={()=>go(t.id,!!id)}>
                    <span><strong>{t.title}</strong><span>{excerpt(t.text,term)}</span><small>{date(t.updatedAt)}</small></span>
                    {!t.rehearsal&&<ChevronRight/>}
                </button>
                {t.rehearsal&&<button className="ly-listen" title={'Репетиция · '+t.title} onClick={()=>go(t.id+'/play')}><AudioLines/></button>}
            </div>)}
        </section>
        {error&&<div className="ly-alert" role="alert">{error}<button className="s-secondary" onClick={load}>Обновить</button></div>}
        {!items&&!error&&<p className="ly-notice">Загружаю тексты…</p>}
        {id&&items&&!item&&<div className="ly-notice">Текст не найден.<button className="s-secondary" onClick={back}>Все тексты</button></div>}
        {item&&<Reader key={item.id} item={item} back={back} play={play} edit={()=>setModal({base:item})}/>}
        {item?.rehearsal&&mode==='play'&&<Rehearsal item={item} onClose={()=>go(item.id,true)}/>}
        {modal?.base&&<Editor base={modal.base} done={t=>add([t])} {...{cancel,lock}}/>}
        {modal?.entries&&<ImportFiles entries={modal.entries} done={list=>add(list,true)} {...{cancel,lock}}/>}
    </main>;
}
