import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowLeft, AudioLines, Circle, Grid2X2, Music2, Pause, Play, Upload } from 'lucide-react';
import siteFonts from 'virtual:reels-fonts';
import studioFont from '../../assets/fonts/BebasNeue-Regular.ttf?url';
import { claimAudioFocus, onAudioFocus } from '../../audio/albumSession';
import { DEFAULT_REEL, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, MAX_CLIP_SECONDS, clipRange, fileStem, formatSeconds, outputSize } from '../../reels/reelSettings';
import { prepareScope } from '../../reels/waveform';
import { reelPainter } from '../../reels/reelCanvas';
import './ReelsPage.css';

const fonts = [{ key: 'Reel-Arial', label: 'Arial', family: 'Arial' }, { key: 'Reel-0', label: 'Bebas Neue', url: studioFont },
    ...siteFonts.map((entry, i) => ({ ...entry, key: 'Reel-' + (i + 1) }))];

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
    const [track, setTrack] = useState(null);
    const [loading, setLoading] = useState(false);
    const [font, setFont] = useState(fonts[0]);
    const [localFonts, setLocalFonts] = useState([]);
    const [fontLoading, setFontLoading] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [position, setPosition] = useState(0);
    const [guides, setGuides] = useState(true);
    const [chroma, setChroma] = useState(false);
    const [error, setError] = useState('');
    const [exporting, setExporting] = useState(null);
    const [download, setDownload] = useState(null);
    const selection = useId();
    const audio = useRef(null);
    const preview = useRef(null);
    const request = useRef(0);
    const renderAbort = useRef(null);
    const installedFonts = useRef(new Map());
    const mounted = useRef(true);
    const [width, height] = outputSize(settings.preset, settings.width, settings.height);
    const clip = useMemo(() => clipRange(settings.start, settings.length, track?.duration),
        [settings.start, settings.length, track?.duration]);
    const busy = Boolean(exporting);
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
    const readTime = useRef(position);
    useEffect(() => { readTime.current = position; }, [position]);
    useEffect(() => {
        const canvas = preview.current;
        canvas.width = Math.max(2, Math.round(width * Math.min(.8, 700 / Math.max(width, height))));
        canvas.height = Math.max(2, Math.round(height * Math.min(.8, 700 / Math.max(width, height))));
        const paint = reelPainter(canvas, settings, track?.samples, font.family || font.key);
        painter.current = (t) => paint(clip.start + t, t, !chroma);
        painter.current(readTime.current);
    }, [settings, track?.samples, font, width, height, clip.start, chroma]);
    useEffect(() => {
        if (playing) return;
        painter.current?.(position);
    }, [position, playing]);
    useEffect(() => {
        if (!playing) return;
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
    }, [clip, playing]);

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
        const media = audio.current;
        if (!track || !media) return;
        if (!media.paused) { media.pause(); return; }
        if (media.currentTime < clip.start || media.currentTime >= clip.end - .03) media.currentTime = clip.start;
        claimAudioFocus('reels');
        media.play().catch(() => setError('Не удалось воспроизвести файл. Проверьте, открывается ли он в браузере.'));
    }

    async function render() {
        if (!track || renderAbort.current || fontLoading) return;
        audio.current?.pause();
        setError('');
        setDownload(null);
        const controller = new AbortController();
        renderAbort.current = controller;
        setExporting({ percent: 0, format: '' });
        try {
            const { exportReel } = await import('../../reels/exportReel');
            const { blob, extension } = await exportReel({ width, height, clip, settings, font: font.family || font.key,
                samples: track.samples, signal: controller.signal, onProgress: (percent, format) => setExporting({ percent, format }) });
            if (!controller.signal.aborted) setDownload({ url: URL.createObjectURL(blob),
                filename: `${fileStem(track.name)}-waveform-${width}x${height}.${extension}`,
                format: extension.toUpperCase(), bytes: blob.size });
        } catch (failure) {
            if (!controller.signal.aborted) setError(failure.message || 'Экспорт не завершился. Попробуйте снова.');
        } finally {
            renderAbort.current = null;
            if (mounted.current) setExporting(null);
        }
    }

    return <main className="rw">
        <header className="rw-header">
            <a className="rw-back" href="/?menu=1"><ArrowLeft size={17} aria-hidden="true" /> MUVS</a>
            <span className="rw-header-mark"><AudioLines size={18} aria-hidden="true" /> Reels Studio</span>
            <span className="rw-local">Работает в браузере</span>
        </header>
        <div className="rw-shell">
            <div className="rw-intro">
                <p className="rw-kicker"><Circle size={13} aria-hidden="true" /> Шаблон 01</p>
                <h1>Круговая волноформа</h1>
                <p>Соберите звуковое кольцо для рилса и скачайте его отдельным слоем на хромакее.</p>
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
                        <canvas ref={preview} aria-label={track ? 'Превью звукового кольца' : 'Демонстрация звукового кольца'} role="img" />
                        {guides && <div className="rw-guide" aria-hidden="true"><i /><i /><i /><i /></div>}
                    </div>
                    <div className="rw-transport">
                        <button type="button" aria-label={playing ? 'Пауза' : 'Воспроизвести'} disabled={!track || busy}
                            onClick={togglePreview}>{playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}</button>
                        <input type="range" aria-label="Позиция во фрагменте" min="0" max={clip.length || 1}
                            step=".01" value={position} onChange={e => scrub(Number(e.target.value))} disabled={!track || busy} />
                        <span>{formatSeconds(position)} <small>/ {formatSeconds(clip.length)}</small></span>
                    </div>
                </section>
                <section className="rw-controls" aria-label="Настройки шаблона">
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
                            <label className="rw-field">Шрифт<select value={font.key} disabled={fontLoading}
                                onChange={e => chooseFont([...fonts, ...localFonts].find(f => f.key === e.target.value))}>
                                {[...fonts, ...localFonts].map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
                            </select></label>
                            <label className="rw-field">Расположение<select value={settings.textLayout} onChange={e => edit('textLayout', e.target.value)}>
                                <option value="arc">По контуру</option><option value="straight">Прямо внутри</option>
                            </select></label>
                        </div>
                        <label className="rw-filefont" htmlFor={selection}>+ Свой шрифт
                            <input id={selection} className="rw-sr" aria-label="Добавить свой шрифт" type="file" disabled={fontLoading}
                                accept=".ttf,.otf,.woff,.woff2" onChange={e => {
                                    const file = e.target.files[0]; e.target.value = '';
                                    if (!file) return;
                                    if (file.size > 10 * 1024 * 1024) { setError('Шрифт должен быть меньше 10 МБ.'); return; }
                                    chooseFont({ key: 'Reel-Local-' + localFonts.length, label: fileStem(file.name) }, file);
                                }} />
                        </label>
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
                        </a> : <button type="button" className="rw-primary" disabled={!track || loading || fontLoading} onClick={render}>
                            <ArrowDownToLine size={18} aria-hidden="true" /> Рендер видео
                        </button>}
                        <p>{track ? 'Без звука и направляющих. Готовый слой для хромакея.' : 'Добавьте аудио, чтобы включить превью и экспорт.'}</p>
                    </div>
                </section>
            </div>
            <audio ref={audio} src={track?.url} preload="metadata" onTimeUpdate={updatePlayhead}
                onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
        </div>
    </main>;
}
