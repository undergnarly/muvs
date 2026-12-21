import test from 'node:test';
import assert from 'node:assert/strict';
import {bar, cadence, performanceFor, stroke, validCadence} from './cadence.js';

function to(g,t){
    while(g.now+.11<t)g.advance(g.now+.11);
    g.advance(t);
}
test('only one tap per downbeat, with a fresh streak after a skipped beat or a seek',()=>{
    for(const kind of ['koto','dub','grove']){
        const game=cadence(kind);
        const {first,period,finish}=performanceFor(kind);
        assert.equal(game.strike(0),false);
        to(game,first-.1);
        assert.ok(game.strike(first-.1));
        assert.equal(game.strike(first+.06),false);
        assert.equal(game.combo,1);
        to(game,first+period+.13);
        assert.ok(game.strike(first+period+.13));
        assert.equal(game.combo,2);
        assert.ok(validCadence(kind,game.best));
        to(game,first+period*2+.22);
        assert.equal(game.combo,0);
        assert.equal(game.best.length,2);
        to(game,first+period*3);
        assert.ok(game.strike(first+period*3));
        to(game,first+period*3+bar/4);
        assert.equal(game.strike(game.now),false);
        assert.equal(game.combo,0);
        to(game,first+period*4);
        assert.ok(game.strike(game.now));
        game.advance(first);
        assert.equal(game.combo,0);
        assert.equal(game.best.length,2);
        game.advance(finish+1);
        assert.equal(game.strike(finish+1),false);
    }
});
test('all three non-duel charts can be played in full and reject doubles, offbeats and gaps',()=>{
    for(const kind of ['koto','dub','grove']){
        const g=cadence(kind);
        const {first,finish,period}=performanceFor(kind);
        for(let i=0;first+i*period<finish-.001;i++){
            to(g,first+i*period);
            assert.ok(g.strike(g.now));
        }
        assert.ok(g.best.length>75);
        assert.ok(validCadence(kind,g.best));
        assert.ok(!validCadence(kind,[first,first]));
        assert.ok(!validCadence(kind,[first,first+period*2]));
        assert.ok(!validCadence(kind,[first+bar/4]));
        assert.ok(!validCadence(kind,[finish]));
        assert.ok(!validCadence(kind,[]));
    }
});
test('the oar rests until a hit and feathering returns to neutral before the next bar',()=>{
    assert.deepEqual(stroke(-1),stroke(Infinity));
    assert.ok(stroke(.35).power>.8);
    assert.ok(stroke(.16).sweep<stroke(.62).sweep);
    assert.deepEqual(stroke(bar),stroke(-1));
});
