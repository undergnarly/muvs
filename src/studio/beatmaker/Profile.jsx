import {Check,Trash2} from 'lucide-react';

import {exercises} from './pattern';
export default function Profile({index,setIndex,profile,remove,blocked}){
  const [lane,label,cue]=exercises[index];
  const entry=profile[lane];
  return <fieldset disabled={blocked} className="bm-additions bm-profile">
    <div className="bm-pills">
      {exercises.map(([id,title],i)=><button key={id} aria-pressed={index===i} onClick={()=>setIndex(i)}>
        {profile[id]&&<Check/>}{title}
      </button>)}
    </div>
    <h2>{index+1} / {exercises.length} · {label}</h2>
    <p>Сделай четыре повтора с паузами, как привык. Например, «{cue}». Запись остановится через 5 секунд.</p>
    {entry&&<div className="bm-inputs"><audio controls preload="none" key={entry.id} src={'/api/studio/beatmaker/profile/'+lane}/>
      <button aria-label="Удалить пример" onClick={()=>remove(lane,entry.id)}><Trash2/></button>
      <small>{entry.count} из 4</small></div>}
    <small>Примеры влияют на новые биты. Достаточно записать нужные звуки. Повторная запись заменит выбранный пример.</small>
  </fieldset>;
}
