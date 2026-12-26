import React, {useState} from 'react';
import {ArrowLeft, AudioLines, ChevronRight, CopyPlus, Folder, Link2, Pencil, Plus} from 'lucide-react';
import Modal from './Modal.jsx';
import {request, date} from '../studio.js';
import {excerpt, MAX_TITLE} from './library.js';
import {countLabel, language, versionName} from './projects.js';

export function ProjectCards({groups, open, term}) {
    return <div className="ly-gallery">{groups.map(({project,versions,updatedAt,match})=>
        <button key={project.id} className="ly-card" onClick={()=>open('project/'+project.id)}>
            <span className="ly-card-top"><Folder/>{project.bpm && <span>{project.bpm} BPM</span>}</span>
            <strong>{project.title}</strong>
            {term && match && <span className="ly-match">{match.title} · {excerpt(match.text,term)}</span>}
            <span className="ly-card-meta">{countLabel(versions.length)}<small>{date(updatedAt,true)}</small><ChevronRight/></span>
        </button>)}</div>;
}

export function VersionRow({item,open,project,duplicate,term}) {
    const name = project ? versionName(project.title,item.title) : item.title;
    const lang = language(item.text);
    return <div className="ly-item">
        <button className="ly-row" onClick={()=>open(item.id)}>
            <span><strong>{name}</strong><span>{excerpt(item.text,term)}</span>
                <small>{[date(item.updatedAt,true),lang].filter(Boolean).join(' · ')}</small>
            </span>
        </button>
        {item.rehearsal && <button className="ly-listen" title={'Репетиция · '+name}
            aria-label={'Репетиция · '+name} onClick={()=>open(item.id+'/play')}><AudioLines/></button>}
        {duplicate && <button className="ly-icon" aria-label={'Создать копию · '+name}
            title="Создать копию" onClick={duplicate}><CopyPlus/></button>}
    </div>;
}

export function ProjectDetail({group,open,back,show,hasLoose}) {
    const {project,versions} = group;
    const action = (kind,source) => show({projectAction:{kind,project,source}});
    return <article className="ly-project">
        <div className="ly-bar ly-actions">
            <button className="ly-back" onClick={back}><ArrowLeft/>Тексты</button>
            <button className="s-secondary" onClick={()=>action('details')}><Pencil/>Править проект</button>
        </div>
        <div className="ly-title"><h2>{project.title}</h2>
            {project.bpm && <span className="ly-bpm">{project.bpm} BPM</span>}
        </div>
        {project.beat && <p className="ly-beat">{project.beat}</p>}
        <div className="ly-bar ly-version-head">
            <h3>Версии <span>{versions.length}</span></h3>
            <div className="ly-tools">
                {hasLoose && <button className="s-secondary" onClick={()=>action('attach')}><Link2/>Из текстов</button>}
                <button className="s-lime" onClick={()=>show({base:{},project})}><Plus/>Новая версия</button>
            </div>
        </div>
        {!versions.length && <p className="ly-notice">Добавь первую версию текста для этого трека.</p>}
        {versions.map(item=><VersionRow {...{item,project,open}} key={item.id}
            duplicate={()=>action('duplicate',item)}/>)}
    </article>;
}

export function ProjectDialog({kind,project,source,loose,lock,cancel,done}) {
    const attach = kind==='attach', copy = kind==='duplicate';
    const initial = copy ? source.title.slice(0,MAX_TITLE-8)+' · копия' : project?.title || '';
    const [title,setTitle]=useState(initial);
    const [tempo,setTempo]=useState(String(project?.bpm ?? ''));
    const [beat,setBeat]=useState(project?.beat || '');
    const [versionId,setVersionId]=useState('');
    const [saving,setSaving]=useState(false);
    const [error,setError]=useState('');
    const bpm = tempo.trim() ? Number(tempo.trim().replace(',','.')) : null;
    const validBpm = bpm===null || (bpm>=1 && bpm<=999);
    const dirty = title!==initial || beat!==(project?.beat || '') || bpm!==(project?.bpm ?? null);
    const invalid = attach ? !versionId : !title.trim() || (!copy && (!validBpm || !dirty));
    const close=()=>{
        if (!saving && (!dirty || window.confirm('Закрыть без сохранения изменений?'))) cancel();
    };
    async function submit(e) {
        e.preventDefault();
        if (invalid || saving) return;
        setSaving(true);
        try {
            const root = '/lyrics/projects'+(project?'/'+project.id:'');
            if (attach) done(await request(root+'/versions','PUT',{versionId,revision:project.revision}));
            else if (copy) done(await request(root+'/duplicate','POST',{versionId:source.id,revision:project.revision,title}));
            else done(await request(root,project?'PUT':'POST',{title,bpm,beat,revision:project?.revision}));
        } catch(err) {setError(err.message);setSaving(false);}
    }
    const heading = attach?'Добавить из текстов':copy?'Копия версии':project?'Править проект':'Новый проект';
    return <Modal title={heading} {...{lock,close}} dirty={dirty || saving} className="ly-project-dialog">
        <form onSubmit={submit}>
            {attach ? <label>Текст без проекта
                <select required value={versionId} onChange={e=>setVersionId(e.target.value)} disabled={saving}>
                    <option value="">Выбери текст</option>
                    {loose.map(t=><option value={t.id} key={t.id}>{t.title} · {date(t.updatedAt,true)}</option>)}
                </select>
            </label> : <label>{copy?'Название копии':'Название проекта'}
                <input required name="title" placeholder="Название трека" value={title} disabled={saving}
                    maxLength={MAX_TITLE} onChange={e=>setTitle(e.target.value)}/>
            </label>}
            {copy && <small>Исходная версия останется в проекте. Копию можно править отдельно.</small>}
            {!attach && !copy && <>
                <label>Темп, BPM<input inputMode="decimal" placeholder="Необязательно" value={tempo}
                    disabled={saving} onChange={e=>setTempo(e.target.value)}/></label>
                {!validBpm && <small className="ly-error">Укажи темп от 1 до 999 BPM.</small>}
                <label>О бите<textarea rows={3} placeholder="Название бита, ритм, идеи для подачи…" value={beat}
                    disabled={saving} maxLength={1000} onChange={e=>setBeat(e.target.value)}/></label>
            </>}
            {error && <p role="alert">{error}</p>}
            <button className="s-lime" type="submit" disabled={saving || invalid}>
                {saving?'Сохраняю…':attach?'Добавить в проект':copy?'Создать копию':project?'Сохранить':'Создать проект'}
            </button>
        </form>
    </Modal>;
}
