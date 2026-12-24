import { ease } from './current';
import { sentry, stunt } from './stunt';
import { figure, slash, stamp } from './paper';
import { gait } from './road';
import { jumps } from './trail';
import { beat } from './rhythm';

// Per-frame contact points in the original run sheet.
function cel(x,y,right,bottom,pivot,base,unit=305){
    return [x,y,right-x,bottom-y,pivot,base,unit];
}
// Two steps, with an independently posed half-step between each
// pair of the earlier contact, passing and flight drawings.
const jog=Array.from({length:32},(_,i)=>{
    const x=(i%8)*192,y=(i>>3)*192;
    return cel(x,y,x+192,y+192,x+98,y+176,154);
});
const sentries=jumps.filter(j=>j.move==='strike' || j.move==='kick');
const gates=jumps.filter(j=>j.move==='slide');

// Low hanging banner with a clear slit below the bottom rail. Its
// centre passes the runner on the held portion of the slide.
function lintel(g,cx,y,size){
    g.save();
    g.translate(cx,y);
    g.scale(size/100,size/100);
    g.fillStyle='#181518';
    g.fillRect(-39,-132,6,132);
    g.fillRect(33,-132,6,132);
    g.fillRect(-55,-128,110,9);
    g.fillRect(-47,-70,94,8);
    g.fillStyle='#93261f';
    g.fillRect(-33,-119,66,50);
    g.strokeStyle='#f5e8d5';
    g.lineWidth=5;
    g.beginPath();
    g.moveTo(-16,-102);g.lineTo(0,-86);g.lineTo(16,-102);
    g.stroke();
    g.restore();
}
export function guards(g,{x,line,tick,u,size,w,still},game,art){
    for(const gate of gates){
        const cx=x(gate.tick+.84);
        if(cx>=-size && cx<w+size)lintel(g,cx,line-gate.from.height*u,size);
    }
    for(const enemy of sentries){
        const airborne=enemy.move==='kick';
        const target=enemy.tick+(airborne?1:0);
        const x0=x(target)+size*(airborne?.88:.72);
        if(x0>w+size || x0<-size)continue;
        const y=line-u*enemy.from.height;
        const action=game.action?.tick===enemy.tick?game.action:null;
        const contact=airborne?action?.kickAt:action?.hit?action.at:null;
        const age=tick-Math.max(target,(contact??0)/beat);
        const down=contact!=null && age>=.08;
        const scale=size*.98;
        const cx=x0+scale*(down?.78*ease(.07,.68,age):-.09*ease(-1.1,0,age));
        g.save();
        g.globalAlpha=1-ease(.8,1.26,age);
        sentry(g,cx,y,scale,age,down);
        if(down && !still){
            const impact=1-ease(.13,.68,age);
            stamp(g,art.ink[7],cx,y-size*.61,scale*1.29,scale*1.05,impact*.86);
            stamp(g,art.ink[8],cx+scale*.48,y-size*.74,scale*1.56,scale*.98,impact);
        }
        g.restore();
    }
}
export function runner(g,cam,game,body,art){
    const {size:u,line,tick,anchor,still,weight,distance}=cam;
    const y=line-body.height*cam.u;
    const step=gait(distance,cam.at);
    const p=body.progress,arc=Math.sin(p*Math.PI);
    const live=body.move!=='run';
    const phase=Math.floor(step.frame/6);
    const marks=art.ink;
    if(!still){
        // Dry bristles follow the scarf, sweep into the jump, then
        // break into flecks on the descent. Keep the hat silhouette open.
        if(body.move==='strike' && body.hit){
            slash(g,anchor,y-u*.6,u,1,body.progress*1.15*beat,-.15,true);
            stamp(g,marks[5],anchor+u*.31,y-u*.6,u*1.58,u*1.06,.72*arc);
        }else if(!live && !body.land){
            stamp(g,marks[phase%3],anchor-u*.63,y-u*.54,u*1.04,u*.26,.25+weight*.24,-.06);
        }else if(live && body.hit){
            const flip=body.move==='flip';
            const slash=flip?4:p<.48?3:5;
            stamp(g,marks[slash],anchor-u*(flip?.04:.33),y-u*.42,
                u*(flip?1.46:1.24),u*(flip?1.36:.95),arc*(.48+.25*weight));
        }
        if(body.land>0 || live && !body.hit){
            stamp(g,marks[6],anchor-u*.19,y-u*.14,u*1.29,u*.38,body.land||arc*.72);
        }
        const echo=game.last?.air?(tick-game.last.tick):Infinity;
        if(echo>=0 && echo<1){
            stamp(g,marks[2],anchor-u*.45,y-u*.38,u*1.95,u*.57,.87*(1-echo),-.21);
            stamp(g,marks[8],anchor+u*.29,y-u*.48,u*1.34,u*.97,1-echo);
        }
    }
    if(live || body.land>0 || body.slip>0){
        stunt(g,cam,body,art.jog,y);
    }else{
        figure(g,art.jog,jog[step.frame],anchor+step.shift*cam.u,y,u,1);
    }
}
