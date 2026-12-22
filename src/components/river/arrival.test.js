import test from 'node:test';
import assert from 'node:assert/strict';
import { pace } from './road.js';
import { beat } from './rhythm.js';
import { dock, launch, running, opening, framing, island } from './arrival.js';
import { decks, jumps } from './trail.js';

test('boat stops at six seconds, leaves a level takeoff and three open piers',()=>{
    assert.equal(dock*beat,6);
    assert.equal(opening(13.99).stage,'boat');
    assert.equal(opening(dock).stage,'step');
    assert.equal(launch,21);
    assert.ok(opening(launch+.1).at>opening(launch).at);
    assert.equal(opening(launch).stage,'run');
    assert.equal(decks[0].start,island.start);
    assert.ok(jumps.slice(0,3).every(j=>j.to.kind==='pier'));
    assert.ok(jumps[0].tick>running);
});
test('the camera picks up the regular scrolling speed without a seam',()=>{
    for(const w of [320,393,1280]){
        const camera=t=>framing(t,w,w*.136,w*.255,false);
        const bank=t=>camera(t).anchor+(island.start-camera(t).at)*w*.136*pace;
        for(let i=1;i<=running*10;i++)assert.ok(bank(i/10)<=bank((i-1)/10)+1e-7);
        assert.equal(camera(dock).anchor,camera(launch).anchor);
        assert.ok(Math.abs(opening(running-.01).at-(running-.01))<1e-6);
        assert.equal(camera(running).anchor,w*.255);
    }
});
