import test from 'node:test';
import assert from 'node:assert/strict';
import {createFoley} from './foley.js';

function rehearsal(missing){
    const audio=Object.assign(new EventTarget(),{paused:false,currentTime:10,volume:1});
    const fetches=[],played=[];
    class Context {
        state='suspended';
        currentTime=2;
        resume(){this.state='running';return Promise.resolve();}
        decodeAudioData(data){return Promise.resolve(data);}
        createGain(){return {gain:{},connect(){}};}
        createBufferSource(){
            return {
                playbackRate:{},
                connect(g){this.gain=g.gain;},
                start(when){this.when=when;played.push(this);},
                stop(){this.stopped=true;},
            };
        }
    }
    const load=async url=>{
        const name=String(url).split('/').at(-1);
        fetches.push(name);
        if(name===missing)throw Error('offline');
        return {ok:true,arrayBuffer:async()=>name};
    };
    return {audio,fetches,played,fx:createFoley(audio,Context,load)};
}

test('load only the active scene and reuse a single paddle recording on both rivers',async()=>{
    const {fx,played,fetches}=rehearsal();
    assert.deepEqual(fetches,[]);
    await fx.prepare('koto');
    fx.fire('koto',10);
    await fx.prepare('dub');
    fx.fire('koto',10);
    fx.fire('dub',10);
    assert.deepEqual(fetches,['oar.wav']);
    assert.deepEqual(played.map(n=>n.buffer),['oar.wav','oar.wav']);
    assert.ok(played[0].gain.value<played[1].gain.value);
    assert.ok(played[0].stopped);
});

test('a missed swing has air only, a hit has steel and a promotion has a longer tail',async()=>{
    const {fx,audio,played}=rehearsal();
    await fx.prepare('duel');
    fx.fire('duel',10,{hit:false});
    assert.deepEqual(played.map(n=>n.buffer),['swing.wav']);
    audio.currentTime=11;
    fx.fire('duel',11.11,{hit:true});
    assert.equal(played[1].when,played[2].when);
    assert.ok(played[1].when>2 && played[1].when<=2.032);
    assert.ok(played[1].gain.value>played[0].gain.value);
    audio.currentTime=11.06;
    fx.fire('duel',11.05,{hit:true});
    assert.equal(played[3].when,2);
    assert.ok(played[3].gain.value<played[1].gain.value);
    audio.currentTime=12;
    fx.fire('duel',12,{hit:true,promoted:true});
    assert.equal(played[6].buffer,'blade.wav');
    assert.ok(played[6].playbackRate.value<played[2].playbackRate.value);
});

test('aerial accents sound higher than the takeoff and running strikes use the Oud swing',async()=>{
    const {fx,played,fetches}=rehearsal();
    await fx.prepare('grove');
    fx.fire('grove',10);
    fx.fire('grove',10,{air:true});
    assert.deepEqual(fetches,['bamboo.wav','swing.wav']);
    fx.fire('grove',10,{blade:true});
    assert.equal(played[2].buffer,'swing.wav');
    assert.ok(played[1].playbackRate.value>played[0].playbackRate.value);
});

test('takeoff sound follows pause, seek and mute without modifying the music',async()=>{
    const {fx,audio,played}=rehearsal();
    await fx.prepare('grove');
    fx.fire('grove',9.95);
    assert.equal(played[0].when,2);
    assert.equal(played[0].buffer,'bamboo.wav');
    audio.paused=true;
    audio.dispatchEvent(new Event('pause'));
    assert.ok(played[0].stopped);
    fx.fire('grove',10);
    audio.paused=false;
    audio.muted=true;
    fx.fire('grove',10);
    assert.equal(played.length,1);
    audio.muted=false;
    fx.fire('grove',10);
    audio.dispatchEvent(new Event('seeking'));
    assert.ok(played[1].stopped);
    assert.equal(audio.currentTime,10);
    assert.equal(audio.volume,1);
});

test('a missing layer and unavailable Web Audio never block the player',async()=>{
    const {fx,audio,played}=rehearsal('blade.wav');
    await fx.prepare('duel');
    fx.fire('duel',10,{hit:true});
    assert.deepEqual(played.map(n=>n.buffer),['swing.wav']);
    const silent=createFoley(audio,null);
    await silent.prepare('grove');
    silent.fire('grove',10);
});
