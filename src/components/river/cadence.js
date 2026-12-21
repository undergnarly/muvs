import { beat } from './rhythm.js';
import { ease } from './current.js';

export const bar=beat*4;
const tolerance=.175;
// Measured lengths of the full 140 BPM masters, in bars. Reserve six
// bars for the standings. Veiled's existing sword swing is every other bar.
const tracks={koto:[113,6,1], dub:[98,3,1], grove:[177,2,2]};
export function performanceFor(kind){
    const [length,start,step]=tracks[kind];
    return {first:start*bar, period:step*bar, finish:(length-6)*bar};
}
function slot(chart,t){
    const index=Math.round((t-chart.first)/chart.period);
    const at=chart.first+index*chart.period;
    return index>=0 && at<chart.finish-.001 && Math.abs(at-t)<=tolerance ? index : -1;
}
export function validCadence(kind,taps){
    if(!Object.hasOwn(tracks,kind) || !Array.isArray(taps) || !taps.length || taps.length>177)return false;
    const chart=performanceFor(kind);
    let last;
    for(const t of taps){
        if(!Number.isFinite(t))return false;
        const i=slot(chart,t);
        if(i<0 || (last!==undefined && i!==last+1))return false;
        last=i;
    }
    return true;
}

export function cadence(kind){
    const chart=performanceFor(kind);
    let last=-1;
    return {
        ...chart, now:0, hits:0, best:[], run:[], struck:-Infinity,
        get combo(){return this.run.length;},
        advance(t){
            if(t<this.now-.05 || t>this.now+.8){
                this.run=[];
                this.struck=-Infinity;
                last=-1;
            }
            this.now=t;
            if(this.combo && t>chart.first+(last+1)*chart.period+tolerance)this.run=[];
        },
        strike(t,release=t){
            this.advance(t);
            const i=slot(chart,t);
            if(i<0){
                this.run=[];
                return false;
            }
            if(i===last)return false;
            if(i!==last+1)this.run=[];
            last=i;
            this.struck=release;
            this.hits++;
            this.run.push(t);
            if(this.combo>this.best.length)this.best=this.run;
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
