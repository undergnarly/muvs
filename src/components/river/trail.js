import { ease } from './current.js';

// Beat positions in the 708-quarter Veiled master. Each reveal finishes
// on its downbeat. Distant ridges appear before the near cover parts.
const places=[
    [0,'bamboo'],[48,'jungle'],[128,'rice'],[208,'bamboo'],
    [272,'jungle'],[336,'rice'],[384,'bridge'],[448,'bamboo'],
    [512,'jungle'],[576,'rice'],[640,'bamboo'],
];
export function route(tick) {
    const weights={bamboo:0,jungle:0,rice:0,bridge:0};
    const i=places.findIndex(([start])=>start>tick);
    if(i<=0) weights.bamboo=1;
    else {
        const [start,name]=places[i];
        const amount=ease(start-16,start,tick);
        weights[places[i-1][1]]=1-amount;
        weights[name]=amount;
    }
    return weights;
}

// Two footfalls per bar, with a passing pose between contacts.
export const stepPose=tick=>[0,0,1,1,3,3,4,4][Math.floor(tick*2)%8];
