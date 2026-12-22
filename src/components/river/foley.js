import { beat } from './rhythm.js';
import { ease } from './current.js';

const samples={
    wood:new URL('./foley/wood.wav',import.meta.url).href,
    drum:new URL('./foley/drum.wav',import.meta.url).href,
    swing:new URL('./foley/swing.wav',import.meta.url).href,
    blade:new URL('./foley/blade.wav',import.meta.url).href,
    bamboo:new URL('./foley/bamboo.wav',import.meta.url).href,
    oar:new URL('./foley/oar.wav',import.meta.url).href,
};
const layers={duel:['swing','blade'],grove:['bamboo','swing','wood','drum','blade'],koto:['oar'],dub:['oar']};
const pitches=[1,.963,1.026,.986,1.05,.946];

// Keep the song on its native media element. Unlock a separate, shared
// context in the play gesture and decode only the current scene's sounds.
export function createFoley(audio,Context=globalThis.AudioContext||globalThis.webkitAudioContext,load=fetch){
    const buffers=new Map(),loading=new Map(),voices=new Set();
    let ctx,active,last=-Infinity,variation=0;
    function stop(){
        last=-Infinity;
        for(const voice of voices)voice.stop();
        voices.clear();
    }
    for(const event of ['pause','seeking','emptied','ended'])audio.addEventListener(event,stop);
    audio.addEventListener('volumechange',()=>{if(audio.muted || !audio.volume)stop();});

    function unlock(){
        if(!Context)return;
        try{
            ctx??=new Context({latencyHint:'interactive'});
            if(ctx.state!=='running')ctx.resume().catch(()=>{});
        }catch{ /* Music can still play without Web Audio. */ }
    }
    function decode(name){
        if(buffers.has(name))return;
        if(!loading.has(name)){
            const pending=load(samples[name]).then(async response=>{
                if(response.ok)buffers.set(name,await ctx.decodeAudioData(await response.arrayBuffer()));
            }).catch(()=>{}).finally(()=>loading.delete(name));
            loading.set(name,pending);
        }
        return loading.get(name);
    }
    function prepare(kind){
        if(active!==kind)stop();
        active=kind;
        unlock();
        if(ctx)return Promise.all(layers[kind].map(decode));
    }
    function sound(name,when,volume,rate){
        const buffer=buffers.get(name);
        if(!buffer)return;
        const voice=ctx.createBufferSource(),gain=ctx.createGain();
        voice.buffer=buffer;
        voice.playbackRate.value=rate;
        gain.gain.value=volume*audio.volume;
        voice.connect(gain);
        gain.connect(ctx.destination);
        voice.onended=()=>voices.delete(voice);
        voices.add(voice);
        voice.start(when);
    }
    function fire(kind,at,action){
        if(kind!==active || audio.paused || audio.seeking || audio.muted || !audio.volume || !ctx)return;
        if(ctx.state!=='running'){unlock();return;}
        const now=audio.currentTime;
        const tick=now/beat;
        // Less space between transients once the bass drops.
        const mix=kind==='grove'? .65+.18*ease(48,68,tick)+.17*ease(112,128,tick):1;
        if(kind==='grove' && action?.guide){
            if(now-at>.055 || at-now>.08)return;
            const delay=Math.max(0,at-now-(ctx.baseLatency||0));
            sound('wood',ctx.currentTime+delay,.124*mix,1.44);
            return;
        }
        // Give a slightly early tap up to 32 ms of help. Subtract the
        // recorded attack and device latency. Late taps fire immediately.
        const lead=at-now-.022-(ctx.baseLatency||0);
        const when=ctx.currentTime+Math.max(0,Math.min(.032,lead));
        const pitch=pitches[variation++%pitches.length];
        if(kind==='duel'){
            const accent=action.promoted;
            const level=accent?1.1:now-last<.18?.66:now-last<.3?.83:1;
            sound('swing',when,(action.hit?.235:.094)*level,accent?.86:pitch);
            if(action.hit)sound('blade',when,.166*level,accent?.74:1+(pitch-1)*.38);
        }else if(kind==='grove'){
            const edge=action?.exact?1:.82;
            if(action?.blade){
                sound('swing',when,.38*mix,pitch);
                sound('blade',when,.31*mix*edge,.96);
            }else{
                const air=action?.air;
                sound('wood',when,(air?.32:.42)*mix*edge,air?1.5:1);
                sound('bamboo',when,(air?.21:.28)*mix,(air?1.18:.84)*pitch);
            }
            if(action?.promoted)sound('drum',when,.33*mix,1);
        }else{
            sound('oar',when,kind==='dub'?.205:.14,pitch*(kind==='dub'?.93:1));
        }
        last=now;
    }
    return {prepare,fire,stop};
}

// A short count-in teaches the first four bars. The player supplies
// the downbeat. After that only a successful gesture makes a sound.
export function countIn(foley){
    let previous=-1;
    return (time,game)=>{
        const n=Math.floor((time+.04)/beat);
        if(n===previous)return;
        previous=n;
        const lead=game.target-n;
        if(game.index<4 && lead>=1 && lead<=3)
            foley.fire('grove',n*beat,{guide:true});
    };
}
