import test from 'node:test';
import assert from 'node:assert/strict';
import {bar, cadence, route, stroke, validCadence} from './cadence.js';
import {beat} from './rhythm.js';

function to(g,t){
    while(g.now+.11<t)g.advance(g.now+.11);
    g.advance(t);
}
test('the authored route has room to land, and reaches both rooftops on the drops',()=>{
    assert.deepEqual(route.filter(c=>c.move==='climb').map(c=>c.tick+c.duration),[128,448]);
    assert.ok(route.length>180);
    for(const [i,c] of route.entries()){
        assert.ok(c.tick+c.duration<=(route[i+1]?.tick??684),String(c.tick));
    }
});

test('the arrival is free of prompts and leads into a downbeat for each of the first ten actions',()=>{
    const game=cadence();
    assert.equal(game.first,28*beat);
    for(const t of [0,6,8,10,11]){
        to(game,t);
        assert.equal(game.strike(t),false);
        assert.equal(game.action,null);
        assert.equal(game.slipped,-Infinity);
    }
    assert.deepEqual(route.slice(0,10).map(c=>c.tick),[28,32,36,40,44,48,52,56,60,64]);
    assert.ok(route.slice(0,3).every(c=>c.move==='leap'));
    assert.ok(!validCadence('grove',[8,16,24,32].map(n=>n*beat)));
    assert.ok(validCadence('grove',[28,32,36,40,44].map(n=>n*beat)));
});

test('slides take one tap; guards in the air require a separate beat even with no streak',()=>{
    for(const [i,c] of route.entries()){
        if(!['slide','kick'].includes(c.move))continue;
        const g=cadence();
        g.advance(c.tick*beat);
        assert.ok(g.strike(g.now));
        assert.equal(g.strike(g.now+.03),false);
        if(c.move==='slide'){
            assert.equal(g.echo,null);
            assert.equal(g.slides,1);
            assert.equal(g.hits,0);
            continue;
        }
        assert.equal(g.echo,c.tick+1);
        assert.ok(route[i+1].tick>=c.tick+3);
        assert.ok(!validCadence('grove',[c.tick*beat,route[i+1].tick*beat]));
        assert.equal(g.strikes,0);
        assert.ok(g.strike((c.tick+1)*beat));
        assert.equal(g.action.kickAt,g.now);
        assert.equal(g.strikes,1);
        assert.ok(validCadence('grove',g.best));
        const missed=cadence();
        missed.strike(c.tick*beat);
        to(missed,(c.tick+1.5)*beat);
        assert.equal(missed.action.kickAt,undefined);
        assert.equal(missed.strikes,0);
        assert.equal(missed.combo,0);
        assert.equal(missed.nextTick,route[i+1].tick);
    }
    assert.ok(route.some(c=>c.move==='slide'));
    assert.ok(route.some(c=>c.move==='kick'));
});

test('progressively denser pairs are playable and validate on the server',()=>{
    const g=cadence();
    let pairs=0;
    for(const [i,c] of route.entries()){
        const at=c.tick*beat+(i%2?.091:-.088);
        to(g,at);
        assert.ok(g.strike(at));
        assert.equal(g.action.move,c.move);
        assert.equal(g.nextTick,route[i+1]?.tick??684);
        if(['strike','slide'].includes(c.move))assert.equal(g.echo,null);
        if(g.echo){
            assert.ok(g.echo>c.tick && g.echo<g.nextTick);
            const t=g.echo*beat-.055;
            to(g,t);
            assert.ok(g.strike(t));
            assert.equal(g.action.tick,c.tick);
            pairs++;
        }
        assert.equal(g.combo,i+1+pairs);
    }
    assert.equal(g.hits+g.strikes+g.slides,route.length+route.filter(c=>c.move==='kick').length);
    assert.equal(g.strikes,28);
    assert.equal(g.airHits,pairs);
    assert.ok(pairs>100);
    assert.ok(validCadence('grove',g.best));
    assert.ok(!validCadence('grove',g.best.filter((_,i)=>i!==26)));
    assert.ok(!validCadence('grove',route.map(c=>c.tick*beat)));
    for(const bad of [[],[8,8],[8,12],[8,24],[8.5],[9],[0],[684],[NaN],[8,16,24,32,40]]){
        assert.ok(!validCadence('grove',bad.map(x=>x*beat)));
    }
    to(g,g.finish+.05);
    assert.equal(g.strike(g.now),false);
});
test('the tenth mark has an ink accent and missing the follow-up resets difficulty',()=>{
    const g=cadence();
    for(let i=0;i<10;i++){
        to(g,route[i].tick*beat);
        assert.ok(g.strike(g.now));
    }
    assert.equal(g.promoted,g.now);
    assert.equal(g.level,1);
    assert.ok(g.window<.175);
    assert.equal(g.echo,null);
    while(!g.echo && g.combo<17){
        to(g,g.nextTick*beat);
        assert.ok(g.strike(g.now));
    }
    assert.ok(g.echo);
    const next=g.nextTick,record=g.best.length;
    to(g,g.echo*beat+.18);
    assert.equal(g.level,0);
    assert.equal(g.window,.175);
    assert.equal(g.combo,0);
    assert.equal(g.nextTick,next);
    assert.equal(g.best.length,record);
    assert.ok(validCadence('grove',g.best));
    to(g,next*beat);
    assert.ok(g.strike(g.now));
    assert.equal(g.combo,1);
    assert.equal(g.echo,null);
});
test('misses break the combo without moving the route, seeking cannot join two streaks',()=>{
    const g=cadence();
    assert.equal(g.strike(0),false);
    for(let i=1;i<=4;i++){
        to(g,route[i-1].tick*beat-.1);
        assert.ok(g.strike(g.now));
        assert.equal(g.strike(route[i-1].tick*beat+.06),false);
        assert.equal(g.combo,i);
    }
    to(g,44*beat+.2);
    assert.equal(g.combo,0);
    assert.equal(g.action.hit,false);
    assert.equal(g.nextTick,48);
    to(g,48*beat);
    assert.ok(g.strike(g.now));
    to(g,g.now+beat);
    assert.equal(g.strike(g.now),false);
    assert.equal(g.combo,0);
    g.advance(446*beat);
    assert.ok(g.strike(g.now));
    g.advance(g.first);
    assert.equal(g.action,null);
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
