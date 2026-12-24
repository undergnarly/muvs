import ink from './sumi.webp';
import { cadence, followUp } from './cadence';
import { beat } from './rhythm';
import { ease } from './current';
import { canvasScene, errorEdges, stamp } from './paper';
import { ranking } from './ranking';
import { accent as impact, apex, halls, jumps, pose } from './trail';
import { scenery } from './park';
import { gallery, ground, screens } from './roofs';
import { guards, runner } from './runner';
import { height, pace, road, lens } from './road';
import { prints } from './prints';
import { landscape } from './chapters';
import { framing, running, launch } from './arrival';
import { headland, mooring } from './landing';
import { countIn } from './foley';
import { impactInk, mark, precise } from './downbeat';

const rise=(tick,from,to,length)=>ease(from-length,from,tick)-ease(to,to+length,tick);
function camera(frame,game,path){
    const {time,weight}=impact(frame.t,game,frame.still);
    const {w,h,still}=frame;
    const tick=time/beat;
    const city=rise(tick,129,381,9)+rise(tick,449,637,9);
    const dusk=ease(416,488,tick);
    const hall=halls.find(j=>tick>j.start-3 && tick<j.end+3);
    const close=hall?rise(tick,hall.start+1,hall.end-1,3):0;
    let accent=0;
    for(const drop of [128,448]){
        accent-=.15*rise(tick,drop-3,drop-2,4);
        accent+=.115*rise(tick,drop+.45,drop+1,3);
    }
    const velocity=path.velocity(tick);
    const zoom=still?1:lens(velocity)*(1+close*.034+accent*.32);
    // Bring the painted stage forward without magnifying the HUD or changing
    // the length of a beat. Keep room above the highest roof in landscape.
    const u=Math.min(Math.min(w*.136,h*.106,112)*zoom*1.3,h*.151);
    const line=h*(.635+.053*city);
    const {at,anchor,stage}=framing(tick,w,u,w*(w<h?.255:.285),still);
    const distance=path.at(at);
    const offset=n=>path.offset(at,n);
    const x=n=>anchor+offset(n)*u;
    const shore=line+city*u*.48;
    return {...frame,time,weight,tick,zoom,city,line,shore,x,u,anchor,dusk,zone:landscape(tick),
        at,velocity,offset,distance,stage,travel:distance/pace-Math.max(0,launch-tick)*.17-5*(1-ease(launch,96,tick)),size:u*height};
}

function marks(g,{t,tick,w,u,x,line,still},game,art){
    function airMark(j,target){
        const dx=x(target),distance=target-t/beat;
        const p=(target-j.tick)/(j.landing-j.tick);
        const height=j.block?j.block.height+.14:apex(j.move);
        const y=line-u*(j.from.height+(j.to.height-j.from.height)*p+height*4*p*(1-p));
        const active=target===game.echo;
        mark(g,dx,y,Math.max(4,u*.061),distance,active,Math.abs(distance)*beat<game.window,true,still,art);
    }
    if(game.echo)airMark(jumps[game.index-1],game.echo);
    let combo=game.combo+(game.echo?1:0);
    for(let i=game.index;i<jumps.length;i++){
        const j=jumps[i],dx=x(j.tick);
        if(dx>w+u)break;
        const distance=j.tick-t/beat,y=line-u*j.from.height;
        const ready=Math.abs(distance)*beat<game.window;
        const active=i===game.index && !game.echo;
        mark(g,dx,y,Math.max(4,u*.065),distance,active,ready,false,still,art);
        const second=followUp(i,combo);
        if(second)airMark(j,second);
        combo+=second?2:1;
    }
    const age=tick-(game.action?.tick??-5);
    if(age<0 || age>1.35 || still || game.action.move==='strike')return;
    const j=jumps[game.index-1];
    const y=line-u*j.from.height;
    stamp(g,art.ink[6],x(j.tick),y-u*.12,u*(.4+.4*age),u*.27,1-ease(.21,1.35,age));
}

function grove({canvas,back,sun,transport,ru},art){
    const game=cadence(),path=road();
    const damage=errorEdges();
    const view=scenery(back,sun,art);
    const scores=ranking(canvas,game,ru,'grove',transport.tracks);
    const hint=document.createElement('div');
    hint.className='cadence';
    canvas.parentElement.append(hint);
    const instruction=ru?'Тап в бит, когда метка у ног':'Tap on the beat at your feet';
    const guide=countIn(transport.foley);
    const strike=()=>{
        if(game.strike(transport.audioTime())){
            const {tick,air}=game.last;
            transport.foley.fire('grove',tick*beat,{
                air,blade:game.action.move==='strike',exact:precise(game.last),promoted:game.combo%10===0,
            });
        }
    };
    function key(e){
        if(e.key!=='Enter'||e.repeat||!transport.snapshot().playing)return;
        e.preventDefault();strike();
    }
    canvas.addEventListener('keydown',key);
    return {
        frameInterval:14,
        resize(){},
        strike,
        draw(frame){
            const {g,t}=frame;
            game.advance(t);
            guide(t,game);
            scores.update(t);
            const cam=camera(frame,game,path);
            const {tick}=cam;
            const body=pose(cam.time,game,cam.offset);
            const hall=halls.some(j=>tick>=j.start+1 && tick<j.end+1);
            const area=hall?'gallery':cam.city>.5?'roofs':'shore';
            const miss=t-game.slipped<.52;
            const air=game.echo || followUp(game.index,game.combo);
            const next=!game.echo && game.target-tick<3.3 && jumps[game.index]?.move;
            const kicking=game.echo && game.action?.move==='kick';
            const score=game.combo?'× '+game.combo+'  ·  ':'';
            let label=game.combo?'× '+game.combo:instruction;
            if(kicking)label=score+(ru?'Ещё тап — удар ногой':'Tap again to kick');
            else if(next==='kick')label=score+(ru?'Тап — прыжок, ещё тап — удар':'Tap to jump, then tap to kick');
            else if(next==='slide')label=score+(ru?'Тап — подкат':'Tap to slide');
            else if(miss)label=ru?'Мимо':'Miss';
            else if(next==='strike')label=score+(ru?'Тап для удара':'Tap to strike');
            else if(game.last && game.combo && t-game.last.at<.29 && precise(game.last)
                && !game.echo && game.combo%10!==0 && game.target-tick>1){
                label+=ru?'  ·  Точно':'  ·  On beat';
            }else if(game.level && game.index<jumps.length){
                const extra=air && game.target-tick<3.6 && t-game.promoted>.57;
                label+='  ·  '+(extra?(ru?'Второй тап в воздухе':'Tap again in the air')
                    :(ru?'Уровень ':'Level ')+(game.level+1));
            }
            const hidden=t>=game.finish || tick<launch;
            if(hint.hidden!==hidden)hint.hidden=hidden;
            if(hint.textContent!==label)hint.textContent=label;
            hint.classList.toggle('landed',game.combo>0 || miss);
            const data={speed:cam.velocity.toFixed(2),hits:game.hits,strikes:game.strikes,combo:game.combo,nextTick:game.target,level:game.level,echo:game.echo??'',
                section:area,location:cam.zone.name,action:tick<running?cam.stage:!body.hit?'recover':
                    body.move==='kick' && !body.extension?'jump':body.move};
            for(const [k,v] of Object.entries(data)){
                if(canvas.dataset[k]!==String(v))canvas.dataset[k]=String(v);
            }
            view.mountain(g,cam);
            headland(g,cam,art);
            mooring(g,cam,art);
            gallery(g,cam,art);
            ground(g,cam,art);
            screens(g,cam,game,art);
            guards(g,cam,game,art);
            impactInk(g,cam,game,body,art);
            if(cam.stage==='run')runner(g,cam,game,body,art);
            view.river(g,cam);
            view.petals(g,cam);
            view.near(g,cam);
            if(tick>=launch)marks(g,cam,game,art);
            damage(g,cam.w,cam.h,t,game.slipped,cam.still);
        },
        dispose(){
            canvas.removeEventListener('keydown',key);
            hint.remove();
            scores.dispose();
        },
    };
}

export async function prepare(url){
    const [art,scene]=await Promise.all([
        prints(),canvasScene(url,null,ink,context=>grove(context,art)),
    ]);
    return scene;
}
