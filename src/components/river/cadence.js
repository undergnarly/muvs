import { beat } from './rhythm.js';
import { ease } from './current.js';

export const bar=beat*4;
const tolerance=.175;
// Measured lengths of the full 140 BPM masters, in bars. Reserve six
// bars for the standings. Veiled opens on the downbeat of each bar.
const tracks={koto:[113,6,1], dub:[98,3,1], grove:[177,7,1]};
export function performanceFor(kind){
    const [length,start,step]=tracks[kind];
    return {first:start*bar, period:step*bar, finish:(length-6)*bar};
}
// The same route drives the collision geometry and the server's streak
// check. Ticks are quarter notes in the master, independent of frame rate.
// Each phrase is four bars. V is a hand vault and S is a short hurdle.
// J crosses open water or an alley, F is a flipping leap between roofs.
const phrases=[
    '0J 4V 8J 12S', '0V 4J 8S 12J', '0J 4S 6V 10J 14J',
    '0J 3V 6J 8S 12F', '0F 4J 6V 8S 11J 14V', '0S 2V 4J 8F 12S 14J',
    '0V 3J 6F 10J 12V', '0J 4F 8V 10S 12J', '0J 8S 12J',
    '0J 2V 4S 6J 8F 12V 14J', '0F 4S 6J 8V 11F 14S',
];
const arrangement=[
    0,1,2,0,                             // jetties, from tick 64
    3,4,5,6,4,7,3,5,                     // first drop
    7,6,9,4,3,10,5,7,                    // high temples
    8,0,8,1,                             // river bend
    4,9,5,10,6,9,3,10,9,4,5,7,           // return above the city
    1,0,8,                               // final descent
];
// Replace ground props only. Leave at least two beats to recover
// after the second tap of each flying kick.
const sentries=new Set([88,100,136,158,216,240,264,310,350,376,432,454,476,500,547,588,608,632]);
const kicks=new Set([68,116,176,200,284,328,404,524,568,660]);
const slides=new Set([52,80,102,152,188,232,272,312,344,392,440,456,504,552,600,648]);
const moves={D:'strike',J:'leap',V:'vault',S:'hurdle',F:'flip',A:'climb',L:'slide',K:'kick'};
const duration={D:1.15,J:1.8,V:1.35,S:1.32,F:2,A:2,L:1.55,K:2};
const grove=performanceFor('grove');
const endTick=Math.round(grove.finish/beat);
export const route=[];
function mark(tick,code){
    if(sentries.has(tick))code='D';
    if(kicks.has(tick))code='K';
    if(slides.has(tick))code='L';
    if(tick+duration[code]<endTick)
        route.push({tick,move:moves[code],duration:duration[code]});
}
// Establish a steady downbeat before adding offbeats. Ten clean taps
// from the first bridge put the first promotion on the musical change.
for(const [i,code] of Array.from('JJJFVJSFJ').entries())
    mark(Math.round((grove.first+i*grove.period)/beat),code);
arrangement.forEach((phrase,i)=>{
    const start=64+i*16;
    for(const note of phrases[phrase].split(' ')){
        const tick=start+Number.parseInt(note,10);
        if([128,384,448,640].includes(tick))continue;
        mark(tick,note.at(-1));
    }
    // Take off from the pier two beats before each drop.
    if(start===112 || start===432)mark(start+14,'A');
    if(start===368 || start===624)mark(start+14,'J');
});

// An extra mid-air stroke lives between existing takeoffs. No obstacles
// move or spawn when a player changes level. Never double a promotion.
const windows=[tolerance,.15,.13,.115,.1];
const tier=n=>Math.min(windows.length-1,Math.floor(n/10));
export function followUp(i,combo){
    if(route[i]?.move==='kick')return route[i].tick+1;
    if(route[i]?.move==='slide')return null;
    const level=tier(combo);
    if(!level || combo%10===9 || !route[i+1] || route[i].move==='strike')return null;
    const {tick}=route[i];
    const gap=route[i+1].tick-tick;
    if(level===1 && (i%3!==1 || gap<3))return null;
    if(level===2 && i%2)return null;
    if(level===3 && i%3===0)return null;
    if(level===4 && i%5===0)return null;
    // The fast offbeats still give a single thumb at least 320 ms.
    return tick+(level>=3 && i%2 ? (gap>=3?1.5:.75) : 1);
}

export function validCadence(kind,taps){
    if(kind!=='grove' || !Array.isArray(taps) || !taps.length || taps.length>2*route.length)return false;
    if(!Number.isFinite(taps[0]))return false;
    let i=route.findIndex(c=>c.tick===Math.round(taps[0]/beat)),echo=null;
    for(const [combo,t] of taps.entries()){
        const tick=echo??route[i]?.tick;
        if(!tick || !Number.isFinite(t) || Math.abs(tick*beat-t)>windows[tier(combo)])return false;
        echo=echo?null:followUp(i++,combo);
    }
    return true;
}

export function cadence(){
    return {
        ...grove, seeks:0, now:0, hits:0, airHits:0, strikes:0, slides:0, best:[], run:[], index:0,
        action:null, previous:null, slipped:-Infinity, echo:null,
        promoted:-Infinity, last:null,
        get combo(){return this.run.length;},
        get level(){return tier(this.combo);},
        get window(){return windows[this.level];},
        get nextTick(){return route[this.index]?.tick??endTick;},
        get target(){return this.echo??this.nextTick;},
        miss(t){
            this.run=[];
            this.echo=null;
            this.slipped=t;
            this.promoted=-Infinity;
        },
        advance(t){
            if(t<this.now-.05 || t>this.now+.8){
                this.seeks++;
                this.miss(-Infinity);
                this.index=0;
                while(route[this.index] && this.nextTick*beat+tolerance<t)this.index++;
                this.action=this.previous=this.last=null;
            }
            this.now=t;
            while(route[this.index] && t>this.target*beat+this.window){
                if(!this.echo)this.action={...route[this.index],at:t,hit:false};
                const isJump=!this.echo;
                this.miss(this.target*beat+this.window);
                if(isJump)this.index++;
            }
        },
        strike(t){
            this.advance(t);
            if(t<this.first-tolerance || t>=this.finish || !route[this.index])return false;
            if(Math.abs(this.target*beat-t)>this.window){
                if(this.last && t<=this.last.until)return false;
                this.miss(t);
                return false;
            }
            this.last={at:t,tick:this.target,until:this.target*beat+this.window,air:!!this.echo};
            if(this.echo){
                if(this.action.move==='kick'){
                    this.action.kickAt=t;
                    this.strikes++;
                }
                this.airHits++;
                this.echo=null;
            }else{
                this.echo=followUp(this.index,this.combo);
                if(route[this.index].move==='strike')this.strikes++;
                else if(route[this.index].move==='slide')this.slides++;
                else this.hits++;
                this.previous=this.action;
                this.action={...route[this.index++],at:t,hit:true};
            }
            this.run.push(t);
            if(this.combo>this.best.length)this.best=this.run;
            if(this.combo%10===0){
                this.promoted=t;
                this.accentEnd=this.target;
            }
            return true;
        },
    };
}

// The blade catches, pulls astern, lifts out and feathers forward.
const rest={power:0,sweep:0,dip:0,ripple:0};
export function stroke(age) {
    if(age<0 || age>=1.5)return rest;
    return {
        power:ease(.08,.34,age)*(1-ease(.34,1.46,age)),
        sweep:-.78*ease(0,.16,age)+1.4*ease(.16,.68,age)-.62*ease(.7,1.36,age),
        dip:ease(0,.15,age)*(1-ease(.54,.81,age)),
        ripple:ease(.08,.17,age)*(1-ease(.46,1.49,age)),
    };
}

// Transfer above the stern after the blade clears the water. Even two
// adjacent taps at opposite edges of the timing window are 48/35 s apart.
export function paddle(age,hits) {
    const side=hits%2 ? -1 : 1;
    const carry=hits?ease(.81,1.33,age):1;
    return {...stroke(age),side,hand:side*Math.cos(Math.PI*carry),lift:4*carry*(1-carry)};
}
