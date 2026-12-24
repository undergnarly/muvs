import test from 'node:test';
import assert from 'node:assert/strict';
import {fold,fromFile,inspectFiles,excerpt} from './library.js';

test('mobile search ignores case, curly quotes, line breaks and yo',()=>{
    assert.equal(fold('  МЫ\nВсё  ’24'),'мы все \'24');
    assert.equal(excerpt('[Bridge]\n\nAnother line\nI’m home','i\'m'), 'I’m home');
    assert.equal(excerpt('[Bridge]\n\nAnother line'), 'Another line');
});
test('text, markdown and subtitles preserve words in order',()=>{
    assert.deepEqual(fromFile('Демо.3.TXT','\ufefffirst\r\n\r\nlast'),{title:'Демо.3',text:'first\n\nlast'});
    assert.equal(fromFile('song.md','# A\n\n**B**').text,'# A\n\n**B**');
    assert.equal(fromFile('test.lrc','[ti:Demo]\n[01:01.00][00:12.34]Текст\n[02:10.89]End').text,'Текст\nEnd');
    assert.equal(fromFile('test.srt','1\n00:00:03,213 --> 00:00:04,410\nOne\n\n2\n00:00:04,410 --> 00:00:06,500\nTwo\nThree\n').text,'One\nTwo\nThree');
});
test('bulk import can skip invalid, duplicate and oversized inputs without dropping valid files',async()=>{
    const batch = await inspectFiles(['a','a','b','c','','\0','x'.repeat(80001)].map(s=>new File([s],'same.txt')), [{text:' b\n'}]);
    assert.deepEqual(batch.filter(r=>r.doc).map(r=>r.doc.text),['a','c']);
    assert.equal(batch.filter(r=>r.error).length,5);
});
