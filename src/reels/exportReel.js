import { reelPainter } from './reelCanvas.js';
import { framePlan } from './reelSettings.js';

export async function exportReel({ width, height, clip, settings, samples, font, signal, onProgress }) {
    const { BufferTarget, CanvasSource, Mp4OutputFormat, WebMOutputFormat, Output, Quality, canEncodeVideo } =
        await import('mediabunny');
    signal.throwIfAborted();
    const { fps, count } = framePlan(clip.length, settings.fps);
    const quality = new Quality({ bitrate: Math.round(12_000_000 * width * height / (1080 * 1920)) });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const paint = reelPainter(canvas, settings, samples, font);
    const formats = [
        { codec: 'avc', extension: 'mp4', format: Mp4OutputFormat },
        { codec: 'vp9', extension: 'webm', format: WebMOutputFormat },
        { codec: 'vp8', extension: 'webm', format: WebMOutputFormat },
    ];
    let supported = false;
    for (const { codec, extension, format } of formats) {
        if (!await canEncodeVideo(codec, { width, height, quality, frameRate: fps }).catch(() => false)) continue;
        signal.throwIfAborted();
        supported = true;
        const target = new BufferTarget();
        const output = new Output({ format: new format(), target });
        const source = new CanvasSource(canvas, { codec, quality, keyFrameInterval: 2 });
        output.addVideoTrack(source, { frameRate: fps });
        const cancel = () => { output.cancel().catch(() => {}); };
        signal.addEventListener('abort', cancel, { once: true });
        try {
            await output.start();
            for (let i = 0; i < count; i++) {
                signal.throwIfAborted();
                const time = i / fps;
                paint(clip.start + time, time);
                await source.add(time, 1 / fps);
                if (i % 6 === 0) {
                    onProgress(Math.floor(i / count * 98), extension);
                    await new Promise(resolve => setTimeout(resolve, 0));
                }
            }
            onProgress(99, extension);
            await output.finalize();
            signal.throwIfAborted();
            return { blob: new Blob([target.buffer], { type: `video/${extension}` }), extension };
        } catch {
            await output.cancel().catch(() => {});
            signal.throwIfAborted();
        } finally {
            signal.removeEventListener('abort', cancel);
        }
    }
    throw new Error(supported ? 'Не удалось собрать видео. Попробуйте меньшее разрешение.'
        : 'Этот браузер не умеет кодировать видео в выбранном размере. Откройте редактор в Chrome или Edge либо выберите 720×1280.');
}
