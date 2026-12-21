import test from 'node:test';
import assert from 'node:assert/strict';
import {bar, cadence, stroke, validCadence} from './cadence.js';
import {beat} from './rhythm.js';

function to(g,t){
    while(g.now+.11<t)g.advance(g.now+.11);
    g.advance(t);
}
test('each run progresses from two bars to every beat, with the same chart on the server',()=>{
    const g=cadence();
    let tick=8;
    for(let i=1;tick<684;i++){
        const at=tick*beat+(i%2?.11:-.12);
        to(g,at);
        assert.ok(g.strike(at));
        assert.equal(g.combo,i);
        assert.equal(g.lastCut.side,i%2?1:-1);
        const gap=i>=16?1:i>=8?2:i>=4?4:8;
        tick+=gap;
        assert.equal(g.nextTick,tick);
        assert.equal(g.period,gap*beat);
    }
    assert.ok(g.best.length>600);
    assert.ok(validCadence('grove',g.best));
    assert.ok(!validCadence('grove',g.best.slice(0,4).concat(40*beat)));
    for(const bad of [[],[8,8],[8,12],[8,24],[8.5],[9],[0],[684],[NaN]]){
        assert.ok(!validCadence('grove',bad.map(x=>x*beat)));
    }
    to(g,g.finish+.05);
    assert.equal(g.strike(g.now),false);
});
test('a missed cut or seek restores the easy rhythm and preserves the longest run',()=>{
    const g=cadence();
    assert.equal(g.strike(0),false);
    for(let i=1;i<=4;i++){
        to(g,8*i*beat-.1);
        assert.ok(g.strike(g.now));
        assert.equal(g.strike(8*i*beat+.06),false);
        assert.equal(g.combo,i);
    }
    to(g,36*beat+.2);
    assert.equal(g.combo,0);
    assert.equal(g.lastCut.hit,false);
    assert.equal(g.period,8*beat);
    to(g,g.nextTick*beat);
    assert.ok(g.strike(g.now));
    to(g,g.now+beat);
    assert.equal(g.strike(g.now),false);
    assert.equal(g.combo,0);
    g.advance(128*beat);
    assert.ok(g.strike(g.now));
    g.advance(g.first);
    assert.equal(g.combo,0);
    assert.equal(g.best.length,4);
    assert.ok(validCadence('grove',g.best));
});
test('the oar rests until a hit and feathering returns to neutral before the next bar',()=>{
    assert.deepEqual(stroke(-1),stroke(Infinity));
    assert.ok(stroke(.35).power>.8);
    assert.ok(stroke(.16).sweep<stroke(.62).sweep);
    assert.deepEqual(stroke(bar),stroke(-1));
});
