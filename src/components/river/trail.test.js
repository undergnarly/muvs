import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetPose, stepPose } from './trail.js';

test('one full walking cycle takes four quarter notes',()=>{
    for(let i=0;i<128;i++){
        const at=i/16;
        assert.equal(stepPose(at),stepPose(at+4));
    }
    assert.deepEqual([0,1,2,3].map(stepPose),[0,1,3,4]);
});

test('every tempo brings the bamboo to the same cut point on either side of centre',()=>{
    for(const period of [1,2,4,8]){
        const left=targetPose(0,period,-1),right=targetPose(0,period,1);
        assert.equal(left.x,-right.x);
        assert.equal(right.depth,1);
        assert.ok(targetPose(period*.5,period,1).x<right.x);
        assert.deepEqual(targetPose(-.1,period,1),right);
    }
});
