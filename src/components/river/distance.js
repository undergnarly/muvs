import {clamp, ease, random} from './current.js';
import {performanceFor, stroke} from './cadence.js';

// 35 fixed steps per second = 15 steps per quarter note. One byte
// stores the steering target plus a tap bit. 127 means skipped audio.
const hz=35, perBar=60, skip=127;
const lanes=[0,.73,-.64,.14,-.8,.79,-.27,.62,.02,-.7,.77,-.12,.82,-.58,.16,.61,-.7];
function course(kind){
    const rand=random(kind==='dub'?103:279);
    let at=kind==='dub'?25:34;
    return lanes.map((lane,i)=>{
        if(i)at+=27+rand()*11;
        return {at,lane:lane*(kind==='dub'?-1:1),radius:.57+.28*rand(),height:.62+.49*rand()};
    });
}
export const stones={koto:course('koto'),dub:course('dub')};

function initial(){
    return {distance:0,speed:1,pan:0,hits:0,combo:0,collisions:0,nextStone:0,
        struck:-Infinity,deflect:null,bumped:-Infinity,missed:-Infinity,last:-Infinity};
}
function step(game,frame,code){
    const t=frame/hz;
    if(code===skip){
        game.combo=0;
        game.speed=Math.min(1,game.speed);
        game.struck=-Infinity;
        return;
    }
    let target=((code&127)-63)/63;
    // Glance off a shoal instead of travelling through its centre.
    if(game.deflect && game.distance<game.deflect.end){
        const {direction,limit,end}=game.deflect;
        const clear=direction>0?Math.max(target,limit):Math.min(target,limit);
        target+=(clear-target)*ease(0,1,end-game.distance);
    }
    game.pan+=(target-game.pan)*(1-Math.exp(-(t-game.bumped<.62?4.7:1.85)/hz));
    const offset=frame-game.startFrame;
    const index=Math.round(offset/perBar);
    const phase=offset-index*perBar;
    if(code>=128 && offset>=-6 && frame<game.endFrame-6){
        if(Math.abs(phase)<=6){
            if(index!==game.last){
                game.hits++;
                game.combo++;
                game.last=index;
                game.struck=t;
                game.speed=Math.min(2.48,game.speed+.19+.022*Math.min(game.combo,6));
            }
        }else{
            game.combo=0;
            game.missed=t;
            game.speed=Math.max(.4,game.speed*.63);
        }
    }
    if(offset<0)return;
    if(phase===7 && game.last!==index){
        game.combo=0;
        if(game.speed>1)game.speed=1+(game.speed-1)*.68;
    }
    const row=stroke(t-game.struck);
    game.speed+=(1-game.speed)*(game.speed>1?.042:.49)/hz;
    game.distance+=(game.speed+.41*row.power)/hz;
    const rock=game.course[game.nextStone];
    // The bow reaches each shoal once. There is always clear water on
    // at least one side, even at the largest rock radius.
    if(rock && game.distance>=rock.at-1.22){
        game.nextStone++;
        if(Math.abs(game.pan-rock.lane)*2.45<rock.radius+.42){
            game.speed=Math.max(.32,game.speed*.31);
            game.struck=-Infinity;
            game.bumped=t;
            game.collisions++;
            const direction=Math.abs(rock.lane)>.44?-Math.sign(rock.lane):game.pan>rock.lane?1:-1;
            game.deflect={direction,limit:clamp(rock.lane+direction*(rock.radius+.63)/2.45,-1,1),end:rock.at+2.1};
        }
    }
}
function model(kind){
    const timing=performanceFor(kind);
    return {...timing,...initial(),course:stones[kind],
        startFrame:Math.round(timing.first*hz), endFrame:Math.round(timing.finish*hz)};
}

export function race(kind){
    const g=model(kind);
    const history=new Uint8Array(g.endFrame);
    let position=0,aim=0,tap=false;
    return Object.assign(g,{
        now:0,
        record(){return btoa(String.fromCharCode(...history.subarray(0,position)));},
        strike(t){
            this.advance(t,aim);
            tap=true;
        },
        advance(t,target=aim){
            if(t<this.now-.05){
                Object.assign(this,initial());
                position=0;
                tap=false;
                this.now=0;
            }
            const until=Math.min(this.endFrame,Math.max(0,Math.round(t*hz)));
            const jumped=t>this.now+.8;
            aim=clamp(target,-1,1);
            const steering=63+Math.round(63*aim);
            for(;position<until;position++){
                const code=jumped?skip:steering+(tap?128:0);
                history[position]=code;
                step(this,position,code);
                tap=false;
            }
            this.now=t;
            this.score=Math.floor(this.distance);
        },
        score:0,
    });
}

export function replay(kind,samples,elapsed){
    if(!Object.hasOwn(stones,kind))return 0;
    const g=model(kind);
    if(!samples.length || samples.length>g.endFrame)return 0;
    let active=0;
    for(const [frame,code] of samples.entries()){
        if(code===255)return 0;
        if(code!==skip && ++active>(elapsed+.75)*hz)return 0;
        step(g,frame,code);
    }
    return Math.floor(g.distance);
}
