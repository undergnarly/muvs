import { bar, cadence, stroke } from './cadence';
import { ranking } from './ranking';

// Score touch-down time only after release distinguishes a tap from a
// steering drag. Keep the game clock independent of the scene's entrance.
export function pulse(canvas,transport,kind,ru,onTap) {
    const game=cadence(kind);
    const scores=ranking(canvas,game,ru,kind);
    const grove=kind==='grove';
    const control=new AbortController();
    const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal:control.signal});
    const rail=document.createElement('div');
    rail.className='cadence';
    rail.hidden=true;
    const beats=document.createElement('div');
    beats.className='cadence-beats';
    const dots=Array.from({length:4},()=>beats.appendChild(document.createElement('i')));
    const hint=document.createElement('div');
    const instruction=grove?(ru?'Руби на «раз»':'Cut on one'):(ru?'Греби на «раз»':'Row on one');
    rail.append(beats,hint);
    canvas.parentElement.append(rail);
    let pointer,highlighted=-1,previousScale;
    function tap(at,now,side){
        const hit=game.strike(at,now);
        onTap?.(side,now,hit);
    }
    listen('pointerdown',e=>{
        if(!e.isPrimary || e.button!==0 || !transport.snapshot().playing)return;
        canvas.setPointerCapture(e.pointerId);
        pointer={id:e.pointerId,x:e.clientX,y:e.clientY,at:transport.audioTime()};
    });
    function moved(e){
        return Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>10;
    }
    listen('pointermove',e=>{
        if(pointer?.id===e.pointerId && moved(e))pointer=null;
    });
    listen('pointerup',e=>{
        if(pointer?.id!==e.pointerId)return;
        const now=transport.audioTime(), held=now-pointer.at;
        if(!moved(e) && held>=0 && held<.29 && transport.snapshot().playing)
            tap(pointer.at,now,pointer.x<canvas.clientWidth/2?-1:1);
        pointer=null;
    });
    for(const event of ['pointercancel','lostpointercapture'])listen(event,e=>{
        if(pointer?.id===e.pointerId)pointer=null;
    });
    listen('keydown',e=>{
        if(e.key!=='Enter'||e.repeat||!transport.snapshot().playing)return;
        e.preventDefault();
        const t=transport.audioTime();
        tap(t,t,1);
    });

    function update(t,still){
        if(pointer && (t-pointer.at>=.29 || t<pointer.at || !transport.snapshot().playing))pointer=null;
        game.advance(pointer?.at??t);
        scores.update(t);
        const age=t-game.struck;
        const hidden=t<game.first-bar || t>=game.finish;
        if(rail.hidden!==hidden)rail.hidden=hidden;
        if(!hidden) {
            // Four quarter notes for the boats, four slower steps for the sword.
            const phase=((t-game.first)/game.period%1+1)%1;
            const mark=Math.floor(phase*4);
            if(highlighted!==mark){
                highlighted=mark;
                dots.forEach((dot,i)=>dot.classList.toggle('current',i===mark));
            }
            const distance=Math.min(phase,1-phase)*game.period;
            const guide=still?1:1+Math.max(0,1-distance/.39)*.55;
            const scale=guide.toFixed(2);
            if(scale!==previousScale){
                dots[0].style.transform='scale('+scale+')';
                previousScale=scale;
            }
            rail.classList.toggle('landed',age>=0 && age<.56);
            const label=game.combo?'× '+game.combo:instruction;
            if(hint.textContent!==label)hint.textContent=label;
        }
        if(canvas.dataset.combo!==String(game.combo))canvas.dataset.combo=String(game.combo);
        if(canvas.dataset.hits!==String(game.hits))canvas.dataset.hits=String(game.hits);
        return stroke(still?Infinity:age);
    }
    return {update,dispose(){
        control.abort();
        rail.remove();
        scores.dispose();
    }};
}
