import { clamp, ease, mix } from './current';
import { dock, island, walk, launch } from './arrival';
import { figure, stamp, brush, ivory } from './paper';

// The sole on the weight-bearing leg is the pivot. Each cel has its
// own baseline so standing up does not make the deck move.
const poses=[
    [15,79,275,238,164,302,305], [345,79,245,238,467,302,305],
    [650,79,252,238,784,302,305], [960,77,254,240,1086,302,305],
    [42,325,224,332,165,642,299], [344,325,248,332,439,642,299],
    [660,332,271,325,791,642,299], [962,360,260,297,1097,642,299],
    [36,716,262,275,164,968,299], [349,681,250,310,453,974,299],
    [650,660,239,330,779,974,299], [949,689,293,300,1090,974,299],
];
const feet=[136,338,538,728,921,1146,136,334,536,727,920,1144];
const strides=feet.map((foot,i)=>{
    const y=i<6?22:293;
    const x=[26,233,435,631,832,1034][i%6];
    return [x,y,202,225,foot,i<6?234:505,192];
});

export function headland(g,cam,art){
    const {x,line,u,w}=cam;
    const start=x(island.start), base=line-island.height*u;
    if(start+u*5<0)return;
    // A canopy above the skiff, with the path crossing the exposed roots.
    stamp(g,art.tree,start+1.19*u,base-1.05*u,4.2*u,2.28*u,.83);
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
    if(t>=walk)return;
    const out=ease(19.35,20.93,t);
    const here=bow-s*(1.36-.14*ease(15,17.4,t)-.8*ease(17.4,19.3,t));
    const y=mix(deck+(here-cx)*tilt,line-u*island.height,out)
        -s*.108*4*out*(1-out);
    const foot=mix(here,cam.anchor,out);
    const k=[14.7,15.3,15.93,16.56,17.74,18.17,18.59,19.26,
        19.84,20.61,21.12,21.65,22.35,23.74,24].findIndex(end=>t<end);
    const frame=[0,1,2,3,4,5,6,7,5,6,7,8,9,10,4][k];
    figure(g,art.passenger,poses[frame],foot,y,s,1);
}

export function stroll(g,cam,art){
    const {tick:t,size:s,u,anchor,line}=cam;
    const y=line-u*island.height;
    // Two short steps every three beats. Give the black silhouette a
    // translucent paper edge while passing the equally dark tree trunk.
    const step=Math.floor((t-walk)*4)%12;
    const clearing=ease(27,31,t);
    if(clearing)stamp(g,art.mist,anchor,y-s*.47,1.8*s,1.54*s,clearing);
    if(t>launch-.36)figure(g,art.passenger,poses[11],anchor,y,s,1);
    else figure(g,art.walk,strides[step],anchor,y,s,1);
}
