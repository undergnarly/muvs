import test from 'node:test';
import assert from 'node:assert/strict';
import {snap, seconds, writeHits, patternText, createTransport, barsFor} from './rhythm.js';
const grid = {bpm:85,origin:2.04,hits:[]};

test('quarter, eighth, eighth-triplet and sixteenth share a downbeat, including after 12 squares', () => {
    for (let d=1; d<=4; d++) {
        assert.equal(snap(grid,1,d),null);
        for (let n=0; n<=192*d; n++) {
            const t = grid.origin+n*60/(85*d);
            assert.equal(snap(grid,t+.04,d),n*12/d);
            assert.ok(Math.abs(seconds(grid,n*12/d)-t)<.00001);
        }
    }
    assert.equal(barsFor(grid,144.02)[1].t,seconds(grid,192));
});
test('overdub replaces duplicates, export retains triplets, gaps and bar numbers', () => {
    const hits=writeHits([[0,1],[4,3],[96,1]],[[0,4],[8,3],[15,4]]);
    assert.deepEqual(hits,[[0,4],[4,3],[8,3],[15,4],[96,1]]);
    const text=patternText('Test',{...grid,hits});
    assert.match(text,/85 BPM/);
    assert.match(text,/2\.04/);
    assert.match(text,/Такт 1 .*4/);
    assert.match(text,/Такт 3 /);
    assert.match(text,/0:4 4:3 8:3 15:4/);
});
function fixture(rate=1,offset=0) {
    const data={...grid,offset,end:30};
    const ctx={currentTime:0}, audio={currentTime:2.04-offset,playbackRate:rate,paused:false,readyState:4};
    const strokes=[], sounds=[];
    const voice={hit(when){const sound={when};sounds.push(sound);return ()=>sound.cancelled=true;},cancel(){}};
    const pad=createTransport({audio,ctx,voice,read:()=>data,record:rows=>{
        strokes.push(rows);data.hits=writeHits(data.hits,rows);
    }});
    function tick(s){ctx.currentTime=s;audio.currentTime=grid.origin-offset+s*rate;pad.pump();}
    return {pad,sounds,data,audio,strokes,tick};
}
test('held triplets use the beat clock at 75% and local beat offset, release cancels future impulses',()=>{
    const {pad,tick,data,sounds}=fixture(.75,2.04);
    pad.down(3);
    for(let i=0;i<=92;i++)tick(i/100);
    pad.up();
    for(let i=93;i<145;i++)tick(i/100);
    assert.deepEqual(data.hits,[[0,3],[4,3],[8,3]]);
    assert.equal(sounds.filter(s=>!s.cancelled).length,3);
});
test('paused pad auditions without writing; snapped taps sound once, replay on next pass',()=>{
    const {pad,data,sounds,audio,tick}=fixture();
    audio.paused=true;pad.down(2);pad.up();
    assert.equal(data.hits.length,0);
    audio.paused=false;
    tick(.28);pad.down(2);pad.up();tick(.31);tick(.36);tick(.37);
    assert.deepEqual(data.hits,[[6,2]]);
    assert.equal(sounds.filter(s=>!s.cancelled).length,2);
    pad.reset();tick(.28);tick(.32);tick(.37);
    assert.equal(sounds.filter(s=>!s.cancelled).length,3);
});
test('end of loop never leaks into the next square, even when held',()=>{
    const {pad,data,tick}=fixture();
    data.end=seconds(grid,12);pad.down(4);
    for(let i=0;i<75;i++)tick(i/100);
    assert.deepEqual(data.hits.map(([t])=>t),[0,3,6,9]);
});
