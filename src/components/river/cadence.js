import { beat } from './rhythm.js';
import { ease } from './current.js';

export const bar=beat*4;
const tolerance=.175;
// Measured lengths of the full 140 BPM masters, in bars. Reserve six
// bars for the standings. Veiled starts with one jump every other bar.
const tracks={koto:[113,6,1], dub:[98,3,1], grove:[177,2,2]};
export function performanceFor(kind){
    const [length,start,step]=tracks[kind];
    return {first:start*bar, period:step*bar, finish:(length-6)*bar};
}
// The same route drives the collision geometry and the server's streak
// check. Ticks are quarter notes in the master, independent of frame rate.
// Each phrase is four bars. V is a hand vault and S is a short hurdle.
// J crosses open water or an alley, F is a flipping leap between roofs.
const phrases=[
    '0J 4V 8J 12S', '0V 4J 8S 12J', '0J 4S 6V 10J 14J',
    '0J 3V 6J 8S 12F', '0F 4J 6V 8S 11J 14V', '0S 2V 4J 8F 12S 14J',
    '0V 3J 6F 10J 12V', '0J 4F 8V 10S 12J', '0J 8S 12J',
    '0J 2V 4S 6J 8F 12V 14J', '0F 4S 6J 8V 11F 14S',
];
const arrangement=[
    0,1,2,1,2,0,                         // jetties, from tick 32
    3,4,5,6,4,7,3,5,                     // first drop
    7,6,9,4,3,10,5,7,                    // high temples
    8,0,8,1,                             // river bend
    4,9,5,10,6,9,3,10,9,4,5,7,           // return above the city
    1,0,8,                               // final descent
];
const moves={J:'leap',V:'vault',S:'hurdle',F:'flip',A:'climb'};
const duration={J:1.8,V:1.35,S:1.32,F:2,A:2};
const grove=performanceFor('grove');
const endTick=Math.round(grove.finish/beat);
export const route=[];
function mark(tick,code){
    if(tick+duration[code]<endTick)
        route.push({tick,move:moves[code],duration:duration[code]});
}
mark(8,'J');
mark(16,'S');
mark(24,'J');
arrangement.forEach((phrase,i)=>{
    const start=32+i*16;
    for(const note of phrases[phrase].split(' ')){
        const tick=start+Number.parseInt(note,10);
        if([128,384,448,640].includes(tick))continue;
        mark(tick,note.at(-1));
    }
    // Take off from the pier two beats before each drop.
    if(start===112 || start===432)mark(start+14,'A');
    if(start===368 || start===624)mark(start+14,'J');
});

export function validCadence(kind,taps){
    if(kind!=='grove' || !Array.isArray(taps) || !taps.length || taps.length>route.length)return false;
    if(!Number.isFinite(taps[0]))return false;
    const first=route.findIndex(c=>c.tick===Math.round(taps[0]/beat));
    return first>=0 && first+taps.length<=route.length &&
        taps.every((t,i)=>Number.isFinite(t) && Math.abs(route[first+i].tick*beat-t)<=tolerance);
}

export function cadence(){
    return {
        ...grove, now:0, hits:0, best:[], run:[], index:0,
        action:null, previous:null, slipped:-Infinity,
        get combo(){return this.run.length;},
        get nextTick(){return route[this.index]?.tick??endTick;},
        advance(t){
            if(t<this.now-.05 || t>this.now+.8){
                this.run=[];
                this.index=0;
                while(route[this.index] && this.nextTick*beat+tolerance<t)this.index++;
                this.action=this.previous=null;
                this.slipped=-Infinity;
            }
            this.now=t;
            while(route[this.index] && t>this.nextTick*beat+tolerance){
                this.run=[];
                this.slipped=this.nextTick*beat+tolerance;
                this.action={...route[this.index++],at:this.slipped,hit:false};
            }
        },
        strike(t){
            this.advance(t);
            if(t<this.first-tolerance || t>=this.finish || !route[this.index])return false;
            if(Math.abs(this.nextTick*beat-t)>tolerance){
                // A second finger in the same window can't score twice.
                if(this.action && t<=this.action.tick*beat+tolerance)return false;
                this.run=[];
                this.slipped=t;
                return false;
            }
            this.hits++;
            this.run.push(t);
            if(this.combo>this.best.length)this.best=this.run;
            this.previous=this.action;
            this.action={...route[this.index++],at:t,hit:true};
            return true;
        },
    };
}

// The blade catches, pulls astern, lifts out and feathers forward.
const rest={power:0,sweep:0,dip:0,ripple:0};
export function stroke(age) {
    if(age<0 || age>=1.5)return rest;
    return {
        power:ease(.08,.34,age)*(1-ease(.34,1.46,age)),
        sweep:-.78*ease(0,.16,age)+1.4*ease(.16,.68,age)-.62*ease(.7,1.36,age),
        dip:ease(0,.15,age)*(1-ease(.54,.81,age)),
        ripple:ease(.08,.17,age)*(1-ease(.46,1.49,age)),
    };
}

// Transfer above the stern after the blade clears the water. Even two
// adjacent taps at opposite edges of the timing window are 48/35 s apart.
export function paddle(age,hits) {
    const side=hits%2 ? -1 : 1;
    const carry=hits?ease(.81,1.33,age):1;
    return {...stroke(age),side,hand:side*Math.cos(Math.PI*carry),lift:4*carry*(1-carry)};
}
