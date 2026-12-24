import artwork from './veiled-monument.webp';
import { ease } from './current';

// Start loading with the two river modules, outside the critical path for
// audio and the opening scene. Keep a single decoded image across tracks.
export const figure=new Image();
figure.src=artwork;
export const approach=s=>1-Math.exp(-Math.max(0,s)/150);
export function monument(){
    let ready;
    return (jungle,aspect,t,distance,pan,heading,land,still)=>{
        if(!figure.naturalWidth || !figure.complete || !land)return null;
        ready??=t;
        const reveal=still?1:ease(0,1.45,t-ready);
        // The distant landmark drifts much less than the nearer ridges on a
        // river bend. Limit the drift so the crown stays clear of the sun.
        const across=Math.min(1,.87/aspect)*(jungle?.166:.089);
        const turn=.105*Math.sin(heading)/Math.max(.42,aspect);
        const x=.5+across-turn-pan*.012;
        const height=jungle?.283+.029*approach(distance):.177+.007*approach(distance);
        const alpha=land*reveal*(jungle?.60:.49);
        return {figure,x,height,alpha};
    };
}
