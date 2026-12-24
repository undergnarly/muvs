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

// Integrate the same smoothstep as the lens. Positions are a pure
// function of the master, even after a seek or a missed input.
const start=28, drop=128, limit=2.46;
export const speed=t=>mix(1,limit,ease(start,drop,t));
export const lens=v=>mix(1.24,.84,clamp((v-1)/(limit-1)));
export function road(){
    function at(t){
        const p=clamp((t-start)/(drop-start));
        const ramp=(drop-start)*p*p*p*(1-.5*p)+Math.max(0,t-drop);
        return pace*(t+(limit-1)*ramp);
    }
    return {at,velocity:speed,offset:(t,mark)=>at(mark)-at(t)};
}
