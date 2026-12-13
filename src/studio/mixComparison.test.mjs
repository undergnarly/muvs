import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseGroup,compare,reading,sections} from './mixComparison.mjs';

const baseline={sub:6,bass:3,lo:.5,body:-4,warm:-7,peak:9,on:76,lowSM:-30,sideMid:-8,sideTop:-7,
    upperMid:-4,presence:-6,top:-4,snap:6,crest:9,mono:-.1,bar:.5,four:.65,spread:6};
const bands=Object.fromEntries(sections.flatMap(([,rows])=>rows).map(([k])=>[k,[baseline[k]-1,baseline[k],baseline[k]+1]]));
function mix(mods){
    return {values:baseline,comparison:{values:mods,cesco:{n:12,bands},dj:{n:30,bands}}};
}
test('Separates high peaks with gaps from a weak bottom octave and from mono loss',()=>{
    assert.equal(compare(mix({sub:1,on:23,bass:8,lo:6})).out[0].key,'on');
    assert.equal(compare(mix({sub:-7,peak:-3,on:14,bass:7})).out[0].key,'sub');
    assert.equal(compare(mix({sub:11,peak:15,bass:10})).out[0].key,'bass');
    assert.equal(compare(mix({lowSM:-3,mono:-1.5})).out[0].key,'lowSM');
    assert.equal(compare(mix({presence:-14,top:-12})).out[0].key,'presence');
    assert.equal(compare(mix({})).out[0].key,null);
});
test('A sparse artist pool defaults to DJ and missing short-form features stay unscored',()=>{
    const c={values:{sub:7,bass:4,lo:2,body:-4,warm:-8,peak:10,on:74},dj:{n:10,bands}};
    assert.equal(chooseGroup(c,'cesco'),'dj');
    c.cesco={n:2,bands};
    assert.equal(chooseGroup(c),'dj');
    assert.equal(chooseGroup(c,'cesco'),'cesco');
    const short={short:true,comparison:c};
    const result=compare(short);
    assert.equal(result.out[0].key,null);
    assert.equal(result.stable.includes('crest'),false);
    assert.equal(reading('on',-20,true),'−20 п. п.');
    assert.equal(reading('lo',.03,true),'0 дБ');
});
