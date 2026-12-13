import React from 'react';
import {clock} from './studio';
import ReferenceGuide from './ReferenceGuide';

const sections=[['Баланс',40],['Атаки',25],['Динамика и моно',15],['Вариативность',20]];
const bands=[['Низ · 30–120 Гц','low'],['Саб · 30–70 Гц','sub'],['Бас · 70–120 Гц','upper'],
    ['Тело · 120–250 Гц','body'],['Присутствие · 2–5 кГц','presence'],['Верх · 2–11 кГц','top'],
    ['Пик относительно RMS','crest'],['Потеря в моно','mono'],['Активность низа','loFill','%'],
    ['Повтор через такт','bar','×'],['Через 4 такта','four','×'],['Перепад по фразам','spread']];
const num=(n,unit)=>n.toFixed(unit==='×'?2:1).replace('.',',')+(unit==='×'?'':unit||' дБ');
function advice({values:v,refs:r,shortForm}){
    const out=[];
    if(v.low-r.low>1.5)out.push('Низ заметнее, чем у ориентиров. По очереди убери бас и бочку, проверь, откроется ли середина. Начни с хвоста самой длинной ноты.');
    if(v.upper-r.upper>3&&v.sub<r.sub-2)out.push('Вес смещён в 70–120 Гц. Проверь тон баса и место для удара бочки. Не поднимай саб автоматически, тональность может объяснить разницу.');
    if(v.top-r.top>2)out.push('Верх ярче подборки. Проверь на тихой громкости, не утомляют ли хэты и тарелки к концу фразы.');
    if(v.presence<r.presence-1.6||v.top<r.top-2)out.push('Проверь читаемость атаки и ответов синта в середине. Сначала освободи место брейку, затем сравни уровень верхов.');
    if(v.mono<-1.7||v.lowSM>-12)out.push('Проверь низ в моно. Сравни суммарную громкость и центр баса при выключенных широких дублях.');
    if(v.crest-r.crest>3||v.snap-r.snap>2)out.push('Атаки сильнее выделяются на фоне хвостов. Сравни ударные при равной громкости. У релизного мастера пики могут быть плотнее.');
    if(v.repeat>.91&&v.bar>.7)out.push('Соседние такты похожи. Проверь, нужен ли ответ в конце фразы. Сохрани главные доли.');
    if(!shortForm&&v.spread<3)out.push('Участки близки по энергии. Сравни последний такт перед дропом с первым тактом после него.');
    return out.length?out.slice(0,3):['Сильных расхождений по этим проверкам нет. Сравни хук, паузу перед дропом и возврат ударных на одинаковой громкости.'];
}
export default function MixReport({report:r,original,go}){
    if(!r)return <div className="s-report-short">Для этой версии ещё нет измерений по референсам.</div>;
    const guide=r.comparison&&<ReferenceGuide report={r} master={!!original} go={go}/>;
    if(r.short)return guide||<div className="s-report-short">Короткий фрагмент · для оценки нужна более длинная фраза</div>;
    return <>{guide}<details className="s-mix-report">
        <summary><span>{original?'Разбор мастера':'Разбор микса'}{guide?' · общая оценка':''}</span> <strong>{r.score} / 100</strong></summary>
        <div className="s-eval">
            <div className="s-row"><button className="s-cue" onClick={()=>go(r.at)}>▶ {clock(r.at)} – {clock(r.at+r.length)}</button>
                <small>{r.count} референсов · {r.cesco} из подборки Cesco · ±{r.radius} BPM</small></div>
            {original&&<div className="s-after-master">
                <b>Universal · 50</b>
                <div>{[['Низ','low'],['Верх','top'],['Пик/RMS','crest']].map(([name,k])=>{
                    const d=r.values[k]-original.values[k];
                    return <span key={name}>{name} <b>{d>=.05?'+':''}{num(Math.abs(d)<.05?0:d)}</b></span>;
                })}</div>
                <small>Разница с миксом на той же фразе. {r.gainDb<0&&'Для запаса на пиках уровень MP3 изменён на '+num(r.gainDb)+'.'}</small>
            </div>}
            <div className="s-axes">{sections.map(([label,max],i)=><div key={label}>
                <span>{label}</span><b>{r.parts[i]}/{max}</b><progress max={max} value={r.parts[i]}/></div>)}</div>
            {guide?<p className="s-caption">Балл рассчитан по общей подборке. Выбор Cesco или DJ меняет сравнение выше. Здесь используются более широкие полосы частот.</p>:advice(r).map(t=><p key={t}>{t}</p>)}
            <table><thead><tr><th>Показатель</th><th>{original?'Мастер':'Микс'}</th><th>Ориентир</th></tr></thead><tbody>
                {bands.filter(([,k])=>k!=='spread'||!r.shortForm).map(([title,k,u])=><tr key={k}><th>{title}</th>
                    <td>{num(r.values[k],u)}</td><td>{num(r.refs[k],u)}</td></tr>)}</tbody></table>
            <p className="s-caption">Полосы измерены относительно 250 Гц – 2 кГц. Повтор показывает сходство огибающих от −1 до 1. {r.shortForm?'Для короткого скетча развитие всей формы не оценивается. ':''}
            Баллы показывают близость к подборке по измеримым признакам. Они зависят от тональности и мастеринга, не предсказывают реакцию зала и не влияют на звёзды.</p>
        </div>
    </details></>;
}
