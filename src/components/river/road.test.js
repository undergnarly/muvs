import { test } from 'node:test';
import assert from 'node:assert/strict';
import { road, gait, speed, pace, height, stride, lens } from './road.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`);

test('a stride uses sixteen distinct phases per leg, and covers the same distance at any tier',()=>{
    assert.equal(new Set(Array.from({length:32},(_,i)=>gait(i*stride/32).frame)).size,32);
    for(const count of [0,10,20,30,40,60,100]){
        const path=road();
        path.change(0,count);
        const t=8,step=stride/(pace*speed(count));
        near(path.at(t+step)-path.at(t),stride);
        near(stride/height,1.44);
        assert.equal(gait(path.at(t+step)).frame,gait(path.at(t)).frame);
    }
});

test('a changing run never moves an obstacle backwards, or changes its arrival beat',()=>{
    const path=road();
    for(const [at,count] of [[8,10],[16,20],[21,30],[26,40],[32,50],[39,0],[40,0]]){
        const before=path.at(at);
        path.change(at,count);
        near(path.at(at),before);
    }
    for(const mark of [8,8.75,11,16,16.5,23,30,36,39.75,48,50]){
        let last=Infinity;
        for(let k=-600;k<=130;k++){
            const t=mark+k/50;
            const x=path.offset(t,mark);
            assert.ok(last>x);
            if(k===0)near(x,0);
            last=x;
        }
    }
    near(path.at(14)-path.at(13),1.7*pace);
    near(path.at(51)-path.at(50),pace);
    assert.ok(speed(60)>speed(50) && speed(300)<2.5);
    path.reset();
    near(path.at(56),56*pace);
});

test('every early tap accelerates, widens the view and moves more pixels per beat',()=>{
    let last=0;
    for(let n=0;n<=40;n++){
        const v=speed(n);
        assert.ok(v*lens(v)>last);
        if(n)assert.ok(lens(v)<lens(speed(n-1)));
        last=v*lens(v);
    }
    const path=road();
    path.change(28,10);
    near(path.velocity(28),1);
    near(path.velocity(31),1.7);
    path.change(31,0);
    near(path.velocity(31),1.7);
    near(path.velocity(35),1);
    assert.ok(speed(10)*lens(speed(10))>1.7);
});
