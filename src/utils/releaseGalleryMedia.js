const localVideo = /^\/uploads\/videos\/[a-z0-9][a-z0-9_-]*\.(?:mp4|webm)$/i;

export function releaseGalleryVideo(value) {
    if (typeof value !== 'string') return null;
    const input = value.trim();
    if (localVideo.test(input)) return { video: input, instagram: '' };
    try {
        const url = new URL(input);
        if (url.protocol !== 'https:' || url.port || url.username || url.password ||
            !['instagram.com', 'www.instagram.com'].includes(url.hostname) ||
            !/^\/(?:p|reel|tv)\/[\w-]+\/?$/.test(url.pathname)) return null;
        return { video: '', instagram: `https://www.instagram.com${url.pathname.replace(/\/$/, '')}/` };
    } catch {
        return null;
    }
}

export function releaseGalleryItems(gallery) {
    if (!Array.isArray(gallery)) return [];
    return gallery.flatMap((item, index) => {
        const image = typeof item === 'string' ? item.trim() : (typeof item?.image === 'string' ? item.image.trim() : '');
        const caption = item?.text ?? item?.caption;
        const media = releaseGalleryVideo(item?.videoUrl);
        if (!image && !media) return [];
        return [{ id: item?.id ?? index, image, caption: typeof caption === 'string' ? caption.trim() : '', ...media }];
    }).slice(0, 3);
}
