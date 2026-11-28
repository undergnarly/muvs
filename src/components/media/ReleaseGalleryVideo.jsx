import { useId, useLayoutEffect, useRef, useState } from 'react';
import './ReleaseGalleryVideo.css';

export default function ReleaseGalleryVideo({ clip, ru, onClose }) {
    const dialogRef = useRef(null);
    const headingId = useId();
    const [mediaError, setMediaError] = useState(false);

    useLayoutEffect(() => {
        const dialog = dialogRef.current;
        const trigger = document.activeElement;
        dialog.showModal();
        return () => {
            if (dialog.open) dialog.close();
            if (trigger?.isConnected) trigger.focus({ preventScroll: true });
        };
    }, []);

    return (
        <dialog
            ref={dialogRef}
            className="release-video-dialog"
            aria-labelledby={headingId}
            onCancel={(event) => { event.preventDefault(); onClose(); }}
        >
            <button className="release-video-close" type="button" autoFocus onClick={onClose}
                aria-label={ru ? 'Закрыть видео' : 'Close video'}>
                <span aria-hidden="true">×</span>
            </button>
            {clip.video ? (
                <video className="release-video-media" src={clip.video} poster={clip.image || undefined}
                    controls playsInline preload="metadata" onError={() => setMediaError(true)}
                    aria-label={clip.caption || (ru ? 'Видео релиза' : 'Release video')} />
            ) : clip.image ? (
                <img className="release-video-media" src={clip.image} alt="" />
            ) : null}
            <h2 id={headingId}>{clip.caption || (ru ? 'Видео релиза' : 'Release video')}</h2>
            {clip.instagram && (
                <a href={clip.instagram} target="_blank" rel="noopener noreferrer">
                    {ru ? 'Смотреть в Instagram' : 'Watch on Instagram'}
                </a>
            )}
            {mediaError && (
                <p role="alert">
                    {ru ? 'Не удалось воспроизвести видео. ' : 'The video could not play. '}
                    <a href={clip.video} target="_blank" rel="noopener noreferrer">{ru ? 'Открыть файл' : 'Open video file'}</a>
                </p>
            )}
        </dialog>
    );
}
