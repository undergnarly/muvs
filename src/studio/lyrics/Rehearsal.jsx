import React, {memo, useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {ArrowLeft, AudioLines, Check, ChevronDown, Headphones, LockKeyhole, Pause, Pencil, Play, Repeat, SkipBack, SkipForward, Volume1, X} from 'lucide-react';
import {clock, request} from '../studio.js';
import RhythmPanel from './RhythmPanel.jsx';
import {barsFor} from './rhythm.js';
import {cursor, mediaTime, readOffset} from './rehearsal.js';
import LineEditor from './LineEditor.jsx';
import './rehearsal.css';

const clamp = (value, max) => Math.min(Math.max(value, 0), max);

function Words({text, word}) {
    let n = -1;
    return text.split(/(\s+)/).map((token,i) => {
        if (!token.trim()) return token;
        n++;
        if (n===word) return <mark key={i}>{token}</mark>;
        return <span key={i} className={n<word?'lr-sung':undefined}>{token}</span>;
    });
}

const Line = memo(function Line({line, i, active, upcoming, word, startLine, editLine, info, showRu}) {
    const editable = Number.isInteger(line.index);
    const action = 'Править строку ' + (i + 1);
    const reason = !editable ? 'Нет совпадения в тексте' : !editLine ? 'Сначала обнови текст' : '';
    const kept = info?.needsEdit === false;
    const label = kept ? 'Оставить' : info?.needsEdit ? 'Переписать' : info?.note ? 'Есть заметка' : '';
    return <div className="lr-line">
        <button type="button" className={upcoming ? 'lr-upcoming' : active && line.words ? 'lr-timed' : undefined}
            aria-current={active ? 'true' : undefined} onClick={() => startLine(i)}>
            {active && line.words ? <Words text={line.text} word={word}/> : line.text}
            {showRu && info?.ru && <span className="lr-ru" lang="ru">{info.ru}</span>}
        </button>
        <button type="button" className="lr-pencil" aria-label={action} aria-haspopup="dialog"
            disabled={!!reason} title={reason || label || action} aria-description={reason || label || undefined}
            data-flag={kept ? 'keep' : info?.needsEdit ? 'edit' : info?.note ? 'note' : undefined} onClick={() => editLine(i)}>
            {!editable ? <LockKeyhole/> : kept ? <Check/> : <Pencil/>}
        </button>
    </div>;
});

const Script = memo(function Script({score, index, word, seekCount, startLine, editLine, annotations, showRu}) {
    const list = useRef(null);
    const manualUntil = useRef(0);
    const lastSeek = useRef(0);
    useLayoutEffect(() => {
        const box = list.current, row = box.querySelector('[aria-current]');
        const jump = seekCount !== lastSeek.current;
        lastSeek.current = seekCount;
        if (!row || (!jump && performance.now() < manualUntil.current)) return;
        const current = row.querySelector('mark');
        const focus = current && row.offsetHeight > box.clientHeight * .55 ? current : row;
        const y = focus.offsetTop - box.scrollTop;
        if (jump || y < 0 || y + focus.offsetHeight > box.clientHeight * .68) {
            box.scrollTo({
                top: focus.offsetTop - box.clientHeight * .24,
                behavior: jump || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
            });
        }
    }, [index, word, seekCount, showRu]);
    function inspect() { manualUntil.current = performance.now() + 3500; }
    return <div className="lr-script" ref={list} onWheel={inspect} onTouchMove={inspect}>
        {score.lines.some(line => !Number.isInteger(line.index)) &&
            <p>У строк с замком нет точного совпадения в тексте.</p>}
        {score.lines.map((line, i) => <React.Fragment key={i}>
            {score.parts[line.c].first === i && <h3>{score.parts[line.c].name}</h3>}
            <Line {...{line, i, startLine, editLine, showRu}} active={i === index} upcoming={i === index + 1}
                word={i === index ? word : -1} info={annotations?.[line.index]}/>
        </React.Fragment>)}
    </div>;
});

function BeatPicker({beat, score, close, choose}) {
    const modal = useRef(null);
    const [file, setFile] = useState(beat?.file);
    const [raw, setRaw] = useState(String(beat?.offset ?? 0).replace('.',','));
    const [length, setLength] = useState(null);
    const first = score.lines[0].t;
    const offset = readOffset(raw, first);
    useLayoutEffect(() => {
        const el = modal.current;
        el.showModal();
        return () => el.close();
    }, []);
    useEffect(() => {
        if (!file) return;
        const preview = document.createElement('audio');
        const src = URL.createObjectURL(file);
        preview.preload = 'metadata';
        preview.onloadedmetadata = () => setLength(Number.isFinite(preview.duration) ? preview.duration : 0);
        preview.onerror = () => setLength(0);
        preview.src = src;
        return () => {
            preview.onloadedmetadata = preview.onerror = null;
            preview.removeAttribute('src');
            preview.load();
            URL.revokeObjectURL(src);
        };
    }, [file]);
    const error = offset===null ? 'Укажи секунду от 0 до '+String(first).replace('.',',') :
        length===0 ? 'Не удалось прочитать аудио. Попробуй MP3 или WAV.' :
        length && length+offset+.4 < score.duration ? 'Бит короче дубля. Выбери полную версию или проверь начало.' : '';
    return <dialog className="lr-picker" aria-label="Мой бит" ref={modal}
        onCancel={e => { e.preventDefault(); e.stopPropagation(); close(); }}>
        <div><h3>Мой бит</h3><button type="button" onClick={close} aria-label="Отмена"><X/></button></div>
        <p>Выбери бит в темпе записи. Файл останется на устройстве и будет доступен до закрытия репетиции.</p>
        <label className="lr-file">{file?.name || 'Выбрать аудио'}
            <input type="file" accept="audio/*,.wav,.mp3,.m4a" aria-label="Выбрать аудио"
                onChange={e => {const pick=e.target.files[0];if (pick && pick!==file){setLength(null);setFile(pick);}}}/>
        </label>
        <label>Начало бита в записи, с
            <input type="text" inputMode="decimal" value={raw} onChange={e=>setRaw(e.target.value)}/>
        </label>
        <p>Оставь 0, если начало совпадает.{first>=2.04?' Если бит сразу с кика, а в записи кик на 2,04 с, введи 2,04.':''}</p>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="s-lime" disabled={!!error || !length} onClick={()=>choose({file,offset})}>Выбрать бит</button>
    </dialog>;
}

function Player({score, url, item, lock, onSaved, onConflict, error, retry, rhythm, local, chooseFile}) {
    const [grid,setGrid]=useState(()=>({
        bpm:score.bpm>=20 && score.bpm<=400?score.bpm:85,
        origin:score.parts[0].t
    }));
    const audio = useRef(null);
    const pending = useRef(null);
    const [time, setTime] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [rate, setRate] = useState(1);
    const [seekCount, setSeekCount] = useState(0);
    const [repeat, setRepeat] = useState(false);
    const [failed, setFailed] = useState(false);
    const [source, setSource] = useState('original');
    const [picker, setPicker] = useState(false);
    const [beat, setBeat] = useState(null);
    const [editing, setEditing] = useState(null);
    const [showRu, setShowRu] = useState(false);
    const {duration} = score;
    const {parts,lines}=useMemo(()=>{
        if (!local) return score;
        const parts=barsFor(grid,duration);
        return {parts,lines:parts.map((p,c)=>({c,t:p.t,end:parts[c+1]?.t??duration}))};
    },[local,score,grid,duration]);
    const synced = score.revision === item.revision;
    const annotations = synced ? item.annotations : null;
    const hasRu = useMemo(() => lines.some(line => annotations?.[line.index]?.ru), [lines, annotations]);
    const {part, index, word} = cursor({parts,lines}, time);
    const offset = source==='beat' ? beat.offset : 0;
    const cue = lines[index].t - time;
    const from = parts[part].t, to = parts[part + 1]?.t ?? duration;

    useEffect(() => {
        const el = audio.current;
        el.src = url;
        return () => {
            el.pause();
            el.removeAttribute('src');
            el.load();
        };
    }, [url]);
    useEffect(() => () => { if (beat) URL.revokeObjectURL(beat.src); }, [beat]);

    useEffect(() => {
        if (!playing) return;
        const el = audio.current;
        let frame, last = -100;
        function sync() {
            if (pending.current !== null || el.seeking) return;
            if (repeat && el.currentTime + offset >= to) {
                el.currentTime = mediaTime(from, offset);
                setSeekCount(v => v + 1);
            }
            if (el.currentTime + offset >= duration && !repeat) el.pause();
            setTime(Math.min(duration, el.currentTime + offset));
        }
        function tick(now) {
            if (now - last > 30) {
                last = now;
                sync();
            }
            frame = requestAnimationFrame(tick);
        }
        frame = requestAnimationFrame(tick);
        // Mobile browsers suspend animation frames when the screen is off.
        const hiddenUpdate = () => { if (document.hidden) sync(); };
        el.addEventListener('timeupdate', hiddenUpdate);
        return () => {
            cancelAnimationFrame(frame);
            el.removeEventListener('timeupdate', hiddenUpdate);
        };
    }, [playing, repeat, from, to, offset, duration]);

    const play = useCallback(() => {
        const el = audio.current;
        if (el.error) el.load();
        setFailed(false);
        el.preservesPitch = true;
        el.playbackRate = rate;
        el.play().catch(err => { if (err.name !== 'AbortError') setFailed(true); });
    }, [rate]);
    const seek = useCallback((value, resume = false) => {
        const el = audio.current;
        const target = mediaTime(clamp(value, duration), offset);
        // Some mobile browsers defer metadata until the first play gesture.
        if (el.readyState === 0 || el.error) pending.current = target;
        else el.currentTime = target;
        setTime(target + offset);
        setSeekCount(v => v + 1);
        if (resume) play();
    }, [duration, play, offset]);
    function changeSource(next, local) {
        const el = audio.current;
        const resume = !el.paused && !el.ended;
        const position = pending.current ?? el.currentTime;
        const shift = local?.offset || 0;
        pending.current = mediaTime(clamp(position + offset, duration), shift);
        el.pause();
        el.src = local?.src || (next==='quiet' ? url+'/quiet' : url);
        setSource(next);
        setFailed(false);
        setTime(pending.current + shift);
        if (resume) play();
    }
    function chooseBeat({file, offset}) {
        const local = {file, offset, src: URL.createObjectURL(file)};
        setBeat(local);
        setPicker(false);
        changeSource('beat', local);
    }
    const startLine = useCallback(i => {
        const line = lines[clamp(i, lines.length - 1)];
        seek(Math.max(parts[line.c].t, line.t - .085), true);
    }, [lines, parts, seek]);
    const editLine = useCallback(i => {
        if (!synced || !Number.isInteger(lines[i].index)) return;
        audio.current.pause();
        // Keep the opened revision even if the library refreshes in the background.
        setEditing({item, index:lines[i].index, number:i+1, revision:score.revision});
    }, [item, synced, lines, score.revision]);
    const toggle = () => {
        if (playing) audio.current.pause();
        else if (time >= duration || audio.current.ended) seek(0, true);
        else play();
    };
    function keys(e) {
        if (picker || e.target.closest('input,select,.lr-rhythm') || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Space' && !e.target.matches('button:focus-visible')) {
            e.preventDefault();
            if (!e.repeat) toggle();
        }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            startLine(index + (e.key === 'ArrowLeft' ? -1 : 1));
        }
    }
    const percent = value => (value / duration * 100) + '%';
    return <><div className="lr-player" onKeyDown={keys}>
        <audio preload="none" ref={audio}
            onLoadedMetadata={({currentTarget: el}) => {
                if (pending.current !== null) el.currentTime = pending.current;
                pending.current = null;
                el.playbackRate = rate;
            }}
            onPlay={() => { setPlaying(true); setSeekCount(v => v + 1); }}
            onPause={() => setPlaying(false)}
            onError={() => { setPlaying(false); setFailed(true); }}
            onEnded={() => repeat ? seek(from, true) : setTime(duration)} />
        <div className="lr-section">
            <label><select aria-label="Фрагмент" value={part} onChange={e => seek(parts[Number(e.target.value)].t, true)}>
                {parts.map((p, i) => <option key={i} value={i}>{clock(p.t)} · {p.ru || p.name}</option>)}
            </select><ChevronDown aria-hidden="true"/></label>
            <span>{!rhythm && <b>{score.bpm} BPM</b>}{lines[index].approximate && <span title="Примерная подсветка слов">≈ </span>}
                {cue > .1 ? 'Вход через ' + (cue / rate).toFixed(1).replace('.', ',') + ' с' : (index + 1) + ' / ' + lines.length}</span>
        </div>
        <div className="lr-sources">
            {source==='beat' ? <button type="button" onClick={()=>changeSource('original')}><ArrowLeft/>К записи</button> :
                score.quiet && <button type="button" aria-pressed={source==='quiet'}
                    onClick={()=>changeSource(source==='quiet'?'original':'quiet')}><Volume1/>Голос тише</button>}
            <button type="button" aria-pressed={local||source==='beat'} onClick={()=>local?chooseFile():setPicker(true)}><Headphones/>{local?'Другой бит':'Мой бит'}</button>
            {hasRu && <button type="button" aria-pressed={showRu} aria-label="Русский перевод"
                title="Русский перевод" onClick={()=>setShowRu(v=>!v)}>RU</button>}
        </div>
        {local ? <div className="lr-script lr-local-text">{item.text}</div> :
            <Script {...{score, index, word, seekCount, startLine, annotations, showRu}} editLine={synced ? editLine : null}/>}
        {picker && <BeatPicker beat={beat} score={score} close={()=>setPicker(false)} choose={chooseBeat}/>}
        <div className="lr-dock">
            {!synced && (error ? <p role="alert">{error} <button type="button" onClick={retry}>Обновить</button></p>
                : <span role="status">Обновляю текст…</span>)}
            {failed && <p role="alert">Не удалось воспроизвести запись. Нажми «Играть», чтобы повторить.</p>}
            <div className="lr-progress">
                <span>{clock(time)}</span>
                <div className="lr-rail">
                    <div>
                        {repeat && <i style={{left:percent(from), width:percent(to-from)}}/>}
                        <b style={{width:percent(time)}}/>
                        {parts.slice(1).map(p => <em key={p.t} style={{left:percent(p.t)}}/>)}
                    </div>
                    <input type="range" aria-label="Позиция записи" min="0" max={duration} step=".01" value={time}
                        aria-valuetext={clock(time)} onChange={e => seek(Number(e.target.value))}/>
                </div>
                <span>{clock(duration)}</span>
            </div>
            <div className="lr-buttons">
                <button type="button" aria-pressed={repeat} title="Повтор фрагмента" aria-label="Повтор фрагмента" onClick={() => setRepeat(v => !v)}><Repeat/></button>
                <button type="button" aria-label={local?'Предыдущий квадрат':'Предыдущая фраза'} onClick={() => startLine(index - 1)}><SkipBack/></button>
                <button type="button" className="lr-play" aria-label={playing ? 'Пауза' : 'Играть'} onClick={toggle}>{playing ? <Pause/> : <Play/>}</button>
                <button type="button" aria-label={local?'Следующий квадрат':'Следующая фраза'} onClick={() => startLine(index + 1)}><SkipForward/></button>
                <select aria-label="Скорость" value={rate} onChange={e => {
                    audio.current.preservesPitch = true;
                    audio.current.playbackRate = Number(e.target.value);
                    setRate(Number(e.target.value));
                }}>
                    {[.65,.75,.85,1].map(n => <option key={n} value={n}>{String(n).replace('.',',')}×</option>)}
                </select>
            </div>
            {rhythm && <RhythmPanel {...{item,audio,time,offset,duration,playing}} bpm={grid.bpm} origin={grid.origin}
                end={repeat ? to : duration} onGrid={setGrid} seek={seek}/>}
        </div>
    </div>
        {editing && <LineEditor {...editing} {...{lock, onConflict}} cancel={()=>setEditing(null)}
            done={(saved, next)=>{setEditing(null);onSaved(saved,next);}}/>}
    </>;
}

function Take({url, item, onSaved, lock, onConflict, rhythm}) {
    const [score, setScore] = useState(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const synced = score?.revision === item.revision;
    const refreshItem = useEffectEvent(latest => onSaved(latest));
    const retry = () => {setError('');setAttempt(v => v+1);};
    useEffect(() => {
        if (synced) return;
        let active = true;
        request(url+'/rehearsal').then(async next => {
            if (!next.lines?.length || !next.parts?.length || !(next.duration > 0)) throw new Error('Нет разметки для этой записи.');
            if (active && next.revision !== item.revision) {
                const {items} = await request('/lyrics');
                const latest = items.find(doc => doc.id === item.id);
                if (!latest || latest.revision !== next.revision) throw new Error('Текст изменился на другом устройстве.');
                if (active) refreshItem(latest);
            }
            if (active) { setError(''); setScore(next); }
        }).catch(err => { if (active) setError(err.message); });
        return () => { active = false; };
    }, [url, attempt, synced, item.id, item.revision]);
    if (!score && error) return <div className="lr-message" role="alert">{error}
        <button type="button" className="s-secondary" onClick={retry}>Повторить</button>
    </div>;
    if (!score) return <p className="lr-message" role="status">Загружаю разметку…</p>;
    return <Player {...{score, item, lock, onConflict, error, retry, rhythm}} url={'/api/studio'+url+'/audio'}
        onSaved={(saved, next)=>{setScore(next);onSaved(saved);}}/>;
}

// Untimed drafts can rehearse against a device-local instrumental too.
function LocalTake({item,bpm}) {
    const input=useRef(null);
    const [file,setFile]=useState(null);
    const [track,setTrack]=useState(null);
    const [error,setError]=useState('');
    useEffect(()=>{
        if (!file) return;
        const audio=document.createElement('audio');
        const url=URL.createObjectURL(file);
        audio.preload='metadata';
        audio.onloadedmetadata=()=>{
            if (!(audio.duration>0 && audio.duration<=14400)) setError('Выбери файл длиной до четырёх часов.');
            else setTrack({url,score:{revision:item.revision,parts:[{t:0}],bpm,duration:audio.duration}});
        };
        audio.onerror=()=>setError('Не удалось открыть аудио. Попробуй MP3 или WAV.');
        audio.src=url;
        return ()=>{
            audio.onloadedmetadata=audio.onerror=null;
            audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);
        };
    },[file,bpm,item.revision]);
    function chooseFile(){input.current.click();}
    return <>
        <input hidden type="file" ref={input} aria-label="Выбрать бит" accept="audio/*,.mp3,.wav,.m4a" onChange={e=>{
            const selected=e.target.files[0];
            e.target.value='';
            if (selected) {setTrack(null);setError('');setFile(selected);}
        }}/>
        {track?<Player {...track} {...{chooseFile,item}} rhythm local/>:
            <div className="lr-local-file"><h3>Подбери флоу под свой бит</h3>
                <p>Аудио останется на устройстве. В Studio можно сохранить ритм слогов.</p>
                {error&&<p role="alert">{error}</p>}
                <button className="s-lime" type="button" onClick={chooseFile}><Headphones/>Мой бит</button>
            </div>}
    </>;
}

export default function Rehearsal({item, onClose, onSaved, lock, onConflict, initialRhythm, bpm}) {
    const [rhythm,setRhythm]=useState(initialRhythm);
    const dialog = useRef(null);
    useLayoutEffect(() => {
        const el = dialog.current;
        el.showModal();
        return () => el.close();
    }, []);
    return <dialog ref={dialog} className="lr-rehearsal" aria-label="Репетиция"
        onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}>
        <div className="lr-shell">
            <div className="lr-head">
                <button type="button" aria-label="Назад к тексту" onClick={onClose}><ArrowLeft/></button>
                <div><h2>{item.title}</h2><p>{rhythm?'Ритм · Слоги под бит':'Репетиция · Текст под запись'}</p></div>
                {item.rehearsal && <button type="button" className="lr-rh-toggle" aria-label="Ритм" aria-pressed={rhythm}
                    onClick={()=>setRhythm(v=>!v)}><AudioLines/>Ритм</button>}
            </div>
            {item.rehearsal?<Take key={item.id} {...{item, onSaved, lock, onConflict, rhythm}} url={'/lyrics/'+encodeURIComponent(item.id)}/>:
                <LocalTake {...{item,bpm}}/>}
        </div>
    </dialog>;
}
