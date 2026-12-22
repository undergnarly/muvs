import { clamp, ease, random } from './current';
import { beat } from './rhythm';
import { brush, ivory, red, stamp } from './paper';

export const precise=hit=>Math.abs(hit.at-hit.tick*beat)<=.065;

export function mark(g,x,y,r,remaining,active,ready,air,still,art){
    const pulse=still?0:(1-clamp(Math.ceil(remaining)-remaining))**5;
    const radius=r*(active?1.15+.32*pulse:1);
    g.save();
    g.translate(x,y);
    g.strokeStyle=ivory;
    g.lineWidth=2;
    g.fillStyle=air?ivory:red;
    g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.fill();g.stroke();
    if(air){
        g.strokeStyle=red;g.stroke();
        g.fillStyle=red;
        g.beginPath();g.arc(0,0,radius*.43,0,Math.PI*2);g.fill();
    }
    if(active){
        const distance=still?1:ease(0,3.8,remaining);
        const d=r*(4+distance*5+pulse);
        stamp(g,art.ink[4],0,0,d,d,ready?1:.76);
        if(!still){
            for(const sign of [-1,1]){
                const a=sign*d*.45;
                brush(g,a,-radius*.32,a+sign*r*(.56+1.2*pulse),-radius*.32,1.9,red,.6+.4*pulse);
            }
        }
    }
    g.restore();
}

export function impactInk(g,cam,game,body,art){
    const hit=game.last;
    if(!hit || !game.combo || cam.still)return;
    const age=cam.t-hit.at;
    const accent=hit.at===game.promoted;
    const p=age/(accent?.46:.29);
    if(p<0 || p>=1)return;
    const size=cam.size*(accent?1.68:precise(hit)?1.14:.82);
    const x=cam.x(hit.tick), y=cam.line-body.height*cam.u;
    const rnd=random(hit.tick*4);
    const reach=size*(1-(1-p)**3);
    g.save();
    g.globalAlpha=(1-p*p)*.93;
    g.translate(x,y);
    stamp(g,art.ink[6],-reach*.52,-size*.05,reach*1.85,size*.28,.82);
    // Vermilion spatters trail the feet, leaving the next mark visible.
    for(let i=0;i<(accent?19:9);i++){
        const dx=(.28-rnd()*1.42)*reach;
        const dy=-(.04+rnd()*.65)*reach+size*p*p*.21;
        brush(g,dx,dy,dx-(.05+rnd()*.16)*size*(1-p),dy*.92,
            size*(.025+rnd()*.062),red,.9);
    }
    g.restore();
}
