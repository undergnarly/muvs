import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dynamics, stages, steer} from './current.js';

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
