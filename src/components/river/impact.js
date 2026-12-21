import {clamp,ease} from './current.js';
import {beat,impactDuration} from './rhythm.js';

// Time is always measured from the actual tap. Only the contact cels,
// splatter and blade trail run at half speed, never the audio transport.
export function impactFrame(elapsed,still=false){
    const age=elapsed-.5*clamp(elapsed,0,impactDuration);
    const enter=1-(1-clamp(elapsed/.13))**3;
    const weight=still?0:enter*(1-ease(beat,impactDuration,elapsed));
    return {age,weight};
}
