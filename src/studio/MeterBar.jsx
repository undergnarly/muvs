import React,{useEffect,useRef,useState} from 'react';
import {Activity,X} from 'lucide-react';
import {display,listen} from './meters';

export default function MeterBar({audio,first,second,report,fail,label}){
    const [open,setOpen]=useState(false);
    const spec=useRef(null),scope=useRef(null),history=useRef(null),pitch=useRef(null);
    const curve=report?.curve;
    useEffect(()=>{
        if(!open)return;
        return display({spec:spec.current,scope:scope.current,history:history.current,pitch:pitch.current,player:audio,curve});
    },[audio,open,curve]);
    async function toggle(){
        if(open){setOpen(false);return;}
        try{await listen([first.current,second.current]);setOpen(true);}
        catch{fail('Не удалось включить Web Audio. Нажми воспроизведение и попробуй ещё раз.');}
    }
    return <div className={'s-monitor'+(open?' on':'')}>
        <div className="s-meter-row">
            {open&&<div><strong>{label}</strong><span>Спектр · дБ к середине</span>
                {curve&&<b>Ориентир · {report.count}</b>}</div>}
            <button className="s-meter-toggle" onClick={toggle} aria-expanded={open} aria-label="Анализатор">
                {open?<X/>:<Activity/>}{open?'Свернуть':'Анализатор'}</button>
        </div>
        {open&&<div className="s-scopes">
            <div><canvas ref={spec} aria-label="Спектр · треть октавы и пики"/>
                <canvas ref={history} aria-label="Спектрограмма во времени"/>
                <small>Гц · белые точки показывают пики · внизу последние секунды</small>
            </div>
            <div><canvas ref={scope} aria-label="Форма волны сигнала, синхронизация по басу"/>
                <small>Волна · <b ref={pitch}/> · автомасштаб</small></div>
        </div>}
    </div>;
}
