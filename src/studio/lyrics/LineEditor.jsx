import React, {useState} from 'react';
import {Check, Flag} from 'lucide-react';
import {request} from '../studio.js';
import Modal from './Modal.jsx';

const oneLine = value => value.replace(/[\r\n]+/g,' ');
const count = line => line.trim().split(/\s+/).filter(Boolean).length;

export default function LineEditor({item,index,number,done,cancel,lock,onConflict,revision=item.revision}) {
    // A visibility refresh must never change the base revision underneath a draft.
    const [base]=useState(()=>({
        revision, text:item.text.split(/\r?\n/)[index],
        ru:'', note:'', needsEdit:null, ...item.annotations?.[index]
    }));
    const [text,setText]=useState(base.text);
    const [ru,setRu]=useState(base.ru);
    const [note,setNote]=useState(base.note);
    const [needsEdit,setNeedsEdit]=useState(base.needsEdit);
    const [saving,setSaving]=useState(false);
    const [error,setError]=useState(null);
    const edited=text!==base.text || ru!==base.ru || note!==base.note;
    const dirty=edited || needsEdit!==base.needsEdit;
    const changed=text.trim()!==base.text.trim();
    const invalid=!text.trim() || /^\[.{1,100}\]$/.test(text.trim());
    const close=()=>{
        if (!saving && (!dirty || window.confirm('Закрыть строку без сохранения?'))) cancel();
    };
    function decide(choice) {
        const next=choice===needsEdit ? null : choice;
        setNeedsEdit(next);
        if (!edited && !error && next!==base.needsEdit) save(next);
    }
    async function save(decision) {
        if (saving || invalid || (!edited && decision===base.needsEdit)) return;
        setSaving(true);
        setError(null);
        try {
            const updated=await request('/lyrics/'+item.id+'/line','PUT',{
                revision:base.revision,index,text:changed?text.trim():base.text,ru,note,needsEdit:decision
            });
            done(updated.item,updated.score);
        } catch (err) {
            setError(err);
            setSaving(false);
            if (err.status===409) onConflict?.();
        }
    }
    return <Modal title={'Строка '+number} className="ly-line-editor" {...{close,lock}} dirty={dirty || saving}>
        <form onSubmit={e=>{e.preventDefault();save(needsEdit);}}>
            <label>Текст строки
                <textarea rows={2} required disabled={saving} value={text} placeholder="Введи строку"
                    onChange={e=>setText(oneLine(e.target.value))}/>
            </label>
            {invalid && <small className="ly-error">Введи слова строки без заголовка раздела.</small>}
            <label>Перевод на русский
                <textarea lang="ru" rows={2} disabled={saving} value={ru} maxLength={2000}
                    onChange={e=>setRu(e.target.value)} placeholder="Добавь перевод"/>
            </label>
            {changed && ru && ru===base.ru && <small>Проверь, подходит ли прежний перевод к новой строке.</small>}
            <label>Заметка
                <textarea rows={2} disabled={saving} value={note} maxLength={2000}
                    onChange={e=>setNote(e.target.value)} placeholder="Что поменять в рифме или подаче?"/>
            </label>
            {item.rehearsal && changed && count(text)!==count(base.text) &&
                <small>Длина фразы останется прежней. Подсветка слов подстроится примерно.</small>}
            {error && <p role="alert">{error.status===409 ?
                'Текст изменился на другом устройстве. Скопируй правку и открой строку заново.' : error.message}</p>}
            <div className="ly-decisions">
                <div className="ly-votes" role="group" aria-label="Решение по строке">
                    <button type="button" className="s-secondary ly-keep" aria-pressed={needsEdit===false} disabled={saving}
                        onClick={()=>decide(false)}><Check/>Оставить</button>
                    <button type="button" className="s-secondary ly-pending" aria-pressed={needsEdit===true} disabled={saving}
                        onClick={()=>decide(true)}><Flag/>Переписать</button>
                </div>
                {dirty ? <button type="submit" className="s-lime" disabled={saving || invalid}>
                    {saving?'Сохраняю…':'Сохранить'}</button> :
                    <small>{needsEdit===null?'Выбор сохранится сразу.':'Нажми ещё раз, чтобы снять отметку.'}</small>}
            </div>
        </form>
    </Modal>;
}
