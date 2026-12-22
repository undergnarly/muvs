import { ease, mix } from './current.js';
import { height, pace } from './road.js';

// Time in quarter notes at 140 BPM. The shoreline has a fixed place
// on the route. Only the viewpoint and the boat move during docking.
export const dock=14, ashore=21, walk=24, launch=34, running=38;
const landing=.46*height;
const walking=.18;
const ramp=running-launch;
const approach=landing+(launch-walk)*walking+ramp*(pace+walking)/2;
export const island={start:running-approach/pace,height:.23};

export function opening(tick){
    if(tick>=running)return {stage:'run',at:tick};
    const stage=tick<dock?'boat':tick<ashore?'step':tick<walk?'stand':tick<launch?'walk':'run';
    const p=ease(walk,launch,tick);
    // A planted first step, then an even gait. Integrate the same smooth
    // speed ramp that carries the camera into the normal running view.
    const t=Math.max(0,tick-launch)/ramp;
    const way=landing+Math.max(0,tick-walk)*walking
        +ramp*(pace-walking)*t*t*t*(1-.5*t);
    const at=island.start+way/pace;
    return {stage,at,way,pan:p};
}

export function framing(tick,w,u,anchor,still){
    const {at,stage,pan}=opening(tick);
    if(tick>=running)return {at,anchor,stage};
    const approach=1-(1-Math.min(1,tick/dock))**2;
    const left=mix(.84,.57,approach)*w+landing*u;
    return {at,stage,anchor:mix(still?.57*w+landing*u:left,anchor,pan)};
}
