import { brush, ivory, layer, stamp } from './paper';
import { random } from './current';

// Draw each brush field once. Periodic contours meet at both ends of the
// sheet; parallax comes from moving entire strips, not animating every shoot.
function paddy(seed,rows){
    const g=layer(960,384),rand=random(seed);
    const pitch=310/rows;
    const bank=(x,i)=>{
        const a=x/960*Math.PI*2;
        return 41+i*pitch+(1-i/rows)*36*Math.sin(a+seed)+
            16*Math.cos(2*a+i*.31)+7*Math.sin(4*a-i*.45)+3*Math.sin(7*a+i*.12);
    };
    for(let i=0;i<=rows;i++){
        const wash=g.createLinearGradient(0,i*pitch,0,(i+2)*pitch);
        wash.addColorStop(0,'#efeacf');
        wash.addColorStop(.52,i%2?'#bac4a1':'#c4ccb8');
        wash.addColorStop(1,'#83917d');
        g.fillStyle=wash;
        g.beginPath();
        for(let x=0;x<=960;x+=4)g.lineTo(x,bank(x,i));
        g.lineTo(960,384);g.lineTo(0,384);g.fill();
        for(let x=0;x<960;x+=2){
            const y=bank(x,i),dy=bank(x+4,i)-y;
            brush(g,x,y,x+4,y+dy,4+rand()*5,'#475747',.88);
            brush(g,x,y+4,x+3,y+4+dy,2+rand()*4,'#667454',.74);
            if(rand()<.7)brush(g,x,y-1,x-2+rand()*4,y-3-rand()*7,1+rand()*1.6,'#4b583c',.7);
            if(rand()<.38)brush(g,x,y+8,x+3+rand()*21,y+8,1+rand()*2,ivory,.64);
            if(i && rand()<.32)brush(g,x,y-2,x+rand()*9,y-4-rand()*6,1.6,'#82915c',.84);
        }
    }
    return g.canvas;
}

function bamboo(){
    const g=layer(440,640),rand=random(145);
    for(let i=0;i<14;i++){
        const base=60+rand()*315,lean=rand()*120-60;
        const ink=i<8?'#556b5e':'#182a25',r=4+rand()*7;
        for(let y=660;y>-65;y-=64){
            const x=base-lean*y/640;
            brush(g,x,y,x+lean*.1,y-63,r,ink,.94);
            brush(g,x-r*.6,y,x+r*.6,y,3,ink);
            if(rand()<.46){
                const dir=rand()>.5?1:-1;
                brush(g,x,y,x+dir*70,y-30,1.8,ink);
                for(let j=0;j<12;j++){
                    const d=rand()*68,ax=x+dir*d,ay=y-d*.43;
                    const drop=rand()*72-36;
                    g.fillStyle=ink;
                    g.beginPath();g.moveTo(ax,ay);
                    g.quadraticCurveTo(ax+dir*35,ay-12,ax+dir*56,ay+drop);
                    g.quadraticCurveTo(ax+dir*28,ay-1,ax,ay);g.fill();
                }
            }
        }
    }
    // Dissolve each grove into the sky on all four edges.
    g.globalCompositeOperation='destination-in';
    for(const mask of [g.createLinearGradient(0,0,440,0),g.createLinearGradient(0,0,0,640)]){
        mask.addColorStop(0,'#0000');mask.addColorStop(.19,'#000');
        mask.addColorStop(.79,'#000');mask.addColorStop(1,'#0000');
        g.fillStyle=mask;g.fillRect(0,0,440,640);
    }
    return g.canvas;
}

function ribbon(g,img,w,top,height,tile,shift,alpha){
    if(alpha<.003)return;
    g.save();g.globalAlpha*=alpha;
    for(let x=-(shift%tile);x<w;x+=tile)g.drawImage(img,x,top,tile+.6,height);
    g.restore();
}

export function highlands(art,temple,hills){
    const far=paddy(11,9),near=paddy(13,6),canes=bamboo();
    function backdrop(g,{w,h,zone,travel,still,line}){
        const q=Math.min(w*1.38,h),t=still?0:travel;
        const {fields,village,forest,summit}=zone;
        ribbon(g,far,w,line-q*.30,q*.4,q*1.48,t*q*.012,fields*.73);
        if(village || forest || summit){
            const gap=q*.54,scroll=t*q*.018;
            for(let i=Math.floor(scroll/gap)-1;i<=(scroll+w)/gap+1;i++){
                const cx=(i+.5)*gap-scroll;
                const side=i%2?-1:1;
                if(village){
                    const width=q*(.34+.04*Math.cos(i));
                    const img=art.roofs[Math.abs(i)%3].image;
                    const y=line-q*(.226+.018*Math.cos(i*1.42));
                    stamp(g,img,cx,y,side*width,width*img.height/img.width,.78*village);
                    stamp(g,art.tree,cx+width*.55,y+q*.02,q*.46,q*.25,.8*village);
                }
                if(forest){
                    stamp(g,hills,cx,line-q*.13,q*.87*side,q*.74,forest*.51);
                    stamp(g,canes,cx,line-q*.27,q*.62*side,q*.87,forest*(i%2?.53:.28));
                    stamp(g,art.tree,cx+q*.27,line-q*.17,q*.78*side,q*.43,forest*.69);
                }
                if(summit){
                    stamp(g,hills,cx,line-q*.25,side*q*.69,q*.72,summit*.75);
                    if(i%2)stamp(g,temple,cx,line-q*.29,q*.54,q*.57,summit*.8);
                }
            }
        }
    }
    function ground(g,{w,h,line,travel,zone,still}){
        const t=still?0:travel,depth=h-line,scale=Math.min(w*1.4,h);
        const {fields,forest,summit}=zone;
        // Bring the nearest step up to the foundations, leaving air
        // around the runner on the deck above.
        ribbon(g,near,w,line-depth*.15,depth*1.28,scale*1.28,t*scale*.043,fields);
        if(forest || summit){
            const wash=g.createLinearGradient(0,line-depth*.14,0,h);
            wash.addColorStop(0,'#d8ded600');
            wash.addColorStop(.26,'#d8ded6');
            wash.addColorStop(.67,'#657766');
            wash.addColorStop(1,'#203936');
            g.save();
            g.globalAlpha=forest;
            g.fillStyle=wash;
            g.fillRect(0,line-depth*.14,w,depth*1.15);
            g.restore();
            const gap=scale*.54,scroll=t*scale*.031;
            for(let i=Math.floor(scroll/gap)-1;i<=(scroll+w)/gap+1;i++){
                const x=(i+.5)*gap-scroll;
                const s=i%2?1:-1;
                if(forest){
                    stamp(g,art.tree,x,line+depth*.42,scale*1.1,depth*(.87+.14*Math.sin(i)),.87*forest);
                    stamp(g,canes,x+gap*.54,line+depth*.8,s*scale*.64,depth*1.6,.95*forest);
                }
                if(summit)stamp(g,hills,x,line+depth*.26,s*scale*.87,depth*.69,.67*summit);
            }
        }
        if(zone.land){
            const haze=g.createLinearGradient(0,line-(h-line)*.12,0,h);
            haze.addColorStop(0,'#f8f3e900');
            haze.addColorStop(.18,'rgba(248,243,233,'+(.82*summit+.12*forest)+')');
            haze.addColorStop(.68,'#f8f3e9bb');
            haze.addColorStop(1,ivory);
            g.save();g.globalAlpha=zone.land;g.fillStyle=haze;
            g.fillRect(0,line-depth*.12,w,depth*1.12);g.restore();
        }
    }
    return {backdrop,ground,canes};
}
