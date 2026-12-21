import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route, stepPose } from './trail.js';

test('one full walking cycle takes four quarter notes',()=>{
    for(let i=0;i<128;i++){
        const at=i/16;
        assert.equal(stepPose(at),stepPose(at+4));
    }
    assert.deepEqual([0,1,2,3].map(stepPose),[0,1,3,4]);
});

test('Veiled opens toward fields on the drop and crosses the lake during the break',()=>{
    assert.equal(route(12).bamboo,1);
    assert.equal(route(77).jungle,1);
    assert.equal(route(128).rice,1);
    assert.equal(route(408).bridge,1);
    assert.equal(route(448).bamboo,1);
    assert.equal(route(707).bamboo,1);
    for(let tick=0;tick<=708;tick+=.25) {
        const values=Object.values(route(tick));
        assert.ok(Math.abs(values.reduce((a,b)=>a+b)-1)<1e-6);
        assert.ok(values.every(x=>x>=0 && x<=1));
    }
});
