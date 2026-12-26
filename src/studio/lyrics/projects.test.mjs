import test from 'node:test';
import assert from 'node:assert/strict';
import {collection, language, versionName, countLabel} from './projects.js';

const items = [
    {id:'a',title:'Песня · Демо', text:'[Verse]\nПример', updatedAt:'2026-03-13'},
    {id:'b',title:'Версия', text:'My words', updatedAt:'2026-03-10'},
    {id:'c',title:'Один', text:'Новый текст', updatedAt:'2026-03-11'}
];
const projects = [
    {id:'p',title:'Песня', versionIds:['a','b'],updatedAt:'2026-03-10'},
    {id:'q',title:'Пустой',versionIds:[], updatedAt:'2026-03-12'}
];

test('one project entry, newest version first, latest edit drives project order',()=>{
    const {groups,loose}=collection(items,projects,'');
    assert.deepEqual(groups.map(g=>g.project.id),['p','q']);
    assert.deepEqual(groups[0].versions.map(v=>v.id),['b','a']);
    assert.deepEqual(loose,[items[2]]);
    assert.deepEqual(projects[0].versionIds,['a','b']);
    assert.deepEqual(collection(items,[],'').loose,items);
});
test('title, version and lyric searches find the parent without exposing children twice',()=>{
    for(const query of ['песня','ВЕРСИЯ','my Words','примёр']) {
        const results=collection(items,projects,query);
        assert.equal(results.groups.length,1);
        assert.equal(results.groups[0].versions.length,2);
        assert.equal(results.loose.length,0);
    }
    assert.deepEqual(collection(items,projects,'один').loose,[items[2]]);
});
test('estimate language from lyrics only, and shorten only separated title prefixes',()=>{
    assert.equal(language(items[0].text),'RU');
    assert.equal(language('[Куплет]\nWords'),'EN');
    assert.equal(language('Тут и there'),'RU + EN');
    assert.equal(language('[Intro]\n23'),'');
    assert.equal(versionName('Песня','Песня · Демо'),'Демо');
    assert.equal(versionName('Песня','Песня о лете'),'Песня о лете');
    assert.deepEqual([1,2,10,11,21].map(countLabel),['1 версия','2 версии','10 версий','11 версий','21 версия']);
});
