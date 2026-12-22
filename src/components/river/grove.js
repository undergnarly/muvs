import ink from './sumi.webp';
import { cadence } from './cadence';
import { beat } from './rhythm';
import { ease, random } from './current';
import { brush, canvasScene, ivory, red, soot } from './paper';
import { ranking } from './ranking';
import { halls, jumps, pace, pose } from './trail';
import { scenery } from './park';
import { gallery, ground, screens } from './roofs';
import { runner } from './runner';

const rise=(tick,from,to,length)=>ease(from-length,from,tick)-ease(to,to+length,tick);
function camera(frame,hit){
    const {w,h,t,still}=frame;
    const tick=t/beat;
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
    const zoom=still?1:1+close*.12+accent+.034*Math.sin(tick*Math.PI/16);
    const u=Math.min(w*.179,h*.139,144)*zoom;
    const line=h*(.635+.053*city);
    const anchor=w*(w<h?.255:.285);
    const x=n=>anchor+(n-tick)*u*pace;
    return {...frame,tick,zoom,city,line,x,u,anchor,dusk};
}

function marks(g,{tick,w,u,x,line,anchor,still},game){
    for(let i=game.index;i<jumps.length;i++){
        const j=jumps[i],dx=x(j.tick);
        if(dx>w+u)break;
        const distance=j.tick-tick,y=line-u*j.from.height;
        const ready=Math.abs(distance)<.408;
        const r=Math.max(5,u*.092);
        g.save();
        g.translate(dx,y);
        g.fillStyle=red;
        g.strokeStyle=ivory;g.lineWidth=2;
        g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();g.stroke();
        if(i===game.index){
            g.strokeStyle=ready?ivory:red;
            g.beginPath();g.arc(0,0,r*(1.4+(still?0:ease(0,3,distance)*1.9)),0,Math.PI*2);g.stroke();
            if(!still && distance<1.7){
                g.globalAlpha=.38*ease(1.7,.6,distance);
                g.fillStyle=red;
                g.beginPath();g.arc(0,0,r*2,0,Math.PI*2);g.fill();
            }
        }
        g.restore();
    }
    const age=tick-(game.action?.tick??-5);
    if(age<0 || age>1.5 || still)return;
    const j=jumps[game.index-1];
    const rnd=random(j.tick);
    const y=line-u*j.from.height;
    g.save();
    g.globalAlpha=1-ease(.35,1.55,age);
    for(let i=0;i<15;i++){
        const dx=anchor-u*age*(.35+rnd()*.98);
        const dy=y-u*(.11+rnd()*.34)*Math.sin(age*2.12);
        brush(g,dx,dy,dx-u*rnd()*.16,dy+2,1+rnd()*3,game.action.hit?red:soot);
    }
    g.restore();
}

function grove({canvas,back,sun,transport,ru}){
    const game=cadence();
    const view=scenery(back,sun);
    const scores=ranking(canvas,game,ru,'grove',transport.tracks);
    const hint=document.createElement('div');
    hint.className='cadence';
    canvas.parentElement.append(hint);
    const instruction=ru?'Тап, когда метка под ногами':'Tap when the mark reaches your feet';
    const strike=()=>{
        if(game.strike(transport.audioTime()))transport.foley.fire('grove',game.action.tick*beat);
    };
    function key(e){
        if(e.key!=='Enter'||e.repeat||!transport.snapshot().playing)return;
        e.preventDefault();strike();
    }
    canvas.addEventListener('keydown',key);
    return {
        resize(){},
        strike,
        draw(frame){
            const {g,t}=frame;
            game.advance(t);
            scores.update(t);
            const cam=camera(frame,game.action);
            const {anchor,u,line,tick}=cam;
            const body=pose(t,game);
            const hall=halls.some(j=>tick>=j.start+1 && tick<j.end+1);
            const area=hall?'gallery':cam.city>.5?'roofs':'shore';
            const miss=t-game.slipped<.52;
            const label=miss?(ru?'Мимо':'Miss'):game.combo?'× '+game.combo:instruction;
            const hidden=t>=game.finish;
            if(hint.hidden!==hidden)hint.hidden=hidden;
            if(hint.textContent!==label)hint.textContent=label;
            hint.classList.toggle('landed',game.combo>0 || miss);
            const data={hits:game.hits,combo:game.combo,nextTick:game.nextTick,
                section:area,action:body.hit?body.move:'recover'};
            for(const [k,v] of Object.entries(data)){
                if(canvas.dataset[k]!==String(v))canvas.dataset[k]=String(v);
            }
            view.mountain(g,cam);
            gallery(g,cam);
            ground(g,cam);
            runner(g,anchor,line-body.height*u,u,tick,body);
            screens(g,cam,game);
            view.river(g,cam);
            view.petals(g,cam);
            marks(g,cam,game);
        },
        dispose(){
            canvas.removeEventListener('keydown',key);
            hint.remove();
            scores.dispose();
        },
    };
}

export const prepare=url=>canvasScene(url,null,ink,grove);
