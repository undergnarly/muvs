// World units. Each planted foot moves back nine hundredths of the
// figure's height per drawing. Sixteen drawings return to the same foot.
export const height=.56;
export const stride=1.44*height;
export const pace=stride*.60;
export function gait(distance){
    const exact=distance*16/stride;
    const n=Math.round(exact);
    const frame=(n%16+16)%16;
    // Pin the sole during contact. Ease out the sub-frame correction
    // while the other ankle swings through the air.
    const lock=[1,1,1,1,1,.62,.12,0][frame%8];
    return {frame,shift:(n-exact)*lock*stride/16};
}
export function speed(combo){
    const rank=Math.floor(combo/10);
    return rank<=4?1+.2*rank:2-.2*.72**(rank-4);
}

// Distances integrate a smooth change of speed over three beats. For
// objects ahead we mirror recent travel, so a promotion or miss cannot
// teleport a visible ledge. For objects behind use the actual history.
// The lead derivative is v(now) - 2v(earlier), negative even at top speed.
export function road(){
    const ramps=[];
    function at(t){
        let lo=0,hi=ramps.length;
        while(lo<hi){
            const i=(lo+hi)>>1;
            if(ramps[i].t<=t)lo=i+1;
            else hi=i;
        }
        if(!lo)return t*pace;
        const r=ramps[lo-1],d=t-r.t;
        const p=Math.min(d/3,1);
        const integral=3*p*p*p*(1-.5*p)+Math.max(0,d-3);
        return r.start+pace*(r.from*d+(r.to-r.from)*integral);
    }
    return {
        at,
        offset(t,mark){
            const d=mark-t;
            return Math.sign(d)*(at(t)-at(t-Math.abs(d)));
        },
        change(t,combo){
            const to=speed(combo),last=ramps.at(-1);
            if((last?.to??1)===to)return;
            const p=last?Math.min(1,(t-last.t)/3):0;
            const from=last?last.from+(last.to-last.from)*p*p*(3-2*p):1;
            ramps.push({t,start:at(t),from,to});
        },
        reset(){ramps.length=0;},
    };
}
