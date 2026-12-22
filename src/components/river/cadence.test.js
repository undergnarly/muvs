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

test('a full mixed-timing parkour streak validates against the same map on the server',()=>{
    const g=cadence();
    for(const [i,c] of route.entries()){
        const at=c.tick*beat+(i%2?.165:-.16);
        to(g,at);
        assert.ok(g.strike(at));
        assert.equal(g.combo,i+1);
        assert.equal(g.action.move,c.move);
        assert.equal(g.nextTick,route[i+1]?.tick??684);
    }
    assert.ok(validCadence('grove',g.best));
    assert.ok(validCadence('grove',g.best.slice(55,86)));
    for(const bad of [[],[8,8],[8,12],[8,24],[8.5],[9],[0],[684],[NaN],[8,16,24,32,40]]){
        assert.ok(!validCadence('grove',bad.map(x=>x*beat)));
    }
    to(g,g.finish+.05);
    assert.equal(g.strike(g.now),false);
});
test('misses break the combo without moving the route, seeking cannot join two streaks',()=>{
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
    assert.equal(g.action.hit,false);
    assert.equal(g.nextTick,40);
    to(g,40*beat);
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
