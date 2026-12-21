import test from 'node:test';
import assert from 'node:assert/strict';
import { beat, score, encounter, windowSec, drop, finale, lead, lensTarget } from './rhythm.js';

test('Oud phrases follow the 140 BPM master and open up in the breakdown', () => {
    assert.equal(beat,60/140);
    assert.equal(score[0].tick,68);
    assert.ok(score.at(-1).tick*beat+windowSec<finale);
    assert.ok(score.every(({tick,side},i)=>Number.isInteger(tick) && Math.abs(side)===1 &&
        (!i || tick>score[i-1].tick)));
    const count=start=>score.filter(n=>n.tick>=start && n.tick<start+64).length;
    assert.ok(count(64)>count(192)*2);
    assert.ok(count(256)>count(0)*2);
});

test('attack only once, on the correct side, with tolerance for touch', () => {
    for(const offset of [-.13,0,.13]) {
        const game=encounter(0), first=score[0];
        const now=first.tick*beat+offset;
        for(let t=0;t<now;t+=.25) game.advance(t);
        assert.ok(game.strike(now,first.side));
        assert.equal(game.strike(now+.001,first.side),false);
        assert.equal(game.hits,1);
        assert.equal(game.combo,1);
        assert.equal(game.perfect,offset===0?1:0);
    }
    const game=encounter(0);
    const at=score[0].tick*beat;
    for(let t=0;t<at;t+=.25) game.advance(t);
    assert.equal(game.strike(at,-score[0].side),false);
    assert.equal(game.strike(at+.02,score[0].side),false);
    game.advance(at+windowSec+.03);
    assert.equal(game.missed,1);
});

test('continuous playback can hit every note even through alternating fast doubles', () => {
    const game=encounter(0);
    for(const n of score) {
        const at=n.tick*beat;
        for(let t=game.now;t<at;t+=.08) game.advance(t);
        assert.equal(game.strike(at,n.side),true);
    }
    assert.equal(game.combo,score.length);
    assert.equal(game.missed,0);
});

test('late entry and seeks give a full run-up without charging for skipped notes', () => {
    const game=encounter(24);
    assert.ok(game.next.tick*beat>=25.2);
    game.advance(102);
    assert.equal(game.missed,0);
    assert.ok(game.next.tick*beat>=103.2);
    game.advance(4);
    assert.ok(game.next.tick*beat>=5.2);
    assert.equal(game.missed,0);
    game.advance(166);
    assert.equal(game.next,undefined);
    assert.equal(game.strike(166,1),false);
});

test('four beats of warning from the drop, followed by a reserved outro',()=>{
    assert.equal(drop,64*beat);
    assert.equal(Math.round((score[0].tick*beat-lead)*1000),Math.round(drop*1000));
    assert.ok(166.2857-finale>=10);
    const game=encounter(0);
    assert.equal(game.strike(drop-.01,1),false);
    assert.equal(game.action,null);
    assert.equal(game.strike(finale+.1,1),false);
    assert.equal(game.action,null);
    assert.equal(game.missed,0);
});

test('zoom follows the uninterrupted streak while its record survives misses and seeks',()=>{
    const g=encounter(drop);
    const hit=n=>{
        const at=n.tick*beat;
        for(let t=g.now;t<at;t+=.08)g.advance(t);
        assert.ok(g.strike(at,n.side));
    };
    for(const n of score.slice(0,15))hit(n);
    assert.equal(lensTarget(1),1.025);
    assert.equal(lensTarget(2),1.05);
    assert.equal(lensTarget(15),1.30);
    assert.equal(g.best.length,15);
    g.advance(g.next.tick*beat+windowSec+.001);
    assert.equal(lensTarget(g.combo),1);
    assert.equal(g.best.length,15);
    hit(g.next);
    assert.equal(g.combo,1);
    assert.equal(g.strike(g.now+.21,1),false);
    assert.equal(g.combo,0);
    g.advance(0);
    assert.equal(g.best.length,15);
    assert.deepEqual(g.best[0],[score[0].tick*beat,score[0].side]);
});
