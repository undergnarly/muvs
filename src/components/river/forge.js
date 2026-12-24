import { beat, drop, windowSec } from './rhythm';
import { clamp, ease, random } from './current';
import { brush, ivory, layer, red, soot } from './paper';
import { strokes } from './honing';

// Inked close-up. The blade travels along its own axis so that the edge
// remains seated on the whetstone during both the draw and return.
function stone(){
    const g=layer(960,320);
    g.scale(1.5,1.5);
    const rng=random(124);
    g.fillStyle='#d9d5cb';g.fillRect(0,0,640,214);
    for(let i=0;i<270;i++){
        const x=rng()*790-130,y=rng()*230;
        brush(g,x,y,x+40+190*rng(),y-27,2+18*rng(),i%5?ivory:soot,.2);
    }
    g.fillStyle=soot;
    g.beginPath();g.moveTo(112,190);g.lineTo(217,102);g.lineTo(429,102);
    g.lineTo(541,192);g.lineTo(545,220);g.lineTo(103,220);g.fill();
    g.fillStyle='#85847d';
    g.beginPath();g.moveTo(123,185);g.lineTo(220,104);g.lineTo(427,104);g.lineTo(528,185);g.fill();
    for(let i=0;i<690;i++){
        const x=rng()*435+108,y=102+rng()*110;
        if(Math.abs(x-320)>102+(y-102)*1.13)continue;
        brush(g,x,y,x+18*rng(),y-rng()*5,1+rng()*7,i%3?soot:ivory,.42);
    }
    for(let i=0;i<46;i++){
        const x=rng()*640;
        brush(g,x,201,x+48,191,rng()*40,soot,.95);
    }
    return g.canvas;
}

function sword(g,draw){
    g.save();g.translate(320,106);g.rotate(-.17);g.translate(draw,-3);
    g.fillStyle=soot;
    g.beginPath();g.moveTo(-196,-42);g.quadraticCurveTo(123,-28,444,-62);
    g.quadraticCurveTo(426,-17,365,-13);
    g.quadraticCurveTo(74,10,-196,0);g.fill();
    g.fillStyle='#acaeae';
    g.beginPath();g.moveTo(-188,-30);g.quadraticCurveTo(167,-24,434,-56);
    g.quadraticCurveTo(418,-24,361,-19);
    g.quadraticCurveTo(71,5,-188,-3);g.fill();
    brush(g,-178,-18,385,-29,15,ivory,.87);
    brush(g,-180,-3,300,-10,6,'#fff');
    g.fillStyle=soot;g.fillRect(-427,-43,224,41);
    for(let i=0;i<11;i++){
        const x=-226-i*19;
        brush(g,x,-43,x+18,-4,10,'#9c9180');
        brush(g,x+16,-41,x,-5,9,'#d8d0ba');
    }
    g.fillStyle=soot;g.beginPath();g.ellipse(-199,-23,14,58,0,0,Math.PI*2);g.fill();
    g.fillStyle='#b88746';g.fillRect(-186,-42,17,42);
    g.restore();
}

export function forge(){
    const print=stone();
    return (g,w,h,t,game,ru,still)=>{
        const alpha=still?1:ease(.22,1.24,t)*(1-ease(drop-.49,drop,t));
        if(!alpha)return;
        const wide=w>h;
        const width=Math.min(w*(wide?.41:.93),h*(wide?.77:.65),510);
        const height=Math.min(h*(wide?.32:.196),width*.43);
        const x=wide?w-width-w*.045:(w-width)*.5;
        const y=wide?h*.37:h*.592;
        const age=t-game.cut,flare=1-ease(.04,.36,age);
        const remaining=game.next-t;
        const cue=clamp(remaining/(beat*1.85));
        const ready=Math.abs(remaining)<=windowSec;
        const ink=ready || flare>0?red:soot;
        g.save();g.globalAlpha=alpha;g.translate(x,y);
        const artH=height-22;
        g.save();g.scale(width/640,artH/214);
        g.beginPath();g.moveTo(9,9);g.lineTo(640,0);g.lineTo(629,206);g.lineTo(0,214);
        g.closePath();g.lineWidth=6;g.strokeStyle=soot;g.stroke();g.clip();
        g.drawImage(print,0,0,640,214);
        const pull=game.hits%2?1:-1;
        const sweep=still?1:ease(0,.23,age);
        sword(g,pull*(sweep*2-1)*103);
        if(flare>0 && !still){
            const rng=random(game.hits+105);
            for(let i=0;i<26;i++){
                const d=(35+rng()*184)*(1-flare*.72);
                const x=320-pull*d,y=107-d*rng()*.78;
                brush(g,x,y,x-pull*38,y-rng()*15,3+rng()*7,i%3?ivory:red,flare);
            }
        }
        g.restore();
        // A closing ink ring gives the cue without requiring a precise
        // tap on the moving sword. The entire game surface accepts input.
        const r=Math.min(artH*.138,15);
        g.save();g.translate(width*.5,artH*.49);
        for(const [radius,color,weight] of [[r+2,ivory,4],[r,red,2],[r*(1+cue*1.5),ivory,2]]){
            if(weight===2 && color===ivory && (still||!Number.isFinite(remaining)))continue;
            g.strokeStyle=color;g.lineWidth=weight;
            g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.stroke();
        }
        g.fillStyle=ink;g.beginPath();g.arc(0,0,r*.52,0,Math.PI*2);g.fill();
        g.restore();
        g.fillStyle=ink;g.textAlign='center';g.font='600 13px system-ui,sans-serif';
        const label=Number.isFinite(remaining)?(ru?'Точи катану в бит':'Tap on beat to sharpen'):(ru?'К бою':'Ready');
        g.fillText(label+'   ·   '+game.hits+' / '+strokes.length,width*.5,height-3,width-4);
        g.restore();
    };
}
