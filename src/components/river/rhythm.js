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
const step=20;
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

// A promotion changes only the next complete bar beyond the visible
// run-up. No one already on screen changes speed, direction or timing.
function schedule(hits,from,previous) {
    const level=levelFor(hits);
    if(!from)return charts[level];
    return (previous||charts[level-1]).filter(n=>n.tick<from).concat(charts[level].filter(n=>n.tick>=from));
}
function promotion(hits,note){
    if(levelFor(hits)===levelFor(hits-1))return 0;
    return 4*Math.ceil((note.tick+(note.lead+note.window)/beat)/4);
}
const cooldown=note=>note.follow ? .02 : note.level>=2 ? .085 : .185;
function matches(note,t,side,last){
    return note && side===note.side && Math.abs(note.tick*beat-t)<=note.window && t-last>=cooldown(note);
}

// Replay a streak on the server, including a possible pending bar change
// when the previous streak broke. Totals are derived from directed inputs.
export function validRun(taps,start={}) {
    if(!Array.isArray(taps) || !taps.length || taps.length>charts.at(-1).length)return false;
    if(!taps.every(t=>Array.isArray(t) && t.length===2 && Number.isFinite(t[0])))return false;
    const {hits=0,from=0}=start||{};
    if(!Number.isInteger(hits)||hits<0||hits>charts.at(-1).length)return false;
    if(!Number.isInteger(from)||from%4||from<0)return false;
    if(from && (hits<step || hits>=step*patterns.length || from>taps[0][0]/beat+9))return false;
    let notes=schedule(hits,from);
    const first=notes.findIndex(n=>matches(n,...taps[0],-Infinity));
    if(first<0 || (from && notes[first].tick>=from))return false;
    let last=-Infinity;
    for(const [i,[time,side]] of taps.entries()){
        const note=notes[first+i];
        if(!matches(note,time,side,last))return false;
        const count=hits+i+1;
        const next=promotion(count,note);
        if(next)notes=schedule(count,next,notes);
        last=time;
    }
    return true;
}

export function encounter(start) {
    function upcoming(notes,time) {
        const i=notes.findIndex(n=>n.tick*beat>=time+n.lead-.001);
        return i<0 ? notes.length : i;
    }
    return {
        now:start, notes:score, index:upcoming(score,start), hits:0, perfect:0,
        run:[], best:[], missed:0, from:0, action:null, lastTap:-Infinity,
        get combo(){return this.run.length;},
        get next(){return this.notes[this.index];},
        advance(t) {
            if(t<this.now-.05 || t>this.now+.8) {
                this.from=0;
                this.notes=charts[levelFor(this.hits)];
                this.index=upcoming(this.notes,t);
                this.action=null;
                this.run=[];
                this.lastTap=-Infinity;
            }
            this.now=t;
            while(this.next && t>this.next.tick*beat+this.next.window) {
                this.action={at:t,side:this.next.side,pose:7,miss:true};
                this.missed++;
                this.run=[];
                this.index++;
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
            const hit=matches(n,t,side,this.lastTap);
            this.lastTap=t;
            const perfect=hit && Math.abs(n.tick*beat-t)<=Math.min(.08,n.window*.61);
            this.action={at:t,side,pose:[3,4,5][this.index%3],hit,perfect,pair:n.pair,follow:n.follow};
            if(!hit) {
                this.run=[];
                return false;
            }
            if(!this.combo)this.runStart={hits:Math.min(this.hits,step*(patterns.length-1)),from:n.tick<this.from?this.from:0};
            this.index++;
            this.hits++;
            this.run.push([t,side]);
            if(this.combo>this.best.length){
                this.best=this.run;
                this.bestStart=this.runStart;
            }
            const change=promotion(this.hits,n);
            if(change){
                this.from=change;
                this.notes=schedule(this.hits,change,this.notes);
            }
            if(perfect)this.perfect++;
            return true;
        },
    };
}
