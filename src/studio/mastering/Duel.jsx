import React,{useEffect,useRef,useState} from 'react';
import {Check,EyeOff,Pause,Play,Repeat,RotateCcw,Volume2,ChevronsLeft,ChevronsRight} from 'lucide-react';
import {clock} from '../studio';
import {PairPlayer} from './player';

const initial={playing:false,seconds:0,side:0,heard:[false,false],range:[0,0],loop:false};
function Transport({pair,game,blocked,send,fail}){
    const [prior,setPrior]=useState(()=>({...initial,range:pair.range}));
    const [volume,setVolume]=useState(()=>Number(sessionStorage.getItem('master-monitor')||.8));
    const [adjust,setAdjust]=useState(0);
    const [drag,setDrag]=useState(null);
    const down=useRef(null);
    const {playing,seconds,side,range,loop,heard}=prior;
    const length=pair.duration;
    const [lo,hi]=range;
    const update=React.useCallback(()=>{
        pair.tally();
        const seconds=pair.cursor();
        if(pair.sources&&!pair.loop&&seconds>=pair.range[1]-.001)pair.pause();
        setPrior({playing:!!pair.sources,seconds,side:pair.side,loop:pair.loop,range:pair.range,heard:pair.heard.map(v=>v>=.35)});
    },[pair]);
    useEffect(()=>{
        pair.setVolume(volume);sessionStorage.setItem('master-monitor',String(volume));
    },[pair,volume]);
    useEffect(()=>{
        const id=setInterval(()=>{if(pair.sources)update();},65);
        return ()=>clearInterval(id);
    },[pair,update]);
    const move=React.useCallback((sec,range,loop)=>{
        pair.seek(sec,range,loop)?.then(update).catch(()=>fail('Повтори воспроизведение'));update();
    },[pair,update,fail]);
    const play=React.useCallback(async slot=>{
        if(blocked)return;
        if(slot!=null)pair.monitor(slot);
        if(!pair.sources){
            try{await pair.play();}catch{fail('Разреши воспроизведение и попробуй ещё раз');}
        }else if(slot==null)pair.pause();
        update();
    },[blocked,pair,update,fail]);
    useEffect(()=>{
        function keys(e){
            if(e.repeat||e.altKey||e.metaKey||e.ctrlKey||e.target.closest('input,textarea,select,dialog'))return;
            if(e.code==='KeyA'||e.code==='KeyB'){e.preventDefault();play(e.code==='KeyA'?0:1);}
            if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();play();}
            if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();move(pair.cursor()+(e.code==='ArrowLeft'?-5:5));}
        }
        window.addEventListener('keydown',keys);return()=>window.removeEventListener('keydown',keys);
    },[play,pair,move]);
    function slice(center){
        const span=Math.min(12,length*.24);
        const start=Math.max(0,Math.min(center*length-span/2,length-span));
        move(start,[start,start+span],true);
    }
    function coordinate(e){
        const rect=e.currentTarget.getBoundingClientRect();
        return Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*length;
    }
    const wave=pair.wave;
    const path=React.useMemo(()=>wave.map((v,i)=>'M'+(i*2+1)+' '+(50-46*v)+'v'+(92*v)).join(''),[wave]);
    const [a,b]=drag||range;
    const ready=heard.every(Boolean);
    const vote=slot=>{if(!ready||blocked)return;pair.pause();update();send('vote',{ticket:game.ticket,side:slot});};
    return <>
        <section className="m-transport">
            <div className="s-between m-time"><span><strong>{clock(seconds)}</strong> / {clock(length)}</span>
                <span>{game.match?'Громкость выровнена по LUFS':'Исходная громкость'}</span></div>
            <div className="m-wave" role="slider" tabIndex={0} aria-label="Позиция в мастере" aria-valuemin={0}
                aria-valuemax={Math.round(length)} aria-valuenow={Math.round(seconds)} aria-valuetext={clock(seconds)}
                onPointerDown={e=>{down.current=coordinate(e);e.currentTarget.setPointerCapture(e.pointerId);}}
                onPointerMove={e=>{if(down.current!==null)setDrag([down.current,coordinate(e)].sort((x,y)=>x-y));}}
                onPointerCancel={()=>{down.current=null;setDrag(null);}}
                onPointerUp={e=>{
                    if(down.current===null)return;
                    const p=coordinate(e),from=down.current;
                    if(Math.abs(from-p)<Math.max(.35,length*.008))move(p,p<lo||p>hi?[0,length]:range,loop);
                    else move(Math.min(from,p),[Math.min(from,p),Math.max(from,p)],true);
                    down.current=null;setDrag(null);
                }}>
                <div className="m-range" style={{left:100*a/length+'%',width:100*(b-a)/length+'%'}}/>
                {[false,true].map(on=><svg key={String(on)} style={on?{clipPath:'inset(0 '+100*(1-seconds/length)+'% 0 0)'}:null}
                    viewBox="0 0 1200 100" preserveAspectRatio="none"><path d={path} strokeWidth="1.5" stroke="currentColor"/></svg>)}
                <i style={{left:100*seconds/length+'%'}}/>
            </div>
            <div className="s-between m-tools">
                <div className="s-row">
                    <button className="m-play" aria-label={playing?'Пауза':'Воспроизвести'} onClick={()=>play()}>{playing?<Pause fill="currentColor"/>:<Play fill="currentColor"/>}</button>
                    <button title="На 5 секунд назад" onClick={()=>move(seconds-5)}><ChevronsLeft/></button>
                    <button title="На 5 секунд вперёд" onClick={()=>move(seconds+5)}><ChevronsRight/></button>
                    <button title="В начало отрывка" onClick={()=>move(lo)}><RotateCcw/></button>
                    <button title="Повторить по кругу" aria-pressed={loop} onClick={()=>move(seconds,range,!loop)}><Repeat/></button>
                </div>
                <label className="s-row"><Volume2/><input aria-label="Громкость прослушивания" type="range" min="0" max="1" step=".01" value={volume} onChange={e=>setVolume(+e.target.value)}/></label>
            </div>
            <div className="m-cues">
                <button aria-pressed={hi===length&&lo===0} onClick={()=>move(0,[0,length],false)}>Весь трек</button>
                {[.24,.5,.76].map((v,i)=><button key={v} onClick={()=>slice(v)}>Фрагмент {i+1}</button>)}
                <small>{lo>0||hi<length?clock(lo)+' – '+clock(hi):'Выдели петлю на волне'}</small>
            </div>
        </section>
        <div className="m-sides">
            {['A','B'].map((letter,i)=><section key={i} className={'m-side m-'+letter+(side===i?' m-on':'')}>
                <button className="m-monitor" aria-label={'Слушать '+letter} aria-pressed={side===i} onClick={()=>play(i)}>
                    <span className="m-letter">{letter}</span>
                    <span>{playing&&side===i?<><i className="m-light"/>Играет</>:<><Play/>Слушать</>}</span>
                    {heard[i]&&<Check aria-label="Прослушано"/>}
                </button>
                <button disabled={blocked||!ready} onClick={()=>vote(i)}>Выбираю {letter}</button>
            </section>)}
        </div>
        <p className="m-hint" aria-live="polite">{!ready?'Послушай оба варианта, затем выбери лучший.':'Выбранный мастер получит одно очко.'}</p>
        <details className="m-sync" open={!pair.reliable||undefined}>
            <summary>{pair.reliable?'Синхронизация по звуку':'Синхронизация не уверена. Проверь совпадение атак'}</summary>
            <div className="s-row">Сдвиг B
                <input aria-label="Поправка синхронизации B" type="number" min="-3000" max="3000" step="1" value={adjust} onChange={e=>{
                    const next=Number(e.target.value);if(!Number.isFinite(next)||Math.abs(next)>3000||Math.abs(pair.auto+next/1000)>Math.min(...pair.buffers.map(v=>v.duration))-.5)return;
                    setAdjust(e.target.value);pair.offset(pair.auto+next/1000);update();
                }}/> мс к авто
                <button className="s-chip" onClick={()=>{pair.offset(pair.auto);setAdjust(0);update();}}>Сбросить</button>
            </div>
        </details>
        <p className="m-shortcuts">A / B · переключить &nbsp; Пробел · пауза &nbsp; ← → · 5 секунд</p>
    </>;
}

export default function Duel({game,track,blocked,send,fail}){
    const [pair,setPair]=useState(null),[error,setError]=useState(''),[retry,setRetry]=useState(0);
    useEffect(()=>{
        const p=new PairPlayer();
        p.prepare('/api/studio/mastering/'+track+'/play/'+game.ticket,game.match)
          .then(()=>{if(p.alive)setPair(p);}).catch(e=>{
            if(p.alive)setError(e.name==='EncodingError'?'Браузер не смог открыть аудио. Попробуй подготовить MP3.':e.message);
          });
        return()=>p.close();
    },[game.ticket,game.match,track,retry]);
    return <div className="m-duel">
        <div className="s-between m-blind">
            <span><EyeOff/>{game.extra?'Сравнение лидеров':game.adaptive&&game.round>1?'Близкие по очкам':'Слепой A/B'}</span>
            <small>Пара {game.played+1} из {game.total}</small>
        </div>
        <div className="m-progress"><i style={{width:100*game.played/game.total+'%'}}/></div>
        {pair?<Transport {...{pair,game,blocked,send,fail}}/>:error?<div className="m-placeholder" role="alert">{error}
            <button className="s-chip" onClick={()=>{setError('');setRetry(x=>x+1);}}>Загрузить ещё раз</button></div>:
            <div className="m-placeholder"><div className="m-spinner"/>Готовлю и синхронизирую пару…</div>}
        <footer className="s-between"><small>Раунд сохранён · можно вернуться позже</small>
            <button className="m-text" disabled={blocked} onClick={()=>{
                if(window.confirm('Завершить текущий тест без результата? Загруженные мастера и прошлые результаты сохранятся.'))send('stop',{ticket:game.ticket});
            }}>Отменить тест</button></footer>
    </div>;
}
