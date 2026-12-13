import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Check,ChevronDown,ChevronRight,Download,EyeOff,Headphones,LogOut,Music2,Plus,RotateCcw,Search,Trophy,UploadCloud,X} from 'lucide-react';
import {clock,pad,request,stamp} from '../studio';
import Duel from './Duel';
import './mastering.css';

const title=t=>t.finalTitle||t.workingTitle||t.name;
const base=id=>'/mastering/'+id;
const audio=(id,key)=>'/api/studio'+base(id)+'/audio/'+key;
const errorText=e=>e instanceof TypeError?'Проверь соединение и повтори попытку':e.message;
const details=(n,one,few,many)=>n+' '+(n%10===1&&n%100!==11?one:n%10>=2&&n%10<5&&(n%100<10||n%100>20)?few:many);
function RecordArt(){
    return <svg className="m-art" viewBox="0 0 330 142" aria-hidden="true">
        <defs><linearGradient id="m-sheen" x1="0" y1="0" x2="1" y2="0"><stop stopColor="#d9ff5c"/><stop offset="1" stopColor="#9787ff"/></linearGradient></defs>
        {Array.from({length:33},(_,i)=><ellipse key={i} cx={85+i*5.05} cy={71} rx={49+19*Math.sin(i*.2)} ry={69}
            transform={'rotate('+(-37+i*2.3)+' '+(85+i*5.05)+' 71)'} fill="none" stroke="url(#m-sheen)" opacity={.56+i*.012}/>)}
    </svg>;
}
async function upload(id,file,lossless,tick){
    const path=base(id)+'/upload';
    const {key}=await request(path,'POST',{name:file.name,lossless,size:file.size});
    const url=path+'/'+key;
    let offset=0;
    while(offset<file.size){
        const blob=file.slice(offset,offset+4*1024*1024,'application/octet-stream');
        const r=await fetch('/api/studio'+url+'/part?at='+offset,{
            method:'POST',body:blob,cache:'no-store',headers:{'X-Muvs-Studio':'1','Content-Type':'application/octet-stream'}});
        if(r.status===401)window.dispatchEvent(new Event('studio-expired'));
        if(!r.ok)throw Error('Загрузка прервана. Выбери файл повторно');
        const result=await r.json();
        if(result.offset!==offset+blob.size)throw Error('Не совпал размер файла');
        offset=result.offset;tick(Math.round(100*offset/file.size));
    }
    return request(url+'/finish','POST',{});
}
function Setup({record,selected,setSelected,send,reload,blocked,busy,fail}){
    const {choices,track}=record;
    const [keep,setKeep]=useState(false),[match,setMatch]=useState(true),[target,setTarget]=useState(1);
    const [progress,setProgress]=useState(''),[notice,setNotice]=useState(''),[drag,setDrag]=useState(false);
    const file=useRef(null),loading=useRef(false);
    const change=key=>setSelected(old=>old.includes(key)?old.filter(id=>id!==key):[...old,key]);
    async function add(files){
        if(blocked||loading.current||!files.length)return;
        loading.current=true;busy(true);setNotice('');fail('');
        const added=[],errors=[];let exist=0;
        try{
            for(const [i,item] of files.entries()){
                try{
                    const mark=percent=>setProgress((i+1)+' / '+files.length+' · '+item.name+' · '+(percent===100?'Проверяю звук…':percent+'%'));
                    mark(0);
                    if(!/\.(mp3|wav|flac)$/i.test(item.name))throw Error('Нужен MP3, WAV или FLAC');
                    const r=await upload(track,item,keep,mark);
                    added.push(r.added);if(r.duplicate)exist++;
                }catch(e){errors.push(item.name+' — '+errorText(e));}
            }
            const fresh=await reload();
            if(fresh&&!fresh.active){
                setSelected(old=>[...new Set([...old,...added])]);
                setNotice([added.length-exist>0?'Добавлено '+(added.length-exist):'',exist?'Уже было в студии '+exist:'',...errors].filter(Boolean).join(' · '));
            }
        }finally{busy(false);setProgress('');loading.current=false;}
    }
    useEffect(()=>{
        if(!progress)return;
        const warn=e=>{e.preventDefault();e.returnValue=true;};
        window.addEventListener('beforeunload',warn);
        return()=>window.removeEventListener('beforeunload',warn);
    },[progress]);
    const n=selected.length,canStart=n>=2&&!blocked;
    const games=n===2?(target===1?3:5):n>=7&&target===1?n*2:n*(n-1)/2*(n<=6?target:1);
    return <>
        <div className="m-pooltop s-between"><h2>Мастера <small>{choices.length}</small></h2>
            {!!choices.length&&<button className="m-text" disabled={blocked} onClick={()=>setSelected(selected.length===choices.length?[]:choices.map(v=>v.key))}>
                {selected.length===choices.length?'Снять выбор':'Выбрать все'}</button>}</div>
        <input type="file" aria-label="Добавить мастера" multiple hidden ref={file} accept=".mp3,.wav,.flac,audio/wav,audio/mpeg,audio/flac"
            onChange={e=>{add(Array.from(e.target.files));e.target.value='';}}/>
        <button className={'m-drop'+(drag?' m-hot':'')} disabled={blocked} onClick={()=>file.current.click()}
            onDragOver={e=>{e.preventDefault();setDrag(true);}} onDragLeave={()=>setDrag(false)}
            onDrop={e=>{e.preventDefault();setDrag(false);add(Array.from(e.dataTransfer.files));}}>
            <span className="m-loadicon">{progress?<i className="m-spinner"/>:<UploadCloud/>}</span>
            <span><b>{progress||'Загрузить мастера'}</b><small>MP3, WAV, FLAC · до 320 МБ каждый</small></span>
            {!progress&&<Plus/>}
        </button>
        <label className="m-keep"><input type="checkbox" checked={keep} disabled={blocked} onChange={e=>setKeep(e.target.checked)}/>Сохранить оригиналы WAV и FLAC</label>
        <p className="m-note">{keep?'Мастера сохранятся без перекодирования.':'WAV и FLAC будут доступны в MP3 320. Готовые MP3 останутся как есть.'}</p>
        {notice&&<p className="m-notice" role="status">{notice}</p>}
        {choices.length>0&&<div className="m-choices">
            {choices.map(v=><label key={v.key} className={selected.includes(v.key)?'m-checked':''}>
                <input type="checkbox" disabled={blocked} checked={selected.includes(v.key)} onChange={()=>change(v.key)}/>
                <span><b>{v.name}</b><small>{v.origin} · {v.ext.toUpperCase()}{v.date?' · '+stamp(v.date):''}</small></span>
                <span className="m-spec">{clock(v.duration)}<small>{v.lufs} LUFS</small></span>
            </label>)}
        </div>}
        <div className="m-options">
            <div><h3>Подбор пар</h3><div className="m-segment">
                {[1,2].map(v=><button key={v} aria-pressed={target===v} disabled={blocked} onClick={()=>setTarget(v)}>{v===1?'Умный A/B':n===2?'5 сравнений':n>6?'Все со всеми':'Два круга'}</button>)}
            </div></div>
            <div><h3>Громкость</h3><div className="m-segment">
                <button aria-pressed={match} disabled={blocked} onClick={()=>setMatch(true)}>По LUFS</button>
                <button aria-pressed={!match} disabled={blocked} onClick={()=>setMatch(false)}>Оригинал</button>
            </div></div>
        </div>
        <div className="m-rules"><b>+1 за победу</b><span>
            {n<2?'Каждый мастер участвует несколько раз.':n===2?'Одна пара, каждый раз со случайной расстановкой A и B.':
                n>=7&&target===1?'Четыре соперника у каждого. После двух сравнений пары подбираются по очкам.':
                n<=6&&target===2?'Каждая версия встречается с каждой дважды.':'Каждая версия встречается с каждой.'}
            {' '}При равенстве за первое место лидеры сравниваются ещё раз.</span></div>
        <div className="m-start">
            <div><strong>{n<2?'Выбери минимум две версии':details(n,'версия','версии','версий')+' · '+details(games,'пара','пары','пар')}</strong>
            <small>Счёт и имена скрыты до конца теста.</small></div>
            <button className="s-lime" disabled={!canStart} onClick={()=>send('start',{keys:selected,target,match})}><EyeOff/>Начать вслепую<ChevronRight/></button>
        </div>
    </>;
}
function Results({record,again}){
    const {history,choices,track}=record;
    const [id,pick]=useState(history[0]?.id);
    const round=history.find(g=>g.id===id)||history[0];
    const label=key=>choices.find(c=>c.key===key)?.name||'Мастер из архива';
    const [play,setPlay]=useState(null);
    const [cumulative,combine]=useState(false);
    const counts=new Map();
    for(const g of history)for(const row of g.table){
        const record=counts.get(row.key)||{key:row.key,points:0,played:0,tests:0};
        record.points+=row.points;record.played+=row.played;record.tests++;counts.set(row.key,record);
    }
    const totals=[...counts.values()].sort((a,b)=>b.points-a.points);
    totals.forEach((r,i)=>{r.rank=i&&r.points===totals[i-1].points?totals[i-1].rank:i+1;});
    const table=cumulative?totals:round.table;
    const champ=round.champion;
    const url=audio(track,champ);
    return <div className="m-results">
        <div className="s-between"><h2>Результаты</h2><label className="m-picker">
            <select aria-label="История тестов" value={round.id} onChange={e=>{pick(e.target.value);setPlay(null);combine(false);}}>
                {history.map((g,i)=><option key={g.id} value={g.id}>Тест {history.length-i} · {stamp(g.finished)}</option>)}
            </select><ChevronDown/></label></div>
        <div className="m-winner"><div className="m-cup"><Trophy/></div>
            <div><small>Победитель</small><h2>{label(champ)}</h2></div>
            <a href={url+'?download=1'} title="Скачать победителя" aria-label="Скачать победителя"><Download/></a>
        </div>
        <audio key={round.id+(play||champ)} controls controlsList="nodownload" preload="metadata" autoPlay={!!play} src={audio(track,play||champ)}/>
        {play&&<p className="m-note">Выбрано · {label(play)}</p>}
        {history.length>1&&<div className="m-segment m-combine">
            <button aria-pressed={!cumulative} onClick={()=>combine(false)}>Этот тест</button>
            <button aria-pressed={cumulative} onClick={()=>combine(true)}>За все тесты</button>
        </div>}
        <div className="m-score">
            <div><span>№</span><span>Мастер</span><span>Очки</span><span>Пары</span><span>Победы</span></div>
            {table.map(row=><button className={(play||champ)===row.key?'m-highlight':''} key={row.key} onClick={()=>setPlay(row.key)}>
                <span>{row.rank}</span><b>{label(row.key)}{cumulative&&<small>{details(row.tests,'тест','теста','тестов')}</small>}</b>
                <strong>{row.points}</strong><span>{row.played}</span><span>{Math.round(row.points/row.played*100)}%</span>
            </button>)}
        </div>
        <p className="m-note">Одна победа приносит одно очко. {cumulative?'Если число пар различается, сравни долю побед.':'Нажми на мастер, чтобы прослушать его.'}</p>
        {!cumulative&&<details className="m-breakdown"><summary>Все сравнения · {round.results.length}</summary>
            <small>{round.match?'Выравнивание по LUFS':'Исходная громкость'} · Победитель слева</small>
            {round.results.map((r,i)=><div key={i}><small>{r.extra?'Лидеры':'Пара '+(i+1)}</small><b>{label(r.winner)}</b>
                <strong>+1</strong><span>{label(r.loser)}</span></div>)}
        </details>}
        <div className="m-start"><button className="s-chip" onClick={()=>again(round.table.map(r=>r.key))}><RotateCcw/>Повторить состав</button>
            <button className="s-lime" onClick={()=>again([champ])}><Plus/>Новый тест</button></div>
    </div>;
}
function Home({track,group,record,setRecord,refresh,blocked,busy,fail}){
    const [selected,setSelected]=useState(()=>record.choices?.filter(v=>v.kind!=='version').map(v=>v.key)||[]);
    const [view,setView]=useState(record.active?'live':record.history.length?'results':'new');
    const reload=async()=>{
        try{
            const r=await request(base(track.id));
            setRecord(r);refresh();return r;
        }catch(e){fail(errorText(e));return null;}
    };
    const send=async(action,data)=>{
        if(blocked)return;
        busy(true);fail('');
        try{
            const r=await request(base(track.id)+'/'+action,'POST',data);
            setRecord(r);
            if(!r.active){
                setView(action==='vote'?'results':'new');
                if(!selected.length)setSelected(r.choices.filter(v=>v.kind!=='version').map(v=>v.key));
            }
            refresh();
        }catch(e){fail(errorText(e));await reload();}
        finally{busy(false);}
    };
    const game=record.active;
    return <article className="m-room">
        <div className="m-title">
            <div><span className="s-kicker">{group?.name} · {pad(track.number)}</span><h1>{title(track)}</h1>
                <p>{game?'Названия откроются после финала.':'Сравни версии на слух и выбери лучшую.'}</p>
            </div>
            {!game&&<RecordArt/>}
            {game&&<div className="m-left"><b>{game.size}</b><small>в игре</small></div>}
        </div>
        <div className="m-card">
            {game?<Duel key={game.ticket} track={track.id} game={game} {...{send,fail,blocked}}/>:<>
                {!!record.history.length&&<div className="m-subtabs">
                    <button disabled={blocked} aria-pressed={view!=='results'} onClick={()=>setView('new')}>Новый тест</button>
                    <button disabled={blocked} aria-pressed={view==='results'} onClick={()=>setView('results')}>История · {record.history.length}</button>
                </div>}
                {view==='results'&&record.history.length?<Results record={record} again={list=>{setSelected(list);setView('new');}}/>:
                    <Setup {...{record,selected,setSelected,send,reload,blocked,busy,fail}}/>}
            </>}
        </div>
        <a className="m-backtrack" href={'/admin/studio#'+track.id}>Открыть карточку трека <ArrowUpRight/></a>
    </article>;
}
export default function Mastering({db,Brand,logout,loginError}){
    const [choice,setId]=useState(()=>location.hash.slice(1)),[rows,setRows]=useState([]),[data,setData]=useState(null);
    const [group,setGroup]=useState(''),[q,setQ]=useState(''),[board,boards]=useState(false);
    const [error,fail]=useState(''),[blocked,busy]=useState(false),[retry,reload]=useState(0);
    const [loaded,done]=useState(false);
    const [mobile,setMobile]=useState(!!location.hash);
    const refresh=useCallback(async()=>{
        try{const r=await request('/mastering');setRows(r.rows);done(true);}
        catch(e){fail(errorText(e));}
    },[]);
    useEffect(()=>{Promise.resolve().then(refresh);},[refresh]);
    const all=React.useMemo(()=>{
        const info=new Map(rows.map(r=>[r.track,r]));
        return db.tracks.map(t=>({...t,progress:info.get(t.id)||{count:0}})).sort((a,b)=>{
            const order=t=>t.progress.active?3:t.progress.tests?2:t.progress.uploads?1:0;
            return order(b)-order(a)||(b.progress.last||'').localeCompare(a.progress.last||'');
        });
    },[rows,db]);
    const id=all.find(t=>t.id===choice)?.id||all.find(t=>t.progress.active||t.progress.uploads||t.progress.tests)?.id||
        all.find(t=>t.id===db.collections[0]?.focus)?.id||all.find(t=>t.progress.count>=2)?.id||all[0]?.id||'';
    const selected=all.find(t=>t.id===id);
    const visible=all.filter(t=>(!group||t.collection===group)&&(!q.trim()||title(t).toLowerCase().includes(q.trim().toLowerCase())||
        t.number===Number(q.trim().replace(/^№/,''))||t.name.toLowerCase().includes(q.toLowerCase())));
    useEffect(()=>{
        if(!id||!loaded||board||!db.tracks.some(t=>t.id===id))return;
        let alive=true;
        request(base(id)).then(r=>{if(alive)setData(r);}).catch(e=>{if(alive)fail(errorText(e));});
        return()=>{alive=false;};
    },[id,loaded,board,retry,db]);
    function show(key){
        if(blocked)return;
        if(id!==key||board)setData(null);
        history.replaceState(null,'','#'+key);setId(key);boards(false);setMobile(true);fail('');
        if(matchMedia('(max-width: 880px)').matches)window.scrollTo(0,0);
    }
    const winners=all.filter(t=>t.progress.winner);
    return <div className={'studio m-page'+(mobile?' m-mobile-detail':'')}>
        <header className="s-header">
            <a href="/admin/studio">{React.createElement(Brand)}</a>
            <nav><a href="/admin/studio"><Headphones/>Релизы</a><button className="s-current" disabled={blocked} onClick={()=>{boards(false);setMobile(false);}}>Мастеринг</button></nav>
            <button className="s-icon" title="Выйти" onClick={logout} disabled={blocked}><LogOut/></button>
        </header>
        {(error||loginError)&&<div className="m-error" role="alert"><span>{error||loginError}</span><button onClick={()=>{fail('');refresh();reload(n=>n+1);}}>Обновить</button><button aria-label="Закрыть" onClick={()=>fail('')}><X/></button></div>}
        <main className="m-layout">
            <aside className="m-catalog">
                <div className="s-between"><h2>Мастеринг</h2><button className={'m-boardlink'+(board?' m-chosen':'')} disabled={blocked} onClick={()=>{boards(true);setMobile(true);refresh();}}><Trophy/>Победители</button></div>
                <label className="m-search"><Search/><input type="search" aria-label="Поиск трека" placeholder="Название или номер" value={q} onChange={e=>setQ(e.target.value)}/></label>
                <label className="m-picker"><select aria-label="Релиз" value={group} onChange={e=>setGroup(e.target.value)}>
                    <option value="">Все релизы</option>{db.collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown/></label>
                <div className="m-tracks">
                    {visible.map(t=><button key={t.id} className={id===t.id&&!board?'m-chosen':''} disabled={blocked} onClick={()=>show(t.id)}>
                        <small>{pad(t.number)}</small><span><b>{title(t)}</b><small>{t.progress.active?'Продолжить · '+(t.progress.active.played+1)+' / '+t.progress.active.total:
                            t.progress.winner?'Победитель · '+t.progress.winner:details(t.progress.count,'версия','версии','версий')}</small></span>
                        {t.progress.active?<EyeOff/>:t.progress.winner?<Trophy/>:<ChevronRight/>}
                    </button>)}
                    {!visible.length&&<p>Треки не найдены</p>}
                </div>
            </aside>
            <section className="m-main">
                <button className="m-mobile-back" disabled={blocked} onClick={()=>setMobile(false)}><ArrowLeft/>К списку треков</button>
                {board?<article className="m-room">
                    <div className="m-title"><div><span className="s-kicker">Итоги тестов</span><h1>Победители</h1><p>Последний завершённый тест по каждому треку.</p></div><RecordArt/></div>
                    <div className="m-card m-board">{winners.length?winners.map(t=><button key={t.id} onClick={()=>show(t.id)}><Trophy/>
                        <span><small>{title(t)}</small><b>{t.progress.winner}</b></span>
                        <small>{stamp(t.progress.last)}</small><ChevronRight/></button>):<div className="m-empty"><Trophy/><h2>Пока нет финалистов</h2>
                        <p>После первого теста здесь появится лучший мастер.</p>{selected&&<button className="s-lime" onClick={()=>show(selected.id)}>К сравнению</button>}</div>}</div>
                </article>:selected&&data?.track===id?<Home key={id} track={selected} group={db.collections.find(c=>c.id===selected.collection)}
                    record={data} setRecord={setData} {...{refresh,blocked,busy,fail}}/>:<div className="m-placeholder">
                        <Music2/>{loaded&&!all.length?'Сначала добавь трек в студию':'Загружаю трек…'}</div>}
            </section>
        </main>
    </div>;
}
