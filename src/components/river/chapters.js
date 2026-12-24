import { ease } from './current.js';

// The track owns the geography. Accuracy and frame rate never change it.
export function landscape(tick){
    const town=ease(284,316,tick);
    const bend=ease(362,394,tick);
    const forest=ease(430,462,tick);
    const summit=ease(508,544,tick);
    const evening=ease(608,644,tick);
    const fields=ease(208,236,tick)-bend;
    const land=fields+(forest-evening);
    return {
        land, fields, village:town-bend,
        forest:forest-summit, summit:summit-evening, evening,
        name:tick<128?'river':tick<224?'harbour':tick<300?'terraces':
            tick<384?'village':tick<448?'bend':tick<526?'jungle':tick<628?'summit':'lanterns',
    };
}

// These markers have no collision radius. Put them in calm water,
// midway between shoals, so the player can always see the next rock.
export function crossings(stones,jungle){
    const order=jungle?['rope','pennants','lights']:['gate','bridge','lights'];
    return stones.flatMap(({at},i)=>i%2 || !stones[i+1]?[]:[{
        at:(at+stones[i+1].at)*.5,kind:order[i/2%order.length],
    }]);
}

export const crossingFade=ahead=>ease(-11,-4,ahead)*(1-ease(24,56,ahead));
