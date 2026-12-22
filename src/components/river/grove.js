import ink from './sumi.webp';
import { cadence, followUp } from './cadence';
import { beat } from './rhythm';
import { ease } from './current';
import { canvasScene, ivory, red, stamp } from './paper';
import { ranking } from './ranking';
import { accent as impact, apex, halls, jumps, pose } from './trail';
import { scenery } from './park';
import { gallery, ground, screens } from './roofs';
import { guards, runner } from './runner';
import { height, pace, road } from './road';
import { prints } from './prints';
import { framing, running, launch, walk } from './arrival';
import { headland, mooring, stroll } from './landing';

const rise=(tick,from,to,length)=>ease(from-length,from,tick)-ease(to,to+length,tick);
function camera(frame,game,path){
    const hit=game.action;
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
    if(hit?.hit && hit.move==='screen')accent+=.13*rise(tick,hit.tick+.9,hit.tick+1,1);
    const zoom=still?1:1+close*.055+accent*.48+.017*Math.sin(tick*Math.PI/16);
    const landing=still?1:1+.16*(1-ease(walk,running,tick));
    const u=Math.min(w*.136,h*.106,112)*zoom*landing*(1+weight*.32);
    const line=h*(.635+.053*city+.058*city*weight);
    const {at,anchor,stage}=framing(tick,w,u,w*(w<h?.255:.285),still);
    const distance=path.at(at);
    const offset=n=>path.offset(at,n);
    const x=n=>anchor+offset(n)*u;
    return {...frame,time,weight,tick,zoom,city,line,x,u,anchor,dusk,
        offset,distance,stage,travel:distance/pace-Math.max(0,walk-tick)*.17-15*(1-ease(walk,96,tick)),size:u*height};
}

function dot(g,x,y,r,near,ready,air,art){
    g.save();
    g.translate(x,y);
    g.strokeStyle=ivory;
    g.lineWidth=2;
    g.fillStyle=air?ivory:red;
    g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();g.stroke();
    if(air){
        g.strokeStyle=red;g.stroke();
        g.fillStyle=red;
        g.beginPath();g.arc(0,0,r*.43,0,Math.PI*2);g.fill();
    }
    if(near){
        const d=r*(ready?3.5:3.8+near*3);
        stamp(g,art.ink[4],0,0,d,d,ready?1:.74);
    }
    g.restore();
}

function marks(g,{tick,w,u,x,line,still},game,art){
    const ring=distance=>still?1:ease(0,3,distance)+.02;
    function airMark(j,target){
        const dx=x(target),distance=target-tick;
        const p=(target-j.tick)/(j.landing-j.tick);
        const height=j.block?j.block.height+.14:apex(j.move);
        const y=line-u*(j.from.height+(j.to.height-j.from.height)*p+height*4*p*(1-p));
        const active=target===game.echo;
        dot(g,dx,y,Math.max(4,u*.061),active?ring(distance):0,active && Math.abs(distance)*beat<game.window,true,art);
    }
    if(game.echo)airMark(jumps[game.index-1],game.echo);
    let combo=game.combo+(game.echo?1:0);
    for(let i=game.index;i<jumps.length;i++){
        const j=jumps[i],dx=x(j.tick);
        if(dx>w+u)break;
        const distance=j.tick-tick,y=line-u*j.from.height;
        const ready=Math.abs(distance)*beat<game.window;
        const active=i===game.index && !game.echo;
        dot(g,dx,y,Math.max(4,u*.065),active?ring(distance):0,ready,false,art);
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
    let seeks=0;
    const view=scenery(back,sun,art);
    const scores=ranking(canvas,game,ru,'grove',transport.tracks);
    const hint=document.createElement('div');
    hint.className='cadence';
    canvas.parentElement.append(hint);
    const instruction=ru?'Тап, когда метка под ногами':'Tap when the mark reaches your feet';
    const strike=()=>{
        if(game.strike(transport.audioTime())){
            const {tick,air}=game.last;
            transport.foley.fire('grove',tick*beat,{air,blade:game.action.move==='strike'});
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
            if(game.seeks!==seeks){
                seeks=game.seeks;
                path.reset();
            }
            path.change(t/beat,game.combo);
            scores.update(t);
            const cam=camera(frame,game,path);
            const {tick}=cam;
            const body=pose(cam.time,game,cam.offset);
            const hall=halls.some(j=>tick>=j.start+1 && tick<j.end+1);
            const area=hall?'gallery':cam.city>.5?'roofs':'shore';
            const miss=t-game.slipped<.52;
            const air=game.echo || followUp(game.index,game.combo);
            const foe=!game.echo && jumps[game.index]?.move==='strike' && game.target-tick<2.7;
            let label=game.combo?'× '+game.combo:instruction;
            if(miss)label=ru?'Мимо':'Miss';
            else if(foe)label=(game.combo?'× '+game.combo+'  ·  ':'')+(ru?'Тап для удара':'Tap to strike');
            else if(game.level && game.index<jumps.length){
                const extra=air && game.target-tick<3.6 && t-game.promoted>.57;
                label+='  ·  '+(extra?(ru?'Второй тап в воздухе':'Tap again in the air')
                    :(ru?'Уровень ':'Level ')+(game.level+1));
            }
            const hidden=t>=game.finish || tick<launch;
            if(hint.hidden!==hidden)hint.hidden=hidden;
            if(hint.textContent!==label)hint.textContent=label;
            hint.classList.toggle('landed',game.combo>0 || miss);
            const data={hits:game.hits,strikes:game.strikes,combo:game.combo,nextTick:game.target,level:game.level,echo:game.echo??'',
                section:area,action:tick<running?cam.stage:body.hit?body.move:'recover'};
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
            if(cam.stage==='walk')stroll(g,cam,art);
            else if(cam.stage==='run')runner(g,cam,game,body,art);
            view.river(g,cam);
            view.petals(g,cam);
            if(tick>=launch)marks(g,cam,game,art);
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
