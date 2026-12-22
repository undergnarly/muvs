import { clamp, ease, mix } from './current.js';

// Two steps of 16 drawings each. At a sprint, spend part of the
// additional distance in the airborne stride instead of spinning legs.
export const height=.56;
export const stride=1.44*height;
export const pace=stride*.75;
export function gait(distance,tick=distance/pace){
    const cycles=mix(tick*.75,distance/stride,.25);
    const exact=cycles*32;
    const n=Math.round(exact);
    const frame=(n%32+32)%32;
    const lock=[1,1,1,1,1,1,1,1,1,.86,.62,.32,.12,.04,0,0][frame%16];
    return {frame,shift:(n-exact)*lock*stride/32};
}

const limit=2.46;
export function speed(combo){
    return combo<10?1+.05*combo:limit-(limit-1.7)*.94**(combo-10);
}
export const lens=v=>mix(1.24,.84,clamp((v-1)/(limit-1)));

// Integrate the velocity ramps so even an interrupted boost is continuous.
// Sample the recent history over a longer interval for approaching marks.
// Their derivative is (v(now) - (1+k)*v(then))/k, negative for v < 2.5.
export function road(){
    const ramps=[];
    function segment(t){
        let lo=0,hi=ramps.length;
        while(lo<hi){
            const i=(lo+hi)>>1;
            if(ramps[i].t<=t)lo=i+1;
            else hi=i;
        }
        return ramps[lo-1];
    }
    function at(t){
        const r=segment(t);
        if(!r)return t*pace;
        const d=t-r.t,p=Math.min(d/r.span,1);
        const integral=r.span*p*p*p*(1-.5*p)+Math.max(0,d-r.span);
        return r.start+pace*(r.from*d+(r.to-r.from)*integral);
    }
    function velocity(t){
        const r=segment(t);
        return r?mix(r.from,r.to,ease(0,r.span,t-r.t)):1;
    }
    return {
        at,velocity,
        offset(t,mark){
            const d=mark-t,k=1.5;
            return d<=0?at(mark)-at(t):(at(t)-at(t-k*d))/k;
        },
        change(t,combo){
            const to=speed(combo);
            if((ramps.at(-1)?.to??1)===to)return;
            const from=velocity(t);
            ramps.push({t,start:at(t),from,to,span:to<from?4:1.65});
        },
        reset(){ramps.length=0;},
    };
}
