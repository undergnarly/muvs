import React,{useEffect,useState} from 'react';
import {AudioLines,ExternalLink,Pause,Play,RotateCcw,X} from 'lucide-react';
import {stamp,safeUrl} from './model';

export function Listen({c,deck}){
    const isPlaying=deck.track?.media===c.media&&deck.playing;
    const title=(isPlaying?'Пауза':'Слушать')+' · '+c.artist+' — '+c.title;
    return c.media?<button className="dj-listen" aria-pressed={isPlaying} title={title} aria-label={title}
        onClick={e=>{e.stopPropagation();deck.play(c);}}>{isPlaying?<Pause/>:<Play/>}</button>:
        safeUrl(c.url)?<a className="dj-listen" href={c.url} rel="noopener noreferrer" target="_blank" title="Слушать по ссылке" onClick={e=>e.stopPropagation()}><ExternalLink/></a>:
        <span className="dj-listen dj-muted" title="Пока без аудио"><AudioLines/></span>;
}

export function Player({deck,waves}){
    const {track:c,el}=deck;
    const [time,update]=useState(0);
    useEffect(()=>{
        const a=el.current;
        if(!a)return;
        const tick=()=>update(a.currentTime);
        a.addEventListener('timeupdate',tick);
        a.addEventListener('loadedmetadata',tick);
        return ()=>{a.removeEventListener('timeupdate',tick);a.removeEventListener('loadedmetadata',tick);};
    },[c,el]);
    const wave=waves.get(c?.media)||[];
    if(!c)return null;
    return <div className="dj-player">
        <div className="dj-flex">
            <Listen c={c} deck={deck}/>
            <div className="dj-grow"><strong>{c.title}</strong><small>{deck.failure?'Не удалось открыть аудио':c.artist}</small></div>
            <button className="dj-icon" title="В самое начало" onClick={()=>deck.play(c,0)}><RotateCcw/></button>
            <button className="dj-btn" title="К фрагменту" onClick={()=>deck.play(c,c.seek)}>Cue</button>
            <button className="dj-icon" title="Закрыть плеер" onClick={deck.stop}><X/></button>
        </div>
        <div className="dj-scrub">
            <time>{stamp(time)}</time>
            <label>
                <svg viewBox="0 0 256 100" preserveAspectRatio="none" aria-hidden="true">
                    {wave.length?wave.map((x,i)=><rect key={i} x={i*256/wave.length} y={50-x*.48} width={210/wave.length} height={Math.max(x*.96,2)} fill={time/c.duration>=i/wave.length?'var(--pop)':'#737686'}/>):<rect x="0" y="46" width="256" height="8" fill="#737686"/>}
                </svg>
                <i style={{left:Math.min(100,time/(c.duration||1)*100)+'%'}}/>
                <input aria-label="Перемотать" type="range" step=".05" min={0} max={c.duration||1} value={time}
                    onChange={e=>{deck.seek(Number(e.target.value));update(Number(e.target.value));}}/>
            </label>
            <time>{stamp(c.duration)}</time>
        </div>
    </div>;
}
