import {useRef,useState} from 'react';
import {audioUrl} from './model';

export function useDeck(){
    const el=useRef(null);
    const [track,setTrack]=useState(null);
    const [playing,setPlaying]=useState(false);
    const [failure,fail]=useState(false);
    const ref=useRef(null);
    function stop(){
        if(el.current){el.current.pause();el.current.removeAttribute('src');el.current.load();}
        ref.current=null;setTrack(null);setPlaying(false);fail(false);
    }
    function play(c,at){
        if(!c?.media)return;
        const a=el.current;
        const same=ref.current===c.media;
        fail(false);
        if(same && !a.paused && at===undefined){a.pause();return;}
        if(!same){
            ref.current=c.media;
            setTrack(c);
            a.src=audioUrl(c);
        }
        if(!same||at!==undefined||a.ended){
            const seek=Math.max(0,at??c.seek);
            a.currentTime=seek<c.duration||!c.duration?seek:0;
        }
        a.play().catch(e=>{if(ref.current===c.media&&e.name!=='AbortError')fail(true);});
    }
    return {track,play,playing,failure,el,stop,
        seek:time=>{el.current.currentTime=time;},
        bindings:{ref:el,preload:'none',onPlay:()=>setPlaying(true),onPause:()=>setPlaying(false),onEnded:()=>setPlaying(false),onError:()=>{if(ref.current)fail(true);}}};
}
