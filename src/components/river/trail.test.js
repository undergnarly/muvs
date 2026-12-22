import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cadence } from './cadence.js';
import { beat } from './rhythm.js';
import { decks, jumps, pose } from './trail.js';

test('each gap has a real departure and landing, all hurdles rest on a deck',()=>{
    for(const {tick,from,to,landing,block} of jumps){
        assert.ok(from.start<tick && from.end>tick);
        assert.ok(to.start<landing && to.end>landing);
        if(block){
            assert.equal(from,to);
            assert.ok(tick<block.tick && block.tick<landing);
        }else assert.ok(from.end<to.start);
    }
    assert.equal(decks.find(d=>d.kind==='roof').start,127.74);
});

test('each pair of paper screens encloses eight bars of solid gallery floor',()=>{
    const screens=jumps.filter(j=>j.screen);
    assert.equal(screens.length,6);
    for(let i=0;i<screens.length;i+=2){
        assert.equal(screens[i].to.kind,'hall');
        assert.equal(screens[i].to,screens[i+1].from);
        assert.equal(screens[i+1].tick-screens[i].tick,32);
        assert.equal(screens[i+1].to.kind,'roof');
    }
});

test('both timing extremes and hands-off misses reach the same landing',()=>{
    for(const offset of [-.17,.17,null]){
        const game=cadence();
        for(const jump of jumps){
            if(offset!==null)assert.ok(game.strike(jump.tick*beat+offset));
            const at=(jump.block?.tick??jump.landing-.53)*beat;
            while(game.now+.1<at)game.advance(game.now+.1);
            game.advance(at);
            const mid=pose(at,game);
            assert.equal(mid.hit,offset!==null,String(jump.tick));
            assert.equal(mid.move,jump.move);
            if(jump.block)assert.ok(mid.height>=jump.from.height+jump.block.height);
            const landing=jump.landing*beat;
            game.advance(landing);
            assert.ok(Math.abs(pose(landing,game).height-jump.to.height)<.001);
        }
    }
});
