import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beat, drop, encounter } from './rhythm.js';
import { errorStrength, honing, strokes } from './honing.js';

test('the sharpening sequence is optional, ends before combat and cannot score combat hits',()=>{
    const h=honing(),fight=encounter(0);
    for(const t of strokes){
        while(h.now+.2<t)h.advance(h.now+.2);
        assert.ok(h.tap(t-.02));
        assert.equal(h.tap(t+.01),false);
    }
    assert.equal(h.hits,22);
    assert.equal(h.tap(drop),false);
    assert.equal(fight.combo,0);
    assert.equal(fight.next.tick,68);
});

test('seeking realigns the stone and never flashes for skipped beats',()=>{
    const h=honing();
    assert.equal(h.tap(.6),false);
    assert.equal(h.missed,.6);
    assert.ok(h.tap(48*beat));
    assert.equal(h.missed,-Infinity);
    h.advance(49*beat);
    h.advance(50.5*beat);
    assert.ok(Number.isFinite(h.missed));
    h.advance(0);
    assert.equal(h.missed,-Infinity);
    assert.equal(h.next,8*beat);
    assert.equal(errorStrength(-.05),0);
    assert.ok(errorStrength(.05)>.95);
    assert.equal(errorStrength(.26),0);
});
