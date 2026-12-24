import { height as hero, pace } from './road.js';
import { route } from './cadence.js';
import { island } from './arrival.js';
import { beat } from './rhythm.js';
import { clamp, ease, mix } from './current.js';

// The ground is specified in beats along the track and runner heights
// above the water. Only the camera moves. Even the far edge is fixed.
const tile=(start,kind,height)=>({start,kind,height,end:740});
// The second gallery opens onto a courtyard for the existing mid-phrase flip.
export const halls=[192,320,544].map(start=>({start,end:start+32}));
export const decks=[tile(island.start,'bank',island.height)];
export const hurdles=[];
export const jumps=route.map(({tick,duration,move},index)=>{
    const from=decks.at(-1);
    const portal=halls.find(h=>tick===h.start || tick===h.end);
    const courtyard=tick===336;
    if(portal)move='screen';
    else if(!courtyard && from.kind==='hall' && !['strike','kick','slide'].includes(move))move=index%2?'vault':'hurdle';
    const landing=tick+duration;
    let to=from,block;
    if(['strike','kick','slide'].includes(move)){
        // The duel is on the same continuous deck as the approach.
        return {tick,move,landing,from,to,screen:null};
    }else if(move==='vault' || move==='hurdle'){
        block={tick:tick+.77,height:move==='vault'?.19:.115};
        hurdles.push({...block,from,move});
    }else{
        from.end=tick+.42;
        const city=(landing>=128 && landing<383)||(landing>=448 && landing<639);
        const bank=landing>640 || (landing>383 && landing<425) || (tick>=64 && index%5===0);
        const height=city?1.35+[.27,0,.15,.34,.1][index%5]:bank?.26:.36+.13*(index%2);
        const inside=portal?.start===tick || courtyard;
        // On the upland stretches, follow earthen ridges and canopy
        // ledges rather than building more roofs over the fields.
        const ridge=!portal && ((landing>225 && landing<300) || (landing>=448 && landing<526));
        const kind=inside?'hall':ridge?'ridge':city?'roof':bank?'bank':'pier';
        to=tile(landing-.26,kind,inside?1.46:height);
        if(courtyard){
            from.openEnd=true;
            to.openStart=true;
        }
        decks.push(to);
    }
    return {tick,move,landing,from,to,block,screen:portal?tick+.94:null,courtyard};
});

export const apex=move=>move==='flip'?.68:move==='climb'?.6:move==='screen'?.67:move==='kick'?.22:.47;

export function pose(time,game,offset){
    const tick=time/beat;
    let i=game.index;
    // Seeking mid-flight shows a safe recovery, never a free hit.
    while(i && jumps[i-1].tick>tick)i--;
    const jump=jumps[i-1];
    const slip=ease(0,.08,time-game.slipped)*(1-ease(.08,.35,time-game.slipped));
    const ground={move:'run',height:jump?.to.height??decks[0].height,
        hit:true,land:0,progress:0,slip};
    if(!jump || tick>=jump.landing+.35)return ground;
    const {from,to,landing,block,move}=jump;
    const action=game.action?.tick===jump.tick?game.action:game.previous?.tick===jump.tick?game.previous:null;
    const hit=!!action?.hit;
    if(move==='strike' || move==='slide' || move==='kick'){
        const start=hit?Math.max(jump.tick,action.at/beat):jump.tick;
        if(tick<start || tick>=landing)return ground;
        const progress=(tick-start)/(landing-start);
        if(move!=='kick' || !hit)return {...ground,move,hit,progress};
        const age=tick-(action.kickAt??Infinity)/beat;
        // Chamber the leg on takeoff. Only an accepted second input
        // extends it, with enough time to plant after a late kick.
        const extension=ease(0,.13,age)*(1-ease(.24,.57,age));
        return {...ground,move,hit,progress,extension,
            height:from.height+4*progress*(1-progress)*apex(move)};
    }
    const start=hit?Math.max(jump.tick,action.at/beat):jump.tick+.37;
    const p=clamp((tick-start)/(landing-start));
    if(p===1){
        ground.land=Math.sin(Math.PI*(tick-landing)/.35);
        return ground;
    }
    if(p===0)return {...ground,height:from.height};

    // A missed gap puts the shoulders at the far lip for a two-hand
    // scramble. The master and all subsequent markers stay in sync.
    const arc=4*p*(1-p);
    let height=mix(from.height,to.height,p);
    let hand;
    if(!hit && !block){
        const catchHeight=to.height-.78*hero;
        height=mix(mix(from.height,catchHeight,ease(0,.63,p)),to.height,ease(.675,.99,p));
        hand={x:(offset?offset(to.start):(to.start-tick)*pace)*100,y:(height-to.height)*100,
            weight:ease(.36,.64,p)*(1-ease(.75,1,p))};
    }else if(block){
        const over=block.tick;
        // A late tap still clears the box. Pivot around its top face.
        const q=tick<over?.5*clamp((tick-start)/(over-start)):.5+.5*clamp((tick-over)/(landing-over));
        height+=4*q*(1-q)*(block.height+(hit?.085:.009));
        if(move==='vault'||!hit)hand={
            x:(offset?offset(over):(over-tick)*pace)*100,y:(height-from.height-block.height)*100,
            weight:ease(.12,.38,q)*(1-ease(.5,.71,q)),
        };
    }else{
        height+=arc*apex(move);
    }
    return {move,progress:p,hit,height,hand,land:0,slip};
}

// A promotion only changes the ink, never the camera or clock.
export function accent(time,game,still=false){
    const age=(time-game.promoted)/beat;
    if(still || age<0 || !Number.isFinite(age))return {time,weight:0};
    const span=clamp(((game.accentEnd??game.target)-game.promoted/beat)*.75,.48,1.6);
    const p=age/span;
    if(p>=1)return {time,weight:0};
    const weight=ease(0,.21,p)*(1-ease(.42,1,p));
    return {time,weight};
}
