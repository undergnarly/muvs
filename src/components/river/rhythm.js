export const beat=60/140;
export const drop=64*beat;
export const finale=364*beat;
export const lensTarget=combo=>1+.025*Math.min(12,combo);

// Quarter notes on the master. Leave room after a close pair to reset
// the thumb. The fastest pairs go to opposite hands, never the same side.
const patterns=[
    [[0,2]],
    [[0,2,3],[0,1,2],[0,2],[0,1,2,3]],
    [[0,1,2,3],[0,1,1.5,2,3],[0,1,2,2.5,3],[0,1,2,3]],
    [[0,.5,1,2,2.5,3],[0,1,1.5,2,3],[0,.5,1,2,3,3.5],[0,1,2,2.5,3]],
    [[0,.5,1,1.25,2,3],[0,.5,1,2,2.5,3,3.5],[0,1,1.5,2,2.25,3],[0,.5,1,2,2.5,3]],
    [[0,.25,1,1.5,2,2.5,3],[0,.5,1,2,2.125,3,3.5],[0,.5,1,1.25,2,2.5,3,3.5],[0,.5,1,2,2.25,3,3.5]],
];
const leads=[4,3.5,3,2.75,2.4,2];
const windows=[.174,.15,.105,.098,.093,.09];
export const lead=leads[0]*beat;
export const windowSec=windows[0];
const step=10;
export const impactDuration=2*beat;
export const levelFor=hits=>Math.min(patterns.length-1,Math.floor(hits/step));

export const charts=patterns.map((bars,level)=>{
    const notes=[];
    for(let bar=68;bar<364;bar+=4){
        const breakdown=bar>=192 && bar<256;
        const offsets=bars[(bar/4-17)%bars.length];
        for(const offset of offsets) {
            // A quieter answer in the interlude, with space for the oud.
            if(breakdown && (offset>=2 || (bar%8===0 && offset>0)))continue;
            const tick=bar+offset;
            const last=notes.at(-1);
            const gap=last?tick-last.tick:Infinity;
            const follow=gap<.5;
            const side=gap<=.5 ? -last.side : [1,-1,1,1,-1,1,-1,-1,1,-1,-1,1][notes.length%12];
            if(follow)last.pair=true;
            notes.push({tick,side,level,follow,lead:leads[level]*beat,window:windows[level]});
        }
    }
    return notes;
});
export const score=charts[0];

function upcoming(notes,time) {
    const i=notes.findIndex(n=>!n.follow && n.tick*beat>=time+n.lead-.001);
    return i<0 ? notes.length : i;
}

// Both the game and score replay discard the old queue. Anchor to the
// latest legal contact so an early and a late tap resume on the same beat.
export const promotes=hits=>levelFor(hits+1)>levelFor(hits);
function nextWave(hits,note){
    const notes=charts[levelFor(hits)];
    const after=note.tick*beat+note.window+impactDuration;
    const index=notes.findIndex(n=>!n.follow && Number.isInteger(n.tick) && n.tick*beat-n.lead>=after);
    return {notes,index:index<0?notes.length:index};
}
const cooldown=note=>note.follow ? .02 : note.level>=2 ? .085 : .185;
function matches(note,t,side,last){
    return note && side===note.side && Math.abs(note.tick*beat-t)<=note.window && t-last>=cooldown(note);
}

// Replay only the current streak, starting from the level earned so far.
export function validRun(taps,start={}) {
    if(!Array.isArray(taps) || !taps.length || taps.length>charts.at(-1).length)return false;
    if(!taps.every(t=>Array.isArray(t) && t.length===2 && Number.isFinite(t[0])))return false;
    const {hits=0,from=0}=start||{};
    if(!Number.isInteger(hits)||hits<0||hits>step*(patterns.length-1)||from!==0)return false;
    let notes=charts[levelFor(hits)];
    let index=notes.findIndex(n=>matches(n,...taps[0],-Infinity));
    if(index<0)return false;
    let last=-Infinity;
    for(const [i,[time,side]] of taps.entries()){
        const note=notes[index++];
        if(!matches(note,time,side,last))return false;
        if(promotes(hits+i))({notes,index}=nextWave(hits+i+1,note));
        last=time;
    }
    return true;
}

export function encounter(start) {
    return {
        // Track totals survive misses. Only hits since the last mistake set the pace.
        now:start, notes:score, index:upcoming(score,start), hits:0, paceHits:0, perfect:0,
        run:[], best:[], missed:0, action:null, lastTap:-Infinity,
        get combo(){return this.run.length;},
        get next(){return this.notes[this.index];},
        breakStreak(t) {
            this.run=[];
            this.paceHits=0;
            // Keep an existing slow approach. Faster enemies must leave before
            // the first basic target starts its full four-beat approach.
            if(this.notes!==score) {
                this.notes=score;
                this.index=upcoming(score,t);
            }
        },
        advance(t) {
            const inImpact=this.action?.promoted && t-this.action.at<=impactDuration;
            if(t<this.now-.05 || (t>this.now+.8 && !inImpact)) {
                this.notes=charts[levelFor(this.paceHits)];
                this.index=upcoming(this.notes,t);
                this.action=null;
                this.run=[];
                this.lastTap=-Infinity;
            }
            this.now=t;
            while(this.next && t>this.next.tick*beat+this.next.window) {
                this.action={at:t,side:this.next.side,pose:7,miss:true};
                this.missed++;
                this.index++;
                this.breakStreak(t);
            }
        },
        follow(t,side) {
            if(!this.next?.follow || !this.action?.pair || !this.action.hit || side!==this.next.side)return false;
            if(!matches(this.next,t,side,this.lastTap))return false;
            return this.strike(t,side);
        },
        strike(t,side) {
            this.advance(t);
            const n=this.next;
            if(t<drop || !n || t-this.lastTap<cooldown(n))return false;
            if(this.action?.promoted && t<n.tick*beat-n.lead)return false;
            const hit=matches(n,t,side,this.lastTap);
            this.lastTap=t;
            const perfect=hit && Math.abs(n.tick*beat-t)<=Math.min(.08,n.window*.61);
            this.action={at:t,side,pose:[3,4,5][this.index%3],hit,perfect,pair:n.pair,follow:n.follow};
            if(!hit) {
                // A discarded attacker cannot time out and count as missed later.
                if(n.level>0 && t>=n.tick*beat-n.lead)this.missed++;
                this.breakStreak(t);
                return false;
            }
            if(!this.combo)this.runStart={hits:Math.min(this.paceHits,step*(patterns.length-1))};
            this.index++;
            this.hits++;
            this.paceHits++;
            this.run.push([t,side]);
            if(this.combo>this.best.length){
                this.best=this.run;
                this.bestStart=this.runStart;
            }
            if(promotes(this.paceHits-1)){
                this.action.promoted=true;
                this.action.pair=false;
                Object.assign(this,nextWave(this.paceHits,n));
            }
            if(perfect)this.perfect++;
            return true;
        },
    };
}
