import {useCallback, useLayoutEffect, useRef, useState} from 'react';
import {makePadVoice} from './padVoice.js';
import {createTransport} from './rhythm.js';

export default function usePadEngine(audio, options) {
    const engine=useRef(null), latest=useRef(null), pointer=useRef(null);
    const [active,setActive]=useState(null);
    useLayoutEffect(()=>{
        latest.current=options;
        engine.current?.voice.setVolume(options.volume);
    });
    const unlock=useCallback(el=>{
        try {
            if (!engine.current) {
                const ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
                const voice=makePadVoice(ctx);
                voice.setVolume(latest.current.volume);
                const transport=createTransport({audio:el,ctx,voice,
                    read:()=>latest.current.read(),record:rows=>latest.current.record(rows)});
                engine.current={ctx,voice,transport};
            }
            const {ctx}=engine.current;
            if (ctx.state!=='running') ctx.resume().catch(()=>latest.current.unavailable());
            return engine.current.transport;
        } catch {latest.current.unavailable();}
    },[]);

    const stop=useCallback(()=>{
        pointer.current=null;
        engine.current?.transport.reset();
        setActive(null);
    },[]);
    const up=useCallback((id)=>{
        if (pointer.current===null || (id!==undefined && pointer.current!==id)) return;
        pointer.current=null;
        engine.current?.transport.pump();
        engine.current?.transport.up();
        setActive(null);
    },[]);
    useLayoutEffect(()=>{
        const el=audio.current;
        const resetEvents=['seeking','pause','waiting','ended','ratechange','emptied'];
        const gesture=()=>unlock(el);
        if (navigator.userActivation?.isActive) gesture();
        const release=()=>up();
        const hide=()=>{if(document.hidden)stop();};
        const pump=()=>{if (!document.hidden) engine.current?.transport.pump();};
        const interval=setInterval(pump,18);
        const shell=el.closest('.lr-rehearsal');
        shell.addEventListener('pointerdown',gesture,true);
        shell.addEventListener('keydown',gesture,true);
        el.addEventListener('play',gesture);
        el.addEventListener('playing',pump);
        el.addEventListener('seeked',pump);
        for(const name of resetEvents) el.addEventListener(name,stop);
        window.addEventListener('blur',release);
        document.addEventListener('visibilitychange',hide);
        return ()=>{
            clearInterval(interval);
            shell.removeEventListener('pointerdown',gesture,true);
            shell.removeEventListener('keydown',gesture,true);
            el.removeEventListener('play',gesture);
            el.removeEventListener('playing',pump);
            el.removeEventListener('seeked',pump);
            for(const name of resetEvents) el.removeEventListener(name,stop);
            window.removeEventListener('blur',release);
            document.removeEventListener('visibilitychange',hide);
            const player=engine.current;
            engine.current=null;
            if (player) {
                player.transport.reset();
                player.voice.dispose();
                player.ctx.close().catch(()=>{});
            }
        };
    },[audio,unlock,stop,up]);

    function press(division,id) {
        up();
        const transport=unlock(audio.current);
        if (!transport) return;
        pointer.current=id;
        setActive(division);
        latest.current.begin();
        transport.down(division);
    }
    function bind(division) {
        return {
            onPointerDown(e) {
                if (e.button!==0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                press(division,e.pointerId);
            },
            onPointerUp:e=>up(e.pointerId),
            onPointerCancel:e=>up(e.pointerId),
            onLostPointerCapture:e=>up(e.pointerId),
            onContextMenu:e=>e.preventDefault(),
            onKeyDown(e) {
                if (e.key!==' ' && e.key!=='Enter') return;
                e.preventDefault();
                if (!e.repeat) press(division,'keyboard');
            },
            onKeyUp(e) {
                if (e.key===' ' || e.key==='Enter') {e.preventDefault();up('keyboard');}
            },
            onBlur:()=>up('keyboard'),
            onClick(e) {
                // Assistive technology can issue a click without pointer events.
                if (e.detail===0 && !e.nativeEvent.pointerType) {press(division,'click');up('click');}
            }
        };
    }
    return {bind,active,stop,unlock};
}
