import { clamp, ease } from './current';
import { figure, stamp } from './paper';

// Rectangle bounds, the point on the contact plane and the painted
// character's standing height in sheet pixels. Register the belt across
// flight cels, the planted sole across stride cels and the palm on vaults.
function cel(x,y,right,bottom,pivot,base,unit=305){
    return [x,y,right-x,bottom-y,pivot,base,unit];
}
const run=[
    cel(4,7,358,342,195,332),
    cel(372,9,705,342,553,332),
    cel(728,9,1045,343,911,333),
    cel(1091,10,1444,330,1268,324),
    cel(2,375,355,712,198,697),
    cel(373,374,696,710,553,697),
    cel(724,374,1048,710,909,697),
    cel(1080,376,1446,707,1261,683),
    cel(6,777,330,1073,169,1051),
    cel(345,730,699,1060,557,1050),
    cel(701,767,1081,1060,931,1050),
    cel(1094,742,1425,1062,1283,1050),
];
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

function artFrame(game,body,tick){
    if(body.move==='run'){
        if(body.slip>.5)return ['recover',6];
        if(body.land>.24)return ['stride',10];
        if(game.target-tick<.21 && game.target>=tick && !game.echo)return ['stride',8];
        if(game.action?.hit && game.action.tick>=tick && game.action.tick-tick<.4)return ['stride',8];
        return ['stride',Math.floor(tick*4)%8];
    }
    const move=body.hit?body.move:body.move==='vault'||body.move==='hurdle'?'trip':'catch';
    const seq=sequences[move];
    const n=move==='catch'?[.15,.57,.74,.9,1].findIndex(end=>body.progress<=end)
        :Math.min(seq.length-1,Math.floor(seq.length*body.progress));
    return [body.hit && move!=='screen'?'flight':'recover',seq[n]];
}

export function runner(g,cam,game,body,art){
    const {u,line,tick,anchor,still,weight}=cam;
    const y=line-body.height*u;
    const [sheet,index]=artFrame(game,body,tick);
    const rect=({stride:run,flight:air,recover:fall})[sheet][index];
    const p=body.progress,arc=Math.sin(p*Math.PI);
    const live=body.move!=='run';
    const phase=Math.floor(tick*4);
    const marks=art.ink;
    stamp(g,art.mist,anchor,y-u*.54,u*1.84,u*1.62,.92);
    if(!still){
        // Dry bristles follow the scarf, sweep into the jump, then
        // break into flecks on the descent. Keep the hat silhouette open.
        if(!live && !body.land){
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
    let dx=0,dy=0;
    const hand=body.hand;
    if(hand){
        let palm;
        if(sheet==='flight' && index===9)palm=[590,984];
        if(sheet==='flight' && index===10)palm=[799,982];
        if(sheet==='recover' && index===2)palm=[1124,18];
        if(sheet==='recover' && index===3)palm=[295,544];
        if(palm){
            const contact=ease(.03,.65,hand.weight);
            dx=u*clamp(hand.x/100-(palm[0]-rect[4])*1.083/rect[6],-.21,.21)*contact;
            dy=u*clamp(hand.y/100-(palm[1]-rect[5])*1.083/rect[6],-.34,.34)*contact;
        }
    }
    g.save();
    g.imageSmoothingQuality='high';
    figure(g,art[sheet],rect,anchor+dx,y+dy,u*1.083,1);
    g.restore();
}
