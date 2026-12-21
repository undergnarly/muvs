import { beat } from './rhythm.js';
import { ease } from './current.js';

export const bar=beat*4;
const tolerance=.175;
// Measured lengths of the full 140 BPM masters, in bars. Reserve six
// bars for the standings. Veiled starts with one cut every other bar.
const tracks={koto:[113,6,1], dub:[98,3,1], grove:[177,2,2]};
export function performanceFor(kind){
    const [length,start,step]=tracks[kind];
    return {first:start*bar, period:step*bar, finish:(length-6)*bar};
}
// Each successful cut sets the interval to the next one. A new run
// always starts on a two-bar boundary, even after a seek.
const gap=n=>n>=16?1:n>=8?2:n>=4?4:8;
const grove=performanceFor('grove');
const endTick=Math.round(grove.finish/beat);

export function validCadence(kind,taps){
    if(kind!=='grove' || !Array.isArray(taps) || !taps.length || taps.length>endTick)return false;
    let last;
    for(const [i,t] of taps.entries()){
        if(!Number.isFinite(t))return false;
        const tick=Math.round(t/beat);
        if(tick<8 || tick>=endTick || Math.abs(tick*beat-t)>tolerance)return false;
        if(i ? tick!==last+gap(i) : tick%8!==0)return false;
        last=tick;
    }
    return true;
}

export function cadence(){
    return {
        ...grove, now:0, hits:0, best:[], run:[], struck:-Infinity,
        nextTick:8, side:1, lastCut:null,
        get combo(){return this.run.length;},
        reset(t){
            this.run=[];
            this.period=grove.period;
            this.nextTick=8*Math.max(1,Math.ceil((t-tolerance)/grove.period));
        },
        advance(t){
            if(t<this.now-.05 || t>this.now+.8){
                this.reset(t);
                this.struck=-Infinity;
                this.lastCut=null;
            }
            this.now=t;
            if(this.nextTick<endTick && t>this.nextTick*beat+tolerance){
                this.lastCut={at:t,side:this.side,tick:this.nextTick,hit:false};
                this.side*=-1;
                this.reset(t+3*beat);
            }
        },
        strike(t,release=t){
            this.advance(t);
            const tick=this.nextTick;
            if(tick>=endTick || t>=this.finish || t<this.first-tolerance)return false;
            if(Math.abs(t-tick*beat)>tolerance){
                if(this.lastCut?.hit && Math.abs(t-this.lastCut.tick*beat)<=tolerance)return false;
                if(this.combo)this.reset(t);
                return false;
            }
            this.struck=release;
            this.hits++;
            this.run.push(t);
            if(this.combo>this.best.length)this.best=this.run;
            this.lastCut={at:release,side:this.side,tick,hit:true};
            this.side*=-1;
            this.nextTick+=gap(this.combo);
            this.period=gap(this.combo)*beat;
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
