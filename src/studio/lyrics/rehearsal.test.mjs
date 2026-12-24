import test from 'node:test';
import assert from 'node:assert/strict';
import {cursor, readOffset, mediaTime} from './rehearsal.js';
const score = {
    parts: [{t:0,first:0},{t:5,first:2}],
    lines: [
        {t:2.7,end:3.4,words:[2.7,2.88,3.31]},
        {t:3.4,end:4.5,words:[3.44,4]},
        {t:5.3,end:6.5},
        {t:7,end:8,words:[7,7.2]}
    ],
};

test('word starts are absolute; an adjoining line cannot steal the last fast word',()=>{
    assert.deepEqual(cursor(score,2),{part:0,index:0,word:-1});
    assert.equal(cursor(score,2.7).word,0);
    assert.equal(cursor(score,2.88).word,1);
    assert.deepEqual(cursor(score,3.39),{part:0,index:0,word:2});
    assert.deepEqual(cursor(score,3.4),{part:0,index:1,word:-1});
    assert.equal(cursor(score,3.44).word,0);
    assert.equal(cursor(score,4.5).word,-1);
});
test('lookahead and old cues still work after a jump or repeat',()=>{
    assert.deepEqual(cursor(score,5),{part:1,index:2,word:-1});
    assert.deepEqual(cursor(score,6),{part:1,index:2,word:-1});
    assert.deepEqual(cursor(score,6.94),{part:1,index:3,word:-1});
    assert.deepEqual(cursor(score,7.9),{part:1,index:3,word:1});
    assert.deepEqual(cursor(score,8),{part:1,index:3,word:-1});
    assert.deepEqual(cursor(score,2.8),{part:0,index:0,word:0});
});
test('a local beat can start at the first kick, including comma decimals',()=>{
    assert.equal(readOffset('2,04',2.73),2.04);
    assert.equal(readOffset('2.04',2.73),2.04);
    assert.equal(readOffset('0',2.73),0);
    for(const input of ['3','-1','','NaN','0x1','2,4,2']) assert.equal(readOffset(input,2.73),null);
    assert.equal(mediaTime(0,2.04),0);
    assert.equal(mediaTime(10,2.04),7.96);
    assert.equal(mediaTime(10,0),10);
});
