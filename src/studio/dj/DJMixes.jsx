import React,{useEffect,useMemo,useRef,useState} from 'react';
import {AudioLines,Check,ChevronDown,Copy,Download,FileUp,ListMusic,Plus,RotateCcw,Settings2,X} from 'lucide-react';
import {request} from '../studio';
import {identity,libraryOf,move,position,selected,nextReview,timeline,uid,unpack} from './model';
import {Player} from './Audition';
import {useDeck} from './useDeck';
import Order,{Arc} from './Order';
import Inspector from './Inspector';
import Forms from './Forms';
import './dj.css';

export default function DJMixes({db,collection,lock}){
    const [data,receive]=useState(null);
    const [mixId,choose]=useState(location.hash.slice(1));
    const [slotId,select]=useState('');
    const [busy,progress]=useState('');
    const [modal,form]=useState(null);
    const [error,fail]=useState('');
    const [retry,offer]=useState(null);
    const [mode,view]=useState('options');
    const [drawer,open]=useState(false);
    const [undo,remember]=useState(null);
    const list=useRef(null),writing=useRef(false);
    const deck=useDeck();
    const cid=collection?.id;
    const visible=data?.mixes.filter(m=>!cid||m.collection===cid)||[];
    const mix=visible.find(m=>m.id===mixId)||visible[0];
    const summary=useMemo(()=>mix?timeline(mix):null,[mix]);
    const rows=summary?.rows||[];
    const row=rows.find(r=>r.s.id===slotId)||rows.find(r=>!r.s.locked&&!r.s.needsMore)||rows[0];
    const {catalog,waves}=useMemo(()=>{
        const lib=libraryOf(db,data?.mixes||[],mix?.collection||cid);
        for(const a of data?.assets||[])lib.waves.set(a.media,a.wave);
        return lib;
    },[db,data,cid,mix?.collection]);

    useEffect(()=>{
        let gone=false;
        request('/dj').then(d=>{if(!gone)receive(d);}).catch(e=>{if(!gone)fail(e.message);});
        return ()=>{gone=true;};
    },[]);
    useEffect(()=>{
        lock(!!busy);
        if(!busy)return;
        const warn=e=>{e.preventDefault();e.returnValue='';};
        window.addEventListener('beforeunload',warn);
        return ()=>{lock(false);window.removeEventListener('beforeunload',warn);};
    },[busy,lock]);
    useEffect(()=>{
        if(!drawer)return;
        const key=e=>{if(e.key==='Escape'&&!document.querySelector('.dj-dialog[open]'))open(false);};
        window.addEventListener('keydown',key);
        return ()=>window.removeEventListener('keydown',key);
    },[drawer]);

    function edit(next){
        if(writing.current)return;
        fail('');form(next);
    }
    function reveal(id){
        requestAnimationFrame(()=>{
            const root=list.current;
            const item=root&&Array.from(root.children).find(e=>e.dataset.pos===id);
            if(item&&root){
                const y=item.getBoundingClientRect().top-root.getBoundingClientRect().top;
                if(y<0||y+item.offsetHeight>root.clientHeight)root.scrollTop+=y-root.clientHeight/2+item.offsetHeight/2;
            }
        });
    }
    function focus(id,scroll=false){
        if(deck.comparing)deck.stop();
        select(id);view('options');open(true);
        if(scroll)reveal(id);
    }
    function switchMix(id){
        deck.stop();choose(id);select('');remember(null);open(false);view('options');
        history.replaceState(null,'',location.pathname+location.search+'#'+id);
        if(list.current)list.current.scrollTop=0;
    }
    async function run(fn){
        if(writing.current)return;
        writing.current=true;
        progress('Сохраняю…');fail('');offer(null);
        try{await fn();}
        catch(e){fail(e.message||'Не удалось сохранить');}
        finally{writing.current=false;progress('');}
    }
    async function persist(next,{unlock,focusId,historyEntry=true}={}){
        let saved;
        try{saved=await request('/dj/'+encodeURIComponent(next.id),'PUT',{mix:next,unlock});}
        catch(e){
            if(next.revision>0)offer({next,unlock});
            throw e;
        }
        receive(old=>({...old,mixes:[saved,...old.mixes.filter(a=>a.id!==saved.id)]}));
        form(null);
        if(saved.id!==mix?.id)switchMix(saved.id);
        else remember(historyEntry&&!unlock?mix:null);
        if(focusId)focus(focusId,true);
        if(deck.track&&!saved.slots.some(s=>s.choices.some(c=>c.media===deck.track.media)))deck.stop();
    }
    function save(next,options){return run(()=>persist(next,options));}
    function replace(s){return {...mix,slots:mix.slots.map(x=>x.id===s.id?s:x)};}
    function update(s){
        const old=mix.slots.find(a=>a.id===s.id);
        return save(replace(s),{historyEntry:old.locked===s.locked});
    }
    function finishSlot(s){
        const next=nextReview(mix.slots,s.id);
        return run(async()=>{
            await persist(replace(s),{historyEntry:!s.locked,focusId:next||s.id});
            deck.stop();
            if(!next)open(false);
        });
    }
    function take(s,choice){
        return finishSlot({...s,pick:choice.id,locked:true,needsMore:false});
    }
    function requestMore(s){
        if(s.locked)return;
        if(s.needsMore)return update({...s,needsMore:false});
        return finishSlot({...s,needsMore:true});
    }
    function changeLock(s){
        if(s.locked)edit({kind:'unlock',slot:s,choice:selected(s)});
        else update({...s,locked:true,needsMore:false});
    }
    function reorder(from,to){
        if(from===to||to<0||to>=rows.length)return;
        const id=rows[from].s.id;
        select(id);
        save({...mix,slots:move(mix.slots,from,to)}).then(()=>reveal(id));
    }
    async function upload(file){
        const body=new FormData();
        body.append('audio',file,'recording');
        const result=await request('/dj/media','POST',body);
        receive(old=>old.assets.some(a=>a.media===result.media)?old:{...old,assets:[...old.assets,result]});
        return result;
    }
    async function place(c,id){
        const a={...c,id:uid()};
        const s=mix.slots.find(x=>x.id===id);
        if(s){
            if(s.choices.some(x=>identity(x)===identity(a)))throw Error('Этот вариант уже есть на позиции');
            await persist(replace({...s,choices:[...s.choices,a]}),{focusId:id});
        }else{
            const added=position(a);
            await persist({...mix,slots:[...mix.slots,added]},{focusId:added.id});
        }
    }
    function append(c,id){return run(()=>place(c,id));}
    function drop(key,id){
        const c=catalog.find(a=>identity(a)===key);
        if(c)append(c,id==='end'?'':id);
    }
    function copy(m){
        const name=(m.name.slice(0,90)+' · копия');
        save({...m,name,id:uid(),revision:0});
    }
    function commit(record,file){
        const {kind,choice,slot:s}=modal;
        run(async()=>{
            if(kind==='mix')return persist(record.id?record:{...record,id:uid(),revision:0});
            if(kind==='slot')return persist(replace(record));
            if(kind==='unlock')return persist(replace({...s,locked:false}),{unlock:s.id});
            if(kind==='remove'){
                if(!choice){
                    const slots=mix.slots.filter(a=>a.id!==s.id);
                    return persist({...mix,slots},{focusId:slots[Math.min(row.i,slots.length-1)]?.id});
                }
                const choices=s.choices.filter(a=>a.id!==choice.id);
                return persist(replace({...s,choices,pick:s.pick===choice.id?choices[0].id:s.pick}));
            }
            let c=record;
            if(file){
                progress('Загружаю аудио…');
                const a=await upload(file);
                c={...c,source:'dj',media:a.media,duration:a.duration};
            }
            if(choice)return persist(replace({...s,choices:s.choices.map(a=>a.id===choice.id?c:a)}));
            return place(c,s?.id);
        });
    }
    function importFile(file){
        run(async()=>{
            const next=await unpack(file,new Set(data.assets.map(a=>a.media)),upload,progress);
            const original=db.collections.find(a=>a.id===next.collection);
            progress('Сохраняю микс…');
            return persist({...next,collection:cid||original?.id||''});
        });
    }
    if(!data)return <main className="dj dj-empty">{error?<><p>{error}</p><button className="dj-btn" onClick={()=>location.reload()}>Обновить</button></>:'Открываю миксы…'}</main>;
    const search=()=>{view('find');open(true);};
    const create=()=>edit({kind:'mix',newMix:true});
    const importBtn=<button className="dj-btn" onClick={()=>edit({kind:'import'})} disabled={!!busy}><FileUp/>Импорт</button>;
    const createBtn=<button className="dj-btn dj-accent" onClick={create} disabled={!!busy}><Plus/>Новый микс</button>;
    return <main className={'dj'+(drawer?' dj-open':'')}>
        <div className="dj-title">
            <div className="dj-name">
                <span className="dj-eyebrow"><ListMusic/>DJ-МИКСЫ</span>
                {mix?<label className="dj-select"><h1>{mix.name}</h1><ChevronDown/>
                    <select aria-label="Выбрать микс" disabled={!!busy} value={mix.id} onChange={e=>switchMix(e.target.value)}>
                        {visible.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
                    </select></label>:<h1>{collection?.name||'Все релизы'}</h1>}
            </div>
            {mix&&<div className="dj-tools">
                <button className="dj-icon" title="Настроить микс" onClick={()=>edit({kind:'mix'})}><Settings2/></button>
                <button className="dj-icon" title="Сделать копию" onClick={()=>copy(mix)} disabled={!!busy}><Copy/></button>
                <button className="dj-icon" title="Отменить действие" disabled={!undo||!!busy} onClick={()=>save({...undo,revision:mix.revision},{historyEntry:false})}><RotateCcw/></button>
            </div>}
            <span role="status" className="dj-saved">{busy||(mix&&!error?<><Check/>Сохранено</>:'')}</span>
            {mix&&<div className="dj-tools dj-global">
                {importBtn}<button className="dj-btn" onClick={()=>edit({kind:'export'})}><Download/>Экспорт</button>{createBtn}
            </div>}
        </div>
        {error&&!modal&&<div className="dj-alert" role="alert">{error}
            {retry&&<><button className="dj-btn" onClick={()=>save(retry.next,{unlock:retry.unlock})}>Повторить</button>
                <button className="dj-btn" onClick={()=>copy(retry.next)}>Сохранить копию</button></>}
            <button className="dj-btn" onClick={()=>location.reload()}>Обновить</button>
            <button className="dj-icon" title="Закрыть" onClick={()=>fail('')}><X/></button></div>}
        <audio {...deck.bindings}/>
        {!mix?<section className="dj-empty"><AudioLines/><h2>Собери DJ-микс</h2>
            <p>Выбирай треки из Studio, добавляй гостей и сравнивай несколько вариантов для каждого места в сете.</p>
            <div className="dj-flex">{createBtn}{importBtn}</div>
            {cid&&data.mixes.length>0&&<a href="/admin/studio/dj?release=all">Открыть все миксы · {data.mixes.length}</a>}
        </section>:<>
            <Arc summary={summary} mix={mix} current={row?.s.id} focus={focus}/>
            {deck.track&&!drawer&&<section className="dj-mobile-player"><Player deck={deck} waves={waves}/></section>}
            <div className="dj-work">
                <Order {...{rows,deck,focus,reorder,changeLock,list,search,drop}} current={row?.s.id} busy={!!busy} add={()=>edit({kind:'track'})}/>
                <button className="dj-shade" aria-label="К сету" onClick={()=>open(false)}/>
                <Inspector {...{row,rows,mix,deck,waves,edit,reorder,update,append,take,requestMore,changeLock,mode,view}} busy={!!busy} library={catalog} back={()=>open(false)}/>
            </div>
        </>}
        {modal&&<Forms {...{modal,db,commit,importFile,busy,error}} mix={modal.newMix?null:mix} scope={collection} close={()=>{form(null);if(!retry)fail('');}}/>}
    </main>;
}
