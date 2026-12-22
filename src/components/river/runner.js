import { clamp, ease, mix } from './current';
import { red, ivory, brush } from './paper';

// Local space is one hundred brush units from the ground to the crown.
// The ankle travels backwards with the deck while the foot is planted.
const cycle=[
    [14,0,0], [3,0,0], [-8,0,0], [-19,0,.18], [-29,5,.56],
    [-36,15,.97], [-35,26,1.28], [-27,31,1.26], [-13,30,1.05],
    [2,24,.76], [15,19,.42], [23,12,.03], [23,6,-.12],
];
function foot(step){
    const f=(step%1)*cycle.length,i=Math.floor(f);
    return cycle[i].map((v,j)=>mix(v,cycle[(i+1)%cycle.length][j],f-i));
}
const ink='#141314', charcoal='#353033';
function path(g,color,...pts){
    g.fillStyle=color;
    g.beginPath();
    g.moveTo(pts[0],pts[1]);
    for(let i=2;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);
    g.closePath();
    g.fill();
}
function bone(g,x,y,x2,y2,a,b,c){
    const angle=Math.atan2(y2-y,x2-x),u=Math.sin(angle),v=Math.cos(angle);
    path(g,c,x-a*u,y+a*v,x2-b*u,y2+b*v,x2+b*u,y2-b*v,x+a*u,y-a*v);
}
function leg(g,far,ankle,height,bend){
    const [x,rise,angle]=ankle;
    const y=height-rise-4, d=Math.max(.1,Math.hypot(x,y));
    const k=Math.sqrt(Math.max(0,25*25-d*d*.25))/d;
    const a=x*.5+y*k,b=y*.5-x*k,c=far?charcoal:ink;
    bone(g,a,b,x,y,5.6,2.6,c);
    bone(g,a+.6,b,x+.5,y,2.6,1.8,ink);
    g.save();
    g.translate(x,y);
    g.rotate(angle);
    path(g,c,-4,-3,2,-4,6,0,12,1.4,12,3.8,-4,4);
    brush(g,-4,3.7,13,3.6,1,ink);
    g.restore();
    g.save();
    g.rotate(Math.atan2(b,a)-Math.PI/2);
    path(g,c,-10,-2,8,-3,12,14,10,29,4,28,-9,32,-15-bend,26,-11,25,-13,18);
    brush(g,4,1,9,27,1.5,ivory,.26);
    brush(g,-2,9,-10-bend,31,2.8,ivory,.16);
    brush(g,-8,8,-19-bend,32,3,ink);
    g.restore();
}
function arm(g,far,x,y,handX,handY){
    const dx=handX-x,dy=handY-y,len=Math.max(.1,Math.hypot(dx,dy));
    const k=Math.sqrt(Math.max(0,18*18-len*len*.25))/len;
    const a=x+dx*.5-dy*k,b=y+dy*.5+dx*k,c=far?charcoal:ink;
    bone(g,x,y,a,b,7,7,c);
    bone(g,a,b,handX,handY,4.4,2.3,c);
    path(g,c,a-9,b+6,x-7,y+1,x+4,y-4,a+5,b-4,a+5,b+4,a-4,b+9);
    brush(g,x-4,y,a-8,b+8,1.9,ivory,far?.1:.38);
    path(g,c,handX-3,handY+1,handX+1,handY-3,handX+6,handY,handX+4,handY+4,handX,handY+4);
}

function costume(g,wind,tilt){
    g.save();
    g.rotate(tilt);
    // Loose jacket, tied sash and the scabbard at the hip.
    path(g,ink,-13,1,-11,-12,-17,-22,-10,-31,-3,-34,9,-31,12,-22,8,-4,12,3);
    path(g,charcoal,-15,-21,-11,-30,4,-33,-3,-26,-8,-8);
    brush(g,-7,-32,5,-8,2.5,ivory,.62);
    brush(g,8,-28,3,-8,1.8,ivory,.35);
    bone(g,-11,-2,10,-3,2,2,red);
    bone(g,-54,20,18,-10,1.9,1.35,ink);
    bone(g,8,-11,12,-4,1.2,1,ink);
    brush(g,-54,19,-7,0,1,ivory,.42);
    // Two independently streaming ends of the silk scarf.
    g.translate(0,-32);
    g.rotate(-tilt*.72);
    for(let j=0;j<2;j++){
        g.beginPath();
        for(let i=0;i<=12;i++){
            const x=i*(j?4:5.7),y=(j?-.12:.09)*x+Math.sin(x*.126-wind+j)*(.09*x+1);
            g.lineTo(-x,y);
        }
        for(let i=12;i>=0;i--){
            const x=i*(j?4:5.7),y=(j?-.12:.09)*x+Math.sin(x*.126-wind+j)*(.09*x+1);
            g.lineTo(-x,y+4.2-i*.33);
        }
        g.fillStyle=red;g.fill();
    }
    path(g,ink,-7,0,-10,-12,-1,-18,8,-14,8,-9,11,-6,8,-6,7,-1,3,-1,3,3);
    brush(g,0,-6,8,-6.5,1.5,ivory,.67);
    bone(g,-9,1,6,2,2.8,2.3,red);
    g.rotate(.086+Math.sin(wind*.46)*.04);
    path(g,ink,-24,-8,-6,-18,-2,-21,4,-20,24,-11,27,-10,11,-9,-6,-7,-22,-7);
    brush(g,-25,-7,30,-11,2.2,ink);
    brush(g,-4,-19,-20,-9,1.9,ivory,.45);
    brush(g,2,-19,18,-12,1.35,ivory,.48);
    g.restore();
}

export function runner(g,x,y,size,tick,motion){
    const {progress:p,move,hit,hand,land,slip}=motion;
    // Three steps per two beats. Opposing hands follow the lead knee.
    const step=tick*.75, wind=tick*3.8;
    const flying=Math.sin(Math.PI*p), jump=hit?flying:0;
    const vault=move==='vault', tuck=move==='flip', high=move==='climb';
    const grab=hand?.weight??0;
    const dip=land*10+slip*9+grab*10;
    const hip=49-3.3*Math.sin((step-.015)*Math.PI*4)-dip;
    const tilt=.37+.043*Math.cos(step*Math.PI*4)+grab*.67+slip*.4+land*.35;
    const curl=tuck && hit?ease(.11,.92,p):0;
    const shoulder=[Math.sin(tilt)*25,-Math.cos(tilt)*25];
    g.save();
    g.translate(x,y);
    g.scale(size/100,size/100);
    g.translate(0,-hip);
    g.rotate(curl*Math.PI*2);
    for(let i=0;i<2;i++){
        const far=i===0, swing=Math.sin((step+i*.5-.5)*Math.PI*2);
        const ankle=foot(step+i*.5);
        const reach=tuck?0:Math.sin(2*Math.PI*p);
        const target=far?[tuck?5:26-reach*9,high||tuck?39:27+12*reach,-.12]
            :[tuck?-14:vault?14:-37,tuck?44:24-9*reach,1.1];
        const weight=clamp(flying*1.35);
        const pose=ankle.map((v,j)=>mix(v,target[j],weight));
        // A missed jump leaves both legs hanging until the ledge catch.
        if(!hit){
            pose[1]*=.23;
            pose[0]*=.66;
        }
        if(!far)costume(g,wind,tilt);
        leg(g,far,pose,hip,Math.sin(wind+i)*3);
        const ax=shoulder[0]+(far?2:-3),ay=shoulder[1];
        const tx=tuck?16:far?-21:33,ty=tuck?-2:far?-7:-35-10*(high?1:0);
        let hx=mix(ax+6-swing*24,tx,jump);
        let hy=mix(ay+29-21*ease(-.2,1,-swing),ty,jump);
        if(grab && (!far || !hit)){
            hx=mix(hx,hand.x+(far?4:0),grab);
            hy=mix(hy,hand.y+hip-3,grab);
        }
        arm(g,far,ax,ay,hx,hy);
    }
    g.restore();
}
