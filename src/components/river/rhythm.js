export const beat=60/140;
export const windowSec=.174;
export const lead=beat*4;
export const drop=64*beat;
export const finale=364*beat;
export const lensTarget=combo=>1+.025*Math.min(12,combo);

// Quarter-note indices on the complete 388-beat master. The interlude
// begins at 192, between the two bass entries at 64 and 256.
const phrases=[
    [0,4,8,12],
    [0,2,6,8,10,14],
    [0,2,4,6,8,10,12,14],
    [0,2,4,5,8,10,12,13,15],
    [0,2,3,6,8,9,12,14],
    [0,8],
];
const sections=[0,0,0,1, 2,4,2,3, 4,2,3,4, 5,0,5,1, 2,3,4,3, 4,3,2,1];
export const score=[];
sections.forEach((pattern,bar)=>{
    for(const offset of phrases[pattern]) {
        const tick=bar*16+offset;
        if(tick<68 || tick*beat+windowSec>=finale)continue;
        const last=score.at(-1);
        const double=last && tick-last.tick===1;
        const side=double ? -last.side : [1,-1,1,1,-1,1,-1,-1][score.length%8];
        score.push({tick,side});
    }
});

export function encounter(start) {
    function upcoming(time) {
        const i=score.findIndex(n=>n.tick*beat>=time+lead-.001);
        return i<0 ? score.length : i;
    }
    return {
        now:start, index:upcoming(start), hits:0, perfect:0, run:[], best:[], missed:0,
        action:null, lastTap:-Infinity,
        get combo(){return this.run.length;},
        get next(){return score[this.index];},
        advance(t) {
            if(t<this.now-.05 || t>this.now+.8) {
                this.index=upcoming(t);
                this.action=null;
                this.run=[];
                this.lastTap=-Infinity;
            }
            this.now=t;
            if(this.next && t>this.next.tick*beat+windowSec) {
                this.action={at:t,side:this.next.side,pose:7,miss:true};
                this.missed++;
                this.run=[];
                this.index++;
            }
        },
        strike(t,side) {
            this.advance(t);
            if(t<drop || !this.next || t-this.lastTap<.185)return false;
            this.lastTap=t;
            const delta=this.next ? Math.abs(this.next.tick*beat-t) : Infinity;
            const hit=delta<=windowSec && side===this.next?.side;
            const perfect=hit && delta<=.08;
            this.action={at:t,side,pose:[3,4,5][this.index%3],hit,perfect};
            if(!hit) {
                this.run=[];
                return false;
            }
            this.index++;
            this.hits++;
            this.run.push([t,side]);
            if(this.combo>this.best.length)this.best=this.run;
            if(perfect)this.perfect++;
            return true;
        },
    };
}
