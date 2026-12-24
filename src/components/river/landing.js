import { clamp, ease, mix } from './current';
import { dock, island, launch } from './arrival';
import { stamp, brush, ivory } from './paper';

import { stunt } from './stunt';

export function headland(g,cam,art){
    const {x,line,u,w}=cam;
    const start=x(island.start), base=line-island.height*u;
    if(start+u*5<0)return;
    // A canopy above the skiff, with the path crossing the exposed roots.
    stamp(g,art.tree,start+1.19*u,base-1.05*u,4.2*u,2.28*u,.66);
    for(const [i,h] of [.33,.24,.54,.41,.22,.36].entries()){
        const cx=start+u*[.31,.65,1.63,2.2,2.55,3.96][i];
        if(cx>-u && cx<w+u)stamp(g,art.grass[i%3],cx,base-h*u*.37,h*u*1.4,h*u,.87);
    }
}

function ripple(g,cx,y,size,phase,alpha){
    if(phase<0 || phase>=1)return;
    const width=size*(.12+phase*1.48);
    for(const side of [-1,1]){
        const from=cx+side*width*.57;
        brush(g,from,y,cx+side*width,y+1,1.37,ivory,alpha*(1-phase));
        brush(g,from,y+2,cx+side*width*.78,y+3,.89,'#2a2828',alpha*(1-phase));
    }
}

export function mooring(g,cam,art){
    const {tick:t,w,x,size:s,line,still,u}=cam;
    const bank=x(island.start);
    if(bank< -s)return;
    // Approach with zero speed at the mooring. The stern settles again
    // after the passenger pushes away. All phases follow the music clock.
    const remain=clamp(1-t/dock);
    const push=ease(19.7,21.6,t);
    const bow=bank+s*.08-(bank-w*.414)*remain*remain-push*s*.23;
    const recoil=still?0:Math.sin((t-20)*3.5)*push*Math.exp(-Math.max(0,t-20)*.9);
    const bob=still?0:s*(.016*Math.sin(t*1.45)+.043*recoil);
    const boatW=4.55*s,boatH=boatW*242/1174;
    const water=line+bob;
    const deck=water-s*.212;
    const cx=bow-.48*boatW;
    if(!still){
        for(let i=0;i<4;i++){
            const p=(t*.52+i*.25)%1;
            ripple(g,cx-s*(1.9+p),line+s*p*.32,s,p,clamp(remain*3));
        }
        ripple(g,bow,line+1,s,(t-dock)/3,.97);
        ripple(g,bow,line+2,s,(t-20)/4,.93);
    }
    const tilt=still?0:.007*Math.sin(t*.9)+recoil*.027;
    stamp(g,art.boat,cx,water-boatH*.42,boatW,boatH,1,tilt);
    if(t>=launch)return;
    const out=ease(19.35,20.93,t);
    const here=bow-s*(1.36-.14*ease(15,17.4,t)-.8*ease(17.4,19.3,t));
    const y=mix(deck+(here-cx)*tilt,line-u*island.height,out)
        -s*.108*4*out*(1-out);
    const foot=mix(here,cam.anchor,out);
    const rise=ease(14.6,17.5,t);
    const step=ease(17.5,19.3,t);
    const move=t<17.5?'rise':'leap';
    const progress=t<17.5?rise:t<19.3?step:out;
    stunt(g,cam,{move,progress,hit:true,land:0,slip:0,kneel:1-rise},art.jog,y,foot);
}
