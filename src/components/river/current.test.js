import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {course, dynamics, headingAt, helm, shoreline, stages, steer} from './current.js';

test('the lake precedes the turn, the valley, then the canopy', () => {
    const still = stages(8);
    assert.equal(still.boat,1);
    assert.equal(still.turn+still.mist+still.banks+still.flowers,0);
    for (let t=0;t<26;t+=.1) {
        const {mist,banks,flowers} = stages(t);
        assert.ok(mist>=banks && banks>=flowers);
    }
    assert.ok(Object.values(stages(30)).every(v => v===1));
    assert.equal(steer(1,4),1);
    assert.equal(steer(1,-8),-1);
});

test('Shanti Koto analysis covers the entire recording with independent levels', () => {
    const data=readFileSync(new URL('./koto-e103e04a35e1.bin',import.meta.url));
    assert.equal(data.length,2*4650);
    assert.ok(Math.abs(data.length/48-193.714)<.05);
    for (const band of [0,1]) {
        for (const t of [-1,0,55.9,193.7,210]) {
            const v=dynamics(data,t,band);
            assert.ok(v>=0 && v<=1);
        }
        assert.equal(dynamics(data,61,band),data[61*48+band]/255);
    }
    assert.notEqual(dynamics(data,65,0),dynamics(data,65,1));
});

test('the camera follows the bend and a fully steered boat always clears both banks', () => {
    for(let s=0;s<=280;s+=.125) {
        for(const side of [-1,1]) {
            const hullEdge=course(s)+side*(2.45+.7);
            assert.ok(side*(shoreline(s,side)-hullEdge)>.5);
        }
        for(const d of [13.6,20.5]) {
            const heading=headingAt(s,d);
            assert.ok(Math.abs(heading)<.4);
            const eyeX=course(s)-d*Math.sin(heading);
            assert.ok(Math.abs(eyeX-course(s-d*Math.cos(heading)))<.65);
        }
    }
});

test('steering gives the hull a transient heading, even across different frame rates', () => {
    const turn=(fps,direction)=>{
        let angle=0;
        for(let i=0;i<fps/2;i++)angle=helm(angle,direction,1/fps);
        return angle;
    };
    const right=turn(60,1);
    assert.ok(right>.25 && right<.48);
    assert.ok(Math.abs(turn(30,1)-right)<.001);
    assert.equal(turn(60,-1),-right);
    assert.ok(turn(60,10)<.48);
    assert.equal(helm(right,1,0),right);
    assert.ok(helm(right,-1,.2)<0);
    assert.ok(Math.abs(helm(right,0,1))<.002);
});
