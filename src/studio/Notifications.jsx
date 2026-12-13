import React,{useRef,useState} from 'react';
import {Bell,CheckCheck,ChevronRight,X} from 'lucide-react';
import {pad,request,stamp,versionName} from './studio';

export default function Notifications({tracks,openVersion,receive,fail}){
    const dialog=useRef(null);
    const [saving,setSaving]=useState(false);
    const entries=tracks.flatMap(t=>t.versions.filter(v=>v.uploadedAt).map(v=>({t,v})))
        .sort((a,b)=>b.v.uploadedAt.localeCompare(a.v.uploadedAt));
    const unread=entries.filter(row=>!row.v.seenAt);
    async function mark(rows){
        const items=rows.map(({t,v})=>({track:t.id,version:v.id}));
        try{
            setSaving(true);
            receive(await request('/notifications','PATCH',{items}));
        }catch(e){fail(e.message);}
        finally{setSaving(false);}
    }
    function select(row){
        dialog.current.close();
        if(openVersion(row.t,row.v)&&!row.v.seenAt)mark([row]);
    }
    return <>
        <button className={'s-icon s-bell'+(unread.length?' lit':'')} title="Уведомления" aria-haspopup="dialog"
            aria-label={'Уведомления, непрочитанных '+unread.length} onClick={()=>dialog.current.showModal()}>
            <Bell/>{unread.length>0&&<b>{unread.length>99?'99+':unread.length}</b>}
        </button>
        <dialog ref={dialog} className="s-inbox" aria-labelledby="updates-title"
            onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
            <section>
                <div className="s-between"><h2 id="updates-title">Уведомления</h2>
                    <button className="s-icon" onClick={()=>dialog.current.close()} aria-label="Закрыть уведомления"><X/></button></div>
                <div className="s-between s-inbox-meta"><small>Новых · {unread.length}</small>
                    {unread.length>0&&<button disabled={saving} onClick={()=>mark(unread)}><CheckCheck/>Прочитать все</button>}</div>
                <div className="s-feed">
                    {!entries.length&&<p>Здесь появятся новые версии и описания правок.</p>}
                    {entries.map(row=>{
                        const {t,v}=row,label=t.finalTitle||t.workingTitle||t.name;
                        return <button key={t.id+'/'+v.id} className={'s-notice'+(!v.seenAt?' unread':'')} onClick={()=>select(row)}>
                            <span className="s-between"><span className="s-kicker">{!v.seenAt&&<i/>}{v.seenAt?'Версия':'Новая версия'} {versionName(t,v)}</span>
                                <small>{stamp(v.uploadedAt)}</small></span>
                            <strong>{pad(t.number)} · {v.name?.startsWith(label)?v.name:label+(v.name?' · '+v.name:'')}</strong>
                            {v.changes&&<span className="s-preview">{v.changes}</span>}
                            <span className="s-open-version">{v.nightNotes?.length?'К заметкам и ответам':'Открыть версию'}<ChevronRight/></span>
                        </button>;
                    })}
                </div>
            </section>
        </dialog>
    </>;
}
