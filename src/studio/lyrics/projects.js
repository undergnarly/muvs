import {fold} from './library.js';

const plurals = new Intl.PluralRules('ru');
export function countLabel(n) {
    const form = plurals.select(n);
    return n+' '+(form==='one'?'версия':form==='few'?'версии':'версий');
}

export function language(text) {
    const lines = text.split(/\r?\n/).filter(line=>!/^\[.+\]$/.test(line.trim())).join(' ');
    const ru = /[а-яё]/i.test(lines), en = /[a-z]/i.test(lines);
    return ru && en ? 'RU + EN' : ru ? 'RU' : en ? 'EN' : '';
}

export function versionName(project,title) {
    const tail = title.slice(project.length);
    return title.startsWith(project) && /^\s*[·–—:|-]/.test(tail)
        ? tail.replace(/^\s*[·–—:|-]\s*/, '') || title : title;
}

export function collection(items, projects, query) {
    const term = fold(query);
    const matches = t => !term || fold(t.title+' '+t.text).includes(term);
    const byId = new Map(items.map(t=>[t.id,t]));
    const assigned = new Set(projects.flatMap(p=>p.versionIds));
    const allLoose = items.filter(t=>!assigned.has(t.id));
    const allGroups = projects.map(project=>{
        const versions = project.versionIds.map(id=>byId.get(id)).filter(Boolean).reverse();
        const updatedAt = versions.reduce((last,v)=>v.updatedAt>last ? v.updatedAt : last,project.updatedAt);
        return {project,versions,updatedAt,match:versions.find(matches)};
    }).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    return {
        allGroups, allLoose, loose:allLoose.filter(matches),
        groups:allGroups.filter(g=>!term || g.match || fold(g.project.title).includes(term))
    };
}
