import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cadence } from './cadence.js';
import { beat } from './rhythm.js';
import { accent, decks, jumps, pose } from './trail.js';

test('each gap has a real departure and landing, all hurdles rest on a deck',()=>{
    for(const {tick,from,to,landing,block,move} of jumps){
        assert.ok(from.start<tick && from.end>tick);
        assert.ok(to.start<landing && to.end>landing);
        if(['strike','slide','kick'].includes(move)){
            assert.equal(from,to);
        }else if(block){
            assert.equal(from,to);
            assert.ok(tick<block.tick && block.tick<landing);
        }else assert.ok(from.end<to.start);
    }
    assert.equal(decks.find(d=>d.kind==='roof').start,127.74);
});

test('each pair of paper screens encloses eight bars, with one courtyard jump in the middle gallery',()=>{
    const screens=jumps.filter(j=>j.screen);
    assert.equal(screens.length,6);
    for(let i=0;i<screens.length;i+=2){
        assert.equal(screens[i].to.kind,'hall');
        if(screens[i].tick===320){
            const courtyard=jumps.find(j=>j.tick===336);
            assert.equal(courtyard.from,screens[i].to);
            assert.equal(courtyard.to,screens[i+1].from);
            assert.ok(courtyard.from.end<courtyard.to.start);
            assert.equal(courtyard.to.kind,'hall');
            assert.equal(courtyard.move,'flip');
            assert.equal(courtyard.landing,338);
        }else assert.equal(screens[i].to,screens[i+1].from);
        assert.equal(screens[i+1].tick-screens[i].tick,32);
        assert.equal(screens[i+1].to.kind,'roof');
    }
});

test('both timing extremes and hands-off misses reach the same landing',()=>{
    for(const offset of [-.17,.17,null]){
        for(const jump of jumps){
            // Start at base difficulty for both extremes of the input window.
            const game=cadence();
            game.advance((jump.tick-1)*beat);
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

test('promotion ink never changes the clock, including mid-jump',()=>{
    for(const gap of [.7,1,2,4]){
        const game={promoted:10*beat,target:10+gap};
        const time=game.promoted+.1*beat;
        assert.equal(accent(time,game).time,time);
        assert.ok(accent(time,game).weight>0);
        assert.deepEqual(accent(time,game,true),{time,weight:0});
        let prev=game.promoted;
        for(let i=1;i<=100;i++){
            const frame=accent(game.promoted+i*gap*beat/100,game);
            assert.ok(frame.time>prev);
            prev=frame.time;
        }
        assert.ok(Math.abs(prev-game.target*beat)<1e-8);
    }
});

test('a slide stays on deck and only the second tap extends the flying kick',()=>{
    for(const j of jumps.filter(j=>j.move==='slide' || j.move==='kick')){
        for(const offset of [-.17,0,.17]){
            const game=cadence();
            assert.ok(game.strike(j.tick*beat+offset));
            const at=(j.tick+1)*beat+offset;
            const before=pose(at,game);
            if(j.move==='slide'){
                assert.equal(before.height,j.from.height);
                assert.equal(before.move,'slide');
                continue;
            }
            assert.equal(before.extension,0);
            assert.ok(before.height>j.from.height);
            assert.ok(game.strike(at));
            const contact=pose(at+.15*beat,game);
            assert.equal(contact.extension,1);
            assert.ok(contact.height>j.from.height);
            const landing=pose(j.landing*beat,game);
            assert.equal(landing.move,'run');
            assert.equal(landing.height,j.to.height);
        }
    }
});
