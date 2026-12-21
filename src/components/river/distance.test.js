import test from 'node:test';
import {Buffer} from 'node:buffer';
import assert from 'node:assert/strict';
import {race, replay, stones} from './distance.js';
import {bar, paddle} from './cadence.js';

function play(kind,rowing,avoid,fps=60){
    const g=race(kind);
    let next=g.first;
    for(let frame=0;frame<g.finish*fps;frame++){
        const t=frame/fps;
        if(rowing && t>=next){g.strike(next);next+=bar;}
        const stone=stones[kind].find(s=>s.at>g.distance+1.5);
        const direction=stone?.lane>0?-1:1;
        g.advance(t,avoid?direction:0);
    }
    g.advance(g.finish,0);
    return g;
}
test('timed pulls build speed, a mistimed tap slows the boat, a repeated tap cannot double-score',()=>{
    const g=race('koto');
    g.advance(g.first-.2);
    const hit=t=>{g.strike(t);g.advance(t+.1);};
    for(let i=0;i<5;i++){
        const t=g.first+i*bar;
        while(g.now<t-.2)g.advance(g.now+.15);
        hit(t);
    }
    assert.equal(g.combo,5);
    const speed=g.speed;
    assert.ok(speed>1.6);
    hit(g.now);
    assert.equal(g.hits,5);
    hit(g.now+.27);
    assert.equal(g.combo,0);
    assert.ok(g.speed<speed);
});
test('both courses reward distance and steering, with identical server replay at different frame rates',()=>{
    for(const kind of ['koto','dub']){
        const idle=play(kind,false,false);
        const straight=play(kind,true,false);
        const steered=play(kind,true,true);
        assert.ok(straight.collisions>0 && straight.collisions<16);
        assert.equal(steered.collisions,0);
        assert.ok(straight.score>idle.score && steered.score>straight.score);
        assert.ok(steered.score<490);
        const samples=Buffer.from(steered.record(),'base64');
        assert.equal(replay(kind,samples,190),steered.score);
        assert.equal(replay(kind,samples,2),0);
        assert.equal(replay(kind,Buffer.of(255),1),0);
        assert.equal(play(kind,true,true,30).score,steered.score);
    }
});
test('fast forwarding awards no free distance, rewinding cannot farm the route',()=>{
    const g=race('dub');
    for(let t=0;t<28;t+=.1)g.advance(t);
    const before=g.score;
    g.advance(120);
    assert.equal(g.score,before);
    g.advance(4);
    assert.equal(g.score,0);
});

test('the oar changes banks only after a successful stroke and carries over the stern',()=>{
    for(const kind of ['koto','dub']){
        const game=race(kind);
        const pose=()=>paddle(game.now-game.struck,game.hits);
        const advance=t=>{
            while(game.now+.1<t)game.advance(game.now+.1);
            game.advance(t);
        };
        assert.equal(pose().hand,-1);
        for(const [i,side] of [-1,1,-1,1].entries()){
            const t=game.first+i*bar;
            advance(t);
            assert.equal(pose().hand,side);
            game.strike(t);
            advance(t+.1);
            game.strike(t+.1);
            advance(t+.31);
            assert.equal(pose().hand,side);
            assert.ok(pose().dip>.95);
            game.strike(t+.31);
            advance(t+.55);
            assert.equal(game.combo,0);
            assert.equal(pose().hand,side);
            advance(t+1.07);
            assert.ok(Math.abs(pose().hand)<.12 && pose().lift>.99);
            assert.ok(pose().ripple>0 && pose().side===side);
            advance(t+1.36);
            assert.equal(pose().hand,-side);
            assert.equal(game.hits,i+1);
        }
        game.advance(0);
        assert.equal(pose().hand,-1);
    }
});
