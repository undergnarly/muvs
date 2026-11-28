import assert from 'node:assert/strict';
import test from 'node:test';
import { releaseGalleryVideo, releaseGalleryItems } from './releaseGalleryMedia.js';

test('native clips must be first-party uploads; Instagram retains only the public post permalink', () => {
    assert.deepEqual(releaseGalleryVideo('/uploads/videos/veiled-showcase.mp4'), { video: '/uploads/videos/veiled-showcase.mp4', instagram: '' });
    assert.deepEqual(releaseGalleryVideo('https://instagram.com/reel/Abcd_9/?igsh=tracking'), { video: '', instagram: 'https://www.instagram.com/reel/Abcd_9/' });
    for (const value of ['http://instagram.com/reel/Abcd/', 'https://instagram.com.evil.test/reel/Abcd/', 'https://unrelated.test/clip.mp4', '/uploads/videos/../clip.mp4', '/uploads/videos/example.mp4?token=private', 'javascript:alert(1)']) {
        assert.equal(releaseGalleryVideo(value), null);
    }
});

test('old photo entries still work and empty cards are not displayed', () => {
    const cards = releaseGalleryItems([
        '', { text: 'Unattached' }, '/uploads/photo.webp',
        { id: 12, image: '/uploads/frame.webp', text: 'Oud 2810', videoUrl: '/uploads/videos/oud.mp4' },
        { id: 13, videoUrl: 'https://www.instagram.com/p/Abcd_9/' },
        '/uploads/fourth.webp',
    ]);
    assert.deepEqual(cards.map(({ image }) => image), ['/uploads/photo.webp', '/uploads/frame.webp', '']);
    assert.deepEqual(cards.map(({ caption }) => caption), ['', 'Oud 2810', '']);
    assert.equal(cards[1].video, '/uploads/videos/oud.mp4');
    assert.deepEqual(releaseGalleryItems(null), []);
});
