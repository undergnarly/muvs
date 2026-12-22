import { clamp, ease } from './current';
import { figure, slash, stamp } from './paper';
import { gait } from './road';
import { jumps } from './trail';
import { beat } from './rhythm';

// Rectangle bounds, the point on the contact plane and the painted
// character's standing height in sheet pixels. Register the belt across
// flight cels, the planted sole across stride cels and the palm on vaults.
function cel(x,y,right,bottom,pivot,base,unit=305){
    return [x,y,right-x,bottom-y,pivot,base,unit];
}
// Ankle registration in the 4×4 compact jog. The second eight drawings
// carry the opposite foot forward. The sole lifts in the last two poses.
const jog=Array.from({length:16},(_,i)=>{
    const col=i%4,row=i>>2;
    const x=col*314,y=row*314;
    const axis=[158,473,789,1101][col];
    const floor=[288,601,915,1228][row];
    return cel(x,y,Math.min(1254,x+314),Math.min(1254,y+314),axis,floor,249);
});
const air=[
    cel(1,69,320,365,187,360),
    cel(341,20,644,376,515,343),
    cel(665,10,1098,363,912,314),
    cel(1099,56,1448,367,1270,351),
    cel(6,406,333,687,176,705),
    cel(375,402,642,692,526,705),
    cel(720,399,1069,705,885,695),
    cel(1097,409,1406,704,1284,718),
    cel(2,737,356,1064,187,1044),
    cel(361,744,665,1032,523,1040),
    cel(691,733,1060,1000,867,1016),
    cel(1067,722,1440,1037,1223,1026),
];
const fall=[
    cel(2,6,412,408,198,402,347),
    cel(443,8,789,406,608,394,347),
    cel(880,1,1174,416,1084,395,345),
    cel(39,419,370,815,228,806,342),
    cel(421,436,810,809,619,794,350),
    cel(822,542,1248,811,1026,790,352),
    cel(4,918,398,1210,212,1201,343),
    cel(406,832,779,1224,608,1176,350),
    cel(791,882,1252,1228,1047,1207,350),
];

// Shared Oud cels. The guard stands on the same timber deck for the
// whole approach, then staggers, falls and fades behind the runner.
const fight=[
    cel(328,60,621,312,453,302,268),
    cel(635,13,918,311,770,302,268),
    cel(941,55,1252,311,1070,302,268),
    cel(9,412,310,625,128,615,268),
    cel(322,320,623,625,465,615,268),
    cel(939,330,1247,620,1095,615,268),
];
const guard=[
    cel(1,646,285,932,143,914,247),
    cel(630,644,892,937,771,914,247),
    cel(4,945,305,1249,142,1231,247),
    cel(320,952,621,1248,459,1231,247),
    cel(631,950,916,1246,764,1231,247),
    cel(944,981,1245,1246,1090,1231,247),
];
const sentries=jumps.filter(j=>j.move==='strike');
export function guards(g,{x,line,tick,u,size,w,still},game,art){
    for(const enemy of sentries){
        const x0=x(enemy.tick)+size*.72;
        if(x0>w+size || x0<-size)continue;
        const y=line-u*enemy.from.height;
        const action=game.action?.tick===enemy.tick?game.action:null;
        const age=tick-(action?.hit?Math.max(enemy.tick,action.at/beat):enemy.tick);
        const down=action?.hit && age>=.08;
        const frame=down?(age<.39?4:5):age< -1.3?0:age<-.54?1:age<-.03?2:3;
        const scale=size*.98;
        const cx=x0+scale*(down?.46*ease(.07,.71,age):-.09*ease(-1.1,0,age));
        g.save();
        g.globalAlpha=1-ease(.8,1.26,age);
        stamp(g,art.mist,cx,y-scale*.52,scale*1.45,scale*1.44,.81);
        figure(g,art.duel,guard[frame],cx,y,scale,-1);
        if(down && !still){
            const impact=1-ease(.13,.68,age);
            stamp(g,art.ink[7],cx,y-size*.61,scale*1.29,scale*1.05,impact*.86);
            stamp(g,art.ink[8],cx+scale*.48,y-size*.74,scale*1.56,scale*.98,impact);
        }
        g.restore();
    }
}
// Numbered cels, never rotation or interpolation of a static cutout.
// The upside-down frames in particular are individually painted.
const sequences={
    leap:[0,1,1,2,2,11,3],
    flip:[0,4,5,5,6,6,7,3],
    climb:[0,1,2,1,7,11,3],
    hurdle:[0,7,7,11,3],
    vault:[8,9,10,11,3],
    screen:[0,7,7,7,8,8,6],
    catch:[0,1,2,3,6],
    trip:[4,5,6,6],
};

function artFrame(body,step){
    if(body.move==='strike'){
        if(!body.hit)return ['duel',5];
        const k=Math.min(4,Math.floor(body.progress*5));
        return ['duel',[1,2,3,4,0][k]];
    }
    if(body.move==='run'){
        if(body.slip>.5 || body.land>.58)return ['recover',6];
        return ['jog',step.frame];
    }
    const move=body.hit?body.move:body.move==='vault'||body.move==='hurdle'?'trip':'catch';
    const seq=sequences[move];
    const n=move==='catch'?[.15,.57,.74,.9,1].findIndex(end=>body.progress<=end)
        :Math.min(seq.length-1,Math.floor(seq.length*body.progress));
    return [body.hit && move!=='screen'?'flight':'recover',seq[n]];
}

export function runner(g,cam,game,body,art){
    const {size:u,line,tick,anchor,still,weight,distance}=cam;
    const y=line-body.height*cam.u;
    const step=gait(distance);
    const [sheet,index]=artFrame(body,step);
    const rect=({jog,flight:air,recover:fall,duel:fight})[sheet][index];
    const p=body.progress,arc=Math.sin(p*Math.PI);
    const live=body.move!=='run';
    const phase=Math.floor(step.frame/3);
    const marks=art.ink;
    stamp(g,art.mist,anchor,y-u*.54,u*1.84,u*1.62,.92);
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
    let dx=sheet==='jog'?step.shift*cam.u:0,dy=0;
    const hand=body.hand;
    if(hand){
        let palm;
        if(sheet==='flight' && index===9)palm=[590,984];
        if(sheet==='flight' && index===10)palm=[799,982];
        if(sheet==='recover' && index===2)palm=[1124,18];
        if(sheet==='recover' && index===3)palm=[295,544];
        if(palm){
            const contact=ease(.03,.65,hand.weight);
            dx=u*clamp(hand.x*cam.u/(u*100)-(palm[0]-rect[4])/rect[6],-.21,.21)*contact;
            dy=u*clamp(hand.y*cam.u/(u*100)-(palm[1]-rect[5])/rect[6],-.34,.34)*contact;
        }
    }
    g.save();
    g.imageSmoothingQuality='high';
    figure(g,art[sheet],rect,anchor+dx,y+dy,u,1);
    g.restore();
}
