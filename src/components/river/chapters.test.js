import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landscape, crossings, crossingFade } from './chapters.js';
import { stones } from './distance.js';

test('the runner climbs out of the water, then comes home at dusk',()=>{
    assert.deepEqual([50,158,256,334,460,575,664].map(t=>landscape(t).name),
        ['river','harbour','terraces','village','jungle','summit','lanterns']);
    for(let tick=0;tick<=684;tick++){
        const s=landscape(tick);
        assert.ok(Math.abs(s.fields+s.forest+s.summit-s.land)<1e-6);
        assert.ok(s.village<=s.fields);
        if((tick>=236 && tick<=362)||(tick>=462 && tick<=608))assert.equal(s.land,1);
        if(tick<208 || tick>=644)assert.equal(s.land,0);
        for(const key of ['fields','village','land','forest','summit','evening']){
            assert.ok(s[key]>=0 && s[key]<=1);
            assert.ok(Math.abs(s[key]-landscape(tick-1)[key])<.06);
        }
    }
});

test('the river returns between the terraces and bamboo, not just after the last roof',()=>{
    for(const tick of [394,410,430])assert.equal(landscape(tick).land,0);
    assert.equal(landscape(414).name,'bend');
    assert.equal(landscape(472).forest,1);
});

test('both river routes space three types of scenery between, not on, rocks',()=>{
    for(const [key,route] of Object.entries(stones)){
        const places=crossings(route,key==='dub');
        assert.equal(new Set(places.map(item=>item.kind)).size,3);
        for(const {at} of places){
            for(const rock of route)assert.ok(Math.abs(at-rock.at)>13);
        }
    }
    assert.equal(crossingFade(65),0);
    assert.equal(crossingFade(0),1);
    assert.equal(crossingFade(-12),0);
});
