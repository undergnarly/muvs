import React, { useMemo, useState } from 'react';
import { useData } from '../../context/DataContext';
import Button from '../ui/Button';
import { FaCompactDisc, FaEdit, FaEye, FaEyeSlash, FaImages, FaPlus, FaSearch, FaTrash, FaUpload } from 'react-icons/fa';
import { compressImage, validateImageFile } from '../../utils/imageCompression';
import MediaGallery from './MediaGallery';
import './MusicManager.css';
import useAdminSave from '../../hooks/useAdminSave';
import AdminSaveFeedback from './AdminSaveFeedback';

const RELEASE_FONT_OPTIONS = [
    { value: '', label: 'Camera Tuner default' },
    { value: 'urbanist-regular', label: 'Urbanist Regular' },
    { value: 'urbanist-bold', label: 'Urbanist Bold' },
    { value: 'cat-schmalfette', label: 'CAT Schmalfette' },
    { value: 'deutsch-gothic', label: 'Deutsch Gothic' },
    { value: 'drei-fraktur', label: 'Drei Fraktur' },
    { value: 'yuliana', label: 'Yuliana' },
];

const normalizeReleaseSlug = (value = '') => value
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const MusicManager = () => {
    const { releases, updateData } = useData();
    const persistence = useAdminSave();
    const { saving, save } = persistence;
    const [editingItem, setEditingItem] = useState(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [uploadStatus, setUploadStatus] = useState('');
    const [imagePreview, setImagePreview] = useState(null);
    const [galleryOpen, setGalleryOpen] = useState(false);
    const [galleryTarget, setGalleryTarget] = useState(null);
    const [query, setQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [formError, setFormError] = useState('');

    // Initial State
    const initialForm = {
        artists: '',
        title: '',
        slug: '',
        active: true,
        titleFontSize: 'min(24vw, 120px)',
        artistFontSize: 'min(12vw, 60px)',
        title3dFont: '',
        artist3dFont: '',
        title3dSize: null,
        artist3dSize: null,
        titleGap: '0px',
        textTopPosition: '20%',
        parallaxStrength: 100, // Legacy support
        zoomOutMax: null,
        imageParallaxY: null,
        textParallaxY: null,
        releaseDate: '',
        order: 0,
        bpm: 0,
        coverImage: '',
        audioPreview: '',
        soundcloudUrl: '',
        soundcloudTrackUrl: '',
        bandcampUrl: '',
        description: '',
        descriptionRu: '',
        bassReactive: true,
        bassIntensity: 5,
        tracks: [],
        gallery: [],
        genres: []
    };
    const [formData, setFormData] = useState(initialForm);

    const handleEdit = (item) => {
        setEditingItem(item);
        setFormData({ ...initialForm, ...item, active: item.active !== false });
        setFormError('');
        setImagePreview(item.coverImage || null);
        setIsFormOpen(true);
    };

    const handleDelete = async (id) => {
        if (saving) return;
        if (window.confirm('Delete this release?')) {
            const updated = releases.filter(item => item.id !== id);
            await save(() => updateData('releases', updated));
        }
    };

    const handleToggleActive = async (item) => {
        if (saving) return;
        const updated = releases.map((release) => (
            release.id === item.id ? { ...release, active: release.active === false } : release
        ));
        await save(() => updateData('releases', updated));
    };

    const handleAddNew = () => {
        setEditingItem(null);
        setFormData(initialForm);
        setImagePreview(null);
        setUploadStatus('');
        setFormError('');
        setIsFormOpen(true);
    };

    const handleImageUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            setUploading(true);
            setUploadStatus('Validating image...');
            validateImageFile(file);

            setUploadStatus('Uploading to server (Server will optimize)...');

            // Upload directly without client-side compression to avoid double-loss
            const uploadForm = new FormData();
            uploadForm.append('image', file);

            const uploadRes = await fetch('/api/upload', {
                method: 'POST',
                body: uploadForm
            });

            if (!uploadRes.ok) throw new Error('Upload failed');

            const { url, size } = await uploadRes.json();

            setUploadStatus(`Upload complete! Size: ${size}`);
            setFormData({ ...formData, coverImage: url });
            setImagePreview(url); // Preview the remote URL

            setTimeout(() => setUploadStatus(''), 4000);
        } catch (error) {
            setUploadStatus('Error: ' + error.message);
            setTimeout(() => setUploadStatus(''), 3000);
        } finally {
            setUploading(false);
            e.target.value = '';
        }
    };

    const handleAudioUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        try {
            setUploading(true);
            setUploadStatus('Uploading audio...');

            // Upload audio file
            const uploadForm = new FormData();
            uploadForm.append('audio', file);

            const uploadRes = await fetch('/api/upload-audio', {
                method: 'POST',
                body: uploadForm
            });

            if (!uploadRes.ok) throw new Error('Audio upload failed');

            const { url } = await uploadRes.json();

            setUploadStatus('Audio uploaded!');
            setFormData({ ...formData, audioPreview: url });

            setTimeout(() => setUploadStatus(''), 2000);
        } catch (error) {
            setUploadStatus('Error: ' + error.message);
            setTimeout(() => setUploadStatus(''), 3000);
        } finally {
            setUploading(false);
            e.target.value = '';
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving || uploading) return;

        const slug = normalizeReleaseSlug(formData.slug);
        const duplicate = slug && releases.some((item) => (
            item.id !== editingItem?.id && normalizeReleaseSlug(item.slug || item.title) === slug
        ));
        if (duplicate) {
            setFormError(`Hashtag #${slug} is already used by another release.`);
            return;
        }

        // Basic optimization: Ensure tracks is an array if we messed with it
        const finalData = {
            ...formData,
            slug,
            active: formData.active !== false,
            // Ensure ID exists
            id: editingItem ? editingItem.id : Date.now()
        };

        const updated = editingItem ? releases.map(item => item.id === editingItem.id ? finalData : item) : [finalData, ...releases];
        if (await save(() => updateData('releases', updated))) setIsFormOpen(false);
    };

    const activeCount = releases.filter((item) => item.active !== false).length;
    const hiddenCount = releases.length - activeCount;
    const filteredReleases = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return [...releases]
            .filter((item) => {
                const isActive = item.active !== false;
                if (statusFilter === 'active' && !isActive) return false;
                if (statusFilter === 'hidden' && isActive) return false;
                if (!needle) return true;
                return `${item.title || ''} ${item.artists || ''} ${item.slug || ''}`.toLowerCase().includes(needle);
            })
            .sort((a, b) => (a.order || 0) - (b.order || 0));
    }, [query, releases, statusFilter]);

    // Helper to handle simple track list parsing (for now, just a text area backup or assume empty)
    // In a real advanced admin, we'd have a sub-list editor. 
    // For this MVP, we'll keep tracks as is or allow basic JSON edit if needed.

    return (
        <div className="music-admin-page" aria-busy={saving}>
            <AdminSaveFeedback {...persistence} />
            <div className="music-admin-header">
                <div>
                    <span className="music-admin-eyebrow">CONTENT / MUSIC</span>
                    <h1>Releases</h1>
                    <p>Create, organize and publish music releases.</p>
                </div>
                <Button variant="accent" onClick={handleAddNew} disabled={saving}>
                    <FaPlus style={{ marginRight: '8px' }} /> Add Release
                </Button>
            </div>

            <div className="music-admin-summary" aria-label="Release summary">
                <div><strong>{releases.length}</strong><span>All releases</span></div>
                <div><strong>{activeCount}</strong><span>Published</span></div>
                <div><strong>{hiddenCount}</strong><span>Hidden</span></div>
            </div>

            {isFormOpen && (
                <div style={formContainerStyle} className="music-admin-editor">
                    <div className="music-admin-editor-head">
                        <div>
                            <span>{editingItem ? 'EDIT RELEASE' : 'NEW RELEASE'}</span>
                            <h2>{editingItem ? (formData.title || 'Untitled release') : 'Release details'}</h2>
                        </div>
                        <label className="music-active-control">
                            <input
                                type="checkbox"
                                checked={formData.active !== false}
                                disabled={saving}
                                onChange={e => setFormData({ ...formData, active: e.target.checked })}
                            />
                            <span className="music-active-switch" aria-hidden="true" />
                            <span>
                                <strong>{formData.active !== false ? 'Active' : 'Hidden'}</strong>
                                <small>{formData.active !== false ? 'Visible on the website' : 'Only visible in admin'}</small>
                            </span>
                        </label>
                    </div>

                    <form onSubmit={handleSubmit} className="music-admin-form" inert={saving || undefined}>
                        <section className="music-form-section">
                            <div className="music-form-section-title">
                                <span>01</span>
                                <div><h3>Basic information</h3><p>The title and ordering shown on the website.</p></div>
                            </div>
                            <div className="music-field-grid music-field-grid-2">
                                <label className="music-field">
                                    <span>Artist</span>
                                    <input
                                        type="text"
                                        placeholder="Artist name"
                                        value={formData.artists || ''}
                                        onChange={e => setFormData({ ...formData, artists: e.target.value })}
                                        style={inputStyle}
                                    />
                                </label>
                                <label className="music-field">
                                    <span>Release title *</span>
                                    <input
                                        type="text"
                                        placeholder="Release title"
                                        value={formData.title}
                                        onChange={e => setFormData({ ...formData, title: e.target.value })}
                                        required
                                        style={inputStyle}
                                    />
                                </label>
                            </div>

                            <div className="music-field-grid music-field-grid-2">
                                <label className="music-field">
                                    <span>Release hashtag</span>
                                    <div className="music-hashtag-input">
                                        <span aria-hidden="true">#</span>
                                        <input
                                            type="text"
                                            placeholder="veiled"
                                            value={formData.slug || ''}
                                            onChange={e => {
                                                setFormError('');
                                                setFormData({ ...formData, slug: normalizeReleaseSlug(e.target.value) });
                                            }}
                                            style={inputStyle}
                                        />
                                    </div>
                                    <small>
                                        {formData.slug
                                            ? `${window.location.origin}/${normalizeReleaseSlug(formData.slug)}`
                                            : 'Leave empty to generate the link from the release title.'}
                                    </small>
                                </label>
                            </div>

                            {formError && <div className="music-form-error" role="alert">{formError}</div>}

                            <div className="music-field-grid music-field-grid-3">
                                <label className="music-field">
                                    <span>Release date *</span>
                                    <input type="text" placeholder="2026-07-13" value={formData.releaseDate} onChange={e => setFormData({ ...formData, releaseDate: e.target.value })} required style={inputStyle} />
                                </label>
                                <label className="music-field">
                                    <span>Sort order</span>
                                    <input type="number" placeholder="0" value={formData.order ?? ''} onChange={e => setFormData({ ...formData, order: parseInt(e.target.value, 10) || 0 })} style={inputStyle} />
                                </label>
                                <label className="music-field">
                                    <span>BPM</span>
                                    <input type="number" placeholder="160" value={formData.bpm || ''} onChange={e => setFormData({ ...formData, bpm: e.target.value })} style={inputStyle} />
                                </label>
                            </div>
                        </section>

                        {/* Bass Reactor Controls */}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', alignItems: 'center' }}>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                                <input
                                    type="checkbox"
                                    checked={formData.bassReactive !== false}
                                    onChange={e => setFormData({ ...formData, bassReactive: e.target.checked })}
                                />
                                Bass Reactive Effect
                            </label>
                            <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                Intensity: {formData.bassIntensity || 5}
                                <input
                                    type="range"
                                    min="1"
                                    max="10"
                                    value={formData.bassIntensity || 5}
                                    onChange={e => setFormData({ ...formData, bassIntensity: parseInt(e.target.value) })}
                                    style={{ flex: 1 }}
                                    disabled={formData.bassReactive === false}
                                />
                            </label>
                        </div>

                        <section className="music-form-section">
                            <div className="music-form-section-title">
                                <span>02</span>
                                <div><h3>3D typography</h3><p>Overrides the Camera Tuner typography for this release.</p></div>
                            </div>
                            <div className="music-field-grid music-field-grid-2">
                                <label className="music-field">
                                    <span>Release title font</span>
                                    <select
                                        value={formData.title3dFont || ''}
                                        onChange={e => setFormData({ ...formData, title3dFont: e.target.value })}
                                        style={inputStyle}
                                    >
                                        {RELEASE_FONT_OPTIONS.map(font => <option key={`title-${font.value}`} value={font.value}>{font.label}</option>)}
                                    </select>
                                </label>
                                <label className="music-field">
                                    <span>Release title size</span>
                                    <input
                                        type="number"
                                        min="0.1"
                                        max="3"
                                        step="0.02"
                                        placeholder="Camera Tuner default"
                                        value={formData.title3dSize ?? ''}
                                        onChange={e => setFormData({ ...formData, title3dSize: e.target.value === '' ? null : Number(e.target.value) })}
                                        style={inputStyle}
                                    />
                                </label>
                                <label className="music-field">
                                    <span>Artist font</span>
                                    <select
                                        value={formData.artist3dFont || ''}
                                        onChange={e => setFormData({ ...formData, artist3dFont: e.target.value })}
                                        style={inputStyle}
                                    >
                                        {RELEASE_FONT_OPTIONS.map(font => <option key={`artist-${font.value}`} value={font.value}>{font.label}</option>)}
                                    </select>
                                </label>
                                <label className="music-field">
                                    <span>Artist size</span>
                                    <input
                                        type="number"
                                        min="0.05"
                                        max="2"
                                        step="0.02"
                                        placeholder="Camera Tuner default"
                                        value={formData.artist3dSize ?? ''}
                                        onChange={e => setFormData({ ...formData, artist3dSize: e.target.value === '' ? null : Number(e.target.value) })}
                                        style={inputStyle}
                                    />
                                </label>
                            </div>
                            <p className="music-typography-note">Leave a font or size empty to inherit the current Camera Tuner value.</p>
                        </section>

                        <details className="music-legacy-settings">
                            <summary>Legacy page settings</summary>
                            <div className="music-field-grid music-field-grid-3">
                                <label className="music-field">
                                    <span>Title CSS size</span>
                                    <input type="text" value={formData.titleFontSize || ''} onChange={e => setFormData({ ...formData, titleFontSize: e.target.value })} style={inputStyle} />
                                </label>
                                <label className="music-field">
                                    <span>Artist CSS size</span>
                                    <input type="text" value={formData.artistFontSize || ''} onChange={e => setFormData({ ...formData, artistFontSize: e.target.value })} style={inputStyle} />
                                </label>
                                <label className="music-field">
                                    <span>Title gap</span>
                                    <input type="text" value={formData.titleGap || ''} onChange={e => setFormData({ ...formData, titleGap: e.target.value })} style={inputStyle} />
                                </label>
                            </div>
                        </details>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                            <input
                                type="text"
                                placeholder="Text Top Position (e.g. 20%, 15%, 25%)"
                                value={formData.textTopPosition || ''}
                                onChange={e => setFormData({ ...formData, textTopPosition: e.target.value })}
                                style={inputStyle}
                            />
                            <input
                                type="number"
                                placeholder="Parallax Strength (0-200, default 100)"
                                value={formData.parallaxStrength || ''}
                                onChange={e => setFormData({ ...formData, parallaxStrength: parseInt(e.target.value) || 100 })}
                                style={inputStyle}
                            />
                        </div>

                        {/* Animation Controls */}
                        <div style={{ padding: '16px', background: 'rgba(255,255,255,0.05)', borderRadius: '8px', marginBottom: '8px' }}>
                            <label style={{ display: 'block', marginBottom: '12px', color: 'var(--color-text-light)', fontSize: '14px', fontWeight: 'bold' }}>
                                Scroll Animation Settings
                            </label>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '4px', color: 'var(--color-text-dim)', fontSize: '12px' }}>
                                        Max Zoom Out (0.1 - 1.0)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.05"
                                        min="0.1"
                                        max="1.0"
                                        placeholder="Default"
                                        value={formData.zoomOutMax !== null ? formData.zoomOutMax : ''}
                                        onChange={e => setFormData({ ...formData, zoomOutMax: e.target.value ? parseFloat(e.target.value) : null })}
                                        style={inputStyle}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '4px', color: 'var(--color-text-dim)', fontSize: '12px' }}>
                                        Image Y Deviation (+/- px)
                                    </label>
                                    <input
                                        type="number"
                                        placeholder="Default"
                                        value={formData.imageParallaxY !== null ? formData.imageParallaxY : ''}
                                        onChange={e => setFormData({ ...formData, imageParallaxY: e.target.value ? parseInt(e.target.value) : null })}
                                        style={inputStyle}
                                    />
                                </div>
                                <div>
                                    <label style={{ display: 'block', marginBottom: '4px', color: 'var(--color-text-dim)', fontSize: '12px' }}>
                                        Text Y Deviation (+/- px)
                                    </label>
                                    <input
                                        type="number"
                                        placeholder="Default"
                                        value={formData.textParallaxY !== null ? formData.textParallaxY : ''}
                                        onChange={e => setFormData({ ...formData, textParallaxY: e.target.value ? parseInt(e.target.value) : null })}
                                        style={inputStyle}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Genres Section */}
                        <div style={{ marginBottom: '16px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--color-text-light)', fontSize: '14px' }}>
                                Genres / Tags
                            </label>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                                {formData.genres && formData.genres.map((genre, idx) => (
                                    <span key={idx} style={{
                                        background: 'rgba(204, 255, 0, 0.1)',
                                        color: 'var(--color-accent)',
                                        padding: '4px 8px',
                                        borderRadius: '4px',
                                        fontSize: '12px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px',
                                        border: '1px solid rgba(204, 255, 0, 0.3)'
                                    }}>
                                        {genre}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newGenres = formData.genres.filter((_, i) => i !== idx);
                                                setFormData({ ...formData, genres: newGenres });
                                            }}
                                            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: 0, display: 'flex' }}
                                        >
                                            &times;
                                        </button>
                                    </span>
                                ))}
                            </div>
                            <div style={{ display: 'flex', gap: '8px' }}>
                                <input
                                    type="text"
                                    placeholder="Add genre (e.g. Techno)"
                                    style={inputStyle}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            const val = e.target.value.trim();
                                            if (val && (!formData.genres || !formData.genres.includes(val))) {
                                                setFormData({
                                                    ...formData,
                                                    genres: [...(formData.genres || []), val]
                                                });
                                                e.target.value = '';
                                            }
                                        }
                                    }}
                                />
                                <Button type="button" variant="outline" onClick={(e) => {
                                    const input = e.target.previousSibling;
                                    const val = input.value.trim();
                                    if (val && (!formData.genres || !formData.genres.includes(val))) {
                                        setFormData({
                                            ...formData,
                                            genres: [...(formData.genres || []), val]
                                        });
                                        input.value = '';
                                    }
                                }}>Add</Button>
                            </div>
                        </div>

                        <div style={{ marginBottom: '16px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--color-text-light)', fontSize: '14px' }}>
                                Cover Image
                            </label>
                            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                                <div style={{ flex: 1 }}>
                                    <input
                                        type="file"
                                        accept="image/png,image/jpeg,image/webp"
                                        onChange={handleImageUpload}
                                        style={{ display: 'none' }}
                                        id="image-upload"
                                    />
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <label htmlFor="image-upload" style={uploadButtonStyle}>
                                            <FaUpload style={{ marginRight: '8px' }} />
                                            {uploading ? 'Uploading...' : 'Upload Image'}
                                        </label>
                                        <button type="button" onClick={() => { setGalleryTarget('cover'); setGalleryOpen(true); }} style={uploadButtonStyle}>
                                            <FaImages style={{ marginRight: '8px' }} /> Browse Gallery
                                        </button>
                                        {(imagePreview || formData.coverImage) && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormData({ ...formData, coverImage: '' });
                                                    setImagePreview(null);
                                                    setUploadStatus('');
                                                }}
                                                style={{ ...uploadButtonStyle, background: 'rgba(255, 85, 85, 0.1)', color: '#ff5555', borderColor: '#ff5555' }}
                                            >
                                                <FaTrash style={{ marginRight: '8px' }} />
                                                Remove
                                            </button>
                                        )}
                                    </div>
                                    {uploadStatus && (
                                        <div style={{
                                            fontSize: '12px',
                                            color: uploadStatus.includes('Error') ? '#ff5555' : 'var(--color-accent)',
                                            marginTop: '8px',
                                            fontWeight: '500'
                                        }}>
                                            {uploadStatus}
                                        </div>
                                    )}
                                    {!uploadStatus && (
                                        <div style={{ fontSize: '12px', color: 'var(--color-text-dim)', marginTop: '8px' }}>
                                            Max 10MB • Will be compressed to ~250KB
                                        </div>
                                    )}
                                </div>
                                {(imagePreview || formData.coverImage) && (
                                    <div style={{ width: '120px', height: '120px', borderRadius: '8px', overflow: 'hidden', border: '2px solid rgba(255,255,255,0.1)' }}>
                                        <img
                                            src={imagePreview || formData.coverImage}
                                            alt="Preview"
                                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Audio Preview Upload */}
                        <div style={{ marginBottom: '16px' }}>
                            <label style={{ display: 'block', marginBottom: '8px', color: 'var(--color-text-light)', fontSize: '14px' }}>
                                Audio Preview (30-60 sec highlight)
                            </label>
                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                                <input
                                    type="file"
                                    accept="audio/mp3,audio/mpeg,audio/wav"
                                    onChange={handleAudioUpload}
                                    style={{ display: 'none' }}
                                    id="audio-upload"
                                />
                                <label htmlFor="audio-upload" style={uploadButtonStyle}>
                                    <FaUpload style={{ marginRight: '8px' }} />
                                    {uploading ? 'Uploading...' : 'Upload Audio'}
                                </label>
                                {formData.audioPreview && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, audioPreview: '' })}
                                            style={{ ...uploadButtonStyle, background: 'rgba(255, 85, 85, 0.1)', color: '#ff5555', borderColor: '#ff5555' }}
                                        >
                                            <FaTrash style={{ marginRight: '8px' }} />
                                            Remove Audio
                                        </button>
                                        <audio controls src={formData.audioPreview} style={{ maxWidth: '300px' }} />
                                    </>
                                )}
                            </div>
                            {!formData.audioPreview && (
                                <div style={{ fontSize: '12px', color: 'var(--color-text-dim)', marginTop: '8px' }}>
                                    MP3 or WAV • Recommended: 30-60 seconds
                                </div>
                            )}
                        </div>

                        <textarea
                            placeholder="Description (English, supports HTML)"
                            aria-label="Release description in English"
                            value={formData.description || ''}
                            onChange={e => setFormData({ ...formData, description: e.target.value })}
                            rows={4}
                            style={{ ...inputStyle, resize: 'vertical' }}
                        />
                        <textarea
                            placeholder="Описание релиза (русский, поддерживает HTML)"
                            aria-label="Описание релиза на русском"
                            value={formData.descriptionRu || ''}
                            onChange={e => setFormData({ ...formData, descriptionRu: e.target.value })}
                            rows={4}
                            style={{ ...inputStyle, resize: 'vertical' }}
                        />
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                            <input
                                type="text"
                                placeholder="SoundCloud Playlist URL"
                                value={formData.soundcloudUrl}
                                onChange={e => setFormData({ ...formData, soundcloudUrl: e.target.value })}
                                style={inputStyle}
                            />
                            <input
                                type="text"
                                placeholder="SoundCloud Track URL"
                                value={formData.soundcloudTrackUrl || ''}
                                onChange={e => setFormData({ ...formData, soundcloudTrackUrl: e.target.value })}
                                style={inputStyle}
                            />
                            <input
                                type="text"
                                placeholder="Bandcamp URL"
                                value={formData.bandcampUrl}
                                onChange={e => setFormData({ ...formData, bandcampUrl: e.target.value })}
                                style={inputStyle}
                            />
                        </div>

                        {/* Gallery Section */}
                        <div style={{ marginTop: '24px', padding: '20px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                <h4 style={{ color: 'var(--color-text-light)', fontSize: '16px', margin: 0 }}>Карточки релиза</h4>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const newGalleryItem = { id: Date.now(), image: '', text: '', videoUrl: '' };
                                        setFormData({ ...formData, gallery: [...(formData.gallery || []), newGalleryItem] });
                                    }}
                                    style={{
                                        background: 'rgba(204, 255, 0, 0.1)',
                                        border: '1px solid var(--color-accent)',
                                        borderRadius: '6px',
                                        color: 'var(--color-accent)',
                                        padding: '8px 16px',
                                        cursor: 'pointer',
                                        fontSize: '14px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    <FaPlus /> Добавить карточку
                                </button>
                            </div>
                            {formData.gallery && formData.gallery.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                    {formData.gallery.map((item, index) => (
                                        <div key={item.id || index} style={{ padding: '16px', background: 'rgba(0,0,0,0.3)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                                                <div style={{ flex: 1 }}>
                                                    <input
                                                        type="file"
                                                        accept="image/png,image/jpeg,image/webp"
                                                        onChange={async (e) => {
                                                            const file = e.target.files[0];
                                                            if (!file) return;
                                                            try {
                                                                setUploading(true);
                                                                setUploadStatus(`Uploading image ${index + 1}...`);
                                                                validateImageFile(file);
                                                                const compressedBase64 = await compressImage(file, 250);
                                                                const response = await fetch(compressedBase64);
                                                                const blob = await response.blob();
                                                                const uploadForm = new FormData();
                                                                const ext = file.type === 'image/png' ? 'png' : 'jpg';
                                                                uploadForm.append('image', blob, `upload.${ext}`);
                                                                const uploadRes = await fetch('/api/upload', {
                                                                    method: 'POST',
                                                                    body: uploadForm
                                                                });
                                                                if (!uploadRes.ok) throw new Error('Upload failed');
                                                                const { url } = await uploadRes.json();
                                                                const updatedGallery = [...formData.gallery];
                                                                updatedGallery[index] = { ...item, image: url };
                                                                setFormData({ ...formData, gallery: updatedGallery });
                                                                setUploadStatus('Upload complete!');
                                                                setTimeout(() => setUploadStatus(''), 2000);
                                                            } catch (error) {
                                                                setUploadStatus('Error: ' + error.message);
                                                                setTimeout(() => setUploadStatus(''), 3000);
                                                            } finally {
                                                                setUploading(false);
                                                                e.target.value = '';
                                                            }
                                                        }}
                                                        style={{ display: 'none' }}
                                                        id={`gallery-upload-${index}`}
                                                    />
                                                    <label htmlFor={`gallery-upload-${index}`} style={{
                                                        ...uploadButtonStyle,
                                                        display: 'inline-flex',
                                                        fontSize: '12px',
                                                        padding: '8px 16px'
                                                    }}>
                                                        <FaUpload style={{ marginRight: '6px' }} />
                                                        {item.image ? 'Change Image' : 'Upload Image'}
                                                    </label>
                                                    <button type="button" onClick={() => { setGalleryTarget({ type: 'gallery', index }); setGalleryOpen(true); }} style={{ ...uploadButtonStyle, display: 'inline-flex', fontSize: '12px', padding: '8px 16px' }}>
                                                        <FaImages style={{ marginRight: '6px' }} /> Browse
                                                    </button>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const updatedGallery = formData.gallery.filter((_, i) => i !== index);
                                                        setFormData({ ...formData, gallery: updatedGallery });
                                                    }}
                                                    style={{
                                                        background: 'transparent',
                                                        border: 'none',
                                                        color: '#ff5555',
                                                        cursor: 'pointer',
                                                        fontSize: '16px',
                                                        padding: '8px'
                                                    }}
                                                >
                                                    <FaTrash />
                                                </button>
                                            </div>
                                            {item.image && (
                                                <div style={{ marginBottom: '12px' }}>
                                                    <img src={item.image} alt={`Gallery ${index + 1}`} style={{ width: '100%', maxWidth: '200px', height: 'auto', borderRadius: '8px', border: '2px solid rgba(255,255,255,0.1)' }} />
                                                </div>
                                            )}
                                            <input
                                                type="text"
                                                placeholder="Подпись к карточке"
                                                aria-label={`Подпись к карточке ${index + 1}`}
                                                value={item.text || ''}
                                                onChange={e => {
                                                    const updatedGallery = [...formData.gallery];
                                                    updatedGallery[index] = { ...item, text: e.target.value };
                                                    setFormData({ ...formData, gallery: updatedGallery });
                                                }}
                                                style={inputStyle}
                                            />
                                            <label htmlFor={`gallery-video-${index}`} style={{ display: 'block', margin: '12px 0 4px' }}>
                                                Видео карточки {index + 1}
                                            </label>
                                            <input
                                                id={`gallery-video-${index}`}
                                                type="text"
                                                placeholder="/uploads/videos/clip.mp4 или ссылка на Instagram"
                                                value={item.videoUrl || ''}
                                                onChange={e => {
                                                    const updatedGallery = [...formData.gallery];
                                                    updatedGallery[index] = { ...item, videoUrl: e.target.value };
                                                    setFormData({ ...formData, gallery: updatedGallery });
                                                }}
                                                style={inputStyle}
                                            />
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div style={{ textAlign: 'center', padding: '20px', color: 'var(--color-text-dim)', fontSize: '14px' }}>
                                    Карточек пока нет. Добавь превью, подпись и видео — пустые карточки не появятся на странице.
                                </div>
                            )}
                        </div>

                        {/* Tracklist Section */}
                        <div style={{ marginTop: '24px', padding: '20px', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                <h4 style={{ color: 'var(--color-text-light)', fontSize: '16px', margin: 0 }}>Tracklist</h4>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const newTrack = { id: Date.now(), title: '', duration: '' };
                                        setFormData({ ...formData, tracks: [...(formData.tracks || []), newTrack] });
                                    }}
                                    style={{
                                        background: 'rgba(204, 255, 0, 0.1)',
                                        border: '1px solid var(--color-accent)',
                                        borderRadius: '6px',
                                        color: 'var(--color-accent)',
                                        padding: '8px 16px',
                                        cursor: 'pointer',
                                        fontSize: '14px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    <FaPlus /> Add Track
                                </button>
                            </div>
                            {formData.tracks && formData.tracks.length > 0 ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                    {formData.tracks.map((track, index) => (
                                        <div key={track.id || index} style={{ padding: '12px', background: 'rgba(0,0,0,0.25)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
                                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 130px 40px', gap: '12px', alignItems: 'center', marginBottom: '10px' }}>
                                                <input
                                                    type="text"
                                                    placeholder={`Track ${index + 1} title`}
                                                    value={track.title || ''}
                                                    onChange={e => {
                                                        const updatedTracks = [...formData.tracks];
                                                        updatedTracks[index] = { ...track, title: e.target.value };
                                                        setFormData({ ...formData, tracks: updatedTracks });
                                                    }}
                                                    style={inputStyle}
                                                />
                                                <input
                                                    type="text"
                                                    placeholder="Duration"
                                                    value={track.duration || ''}
                                                    onChange={e => {
                                                        const updatedTracks = [...formData.tracks];
                                                        updatedTracks[index] = { ...track, duration: e.target.value };
                                                        setFormData({ ...formData, tracks: updatedTracks });
                                                    }}
                                                    style={inputStyle}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const updatedTracks = formData.tracks.filter((_, i) => i !== index);
                                                        setFormData({ ...formData, tracks: updatedTracks });
                                                    }}
                                                    style={{
                                                        background: 'transparent',
                                                        border: 'none',
                                                        color: '#ff5555',
                                                        cursor: 'pointer',
                                                        fontSize: '16px',
                                                        padding: '8px'
                                                    }}
                                                >
                                                    <FaTrash />
                                                </button>
                                            </div>
                                            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                <input
                                                    type="file"
                                                    accept="audio/mp3,audio/mpeg,audio/wav,audio/ogg,audio/webm"
                                                    style={{ display: 'none' }}
                                                    id={`track-audio-${index}`}
                                                    onChange={async (e) => {
                                                        const file = e.target.files[0];
                                                        if (!file) return;
                                                        try {
                                                            setUploading(true);
                                                            setUploadStatus(`Uploading track ${index + 1}...`);
                                                            const uploadForm = new FormData();
                                                            uploadForm.append('audio', file);
                                                            const uploadRes = await fetch('/api/upload-audio', { method: 'POST', body: uploadForm });
                                                            if (!uploadRes.ok) throw new Error('Audio upload failed');
                                                            const { url } = await uploadRes.json();
                                                            const updatedTracks = [...formData.tracks];
                                                            updatedTracks[index] = { ...track, audioFile: url };
                                                            setFormData({ ...formData, tracks: updatedTracks });
                                                            setUploadStatus('Audio uploaded!');
                                                            setTimeout(() => setUploadStatus(''), 2000);
                                                        } catch (error) {
                                                            setUploadStatus('Error: ' + error.message);
                                                            setTimeout(() => setUploadStatus(''), 3000);
                                                        } finally {
                                                            setUploading(false);
                                                            e.target.value = '';
                                                        }
                                                    }}
                                                />
                                                <label htmlFor={`track-audio-${index}`} style={{ ...uploadButtonStyle, fontSize: '12px', padding: '8px 14px' }}>
                                                    <FaUpload style={{ marginRight: '6px' }} />
                                                    {track.audioFile ? 'Replace audio' : 'Upload audio (30s)'}
                                                </label>
                                                {track.audioFile && (
                                                    <>
                                                        <audio controls src={track.audioFile} style={{ height: '32px', maxWidth: '260px' }} />
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const updatedTracks = [...formData.tracks];
                                                                updatedTracks[index] = { ...track, audioFile: '' };
                                                                setFormData({ ...formData, tracks: updatedTracks });
                                                            }}
                                                            style={{ background: 'transparent', border: 'none', color: '#ff5555', cursor: 'pointer', fontSize: '12px', padding: '6px 10px' }}
                                                        >
                                                            <FaTrash style={{ marginRight: '4px' }} /> Remove
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div style={{ textAlign: 'center', padding: '20px', color: 'var(--color-text-dim)', fontSize: '14px' }}>
                                    No tracks added yet. Click "Add Track" to start.
                                </div>
                            )}
                        </div>

                        <div className="music-form-actions">
                            <Button variant="outline" type="button" onClick={() => setIsFormOpen(false)} disabled={saving}>Cancel</Button>
                            <Button variant="accent" type="submit" disabled={saving || uploading}>{saving ? 'Saving…' : 'Save Release'}</Button>
                        </div>
                    </form>
                </div>
            )}

            <div className="music-admin-list-panel">
                <div className="music-admin-toolbar">
                    <label className="music-admin-search">
                        <FaSearch aria-hidden="true" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title or artist" aria-label="Search releases" />
                    </label>
                    <div className="music-status-filter" aria-label="Filter releases by status">
                        {[
                            ['all', 'All'],
                            ['active', 'Published'],
                            ['hidden', 'Hidden'],
                        ].map(([value, label]) => (
                            <button key={value} className={statusFilter === value ? 'active' : ''} onClick={() => setStatusFilter(value)}>{label}</button>
                        ))}
                    </div>
                </div>

                <div className="music-release-list">
                    {filteredReleases.map(item => {
                        const isActive = item.active !== false;
                        const releaseSlug = normalizeReleaseSlug(item.slug || item.title);
                        return (
                            <article key={item.id} className={`music-release-row${isActive ? '' : ' is-hidden'}`}>
                                <div className="music-release-cover">
                                    {item.coverImage ? <img src={item.coverImage} alt="" /> : <FaCompactDisc aria-hidden="true" />}
                                </div>
                                <div className="music-release-main">
                                    <div className="music-release-title-line">
                                        <h3>{item.title || 'Untitled release'}</h3>
                                        <span className={`music-status-badge ${isActive ? 'is-active' : 'is-hidden'}`}>{isActive ? 'Published' : 'Hidden'}</span>
                                    </div>
                                    <p>{item.artists || 'No artist specified'}</p>
                                    <div className="music-release-meta">
                                        <span>{item.releaseDate || 'No date'}</span>
                                        <span>{item.tracks?.length || 0} tracks</span>
                                        <span>Order {item.order || 0}</span>
                                        {releaseSlug && (
                                            <a href={`/${releaseSlug}`} target="_blank" rel="noreferrer">/{releaseSlug}</a>
                                        )}
                                    </div>
                                </div>
                                <div className="music-release-actions">
                                    <button className="music-icon-action" onClick={() => handleToggleActive(item)} disabled={saving} aria-label={isActive ? 'Hide release' : 'Publish release'} title={isActive ? 'Hide release' : 'Publish release'}>
                                        {isActive ? <FaEye /> : <FaEyeSlash />}
                                    </button>
                                    <button className="music-icon-action" onClick={() => handleEdit(item)} disabled={saving} aria-label="Edit release" title="Edit release"><FaEdit /></button>
                                    <button className="music-icon-action is-danger" onClick={() => handleDelete(item.id)} disabled={saving} aria-label="Delete release" title="Delete release"><FaTrash /></button>
                                </div>
                            </article>
                        );
                    })}
                    {filteredReleases.length === 0 && (
                        <div className="music-admin-empty">
                            <FaCompactDisc />
                            <strong>No releases found</strong>
                            <span>Change the search or status filter.</span>
                        </div>
                    )}
                </div>
            </div>
            <MediaGallery
                isOpen={galleryOpen}
                onClose={() => setGalleryOpen(false)}
                onSelect={(url) => {
                    if (galleryTarget === 'cover') {
                        setFormData(prev => ({ ...prev, coverImage: url }));
                        setImagePreview(url);
                    } else if (galleryTarget && galleryTarget.type === 'gallery') {
                        const idx = galleryTarget.index;
                        setFormData(prev => {
                            const updated = [...prev.gallery];
                            updated[idx] = { ...updated[idx], image: url };
                            return { ...prev, gallery: updated };
                        });
                    }
                }}
            />
        </div >
    );
};

const formContainerStyle = {
    marginBottom: '32px',
    padding: '24px',
    background: 'rgba(255,255,255,0.05)',
    borderRadius: '12px',
    border: '1px solid rgba(255,255,255,0.1)'
};

const inputStyle = {
    padding: '12px',
    background: 'rgba(0,0,0,0.3)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '8px',
    color: 'white',
    outline: 'none',
    width: '100%'
};

const uploadButtonStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    padding: '12px 20px',
    background: 'rgba(204, 255, 0, 0.1)',
    border: '1px solid var(--color-accent)',
    borderRadius: '8px',
    color: 'var(--color-accent)',
    cursor: 'pointer',
    fontSize: '14px',
    fontWeight: '500',
    transition: 'all 0.2s',
    ':hover': {
        background: 'rgba(204, 255, 0, 0.2)'
    }
};

export default MusicManager;
