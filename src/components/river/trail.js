// Two footfalls per bar, with a passing pose between contacts.
export const stepPose=tick=>[0,0,1,1,3,3,4,4][Math.floor(tick*2)%8];

// Project each rooted stalk into the narrow lane beside the swordsman.
export function targetPose(remaining,period,side){
    const depth=1+1.84*Math.max(0,remaining)/period;
    return {depth,x:side*.438/depth};
}
