import React,{useEffect,useRef,useState} from 'react';
import {Check,FileJson,ListMusic,Upload,X} from 'lucide-react';
import {blank,download,tracklist,confirmedList} from './model';

function Dialog({title,close,busy,submit,children,save='Сохранить',error}){
    const ref=useRef();
    useEffect(()=>{
        const dialog=ref.current;
        dialog.showModal();
        return ()=>dialog.close();
    },[]);
    return <dialog ref={ref} className="dj-dialog" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
        <form onSubmit={e=>{e.preventDefault();submit?.();}}>
            <header><h2>{title}</h2><button type="button" className="dj-icon" onClick={close} aria-label="Закрыть" disabled={!!busy}><X/></button></header>
            <fieldset disabled={!!busy}>{children}</fieldset>
            {error&&<p className="dj-error" role="alert">{error}</p>}
            {(busy||submit)&&<footer>{busy?<span>{busy}</span>:<>
                <button type="button" className="dj-btn" onClick={close}>Отмена</button>
                <button className="dj-btn dj-accent" type="submit"><Check/>{save}</button></>}</footer>}
        </form>
    </dialog>;
}

function Field({label,field,record,change,type='text',area=false,children,...attrs}){
    const El=area?'textarea':children?'select':'input';
    return <label>{label}<El type={El==='input'?type:undefined} value={record[field]??''}
        onChange={e=>change({...record,[field]:type==='number'&&e.target.value!==''?Number(e.target.value):e.target.value})}
        {...attrs}>{children}</El></label>;
}

export default function Forms({modal,mix,db,scope,close,busy,error,commit,importFile}){
    const {kind,slot,choice}=modal;
    const [record,set]=useState(()=>{
        if(kind==='mix')return mix||{name:scope?scope.name+' DJ Mix':'',collection:scope?.id||'',bpm:140,target:50,slots:[]};
        if(kind==='slot')return slot;
        if(choice)return choice;
        return {...blank(),artist:kind==='alt'?slot.choices.find(c=>c.id===slot.pick)?.artist||'':''};
    });
    const [file,attach]=useState(null);
    const [packing,report]=useState('');
    const [problem,warn]=useState('');
    const common={close,busy:busy||packing,error:error||problem};
    const confirmed=kind==='export'?mix.slots.filter(s=>s.locked).length:0;
    async function pack(){
        try {
            warn('');report('Собираю плейлист…');
            const {packConfirmed}=await import('./pack');
            const archive=await packConfirmed(mix,report);
            download(mix.name+'.zip',archive,'application/zip');
        } catch(e){warn(e.message||'Не удалось собрать плейлист');}
        finally {report('');}
    }
    const field={record,change:set};
    if(kind==='import')return <Dialog {...common} title="Импорт микса" submit={()=>importFile(file)} save="Импортировать">
        <p>Пакет .muvsdj добавит треки и аудио в закрытую Studio. JSON восстановит порядок и варианты по ссылкам на уже загруженные файлы. Микс откроется как новая копия.</p>
        <label>Выбери файл<input required type="file" accept=".json,.muvsdj" onChange={e=>attach(e.target.files[0])}/></label>
    </Dialog>;
    if(kind==='export')return <Dialog {...common} title="Экспорт микса">
        <p>Подтверждено {confirmed} из {mix.slots.length}. В архив войдут только подтверждённые треки. Распакуй ZIP и открой M3U8 вместе с аудио.</p>
        <button type="button" className="dj-btn dj-accent" disabled={!confirmed} onClick={pack}><ListMusic/>Плейлист с аудио · ZIP</button>
        <button type="button" className="dj-btn" disabled={!confirmed} onClick={()=>download(mix.name+' - final.txt',confirmedList(mix))}><Check/>Только подтверждённые · TXT</button>
        <p>Рабочая версия со всеми позициями</p>
        <button type="button" className="dj-btn" onClick={()=>download(mix.name+'.txt',tracklist(mix))}><ListMusic/>Треклист с таймкодами</button>
        <button type="button" className="dj-btn" onClick={()=>download(mix.name+'.json',JSON.stringify(mix,null,2),'application/json')}><FileJson/>Все варианты · JSON без аудио</button>
    </Dialog>;
    if(kind==='remove')return <Dialog {...common} title={choice?'Убрать вариант?':'Убрать позицию?'} save="Убрать" submit={()=>commit()}>
        <p>{choice?choice.artist+' — '+choice.title:'Из микса будет убрана вся позиция со всеми вариантами ('+slot.choices.length+').'} Аудиофайлы останутся в Studio.</p>
    </Dialog>;
    if(kind==='unlock')return <Dialog {...common} title="Снять подтверждение?" save="Снять" submit={()=>commit()}>
        <p>{choice.artist} — {choice.title} останется рабочим вариантом. Его снова можно будет изменить или заменить.</p>
    </Dialog>;
    if(kind==='mix')return <Dialog {...common} title={mix?'Настройки микса':'Новый DJ-микс'} submit={()=>commit(record)} save={mix?'Сохранить':'Создать'}>
        <Field {...field} label="Название" field="name" required maxLength={100} autoFocus/>
        <Field {...field} label="Релиз" field="collection" disabled={!!mix||!!scope}>
            <option value="">Без привязки к релизу</option>{db.collections.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
        </Field>
        <div className="dj-pair">
            <Field {...field} label="Темп, BPM" field="bpm" type="number" min={40} max={300} step="0.01" required/>
            <Field {...field} label="Цель, минут" field="target" type="number" min={1} max={600} step="0.1" required/>
        </div>
    </Dialog>;
    if(kind==='slot')return <Dialog {...common} title="Позиция в сете" submit={()=>commit(record)}>
        <Field {...field} label="Характер / роль в миксе" field="mood" maxLength={70} placeholder="Например, выход на пик"/>
        <Field {...field} label="Темп позиции, BPM" field="tempo" type="number" min={40} max={300} step="0.01" placeholder={'Как в миксе · '+mix.bpm}/>
        <Field {...field} label="Тактов до следующего входа · 0 для трека целиком" field="bars" type="number" min={0} max={2048} required/>
        <div className="dj-presets">{[32,48,64,80,96,128,0].map(n=><button type="button" key={n} onClick={()=>set({...record,bars:n})} aria-pressed={record.bars===n}>{n||'Целиком'}</button>)}</div>
        <Field {...field} label="Заметки по переходу" field="note" area rows={4} maxLength={1600}/>
    </Dialog>;
    function chooseFile(f){
        attach(f);
        if(!f||record.title)return;
        const name=f.name.replace(/\.[^.]+$/,'');
        const parts=name.split(/\s+[-–—]\s+/);
        set({...record,artist:parts.length>1?parts.shift():record.artist,title:parts.join(' — ')});
    }
    return <Dialog {...common} title={choice?'Правка варианта':kind==='alt'?'Новый вариант':'Добавить трек'}
        save={choice?'Сохранить':kind==='alt'?'В варианты':'Добавить в сет'} submit={()=>commit({...record,bpm:+record.bpm,energy:+record.energy,seek:+record.seek,duration:+record.duration},file)}>
        <label className="dj-file"><span><Upload/>{file?file.name:record.media?'Заменить аудио':'Прикрепить MP3, WAV или FLAC'}</span>
            <small>{record.media?'Уже есть аудио · ':''}До 96 МБ · можно оставить только ссылку</small>
            <input type="file" accept=".mp3,.wav,.flac" onChange={e=>chooseFile(e.target.files[0])}/>
        </label>
        <div className="dj-pair"><Field {...field} label="Артист" field="artist" maxLength={120} required/>
            <Field {...field} label="Трек / версия" field="title" maxLength={220} required/></div>
        <div className="dj-pair dj-three"><Field {...field} label="BPM" field="bpm" type="number" min="0" max="400" step="0.01"/>
            <Field {...field} label="Тональность" field="key" maxLength={60} placeholder="10m · Cm"/>
            <Field {...field} label="Энергия" field="energy"><option value={0}>—</option>{[1,2,3,4,5].map(n=><option value={n} key={n}>{n} / 5</option>)}</Field>
        </div>
        <div className="dj-pair">
            <Field {...field} label="Слушать с, сек." field="seek" type="number" min={0} max={7200} step="any"/>
            <Field {...field} label="Длина, сек." field="duration" type="number" min={0} max={7200} step="any" disabled={!!(record.media||file)}/>
        </div>
        <Field {...field} label="Ссылка на трек" field="url" type="url" maxLength={1500} placeholder="https://…"/>
        <Field {...field} label="Заметка к варианту" field="note" area rows={3} maxLength={1600}/>
    </Dialog>;
}
