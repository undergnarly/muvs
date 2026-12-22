import { clamp, ease, mix } from './current.js';
import { height, pace } from './road.js';

// The leading foot reaches land on tick 21. Its first short running
// step starts there. The camera settles before the first jump at 28.
export const dock=14, launch=21, running=26;
const landing=.46*height;
const ramp=running-launch;
const initial=.64;
export const island={start:running-ramp*(1+initial)/2-landing/pace,height:.23};

export function opening(tick){
    if(tick>=running)return {stage:'run',at:tick,pan:1};
    const stage=tick<dock?'boat':tick<launch?'step':'run';
    const t=clamp((tick-launch)/ramp);
    const travel=ramp*(initial*t+(1-initial)*t*t*t*(1-.5*t));
    return {stage,at:island.start+landing/pace+travel,pan:ease(0,1,t)};
}

export function framing(tick,w,u,anchor,still){
    const {at,stage,pan}=opening(tick);
    const approach=1-(1-clamp(tick/dock))**2;
    const left=mix(.84,.57,approach)*w+landing*u;
    return {at,stage,anchor:mix(still?.57*w+landing*u:left,anchor,pan)};
}
