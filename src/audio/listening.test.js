import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observeTrack,endTrack} from './listening.js';

test('a handoff and resume count once; seeking and silence do not inflate listening time',t=>{
    t.mock.timers.enable({apis:['Date'],now:1000});
    const audio = Object.assign(new EventTarget(),{currentTime:0,volume:1});
    const calls=[];
    const watch=()=>observeTrack(audio,{id:'example'},(...e)=>calls.push(e));
    const emit=e=>audio.dispatchEvent(new Event(e));
    const step=s=>{ t.mock.timers.tick(s*1000); audio.currentTime+=s; emit('timeupdate'); };
    watch(); emit('playing'); step(4); emit('pause'); step(12);
    watch(); emit('playing'); audio.currentTime=119; emit('seeked'); step(7);
    endTrack(audio,true);
    const count=k=>calls.filter(([e])=>e===k).length;
    assert.equal(count('start'),1);
    assert.equal(count('listen10'),1);
    assert.equal(count('skip10'),0);
    assert.equal(count('skip30'),1);
    assert.equal(calls.find(([e])=>e==='skipTime')[2],11);
    watch(); emit('playing'); step(31); emit('ended'); endTrack(audio,true);
    assert.equal(count('complete'),1);
    assert.equal(count('skip'),1);
});
