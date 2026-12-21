import { bar, cadence, paddle, stroke } from './cadence';
import { ranking } from './ranking';
import { race } from './distance';

// Score touch-down time only after release distinguishes a tap from a
// steering drag. Keep the game clock independent of the scene's entrance.
export function pulse(canvas,transport,kind,ru) {
    const grove=kind==='grove';
    const game=grove?cadence():race(kind);
    const scores=ranking(canvas,game,ru,kind,transport.tracks);
    const control=new AbortController();
    const listen=(type,fn)=>canvas.addEventListener(type,fn,{signal:control.signal});
    const rail=document.createElement('div');
    const distance=grove?null:document.createElement('strong');
    if(distance)rail.append(distance);
    rail.className='cadence';
    rail.hidden=true;
    const beats=document.createElement('div');
    beats.className='cadence-beats';
    const dots=Array.from({length:4},()=>beats.appendChild(document.createElement('i')));
    const hint=document.createElement('div');
    const instruction=grove?(ru?'Руби в такт':'Tap to cut'):(ru?'Греби на «раз»':'Row on one');
    rail.append(beats,hint);
    canvas.parentElement.append(rail);
    let pointer,highlighted=-1,previousScale;
    function strike(at,now){
        const cut=game.strike(at,now);
        if(grove && cut)transport.foley.fire(kind,game.lastCut.tick*bar/4);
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
            strike(pointer.at,now);
        pointer=null;
    });
    for(const event of ['pointercancel','lostpointercapture'])listen(event,e=>{
        if(pointer?.id===e.pointerId)pointer=null;
    });
    listen('keydown',e=>{
        if(e.key!=='Enter'||e.repeat||!transport.snapshot().playing)return;
        e.preventDefault();
        const t=transport.audioTime();
        strike(t,t);
    });

    function update(t,still,target){
        if(pointer && (t-pointer.at>=.29 || t<pointer.at || !transport.snapshot().playing))pointer=null;
        if(!grove && t<game.now-.05)scores.flush();
        const previous=game.struck;
        game.advance(pointer?.at??t,target);
        // The fixed-step river simulation commits the stroke after the tap.
        // Sound the accepted pull once, including on the Canvas fallback.
        if(!grove && game.struck>previous && t-game.struck<.32)
            transport.foley.fire(kind,Math.round(game.struck/bar)*bar);
        scores.update(t);
        const age=t-game.struck;
        const hidden=t<(grove?0:game.first-bar) || t>=game.finish ||
            (grove && game.nextTick*bar/4>=game.finish && age>.6);
        if(rail.hidden!==hidden)rail.hidden=hidden;
        if(!hidden) {
            // Keep the cue on the next target, down to one pulse per beat.
            const anchor=grove?game.nextTick*bar/4:game.first;
            const phase=((t-anchor)/game.period%1+1)%1;
            const count=Math.min(4,Math.round(4*game.period/bar));
            const delta=Math.min(phase,1-phase)*game.period;
            const mark=delta<=.175?0:Math.max(1,Math.round(phase*count));
            const key=count*4+mark;
            if(highlighted!==key){
                highlighted=key;
                dots.forEach((dot,i)=>{
                    dot.hidden=i>=count;
                    dot.classList.toggle('current',i===mark);
                });
            }
            const guide=still?1:1+Math.max(0,1-delta/Math.min(.39,game.period*.5))*.55;
            const scale=guide.toFixed(2);
            if(scale!==previousScale){
                dots[0].style.transform='scale('+scale+')';
                previousScale=scale;
            }
            rail.classList.toggle('landed',age>=0 && age<.56);
            let label=game.combo?'× '+game.combo:instruction;
            if(distance){
                const text=game.score+(ru?' м':' m');
                if(distance.textContent!==text)distance.textContent=text;
                const collision=t-game.bumped<1;
                rail.classList.toggle('collision',collision);
                if(collision)label=ru?'Камень':'Rock';
                else if(t-game.missed<.74)label=ru?'Мимо':'Miss';
                else if(game.combo)label=(game.speed+.41*stroke(age).power).toFixed(1)+(ru?' м/с':' m/s')+' · × '+game.combo;
            }
            if(hint.textContent!==label)hint.textContent=label;
        }
        if(canvas.dataset.combo!==String(game.combo))canvas.dataset.combo=String(game.combo);
        if(canvas.dataset.hits!==String(game.hits))canvas.dataset.hits=String(game.hits);
        return grove?stroke(still?Infinity:age):paddle(still?Infinity:age,game.hits);
    }
    return {game,update,dispose(){
        control.abort();
        rail.remove();
        scores.dispose();
    }};
}
