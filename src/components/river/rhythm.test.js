import test from 'node:test';
import assert from 'node:assert/strict';
import {impactFrame} from './impact.js';
import { beat, score, encounter, windowSec, drop, finale, lead, lensTarget, charts, levelFor, validRun } from './rhythm.js';

test('Oud phrases follow the 140 BPM master and open up in the breakdown', () => {
    assert.equal(beat,60/140);
    assert.equal(score[0].tick,68);
    assert.ok(score.at(-1).tick*beat+windowSec<finale);
    assert.ok(score.every(({tick,side},i)=>Number.isInteger(tick) && Math.abs(side)===1 &&
        (!i || tick>score[i-1].tick)));
    const count=start=>score.filter(n=>n.tick>=start && n.tick<start+64).length;
    assert.ok(count(64)>count(192));
    assert.ok(count(256)>count(192));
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

function hit(game,offset=0) {
    const n=game.next, at=n.tick*beat+offset;
    for(let t=game.now;t<at;t+=.055)game.advance(t);
    assert.ok(game.strike(at,n.side), 'tick '+n.tick);
}
test('five tenth-hit impacts clear the queue, keep the streak and restart with a full approach',()=>{
    const game=encounter(drop);
    const reached=[];
    while(game.next) {
        const note=game.next;
        const previous=game.notes;
        hit(game);
        const level=Math.min(5,Math.floor(game.hits/10));
        assert.equal(levelFor(game.hits),level);
        if(game.hits%10 || game.hits>50){
            assert.equal(game.notes,previous);
            assert.ok(!game.action.promoted);
            continue;
        }
        reached.push(game.hits);
        const action=game.action;
        assert.ok(action.promoted);
        assert.equal(action.side,note.side);
        assert.equal(game.next.level,level);
        assert.equal(game.next.follow,false);
        assert.ok(game.next.tick*beat-game.next.lead>=game.now+2*beat);
        assert.ok(game.next.lead<note.lead);
        for(const offset of reached.length===1?[.84]:[.24,.63,.84]){
            assert.equal(game.strike(action.at+offset,1),false);
            assert.equal(game.follow(action.at+offset,-1),false);
            assert.equal(game.action,action);
            assert.equal(game.combo,game.hits);
        }
    }
    assert.deepEqual(reached,[10,20,30,40,50]);
    assert.equal(game.combo,game.hits);
    assert.equal(game.missed,0);
    assert.ok(validRun(game.best,game.bestStart));
    assert.ok(game.hits>220);
    assert.ok(JSON.stringify(game.best).length<24000);
});

test('early and late promotions clear the same chart slots, with no hidden scoring targets',()=>{
    const restarts=[];
    for(const offset of [-.17,.17]){
        const g=encounter(drop);
        for(let i=0;i<9;i++)hit(g);
        const removed=g.notes[g.index+1];
        hit(g,offset);
        const action=g.action;
        restarts.push(g.next.tick);
        assert.ok(g.next.tick*beat-g.next.lead>=action.at+2*beat);
        assert.ok(!validRun([...g.best,[removed.tick*beat,removed.side]],g.bestStart));
        hit(g);
        assert.equal(g.combo,11);
        assert.ok(validRun(g.best,g.bestStart));
    }
    assert.equal(restarts[0],restarts[1]);
});

test('seeking out of a close-up clears it and preserves the earned level',()=>{
    const g=encounter(drop);
    for(let i=0;i<10;i++)hit(g);
    assert.ok(g.action.promoted);
    g.advance(70);
    assert.equal(g.action,null);
    assert.equal(g.next.level,1);
    assert.equal(g.combo,0);
    assert.equal(g.best.length,10);
});
test('each tier runs faster on the 140 BPM grid, with occasional opposing-side doubles',()=>{
    for(const [level,notes] of charts.entries()){
        if(level){
            assert.ok(notes.length>charts[level-1].length);
            assert.ok(notes[0].lead<charts[level-1][0].lead);
        }
        for(const [i,n] of notes.entries()){
            assert.ok(Number.isInteger(n.tick*8));
            assert.ok(n.tick*beat+n.window<finale);
            if(n.follow){
                assert.equal(notes[i-1].side,-n.side);
                assert.ok(notes[i-1].pair);
            }
        }
        const smallest=Math.min(...notes.slice(1).map((n,i)=>n.tick-notes[i].tick));
        assert.equal(smallest,[2,1,.5,.5,.25,.125][level]);
    }
});
function advanceTo(game,t){
    while(game.now+.05<t)game.advance(game.now+.05);
    game.advance(t);
}
test('a missed target clears the fast wave and the next promotion takes ten fresh hits',()=>{
    for(const count of [9,10,11,19,20,21,24,41,50,62,82,100]){
        const game=encounter(drop);
        while(game.hits<count)hit(game);
        const end=game.next.tick*beat+game.next.window+.005;
        advanceTo(game,end);
        assert.equal(game.combo,0);
        assert.equal(game.missed,1);
        assert.equal(game.hits,count);
        assert.equal(game.best.length,count);
        assert.equal(game.notes,score);
        assert.equal(game.next.window,windowSec);
        if(count>=10)assert.ok(game.next.tick*beat-end>=lead-.001);
        for(let i=1;i<=10;i++){
            hit(game);
            assert.equal(game.combo,i);
            assert.equal(game.next.level,i===10?1:0);
            assert.equal(!!game.action.promoted,i===10);
        }
        assert.ok(validRun(game.run));
        assert.ok(validRun(game.best,game.bestStart));
        assert.equal(game.best.length,Math.max(10,count));
    }
});
test('wrong side and off-beat taps drop to the base chart even at maximum pace',()=>{
    for(const count of [9,13,50,52]){
        for(const early of [false,true]){
            const g=encounter(drop);
            while(g.hits<count)hit(g);
            const cue=g.next;
            const time=cue.tick*beat-(early?.22:0);
            advanceTo(g,time);
            assert.equal(g.strike(time,early?cue.side:-cue.side),false);
            assert.equal(g.combo,0);
            assert.equal(g.hits,count);
            assert.equal(g.best.length,count);
            assert.equal(g.next.level,0);
            if(count<10)assert.equal(g.next,cue);
            else {
                assert.equal(g.missed,1);
                assert.ok(g.next.tick*beat-time>=lead-.001);
            }
            if(count<10 && !early)advanceTo(g,time+windowSec+.005);
            while(g.combo<10)hit(g);
            assert.ok(g.action.promoted);
            assert.equal(g.next.level,1);
            assert.ok(validRun(g.run));
        }
    }
});
test('missing the second half of a double cancels the pair and the new record replays from zero',()=>{
    const g=encounter(drop);
    while(!g.next.pair || g.hits%10===9)hit(g);
    hit(g);
    assert.ok(g.next.follow);
    const first=g.combo;
    advanceTo(g,g.next.tick*beat+g.next.window+.01);
    assert.equal(g.next.level,0);
    assert.equal(g.missed,1);
    assert.equal(g.follow(g.now,g.next.side),false);
    while(g.combo<=first)hit(g);
    assert.equal(g.best.length,first+1);
    assert.ok(validRun(g.best,g.bestStart));
    assert.ok(validRun(g.best));
});
test('a fast pair accepts two directed inputs, rejects accidental repeats and never auto-scores',()=>{
    const g=encounter(drop);
    while(!g.next.pair)hit(g);
    const first=g.next;
    hit(g);
    assert.equal(g.strike(g.now+.005,first.side),false);
    assert.equal(g.follow(g.now+.035,first.side),false);
    assert.ok(g.next.follow);
    assert.ok(g.follow(g.next.tick*beat,-first.side));
    assert.equal(g.follow(g.now+.05,1),false);
    assert.equal(g.combo,g.hits);
    assert.ok(validRun(g.best,g.bestStart));
    while(g.next && !(g.next.pair && g.notes[g.index+1].tick-g.next.tick===.125))hit(g);
    assert.ok(g.next);
    hit(g);
    const at=g.now;
    assert.equal(g.follow(at+.07,g.next.side),true);
    assert.ok(validRun(g.best,g.bestStart));
    g.advance(at+.15);
    assert.equal(g.missed,0);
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
    for(let i=0;i<15;i++)hit(g.next);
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

test('contact motion halves for two beats, with a quick push and smooth return',()=>{
    assert.equal(impactFrame(0).weight,0);
    for(const at of [.05,.13,beat,beat*1.7,beat*2]){
        assert.equal(impactFrame(at).age,at/2);
        assert.equal(impactFrame(at,true).weight,0);
    }
    assert.ok(impactFrame(.05).weight>.7);
    assert.equal(impactFrame(.13).weight,1);
    assert.equal(impactFrame(beat).weight,1);
    assert.ok(Math.abs(impactFrame(1.5*beat).weight-.5)<.001);
    assert.equal(impactFrame(2*beat).weight,0);
    assert.ok(Math.abs(impactFrame(3*beat).age-2*beat)<.001);
});
