export const clamp = (x,lo=0,hi=1) => Math.min(hi,Math.max(lo,x));
export const mix = (a,b,t) => a + (b-a)*t;
export function ease(a,b,t) {
    const u = clamp((t-a)/(b-a));
    return u*u*(3-2*u);
}
export function random(seed) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(1664525,s)+1013904223) >>> 0) / 4294967296);
}

// The opening is relative to entry, while the dynamics follow the absolute
// play head. Skipping through a song never interrupts the turn of the hull.
export function stages(t) {
    return {
        sun: ease(2.1,6.2,t), boat: ease(3.35,6.65,t),
        turn: ease(8.6,17.6,t), approach: ease(8,21,t),
        mist: ease(9.7,17.4,t), banks: ease(12.6,21.8,t),
        flowers: ease(15.5,23.8,t),
    };
}
export function dynamics(data, time, band) {
    if (!data?.length) return 0;
    const f = clamp(time*24,0,data.length/2-1);
    const i = Math.floor(f)*2 + band;
    return mix(data[i],data[i+2] ?? data[i],f%1)/255;
}
export const bend = s => 3.6*Math.sin(.036*s)+1.3*Math.sin(.083*s+.56);
export const steer = (x,value) => clamp(x+value,-1,1);

// Working in path distance (-world Z) keeps the course independent of FPS.
export const course = s => 5.6*Math.sin(.046*s)+1.38*Math.sin(.097*s+.56);
export const shoreline = (s,side) => course(s)+side*(4.64+.55*Math.sin(s*.21+side)+.28*Math.sin(s*.73));
export const headingAt = (s,d) => Math.atan((course(s)-course(s-d))/d);

// Use the boat's lateral travel, so even a held drag eases back onto the river heading.
export function helm(angle, velocity, dt) {
    const target=.48*Math.tanh(.82*velocity);
    return mix(angle,target,1-Math.exp(-6*dt));
}
