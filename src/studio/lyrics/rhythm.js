// 12 pulses per quarter fit the straight and triplet grids without rounding.
export const PPQ = 12, BAR = 4*PPQ;
export const seconds = ({bpm,origin},tick) => origin+tick*60/(PPQ*bpm);
export const ticks = ({bpm,origin},time) => (time-origin)*PPQ*bpm/60;

export function snap(grid,time,division) {
    if (time < grid.origin-.055) return null;
    const step=PPQ/division;
    return Math.max(0,Math.round(ticks(grid,time)/step)*step);
}

export function barsFor(grid,duration) {
    const count=Math.max(1,Math.ceil(ticks(grid,duration-.01)/BAR));
    return Array.from({length:Math.ceil(count/4)},(_,i)=>({
        t:seconds(grid,4*i*BAR),first:i,name:'Такты '+(i*4+1)+'–'+Math.min(count,i*4+4)
    }));
}

export function writeHits(previous,rows) {
    const next=new Map(previous);
    for (const [t,d] of rows) next.set(t,d);
    return Array.from(next).sort(([a],[b])=>a-b);
}

export function patternText(title,grid) {
    const {bpm,origin,hits}=grid;
    const parts=new Map();
    for (const [tick,d] of hits) {
        const bar=Math.floor(tick/BAR);
        if (!parts.has(bar)) parts.set(bar,[]);
        parts.get(bar).push([tick%BAR,d]);
    }
    return [title+' · '+bpm+' BPM · 4/4 · первый удар '+origin+' с',
        'Одна точка ● — один слог. В доле 12 позиций, такты без отметок пустые.',
        'Позиция в такте от 0 до 47 : деление (1 четверть, 2 восьмые, 3 триоли, 4 шестнадцатые).',
        ...Array.from(parts,([i,notes])=>{
            const strip=Array(BAR).fill('·');
            for (const [t] of notes) strip[t]='●';
            return 'Такт '+(i+1)+' · '+seconds(grid,i*BAR).toFixed(3)+' с · слогов '+notes.length+
                '\n'+strip.join('').match(/.{12}/g).join(' | ')+'\n'+notes.map(note=>note.join(':')).join(' ');
        })].join('\n');
}

// AudioContext schedules short sounds. The media clock is authoritative even
// after rate changes, buffering or a seek. Never commit a future held hit.
export function createTransport({audio,ctx,voice,read,record}) {
    let hold=null, last=null, heard=new Map();
    const ahead=.065;
    function up() {
        if (!hold) return;
        for (const [tick,event] of heard) {
            if (event.pending) {event.stop(); heard.delete(tick);}
        }
        hold=null;
    }
    function reset() {
        voice.cancel();
        hold=null; heard.clear(); last=null;
    }
    function down(d) {
        up();
        const grid=read(), now=audio.currentTime+grid.offset;
        const preview=audio.paused || audio.ended || audio.seeking || audio.readyState<2;
        const step=PPQ/d, hit=preview?null:snap(grid,now,d);
        const next=hit===null?0:hit+step;
        hold={d,step,next,preview,at:ctx.currentTime+60/grid.bpm/d/audio.playbackRate};
        if (hit===null || seconds(grid,hit)>=grid.end-.001) {
            voice.hit(ctx.currentTime);
            return;
        }
        const previous=heard.get(hit);
        previous?.stop();
        const stop=voice.hit(ctx.currentTime,hit%PPQ===0);
        heard.set(hit,{stop});
        record([[hit,d]]);
    }
    function pump() {
        const grid=read(), rate=audio.playbackRate;
        if (hold?.preview) {
            if (ctx.currentTime>=hold.at) {
                voice.hit(ctx.currentTime);
                hold.at+=60/grid.bpm/hold.d/rate;
                if (hold.at<ctx.currentTime) hold.at=ctx.currentTime+60/grid.bpm/hold.d/rate;
            }
            return;
        }
        if (audio.paused || audio.ended || audio.seeking || audio.readyState<2) return;
        const now=audio.currentTime+grid.offset;
        if (last!==null && (last>now+.005 || now-last>.25)) reset();
        last=now;
        const until=Math.min(now+ahead*rate,grid.end-.001);
        const due=[];
        for (const [tick,event] of heard) {
            const time=seconds(grid,tick);
            if (event.pending && time<=now) {
                due.push([tick,event.pending]);
                event.pending=0;
            }
            if (time<now-.15) heard.delete(tick);
        }
        function schedule(tick,pending=0) {
            if (heard.has(tick)) return;
            const time=seconds(grid,tick);
            if (time<now-.045*rate || time>until) return;
            const stop=voice.hit(ctx.currentTime+Math.max(0,(time-now)/rate),tick%PPQ===0);
            if (time<=now && pending) {due.push([tick,pending]);pending=0;}
            heard.set(tick,{stop,pending});
        }
        if (hold) {
            while (seconds(grid,hold.next)<=until) {
                schedule(hold.next,hold.d);
                hold.next+=hold.step;
            }
        }
        // Search just the few notes inside the look-ahead window.
        const notes=grid.hits, first=ticks(grid,now-.045*rate);
        let lo=0,hi=notes.length;
        while (lo<hi) {
            const mid=(lo+hi)>>>1;
            if (notes[mid][0]<first) lo=mid+1;
            else hi=mid;
        }
        for(let i=lo;i<notes.length && seconds(grid,notes[i][0])<=until;i++) schedule(notes[i][0]);
        if (due.length) record(due);
    }
    return {down,up,reset,pump};
}
