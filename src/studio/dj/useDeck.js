import {useRef,useState} from 'react';
import {audioUrl} from './model';

export function useDeck(){
    const el=useRef(null);
    const [track,setTrack]=useState(null);
    const [playing,setPlaying]=useState(false);
    const [failure,fail]=useState(false);
    const [comparing,setComparing]=useState('');
    const ref=useRef(null),queue=useRef(null);
    function cancel(){
        queue.current=null;
        setComparing('');
    }
    function stop(){
        cancel();
        if(el.current){el.current.pause();el.current.removeAttribute('src');el.current.load();}
        ref.current=null;setTrack(null);setPlaying(false);fail(false);
    }
    function start(c,at){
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
        a.play().catch(e=>{if(ref.current===c.media&&e.name!=='AbortError'){cancel();fail(true);}});
    }
    function advance(){
        const q=queue.current;
        if(!q)return;
        const item=q.choices[q.index++];
        if(!item){cancel();el.current.pause();return;}
        setComparing(q.index+' / '+q.choices.length);
        const cue=item.seek<item.duration?item.seek:0;
        q.until=cue+15;
        start(item,cue);
    }
    function compare(choices){
        queue.current={choices,index:0};
        advance();
    }
    return {track,playing,failure,el,stop,compare,comparing,
        play:(c,at)=>{cancel();start(c,at);},
        seek:time=>{cancel();el.current.currentTime=time;},
        bindings:{ref:el,preload:'none',
            onPlay:()=>setPlaying(true),onPause:()=>setPlaying(false),
            onTimeUpdate:e=>{
                const a=e.currentTarget;
                if(queue.current&&!a.seeking&&!a.paused&&a.currentTime>=queue.current.until)advance();
            },
            onEnded:()=>{setPlaying(false);advance();},
            onError:()=>{if(ref.current){cancel();fail(true);}}}};
}
