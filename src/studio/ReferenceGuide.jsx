import React,{useState} from 'react';
import {Play} from 'lucide-react';
import {clock} from './studio';
import {compare,reading,sections} from './mixComparison.mjs';
import './reference-guide.css';

const names={cesco:'Cesco',dj:'DJ-папка'};
const labels=Object.fromEntries(sections.flatMap(([,rows])=>rows));

function Phrase({comparison:c,go}){
    const [selected,setSelected]=useState(0);
    const spot=c.spots[selected]||c.spots[0];
    return <div className="s-phrase">
        <strong>Как держится низ</strong>
        <div className="s-phrase-bars">
            {c.spots.map(([at,sub,bass],i)=><button key={at} aria-pressed={spot[0]===at}
                aria-label={'Слушать с '+clock(at)+', саб '+reading('sub',sub)+', бас '+reading('bass',bass)}
                onClick={()=>{setSelected(i);go(at);}}>
                <span>{[sub,bass].map((db,j)=><i key={j} style={{height:Math.max(2,Math.min(100,(db+22)*2.5))+'%'}}/>)}</span>
                {clock(at)}
            </button>)}
        </div>
        <div className="s-phrase-legend">
            <b>{clock(spot[0])}</b><span>30–60 Гц · {reading('sub',spot[1])}</span>
            <span>60–200 Гц · {reading('bass',spot[2])}</span>
        </div>
        <small>Нажми на пару столбиков, чтобы послушать с этого места. Каждый отрезок занимает около двух тактов. Уровни относительно середины всей выбранной фразы.</small>
    </div>;
}

export default function ReferenceGuide({report:r,master,go}){
    const [choice,setChoice]=useState('');
    const c=r.comparison;
    const {kind,group,values,delta,out,stable}=compare(r,choice);
    const main=out[0];
    const title=master?'Мастер':'Микс';
    const diff=k=>reading(k,delta(k),true);
    const keys=['sub','bass','on'];
    return <section className="s-ref-guide" aria-label="Сравнение с референсами">
        <header>
            <strong>{title} · сравнение с референсами</strong>
            <button className="s-ref-play" onClick={()=>go(c.at)}
                aria-label={'Слушать с '+clock(c.at)}><Play size={12} fill="currentColor"/> {clock(c.at)} – {clock(c.at+c.length)}</button>
        </header>
        <div className="s-ref-groups" role="group" aria-label="Подборка для сравнения">
            {Object.keys(names).map(k=><button key={k} disabled={!c[k]} aria-pressed={kind===k}
                onClick={()=>setChoice(k)}>{names[k]} <span>{c[k]?.n||0}</span></button>)}
            <small>{c.bpm} ± {c.radius} BPM</small>
        </div>
        {group.n<5&&<small>Мало записей в этом темпе. Сверь выводы с другой подборкой.</small>}
        {!c.cesco&&<small>В этом темпе нет записей Cesco. Доступно сравнение с DJ-папкой.</small>}
        {r.short&&<small>Короткий фрагмент. Оценка аранжировки и общий балл недоступны.</small>}
        <div className="s-ref-readings">
            {keys.map((k,i)=><div key={k}>
                <span>{['Саб 30–60 Гц','Бас 60–200 Гц','Активность саба'][i]}</span>
                <b>{diff(k)}</b>
            </div>)}
        </div>
        <small>Разница с медианой · {names[kind]}. Пик энергии низа около {c.hz} Гц.</small>
        <div className="s-ref-issue" aria-live="polite">
            <h3>{main.title}</h3>
            <p>{main.text}</p>
        </div>
        <details className="s-ref-more">
            <summary>Подробности и фрагменты</summary>
            {out.slice(1,4).map(({key,title:check,text})=><div className="s-ref-issue" key={key}>
                <h4>{check} <span>{diff(key)}</span></h4><p>{text}</p>
            </div>)}
            {stable.length>0&&<p className="s-ref-keep"><b>Близко к подборке</b> {stable.slice(0,3).map(k=>labels[k]).join(' · ')}</p>}
            {c.spots.length>1&&<Phrase key={c.at+'-'+c.length} comparison={c} go={go}/>}
            <table>
                <caption>Сравнение с подборкой · {names[kind]}</caption>
                <thead><tr><th scope="col">Показатель</th><th scope="col">{title}</th><th scope="col">{kind==='dj'?'DJ':names[kind]}</th><th scope="col">Разница</th></tr></thead>
                {sections.map(([name,metrics])=>{
                    const rows=metrics.filter(([k])=>group.bands[k]&&(k!=='spread'||!r.shortForm));
                    return rows.length>0&&<tbody key={name}>
                        <tr><th scope="rowgroup" colSpan={4}>{name}</th></tr>
                        {rows.map(([k,label])=>{
                            const [l,m,h]=group.bands[k];
                            const bold=values[k]<l||values[k]>h;
                            return <tr key={k}><th scope="row">{label}</th>
                                <td>{reading(k,values[k])}</td>
                                <td title={'Средние 50% от '+reading(k,l)+' до '+reading(k,h)}>{reading(k,m)}</td>
                                <td className={bold?'outside':''}>{diff(k)}</td></tr>;
                        })}
                    </tbody>;
                })}
            </table>
            <div className="s-ref-method">
                <p>В колонке подборки стоит медиана. Цветом выделены значения за пределами средних 50% записей. Это повод послушать участок. Разница в дБ не задаёт усиление EQ.</p>
                <p>Полосы измерены относительно 250 Гц – 2 кГц. Для низа окно 200 мс, шаг 40 мс. P95 показывает уровень сильных участков. Активность показывает долю времени в пределах 10 дБ от P95 и выше. Пик в 30–115 Гц может принадлежать разным звукам.</p>
                <p>Side/Mid показывает отношение боковой составляющей к центру. Сильное снижение уровня в моно стоит проверить на слух. У готовых релизов динамика зависит от мастеринга.</p>
                {!r.short&&<p>Акценты верха показывают, насколько P95 выделяется над средним уровнем в 2–11 кГц. Сходство огибающих от −1 до 1 помогает проверить повторы. Контраст измерен по всей записи, если хватает материала.</p>}
                <p>Сравнивай на одной громкости. По сумме нельзя точно определить источник. Проверь гипотезу, отключая дорожки по очереди.</p>
            </div>
        </details>
    </section>;
}
