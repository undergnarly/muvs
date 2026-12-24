import { test } from 'node:test';
import assert from 'node:assert/strict';
import { road, gait, speed, pace, height, stride, lens } from './road.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);

test('sixteen poses per leg remain in phase at both cruising speeds',()=>{
    assert.equal(new Set(Array.from({length:32},(_,i)=>gait(i*stride/32).frame)).size,32);
    for(const t of [8,140,560]){
        const path=road(),step=stride/(pace*speed(t));
        near(path.at(t+step)-path.at(t),stride);
        near(stride/height,1.44);
        assert.equal(gait(path.at(t+step)).frame,gait(path.at(t)).frame);
    }
});

test('the track sets a smooth acceleration and locks sprint and lens at the drop',()=>{
    const path=road();
    near(speed(28),1);
    for(let t=29;t<=128;t++){
        assert.ok(speed(t)>speed(t-1));
        assert.ok(lens(speed(t))<lens(speed(t-1)));
        near((path.at(t+.001)-path.at(t-.001))/.002,pace*speed(t));
    }
    for(let t=128;t<=684;t++){
        near(speed(t),2.46);
        near(lens(speed(t)),.84);
        near(path.at(t+1)-path.at(t),pace*2.46);
    }
});

test('all scenery has fixed world positions, including across ramp boundaries',()=>{
    const path=road();
    for(const mark of [26,28,48,100,126,128,160,320,640]){
        for(let k=-600;k<=130;k++){
            const t=mark+k/50;
            near(path.offset(t,mark)+path.at(t),path.at(mark));
            assert.ok(path.offset(t,mark)>path.offset(t+.01,mark));
        }
    }
});
