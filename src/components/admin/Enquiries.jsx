import React, { useEffect, useState } from 'react';
import './Audience.css';

export default function Enquiries() {
    const [inbox,setInbox] = useState(null);
    const [offset,setOffset] = useState(0);
    const [revision,refresh] = useState(0);
    const [error,setError] = useState('');
    useEffect(()=>{
        const abort = new AbortController();
        fetch('/api/enquiries?offset='+offset,{signal:abort.signal})
            .then(r=>r.ok ? r.json() : Promise.reject())
            .then(data=>{
                if (!data.rows.length && offset) setOffset(Math.max(0,offset-25));
                setInbox(data);
                setError('');
            })
            .catch(()=>{ if (!abort.signal.aborted) setError('Не удалось загрузить заявки.'); });
        return ()=>abort.abort();
    },[revision,offset]);
    async function change(row,remove=false) {
        if (remove && !window.confirm('Удалить заявку без возможности восстановления?')) return;
        try {
            const res = await fetch('/api/enquiries/'+row.id,remove ? {method:'DELETE'} :
                {method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({handled:!row.handled})});
            if (!res.ok) throw Error();
            refresh(n=>n+1);
        } catch { setError('Не удалось изменить статус. Обнови список.'); }
    }
    return <section className="aud">
        <header><h1>Заявки с сайта</h1><button onClick={()=>refresh(n=>n+1)}>Обновить</button></header>
        {error && <p role="alert">{error}</p>}
        {inbox && <>
            <p>{inbox.unread} новых · {inbox.total} всего</p>
            {inbox.rows.map(row=><article key={row.id}>
                <header><h2>{row.project}</h2><small>{row.handled ? 'Обработано' : 'Новая'} · {new Date(row.created).toLocaleString('ru')}</small></header>
                <p style={{whiteSpace:'pre-wrap',color:'white'}}>{row.message}</p>
                <a href={'mailto:'+encodeURIComponent(row.email).replace('%40','@')}>{row.email} ↗</a>
                <footer><button onClick={()=>change(row)}>{row.handled ? 'Вернуть в новые' : 'Обработано'}</button>
                    <button onClick={()=>change(row,true)}>Удалить</button></footer>
            </article>)}
            {inbox.total>25 && <footer><button disabled={!offset} onClick={()=>setOffset(offset-25)}>Назад</button>
                <button disabled={offset+25>=inbox.total} onClick={()=>setOffset(offset+25)}>Дальше</button></footer>}
        </>}
    </section>;
}
