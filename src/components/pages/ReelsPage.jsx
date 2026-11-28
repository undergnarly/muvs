import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, AudioLines, Grid2X2, Music2, Pause, Play, Timer, Upload } from 'lucide-react';
import siteFonts from 'virtual:reels-fonts';
import studioFont from '../../assets/fonts/BebasNeue-Regular.ttf?url';
import { claimAudioFocus, onAudioFocus } from '../../audio/albumSession';
import { DEFAULT_REEL, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, MAX_CLIP_SECONDS, clipRange, fileStem, formatSeconds, framePlan, outputSize } from '../../reels/reelSettings';
import { prepareScope } from '../../reels/waveform';
import { reelPainter } from '../../reels/reelCanvas';
import { COUNTDOWN_LIMITS, COUNTDOWN_RING_WIDTH, DEFAULT_COUNTDOWN, barsRemaining, countdownFrames, countdownPainter, countdownTiming } from '../../reels/countdown';
import './ReelsPage.css';

const fonts = [{ key: 'Reel-Arial', label: 'Arial', family: 'Arial' }, { key: 'Reel-0', label: 'Bebas Neue', url: studioFont },
    ...siteFonts.map((entry, i) => ({ ...entry, key: 'Reel-' + (i + 1) }))];
const secondsFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });

function Slider({ label, suffix = '', value, min, max, onChange }) {
    return <label className="rw-slider">
        <span>{label}<output aria-hidden="true">{value}{suffix}</output></span>
        <input type="range" aria-label={label} aria-valuetext={`${value}${suffix}`}
            min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))} />
    </label>;
}

function NumberField({ label, min, max, step = 1, value, onChange }) {
    const [draft, setDraft] = useState(null);
    const apply = () => {
        if (draft !== null && draft.trim() && Number.isFinite(Number(draft))) {
            onChange(Math.min(max, Math.max(min, Number(draft))));
        }
        setDraft(null);
    };
    return <label className="rw-field">
        <span>{label}</span>
        <input type="number" min={min} max={max} step={step} value={draft ?? value}
            onChange={e => setDraft(e.target.value)} onBlur={apply}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} />
    </label>;
}

export default function ReelsPage() {
    const [settings, setSettings] = useState(DEFAULT_REEL);
    const [template, setTemplate] = useState('wave');
    const [countdown, setCountdown] = useState(DEFAULT_COUNTDOWN);
    const [track, setTrack] = useState(null);
    const [loading, setLoading] = useState(false);
    const [font, setFont] = useState(fonts[0]);
    const [localFonts, setLocalFonts] = useState([]);
    const [fontLoading, setFontLoading] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [position, setPosition] = useState(0);
    const [timerPosition, setTimerPosition] = useState(0);
    const [timerPlaying, setTimerPlaying] = useState(false);
    const [guides, setGuides] = useState(true);
    const [chroma, setChroma] = useState(false);
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState(null);
    const [download, setDownload] = useState(null);
    const selection = useId();
    const audio = useRef(null);
    const timerAnchor = useRef(0);
    const preview = useRef(null);
    const request = useRef(0);
    const renderAbort = useRef(null);
    const installedFonts = useRef(new Map());
    const mounted = useRef(true);
    const [width, height] = outputSize(settings.preset, settings.width, settings.height);
    const clip = useMemo(() => clipRange(settings.start, settings.length, track?.duration),
        [settings.start, settings.length, track?.duration]);
    const timing = useMemo(() => countdownTiming(countdown.bpm, countdown.bars), [countdown.bpm, countdown.bars]);
    const isTimer = template === 'timer';
    const busy = Boolean(exporting);
    const switchingBlocked = busy || fontLoading || loading;
    const canExport = isTimer ? timing.duration <= COUNTDOWN_LIMITS.durationMax : Boolean(track);
    const edit = (field, value) => {
        setSettings(s => ({ ...s, [field]: value }));
        setDownload(null);
    };

    useEffect(() => {
        mounted.current = true;
        const sessionFonts = installedFonts.current;
        return () => {
            mounted.current = false;
            renderAbort.current?.abort();
            for (const face of sessionFonts.values()) document.fonts.delete(face);
            sessionFonts.clear();
        };
    }, []);
    useEffect(() => () => { if (track?.url) URL.revokeObjectURL(track.url); }, [track?.url]);
    useEffect(() => () => { if (download?.url) URL.revokeObjectURL(download.url); }, [download?.url]);
    useEffect(() => onAudioFocus(source => { if (source !== 'reels') audio.current?.pause(); }), []);

    const painter = useRef(null);
    const shownPosition = isTimer ? timerPosition : position;
    const shownLength = isTimer ? timing.duration : clip.length;
    const shownPlaying = isTimer ? timerPlaying : playing;
    const readTime = useRef(shownPosition);
    useEffect(() => { readTime.current = shownPosition; }, [shownPosition]);
    useEffect(() => {
        const canvas = preview.current;
        canvas.width = Math.max(2, Math.round(width * Math.min(.8, 700 / Math.max(width, height))));
        canvas.height = Math.max(2, Math.round(height * Math.min(.8, 700 / Math.max(width, height))));
        const family = font.family || font.key;
        if (isTimer) {
            const paint = countdownPainter(canvas, countdown, timing, family);
            painter.current = t => paint(t, !chroma);
        } else {
            const paint = reelPainter(canvas, settings, track?.samples, family);
            painter.current = t => paint(clip.start + t, t, !chroma);
        }
        painter.current(readTime.current);
    }, [isTimer, countdown, timing, settings, track?.samples, font, width, height, clip.start, chroma]);
    useEffect(() => {
        if (isTimer ? timerPlaying : playing) return;
        painter.current?.(shownPosition);
    }, [shownPosition, playing, isTimer, timerPlaying]);
    useEffect(() => {
        if (!playing || isTimer) return;
        let frame;
        let last = 0;
        const tick = (ms) => {
            const media = audio.current;
            if (!media || media.paused) return;
            if (media.currentTime >= clip.end) {
                media.pause();
                media.currentTime = clip.end;
                setPosition(clip.length);
                return;
            }
            if (ms - last > 29) {
                painter.current?.(Math.max(0, Math.min(clip.length, media.currentTime - clip.start)));
                last = ms;
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [clip, playing, isTimer]);

    useEffect(() => {
        if (!isTimer || !timerPlaying) return;
        let frame, last = -Infinity;
        const tick = now => {
            const elapsed = Math.max(0, (now - timerAnchor.current) / 1000);
            if (elapsed >= timing.duration) {
                setTimerPosition(timing.duration);
                setTimerPlaying(false);
                return;
            }
            painter.current?.(elapsed);
            if (now - last >= 29) {
                setTimerPosition(elapsed);
                last = now;
            }
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [isTimer, timerPlaying, timing.duration]);

    function selectTemplate(next) {
        if (next === template || switchingBlocked) return;
        audio.current?.pause();
        setTimerPlaying(false);
        setTemplate(next);
        setError('');
        setDownload(null);
    }

    function editCountdown(field, value) {
        if (field === 'bpm' || field === 'bars') {
            value = countdownTiming(field === 'bpm' ? value : countdown.bpm, field === 'bars' ? value : countdown.bars)[field];
            if (value !== countdown[field]) {
                setTimerPlaying(false);
                setTimerPosition(0);
            }
        }
        setCountdown(s => ({ ...s, [field]: value }));
        setDownload(null);
    }

    async function loadTrack(file) {
        if (!file || busy || loading) return;
        setError('');
        if (file.size > MAX_AUDIO_BYTES) {
            setError('Выберите аудио до 96 МБ. Для длинной записи сначала вырежьте нужный фрагмент.');
            return;
        }
        const version = ++request.current;
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) { setError('Этот браузер не может прочитать аудио. Попробуйте Chrome или Safari.'); return; }
        audio.current?.pause();
        setLoading(true);
        let decoder;
        try {
            try { decoder = new Audio({ sampleRate: 16000 }); } catch { decoder = new Audio(); }
            const buffer = await decoder.decodeAudioData(await file.arrayBuffer());
            if (buffer.duration > MAX_AUDIO_SECONDS) throw new Error('Запись длиннее 10 минут. Вырежьте нужный фрагмент и загрузите его.');
            if (buffer.duration < .1) throw new Error('Для волноформы нужно хотя бы 0,1 секунды звука.');
            if (!mounted.current || request.current !== version) return;
            const samples = prepareScope(buffer);
            setTrack({ samples, name: file.name, duration: buffer.duration, url: URL.createObjectURL(file) });
            setSettings(s => ({ ...s, start: 0, length: Math.min(12, buffer.duration) }));
            setPosition(0);
            setDownload(null);
        } catch (err) {
            if (mounted.current && request.current === version) setError(err instanceof Error && !(err instanceof DOMException)
                ? err.message : 'Не удалось прочитать этот файл. Попробуйте MP3 или WAV.');
        } finally {
            decoder?.close().catch(() => {});
            if (mounted.current && request.current === version) setLoading(false);
        }
    }

    async function chooseFont(option, file) {
        if (!option || fontLoading) return;
        setError('');
        setFontLoading(true);
        try {
            if (!option.family && !installedFonts.current.has(option.key)) {
                const source = file ? await file.arrayBuffer() : `url("${option.url}")`;
                const face = await new FontFace(option.key, source, { weight: '600' }).load();
                if (!mounted.current) return;
                document.fonts.add(face);
                installedFonts.current.set(option.key, face);
            }
            if (file) setLocalFonts(items => [...items, option]);
            setFont(option);
            setDownload(null);
        } catch {
            if (mounted.current) setError('Не удалось открыть шрифт. Попробуйте другой TTF, OTF или WOFF2.');
        } finally {
            if (mounted.current) setFontLoading(false);
        }
    }

    function updateClip(field, value) {
        const next = clipRange(field === 'start' ? value : clip.start, field === 'length' ? value : clip.length, track?.duration);
        const media = audio.current;
        media?.pause();
        if (media?.readyState) media.currentTime = next.start;
        setPosition(0);
        setSettings(s => ({ ...s, start: next.start, length: next.length }));
        setDownload(null);
    }

    function scrub(next) {
        if (isTimer) {
            if (next >= timing.duration - 1e-9) next = timing.duration;
            timerAnchor.current = performance.now() - next * 1000;
            setTimerPosition(next);
            if (next >= timing.duration) setTimerPlaying(false);
            return;
        }
        if (audio.current?.readyState) audio.current.currentTime = clip.start + next;
        setPosition(next);
    }

    function updatePlayhead() {
        const media = audio.current;
        if (!media) return;
        if (media.currentTime >= clip.end - .005 && !media.paused) media.pause();
        setPosition(Math.min(clip.length, Math.max(0, media.currentTime - clip.start)));
    }

    function togglePreview() {
        if (isTimer) {
            const now = performance.now();
            if (timerPlaying) {
                setTimerPosition(Math.min(timing.duration, Math.max(0, (now - timerAnchor.current) / 1000)));
                setTimerPlaying(false);
            } else {
                const start = timerPosition >= timing.duration ? 0 : timerPosition;
                setTimerPosition(start);
                timerAnchor.current = now - start * 1000;
                setTimerPlaying(true);
            }
            return;
        }
        const media = audio.current;
        if (!track || !media) return;
        if (!media.paused) { media.pause(); return; }
        if (media.currentTime < clip.start || media.currentTime >= clip.end - .03) media.currentTime = clip.start;
        claimAudioFocus('reels');
        media.play().catch(() => setError('Не удалось воспроизвести файл. Проверьте, открывается ли он в браузере.'));
    }

    async function render() {
        if (!canExport || renderAbort.current || fontLoading || loading) return;
        audio.current?.pause();
        setTimerPlaying(false);
        setError('');
        setDownload(null);
        const controller = new AbortController();
        renderAbort.current = controller;
        setExporting({ percent: 0, format: '' });
        try {
            const { exportReel } = await import('../../reels/exportReel');
            const family = font.family || font.key;
            const frames = isTimer ? countdownFrames(timing, settings.fps) : framePlan(clip.length, settings.fps);
            const makePainter = isTimer
                ? canvas => countdownPainter(canvas, countdown, timing, family)
                : canvas => {
                    const paint = reelPainter(canvas, settings, track.samples, family);
                    return time => paint(clip.start + time, time);
                };
            const { blob, extension } = await exportReel({ width, height, frames, makePainter,
                signal: controller.signal, onProgress: (percent, format) => setExporting({ percent, format }) });
            const name = isTimer ? `do-dropa-${timing.bars}bars-${timing.bpm}bpm` : `${fileStem(track.name)}-waveform`;
            if (!controller.signal.aborted) setDownload({ url: URL.createObjectURL(blob),
                filename: `${name}-${width}x${height}.${extension}`,
                format: extension.toUpperCase(), bytes: blob.size });
        } catch (failure) {
            if (!controller.signal.aborted) setError(failure.message || 'Экспорт не завершился. Попробуйте снова.');
        } finally {
            renderAbort.current = null;
            if (mounted.current) setExporting(null);
        }
    }

    const fontPicker = <label className="rw-field">Шрифт<select value={font.key} disabled={fontLoading}
        onChange={e => chooseFont([...fonts, ...localFonts].find(f => f.key === e.target.value))}>
        {[...fonts, ...localFonts].map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
    </select></label>;
    const uploadFont = <label className="rw-filefont" htmlFor={selection}>+ Свой шрифт
        <input id={selection} className="rw-sr" aria-label="Добавить свой шрифт" type="file" disabled={fontLoading}
            accept=".ttf,.otf,.woff,.woff2" onChange={e => {
                const file = e.target.files[0]; e.target.value = '';
                if (!file) return;
                if (file.size > 10 * 1024 * 1024) { setError('Шрифт должен быть меньше 10 МБ.'); return; }
                chooseFont({ key: 'Reel-Local-' + localFonts.length, label: fileStem(file.name) }, file);
            }} />
    </label>;
    const previewCount = isTimer ? barsRemaining(timing, timerPosition) : 0;

    return <main className="rw">
        <header className="rw-header">
            <a className="rw-back" href="/?menu=1"><ArrowLeft size={17} aria-hidden="true" /> MUVS</a>
            <span className="rw-header-mark"><AudioLines size={18} aria-hidden="true" /> Reels Studio</span>
            <span className="rw-local">Работает в браузере</span>
        </header>
        <div className="rw-shell">
            <div className="rw-intro">
                <div className="rw-templates" role="group" aria-label="Шаблон видео">
                    <button type="button" aria-pressed={!isTimer} disabled={switchingBlocked} onClick={() => selectTemplate('wave')}>
                        <AudioLines size={16} aria-hidden="true" /> Волноформа
                    </button>
                    <button type="button" aria-pressed={isTimer} disabled={switchingBlocked} onClick={() => selectTemplate('timer')}>
                        <Timer size={16} aria-hidden="true" /> До дропа
                    </button>
                </div>
                <h1>{isTimer ? 'Отсчёт до дропа' : 'Круговая волноформа'}</h1>
                <p>{isTimer ? 'Задайте темп и число тактов. Совместите конец скачанного видео с первым ударом дропа.'
                    : 'Соберите звуковое кольцо для рилса и скачайте его отдельным слоем на хромакее.'}</p>
            </div>
            <div className="rw-workspace">
                <section className="rw-stage" aria-label="Предпросмотр">
                    <div className="rw-stage-head">
                        <span>{width} × {height} <span className="rw-stage-fps">/ {settings.fps} fps</span></span>
                        <div className="rw-stage-actions">
                            <button type="button" aria-pressed={guides} title="Безопасные поля"
                                aria-label="Безопасные поля" onClick={() => setGuides(v => !v)}><Grid2X2 size={17} aria-hidden="true" /></button>
                            <button type="button" aria-pressed={chroma} onClick={() => setChroma(v => !v)}>Хромакей</button>
                        </div>
                    </div>
                    <div className="rw-monitor" style={{ '--rw-ratio': width / height }}>
                        <canvas ref={preview} aria-label={isTimer ? (previewCount ? `Тактов до дропа: ${previewCount}` : 'Отсчёт завершён')
                            : (track ? 'Превью звукового кольца' : 'Демонстрация звукового кольца')} role="img" />
                        {guides && <div className="rw-guide" aria-hidden="true"><i /><i /><i /><i /></div>}
                    </div>
                    <div className="rw-transport">
                        <button type="button" aria-label={shownPlaying ? 'Пауза' : 'Воспроизвести'} disabled={(!isTimer && !track) || busy}
                            onClick={togglePreview}>{shownPlaying ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
                        <input type="range" aria-label="Позиция во фрагменте" min="0" max={shownLength || 1}
                            step={isTimer ? 'any' : '.01'} value={shownPosition} onChange={e => scrub(Number(e.target.value))} disabled={(!isTimer && !track) || busy} />
                        <span>{formatSeconds(shownPosition)} <small>/ {formatSeconds(shownLength)}</small></span>
                    </div>
                </section>
                <section className="rw-controls" aria-label="Настройки шаблона">
                    {isTimer ? <>
                        <fieldset disabled={busy} className="rw-panel">
                            <legend>Темп и такты</legend>
                            <div className="rw-two"><NumberField label="Темп, BPM" value={timing.bpm} step=".01"
                                min={COUNTDOWN_LIMITS.bpmMin} max={COUNTDOWN_LIMITS.bpmMax} onChange={v => editCountdown('bpm', v)} />
                                <NumberField label="Тактов до дропа" value={timing.bars}
                                    min={1} max={COUNTDOWN_LIMITS.barsMax} onChange={v => editCountdown('bars', v)} /></div>
                            <p className="rw-timing">4/4 · <strong>{secondsFormat.format(timing.duration)} с</strong>
                                <span>Цифра меняется каждые 4 доли.</span></p>
                        </fieldset>
                        <fieldset disabled={busy} className="rw-panel">
                            <legend>Цифры</legend>
                            {fontPicker}
                            {uploadFont}
                            <Slider label="Размер текста" value={countdown.textSize} suffix="%" min={25} max={200} onChange={v => editCountdown('textSize', v)} />
                            <Slider label="По вертикали" value={countdown.centerY} suffix="%" min={15} max={85} onChange={v => editCountdown('centerY', v)} />
                            <label className="rw-check"><input type="checkbox" checked={countdown.ring}
                                onChange={e => editCountdown('ring', e.target.checked)} /> Кольцо прогресса</label>
                            {countdown.ring && <Slider label="Толщина линии" value={countdown.ringWidth} suffix=" px"
                                min={COUNTDOWN_RING_WIDTH.min} max={COUNTDOWN_RING_WIDTH.max} onChange={v => editCountdown('ringWidth', v)} />}
                            <div className="rw-two">
                                <label className="rw-field rw-color">Цвет цифр<input type="color" value={countdown.stroke} onChange={e => editCountdown('stroke', e.target.value)} /></label>
                                <label className="rw-field rw-color">Фон экспорта<input type="color" value={countdown.background}
                                    onChange={e => { editCountdown('background', e.target.value); setChroma(true); }} /></label>
                            </div>
                        </fieldset>
                    </> : <>
                    <fieldset disabled={busy || loading} className="rw-panel">
                        <legend>Трек</legend>
                        <label className="rw-drop"
                            onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); loadTrack(e.dataTransfer.files[0]); }}>
                            {track ? <Music2 size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
                            <span><strong>{loading ? 'Читаем аудио…' : track ? track.name : 'Выбрать аудиофайл'}</strong>
                                <small>{track ? `${formatSeconds(track.duration)} · Нажмите, чтобы заменить` : 'MP3, WAV, M4A, FLAC · до 96 МБ'}</small></span>
                            <input className="rw-sr" type="file" aria-label="Выбрать аудиофайл"
                                accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.opus,.aif,.aiff"
                                onChange={e => { const file = e.target.files[0]; e.target.value = ''; loadTrack(file); }} />
                        </label>
                        <div className="rw-two"><NumberField label="Начало, сек" value={Number(clip.start.toFixed(2))} step=".1"
                            min={0} max={Math.max(0, (track?.duration || 0) - .1)} onChange={v => updateClip('start', v)} />
                        <NumberField label="Длина, сек" value={Number(clip.length.toFixed(2))} step=".1"
                            min={track ? .1 : 0} max={Math.min(MAX_CLIP_SECONDS, (track?.duration || 0) - clip.start)}
                            onChange={v => updateClip('length', v)} /></div>
                    </fieldset>

                    <fieldset disabled={busy} className="rw-panel">
                        <legend>Надписи</legend>
                        <label className="rw-field">Сверху<input type="text" maxLength={64} value={settings.top}
                            onChange={e => edit('top', e.target.value)} /></label>
                        <label className="rw-field">Снизу<input type="text" maxLength={64} value={settings.bottom}
                            onChange={e => edit('bottom', e.target.value)} /></label>
                        <div className="rw-two">
                            {fontPicker}
                            <label className="rw-field">Расположение<select value={settings.textLayout} onChange={e => edit('textLayout', e.target.value)}>
                                <option value="arc">По контуру</option><option value="straight">Прямо внутри</option>
                            </select></label>
                        </div>
                        {uploadFont}
                        <Slider label="Размер текста" value={settings.textSize} suffix="%" min={45} max={150} onChange={v => edit('textSize', v)} />
                    </fieldset>

                    <fieldset disabled={busy} className="rw-panel">
                        <legend>Кольцо</legend>
                        <Slider label="Масштаб" value={settings.size} suffix="%" min={35} max={200} onChange={v => edit('size', v)} />
                        <Slider label="По вертикали" value={settings.centerY} suffix="%" min={20} max={80} onChange={v => edit('centerY', v)} />
                        <Slider label="Глубина волны" value={settings.intensity} suffix="%" min={0} max={240} onChange={v => edit('intensity', v)} />
                        <Slider label="Скорость вращения" value={settings.rotation} suffix="°/с" min={-90} max={90} onChange={v => edit('rotation', v)} />
                        <label className="rw-check"><input type="checkbox" checked={settings.rotateText} onChange={e => edit('rotateText', e.target.checked)} /> Вращать и текст</label>
                        <div className="rw-two">
                            <label className="rw-field rw-color">Линия и текст<input type="color" value={settings.stroke} onChange={e => edit('stroke', e.target.value)} /></label>
                            <label className="rw-field rw-color">Фон экспорта<input type="color" value={settings.background} onChange={e => { edit('background', e.target.value); setChroma(true); }} /></label>
                        </div>
                        <Slider label="Толщина линии" value={settings.lineWidth} suffix=" px" min={1} max={16} onChange={v => edit('lineWidth', v)} />
                    </fieldset>
                    </>}

                    <fieldset disabled={busy} className="rw-panel">
                        <legend>Видео</legend>
                        <div className="rw-two">
                            <label className="rw-field">Разрешение<select value={settings.preset} onChange={e => edit('preset', e.target.value)}>
                                <option value="vertical">9:16 · 1080×1920</option><option value="verticalHD">9:16 · 720×1280</option>
                                <option value="square">1:1 · 1080×1080</option><option value="horizontal">16:9 · 1920×1080</option>
                                <option value="custom">Свой размер</option>
                            </select></label>
                            <label className="rw-field">Кадров в секунду<select value={settings.fps} onChange={e => edit('fps', +e.target.value)}>
                                <option>24</option><option>25</option><option>30</option>
                            </select></label>
                        </div>
                        {settings.preset === 'custom' && <div className="rw-two">
                            <NumberField label="Ширина, px" value={width} min={320} max={1920} step={2} onChange={v => edit('width', v)} />
                            <NumberField label="Высота, px" value={height} min={320} max={1920} step={2} onChange={v => edit('height', v)} />
                        </div>}
                    </fieldset>

                    <div className="rw-output">
                        {error && <p className="rw-error" role="alert">{error}</p>}
                        {exporting ? <div className="rw-progress" role="status">
                            <span>Рендер {exporting.format.toUpperCase()} · {exporting.percent}%</span>
                            <progress max="100" value={exporting.percent} aria-label="Ход рендера" />
                            <button type="button" onClick={() => renderAbort.current?.abort()}>Отменить</button>
                        </div> : download ? <a className="rw-primary" href={download.url} download={download.filename}>
                            <ArrowDownToLine size={18} aria-hidden="true" /> Скачать {download.format} · {(download.bytes / 1048576).toFixed(1)} МБ
                        </a> : <button type="button" className="rw-primary" disabled={!canExport || loading || fontLoading} onClick={render}>
                            <ArrowDownToLine size={18} aria-hidden="true" /> Рендер видео
                        </button>}
                        <p>{isTimer && !canExport ? 'Для экспорта уменьшите число тактов или увеличьте BPM: видео должно быть не длиннее 2 минут.'
                            : isTimer || track ? 'Без звука и направляющих. Готовый слой для хромакея.' : 'Добавьте аудио, чтобы включить превью и экспорт.'}</p>
                    </div>
                </section>
            </div>
            <audio ref={audio} src={track?.url} preload="metadata" onTimeUpdate={updatePlayhead}
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        </div>
    </main>;
}
