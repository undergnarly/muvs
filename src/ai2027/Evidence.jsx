import { ArrowUpRight } from 'lucide-react'
import { statuses } from './ledger'
import sources from './data/sources.json'

const scope = {rps:'Опрос RPS',fed:'FRED · все занятые',math:'FRED · ИТ',ms:'Microsoft',census:'Опрос компаний США',bl:'BLS',unrate:'Ряд FRED',fed27:'Прогноз ФРС',adpn:'Октябрь · ADP',rpsts:'Часы · RPS',inter:'Indeed и YouGov',pewteen:'Pew',adobe:'Adobe',sc:'AI 2027',take:'Расчёт AI 2027',slow:'Замедление',race:'Гонка',plan:'AI 2040',an:'Anthropic',saf:'Отчёт Anthropic',met:'METR',pub:'Тесты METR',nov:'Прогноз авторов',adp:'Стэнфорд',rl:'Scale AI',front:'История ECI',gen:'LEAP · опрос',feb:'Итоги 2025',fri:'Обзор FRI',debate:'Дискуссия',aug:'Оценка авторов',note:'Кокотайло',wave:'LEAP · модели',ctrl:'Аудит METR',oa:'OpenAI',gov:'Контракт',panel:'LEAP · занятость',prot:'Ограничения',ann:'Риски AI',ep:'InnovationEval'}

export function Sources({ ids }) {
  return <div className="links">{[...new Set(ids)].map(id => <a key={id} href={sources[id].url} target="_blank" rel="noreferrer"
    title={sources[id].name} aria-label={sources[id].by + ' · ' + sources[id].name + ' (в новой вкладке)'}>
    {scope[id] || sources[id].by} <ArrowUpRight size={13} aria-hidden /></a>)}</div>
}

export function Flag({ type }) {
  return <span className={'flag ' + type}><span />{statuses[type]}</span>
}
