import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Text, useTexture } from '@react-three/drei';
import { AnimatePresence, motion } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import Header from '../layout/Header';
import SceneGrainient from './SceneGrainient';
import WorldDust from './WorldDust';
import FilmLeakOverlay from '../layout/FilmLeakOverlay';
import { beginSceneMotion, cancelSceneMotion, reportSceneMotionPose } from '../../utils/sceneMotion';
import { createHandheldCamera } from '../../utils/handheldCamera';
import { normalizeVisualEffects } from '../../utils/visualEffects';
import { sceneDampingAlpha, sceneMotionDelta, sceneTransitionDuration } from '../../utils/visualMotionTiming';
import { startSettlingFrame } from '../../utils/settlingFrame';
import { initialSectionApproached, sectionApproachReducer } from '../../utils/sectionApproach';
import { keyboardSeek } from '../../utils/playerSeek';
import { scenePublicPath } from '../../utils/scenePublicPath';
import { sampleSceneCameraStops as sampleStops } from '../../utils/sceneCameraStops';
import { readingStops } from '../../utils/readingCamera';
import { phoneTextFitScale } from '../../utils/phoneTextFit';
import { projectLabels } from '../../utils/projectLabels';
import { getSpriteShadowMaskBounds } from '../../utils/spriteShadow';
import { observeAtmosphereMotion } from '../../utils/atmosphere';
import { albumSession, claimAudioFocus, onAudioFocus } from '../../audio/albumSession';
import ReleaseGalleryVideo from '../media/ReleaseGalleryVideo';
import { releaseGalleryItems } from '../../utils/releaseGalleryMedia';
import { CYRILLIC_DISPLAY, localizedField, russianMenuCaptions, sceneFont } from '../../utils/siteLanguage';
import { useSiteLanguage } from '../../utils/useSiteLanguage';
import ArtworkMaterial from '../media/ArtworkMaterial';
import SpriteShadow from '../media/SpriteShadow';
import { resolveRadioShadow } from '../../utils/radioShadows';
import { useData } from '../../context/DataContext';
import { ROUTES } from '../../utils/constants';
import { sanitizeCaptionHtml } from '../../utils/captionRichText';
import { sanitizeRichHtml } from '../../utils/safeHtml';
import { preloadImage, useProgressiveTexture } from '../../hooks/useProgressiveTexture';
import { useObjectVideoTexture } from '../../hooks/useObjectVideoTexture';
import { getObjectPosterSrc } from '../../data/objectLoops';
import { MENU_ARTWORK, getObjectFallbackSrc } from '../../data/menuArtwork';
import { RADIO_MENU_CAPTION, RADIO_STATIONS } from '../../data/radio';
import { markMenuArtworkRendered } from '../../utils/menuStartup';
import { getStartupDiveProgress } from '../../utils/startupDive';
import { applyStartupDivePose } from '../../utils/startupDivePose';
import { createCenteredCameraFrame, sampleCenteredHubFrame, sampleCenteredFlatFrame, captureHubTravelLane, hubCameraLane, rebaseHiddenHubLane } from '../../utils/centeredSectionCamera';
import { FONT_REGULAR, FONT_BOLD } from '../../data/menuFonts';
import {
    RingMenu, HUB_ITEMS, HUB_SPACING, HUB_RETURN_KEY, DEFAULT_HUB,
    hubMod, hubDisplayIndex, hubSmoothstep, hubMenuPose, hubCameraDistance, lerpPose,
} from './RingMenu';
import { ProjectDock } from './ProjectDock';
import { Enquiry } from './Enquiry';
import { measure } from '../../utils/audience';
import { visibleMix, visibleProject } from '../../utils/portfolio';
import './HomeNewPage.css';

const hubActionRu = Object.freeze({ music: 'К МУЗЫКЕ', mixes: 'К МИКСАМ', code: 'ОТКРЫТЬ КОД', about: 'ОБО МНЕ', radio: 'К РАДИО' });

const stripHtml = (html) =>
    (html || '')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&mdash;/g, '—')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

const RELEASE_SPACING = 14;
const ownsSceneGesture = event => !document.querySelector('.staggered-menu-panel[aria-hidden="false"]')
    && !document.querySelector('.release-video-dialog[open], .project-dialog[open], .game-dissolve')
    && !event.target?.closest?.('.game-invite, .mix-list ol')
    && !event.target?.closest?.('.hn-player, .ap-wrap, input, textarea, select, [contenteditable], [role="slider"], .release-gallery-play');
// Matches body font-family (Urbanist). Same family at multiple weights so
// drei Text renders with the same look as DOM elements.
const FONT_HANDWRITTEN = '/fonts/yuliana.ttf';
const RELEASE_FONT_OPTIONS = [
    { value: 'urbanist-regular', label: 'Urbanist Regular', url: FONT_REGULAR },
    { value: 'urbanist-bold', label: 'Urbanist Bold', url: FONT_BOLD },
    { value: 'cat-schmalfette', label: 'CAT Schmalfette', url: '/fonts/cat-schmalfette.ttf' },
    { value: 'deutsch-gothic', label: 'Deutsch Gothic', url: '/fonts/deutsch-gothic.otf' },
    { value: 'drei-fraktur', label: 'Drei Fraktur', url: '/fonts/drei-fraktur.ttf' },
    { value: 'yuliana', label: 'Yuliana', url: FONT_HANDWRITTEN },
];

const releaseFontUrl = (value, fallback) => (
    RELEASE_FONT_OPTIONS.find((font) => font.value === value)?.url || fallback
);

const releaseTextSize = (value, fallback) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const DEFAULT_STOPS = [
    { pos: { x: 0,    y: 3.0,  z: 7.0  }, look: { x: 0,    y:  2.6, z: 0.0  }, fov: 46  },
    { pos: { x: 0,    y: 5.2,  z: 10.3 }, look: { x: 0,    y: -0.2, z: 9.7  }, fov: 113 },
    { pos: { x: -7.6, y: 8.8,  z: 30.0 }, look: { x: -0.7, y:  1.6, z: 19.6 }, fov: 26  },
    { pos: { x: 2.7,  y: 15.4, z: 30.0 }, look: { x: -5.3, y:  0.1, z: 11.4 }, fov: 27  },
];

const DEFAULT_BILLBOARD = {
    coverSize: 3,
    coverY: 0.25,
    titleY: 1.15,
    titleZ: -3,
    titleSize: 0.72,
    titleFont: 'urbanist-bold',
    artistY: 1.6,
    artistZ: -3,
    artistSize: 0.26,
    artistFont: 'urbanist-regular',
};

const DEFAULT_STACK = {
    pos: { x: 0.4, y: -0.05, z: 17.5 },
    boxSize: 0.7,
    gap: 0.04,
};

const DEFAULT_SUPPORT = {
    pos: { x: 0.2, y: 0.1, z: 18.6 },
    fontSize: 0.7,
    metaSize: 0.18,
};

const DEFAULT_TV = {
    pos: { x: 0, y: 2.85, z: 0.05 },
    scale: 4.5,
    screen: { x0: 0.234, x1: 0.712, y0: 0.314, y1: 0.686 },
    iframeShift: { x: 0, y: 0, z: 0 },
    iframeScale: 40,
    playStop0Z: 5.6,
};

const DEFAULT_CODE_CAPTION = {
    pos: { x: 0, y: 0.025, z: -1.5 },
    tilt: 12,
    rotation: 0,
    scale: 5,
    width: 360,
    fontSize: 14,
    lineHeight: 1.25,
    letterSpacing: 0.08,
    maxHeight: 5,
};

const DEFAULT_CFG = {
    stops: DEFAULT_STOPS,
    floorTextZ: 7.3,
    photoZ: 5.8,
    fogNear: 14,
    fogFar: 32,
    billboard: DEFAULT_BILLBOARD,
    stack: DEFAULT_STACK,
    support: DEFAULT_SUPPORT,
    tv: DEFAULT_TV,
    codeCaption: DEFAULT_CODE_CAPTION,
    hub: DEFAULT_HUB,
};

// Receivers include a tall antenna and need their own authored framing, not a
// release/CD preset. Owner-saved Radio/item presets can still override this.
const DEFAULT_RADIO_CFG = {
    ...DEFAULT_CFG,
    stops: [{ pos: { x: 0, y: 3, z: 7 }, look: { x: 0, y: 2.6, z: -10.7 }, fov: 56 }],
    billboard: { ...DEFAULT_BILLBOARD, coverSize: 2.55, coverY: -0.05,
        titleY: 2.1, titleZ: -1.55, artistY: 2.65, artistZ: -1.55 },
    codeCaption: { ...DEFAULT_CODE_CAPTION, pos: { x: 0, y: .25, z: -2.55 },
        tilt: 65, fontSize: 18, lineHeight: 1.35, letterSpacing: 0, maxHeight: 23.5 },
};

const PLATFORMS = [
    { key: 'spotify',    label: 'SPOTIFY',    color: '#1ed760', urlField: 'spotifyUrl' },
    { key: 'soundcloud', label: 'SOUNDCLOUD', color: '#ff5500', urlField: 'soundcloudUrl' },
    { key: 'bandcamp',   label: 'BANDCAMP',   color: '#629aa9', urlField: 'bandcampUrl' },
    { key: 'youtube',    label: 'YOUTUBE',    color: '#ff0000', urlField: 'youtubeUrl' },
    { key: 'telegram',   label: 'TELEGRAM',   color: '#229ed9', urlField: 'telegramUrl' },
];

// Simple Icons (CC0) paths, 24x24 viewBox.
const LOGO_PATHS = {
    spotify: 'M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.84-.179-.94-.6-.12-.421.18-.78.6-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.282 1.08zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141 4.32-1.32 9.84-.66 13.5 1.621.42.18.6.78.241 1.2zm.122-3.36C15 8.821 8.7 8.58 5.16 9.78c-.6.18-1.2-.18-1.38-.72-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.42 1.56-.299.421-1.02.599-1.559.3z',
    soundcloud: 'M0 16.5h1.5v-7.5H0V16.5zm3-7.5v7.5h1.5v-7.5H3zm3 0v7.5h1.5v-7.5H6zm3-3v10.5h1.5V6H9zm3 1.5v9h1.5v-9H12zm3-1.5v10.5h1.5V6H15zm3 1.5v9h1.5v-9H18zM21 9c-.51 0-1.005.083-1.469.236A8.24 8.24 0 0 0 12 5.25v11.25h9c1.658 0 3-1.343 3-3s-1.342-3-3-3z',
    bandcamp: 'M0 18.75l7.437-13.5H24l-7.438 13.5H0z',
    youtube: 'M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z',
    telegram: 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z',
};

const logoTexCache = new Map();

const buildLogoTexture = (key, color) => {
    const cacheKey = `${key}|${color}`;
    if (logoTexCache.has(cacheKey)) return logoTexCache.get(cacheKey);
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
    const path = LOGO_PATHS[key];
    if (path) {
        const pad = size * 0.18;
        const inner = size - pad * 2;
        const scale = inner / 24;
        ctx.save();
        ctx.translate(pad, pad);
        ctx.scale(scale, scale);
        ctx.fillStyle = '#ffffff';
        ctx.fill(new Path2D(path));
        ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    logoTexCache.set(cacheKey, tex);
    return tex;
};

const CFG_STORAGE_KEY = 'muvs:home-new:cfg:v1';
const HUB_IN_CANVAS = new Set(['music', 'mixes', 'code', 'about', 'radio']);
const HUB_SECTION_CONFIG_KEYS = {
    music: 'musicNewConfig',
    mixes: 'mixesNewConfig',
    code: 'codeNewConfig',
    about: 'aboutNewConfig',
    radio: 'radioNewConfig',
};
const SECTION_SWIPE_TARGETS = {
    music: 'RELEASE',
    about: 'ABOUT',
    code: 'PROJECT',
    mixes: 'MIX',
    radio: 'RADIO',
};
const hubDynamicEase = (t) => hubSmoothstep(hubSmoothstep(t));

const toSlug = (r) => (r?.slug || r?.title || '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const sceneItemKey = (item, index = 0) => String(item?.id ?? item?.slug ?? (toSlug(item) || index));

const itemImageUrls = (item, withGallery = true) => {
    if (!item) return [];
    const gallery = withGallery && Array.isArray(item.gallery)
        ? item.gallery.map((entry) => (typeof entry === 'string' ? entry : entry?.image))
        : [];
    return [item.coverImage, item.thumbnail, item.backgroundImage, ...gallery]
        .filter((url, index, urls) => url && urls.indexOf(url) === index);
};

const buildDefaultStops = (count) => {
    const out = [];
    for (let i = 0; i < count; i++) {
        out.push({ ...DEFAULT_STOPS[Math.min(i, DEFAULT_STOPS.length - 1)] });
    }
    return out;
};

const fitStops = (stops, expected) => {
    if (!expected || stops.length === expected) return stops;
    if (stops.length > expected) return stops.slice(0, expected);
    const last = stops[stops.length - 1] || DEFAULT_STOPS[0];
    const out = stops.slice();
    while (out.length < expected) out.push({ ...last });
    return out;
};

const hydrateCfg = (cfg, expectedStops) => {
    if (!cfg?.stops?.length) return null;
    return {
        ...DEFAULT_CFG,
        ...cfg,
        stops: fitStops(cfg.stops, expectedStops),
        billboard: { ...DEFAULT_BILLBOARD, ...(cfg.billboard || {}) },
        stack: { ...DEFAULT_STACK, ...(cfg.stack || {}), pos: { ...DEFAULT_STACK.pos, ...(cfg.stack?.pos || {}) } },
        support: { ...DEFAULT_SUPPORT, ...(cfg.support || {}), pos: { ...DEFAULT_SUPPORT.pos, ...(cfg.support?.pos || {}) } },
        tv: {
            ...DEFAULT_TV,
            ...(cfg.tv || {}),
            pos: { ...DEFAULT_TV.pos, ...(cfg.tv?.pos || {}) },
            screen: { ...DEFAULT_TV.screen, ...(cfg.tv?.screen || {}) },
            iframeShift: { ...DEFAULT_TV.iframeShift, ...(cfg.tv?.iframeShift || {}) },
        },
        codeCaption: {
            ...DEFAULT_CODE_CAPTION,
            ...(cfg.codeCaption || {}),
            pos: { ...DEFAULT_CODE_CAPTION.pos, ...(cfg.codeCaption?.pos || {}) },
        },
        hub: { ...DEFAULT_HUB, ...(cfg.hub || {}) },
    };
};

// ================ snap scroll (vertical) ================

const useSnapScroll = (numStops, { enabled = true, onOverscrollUp, initialIndex = 0, minIndex = 0, visualEffectsRef } = {}) => {
    const minIndexRef = useRef(minIndex);
    useEffect(() => { minIndexRef.current = minIndex; }, [minIndex]);
    const initial = Math.max(minIndex, Math.min(numStops - 1, initialIndex));
    const indexRef = useRef(initial);
    const progressRef = useRef(numStops <= 1 ? 0 : initial / (numStops - 1));
    const [currentIndex, setCurrentIndex] = useState(initial);
    const overscrollUpRef = useRef(onOverscrollUp);
    useLayoutEffect(() => {
        // Rebase a live page after text measurement, language or orientation changes.
        const index = Math.max(minIndex, Math.min(numStops - 1, indexRef.current));
        indexRef.current = index;
        progressRef.current = numStops <= 1 ? 0 : index / (numStops - 1);
        setCurrentIndex(index);
    }, [minIndex, numStops]);
    useEffect(() => { overscrollUpRef.current = onOverscrollUp; }, [onOverscrollUp]);

    const goTo = useCallback(
        (idx, immediate = false, minOverride = null) => {
            const floor = minOverride ?? minIndexRef.current;
            const i = Math.max(floor, Math.min(numStops - 1, idx));
            indexRef.current = i;
            if (immediate) progressRef.current = numStops <= 1 ? 0 : i / (numStops - 1);
            setCurrentIndex(i);
        },
        [numStops],
    );

    useEffect(() => {
        if (!enabled) return undefined;
        let lastWheel = 0;
        const step = (dir, swipe = false) => {
            if (dir === -1 && indexRef.current <= minIndexRef.current) {
                overscrollUpRef.current?.(swipe);
                return;
            }
            const next = Math.max(minIndexRef.current, Math.min(numStops - 1, indexRef.current + dir));
            if (next !== indexRef.current) {
                if (!swipe) beginSceneMotion('section-stop');
                indexRef.current = next;
                setCurrentIndex(next);
            }
        };
        const onWheel = (e) => {
            if (!ownsSceneGesture(e)) return;
            // Only handle vertical-dominant scroll; horizontal goes to release switcher.
            if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
            e.preventDefault();
            const now = Date.now();
            if (now - lastWheel < 650) return;
            if (Math.abs(e.deltaY) < 4) return;
            lastWheel = now;
            step(e.deltaY > 0 ? 1 : -1);
        };
        let touchY = null;
        let touchX = null;
        const onTouchStart = (e) => {
            if (!ownsSceneGesture(e) || e.touches.length !== 1) { touchY = null; touchX = null; return; }
            touchY = e.touches[0].clientY; touchX = e.touches[0].clientX;
        };
        const onTouchEnd = (e) => {
            if (touchY == null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchY;
            const endX = e.changedTouches[0]?.clientX ?? touchX;
            const dy = touchY - endY;
            const dx = touchX - endX;
            // Only act on vertical-dominant swipes.
            if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 40) {
                step(dy > 0 ? 1 : -1, true);
            }
            touchY = null; touchX = null;
        };
        const onKey = (e) => {
            if (!ownsSceneGesture(e)) return;
            if (e.target?.closest?.('button, a, input, textarea, select, [contenteditable]')) return;
            if (['ArrowDown', 'PageDown', ' '].includes(e.key)) {
                e.preventDefault();
                step(1);
            } else if (['ArrowUp', 'PageUp'].includes(e.key)) {
                e.preventDefault();
                step(-1);
            }
        };
        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchend', onTouchEnd, { passive: true });
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('keydown', onKey);
        };
    }, [numStops, enabled]);

    useEffect(() => startSettlingFrame({
        read: () => progressRef.current,
        target: () => numStops <= 1 ? 0 : indexRef.current / (numStops - 1),
        write: value => { progressRef.current = value; },
        alpha: delta => sceneDampingAlpha(delta, visualEffectsRef?.current.transition.durationSeconds),
        epsilon: .0005,
    }), [currentIndex, numStops, visualEffectsRef]);

    return { progressRef, currentIndex, goTo };
};

// ================ release switcher (horizontal) ================

const useReleaseSwitcher = (count, onSwitch, { enabled = true, visualEffectsRef, initial = 0 } = {}) => {
    const indexRef = useRef(initial);
    const offsetRef = useRef(initial * RELEASE_SPACING);
    const [current, setCurrent] = useState(initial);
    const onSwitchRef = useRef(onSwitch);
    useEffect(() => { onSwitchRef.current = onSwitch; }, [onSwitch]);

    const setIndex = useCallback((next, announce = false) => {
        const i = Math.max(0, Math.min(count - 1, next));
        if (i === indexRef.current) return;
        if (announce) beginSceneMotion('section-item');
        indexRef.current = i;
        setCurrent(i);
        onSwitchRef.current?.(i);
    }, [count]);
    const jumpTo = useCallback((next) => {
        const index = Math.max(0, Math.min(count - 1, next));
        indexRef.current = index;
        offsetRef.current = index * RELEASE_SPACING;
        setCurrent(index);
    }, [count]);

    // wheel/touch-driven horizontal switching
    useEffect(() => {
        if (!enabled) return undefined;
        let lastWheel = 0;
        const onWheel = (e) => {
            if (!ownsSceneGesture(e)) return;
            if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
            e.preventDefault();
            const now = Date.now();
            if (now - lastWheel < 700) return;
            if (Math.abs(e.deltaX) < 6) return;
            lastWheel = now;
            const dir = e.deltaX > 0 ? 1 : -1;
            const next = Math.max(0, Math.min(count - 1, indexRef.current + dir));
            if (next !== indexRef.current) {
                beginSceneMotion('section-item');
                indexRef.current = next;
                setCurrent(next);
                onSwitchRef.current?.(next);
            }
        };
        let touchY = null; let touchX = null;
        const onTouchStart = (e) => {
            if (!ownsSceneGesture(e) || e.touches.length !== 1) { touchY = null; touchX = null; return; }
            touchY = e.touches[0].clientY; touchX = e.touches[0].clientX;
        };
        const onTouchEnd = (e) => {
            if (touchX == null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchY;
            const endX = e.changedTouches[0]?.clientX ?? touchX;
            const dx = touchX - endX;
            const dy = touchY - endY;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
                const dir = dx > 0 ? 1 : -1;
                const next = Math.max(0, Math.min(count - 1, indexRef.current + dir));
                if (next !== indexRef.current) {
                    indexRef.current = next;
                    setCurrent(next);
                    onSwitchRef.current?.(next);
                }
            }
            touchY = null; touchX = null;
        };
        const onKey = (e) => {
            if (!ownsSceneGesture(e)) return;
            if (e.target?.closest?.('button, a, input, textarea, select, [contenteditable]')) return;
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                const next = Math.min(count - 1, indexRef.current + 1);
                if (next !== indexRef.current) {
                    beginSceneMotion('section-item');
                    indexRef.current = next; setCurrent(next); onSwitchRef.current?.(next);
                }
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                const next = Math.max(0, indexRef.current - 1);
                if (next !== indexRef.current) {
                    beginSceneMotion('section-item');
                    indexRef.current = next; setCurrent(next); onSwitchRef.current?.(next);
                }
            }
        };
        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchend', onTouchEnd, { passive: true });
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('keydown', onKey);
        };
    }, [count, enabled]);

    useEffect(() => startSettlingFrame({
        read: () => offsetRef.current,
        target: () => indexRef.current * RELEASE_SPACING,
        write: value => { offsetRef.current = value; },
        alpha: delta => sceneDampingAlpha(delta, visualEffectsRef?.current.transition.durationSeconds, RELEASE_SPACING, .001),
        epsilon: .001,
    }), [current, visualEffectsRef]);

    const select = useCallback((index) => setIndex(index, true), [setIndex]);
    return {
        offsetRef,
        current,
        prev: () => setIndex(indexRef.current - 1, true),
        next: () => setIndex(indexRef.current + 1, true),
        select,
        goTo: setIndex,
        jumpTo,
    };
};

// ================ scene parts ================

const FALLBACK_COVER = '/images/logo.png';

const usePhoneTextFit = (fits, enabled = true) => {
    const viewportWidth = useThree(state => state.size.width);
    const scratch = useMemo(() => new THREE.Matrix4(), []);
    useFrame(({ camera }) => {
        for (const fit of fits.current) {
            const object = fit.object;
            if (!object) continue;
            if (!enabled || viewportWidth > 640) {
                if (object.scale.x !== 1) object.scale.setScalar(1);
                continue;
            }
            if (!fit.ready) continue;
            let ancestor = object, visible = true;
            while (ancestor) { if (!ancestor.visible) { visible = false; break; } ancestor = ancestor.parent; }
            if (!visible) continue;
            object.updateWorldMatrix(true, false);
            const world = object.matrixWorld.elements;
            const view = camera.matrixWorldInverse.elements;
            // Ignore horizontal item offsets when finding nominal centered
            // depth. Width must stay stable while sibling titles slide past.
            const depth = -(view[2] * camera.matrixWorld.elements[12] + view[6] * world[13] + view[10] * world[14] + view[14]);
            scratch.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
            const scale = phoneTextFitScale(fit.bounds, scratch.elements, camera.projectionMatrix.elements[0], depth, viewportWidth, object.scale.x);
            if (Math.abs(scale - object.scale.x) > .00005) {
                object.scale.setScalar(scale);
                object.updateWorldMatrix(false, false);
            }
        }
    });
};

const Billboard = ({ release, x, billboard, hideCover = false, hideArtist = false, loadFull = true, motionEnabled = false, isMotionSettled, shadowSettings, radioShadowProfiles, radioShadowTarget, fitPhoneText = false, projectCover = false, projectCamera }) => {
    const language = useSiteLanguage();
    const title = localizedField(release, 'title', language) || (language === 'ru' ? 'Без названия' : 'Untitled');
    const artist = localizedField(release, 'artists', language) || '';
    const shadow = resolveRadioShadow(radioShadowProfiles, radioShadowTarget, shadowSettings);
    const meshRef = useRef(null);
    const textFits = useRef([0, 1].map(() => ({ object: null, bounds: new Float32Array(4), ready: false })));
    usePhoneTextFit(textFits, fitPhoneText);
    const measureTitle = useCallback(object => {
        textFits.current[0].object = object; textFits.current[0].bounds.set(object.textRenderInfo.blockBounds); textFits.current[0].ready = true;
    }, [textFits]);
    const measureSubtitle = useCallback(object => {
        textFits.current[1].object = object; textFits.current[1].bounds.set(object.textRenderInfo.blockBounds); textFits.current[1].ready = true;
    }, [textFits]);
    const tex = useProgressiveTexture(getObjectPosterSrc(release.coverImage) || FALLBACK_COVER, {
        loadFull, fallback: getObjectFallbackSrc(release.coverImage) || FALLBACK_COVER,
    });
    const video = useObjectVideoTexture(release.coverImage, meshRef, {
        posterReady: Boolean(tex), enabled: motionEnabled && !hideCover, isSettled: isMotionSettled,
    });

    const { width, height } = useMemo(() => {
        const img = tex?.image;
        const w = img?.naturalWidth || img?.width || 1;
        const h = img?.naturalHeight || img?.height || 1;
        // Reserve space between Code's subtitle and fixed summary for
        // square or portrait art. Keep full width on landscape screenshots.
        const heightLimit = billboard.coverSize * (projectCover ? .89 : 1);
        const scale = Math.min(billboard.coverSize / w, heightLimit / h);
        return { width: w * scale, height: h * scale };
    }, [tex, billboard.coverSize, projectCover]);

    const coverTop = useMemo(() => {
        if (!projectCamera || !tex?.image) return null;
        const bounds = getSpriteShadowMaskBounds(tex.image);
        return billboard.coverY + height * (bounds.maxV - .5);
    }, [projectCamera, tex, billboard.coverY, height]);
    useFrame(() => {
        if (coverTop === null || !artist || !meshRef.current?.parent.visible) return;
        projectLabels(textFits.current[0], textFits.current[1], coverTop, projectCamera.current?.stops?.[0]);
    });

    return (
        <group position={[x, 2.6, 0]}>
            <group>
                <Text
                    onSync={measureTitle}
                    position={[0, billboard.titleY, billboard.titleZ]}
                    fontSize={releaseTextSize(release.title3dSize, billboard.titleSize)}
                    color="#ffffff"
                    anchorX="center"
                    anchorY="middle"
                    maxWidth={9}
                    textAlign="center"
                    letterSpacing={-0.02}
                    font={sceneFont(title, releaseFontUrl(release.title3dFont || billboard.titleFont, FONT_BOLD), CYRILLIC_DISPLAY)}
                >
                    {title}
                </Text>

                {!hideArtist && artist && <Text
                    onSync={measureSubtitle}
                    position={[0, billboard.artistY, billboard.artistZ]}
                    fontSize={releaseTextSize(release.artist3dSize, billboard.artistSize)}
                    color="#ffffff"
                    anchorX="center"
                    anchorY="middle"
                    letterSpacing={0.15}
                    font={sceneFont(artist, releaseFontUrl(release.artist3dFont || billboard.artistFont, FONT_REGULAR))}
                >
                    {artist}
                </Text>}
            </group>

            {!hideCover && (
                <group>
                    <SpriteShadow posterTexture={tex} alphaMap={video?.alphaMap} width={width} height={height}
                        position={[0, billboard.coverY, 0]} settings={shadow.settings} offsetX={shadow.offsetX} limits={shadow.limits} />
                    <mesh ref={meshRef} position={[0, billboard.coverY, 0]}
                        onAfterRender={() => { if (tex) markMenuArtworkRendered(); }}>
                        <planeGeometry args={[width, height]} />
                        <ArtworkMaterial posterTexture={tex} video={video} />
                    </mesh>
                </group>
            )}
        </group>
    );
};

const ReadingText = ({ text, x, z, onPages }) => {
    const { width, height } = useThree(state => state.size);
    const [length, setLength] = useState(0);
    const measure = useCallback(mesh => {
        const bounds = mesh.textRenderInfo?.blockBounds;
        if (bounds) setLength(bounds[3] - bounds[1]);
    }, []);
    useLayoutEffect(() => {
        if (length && width && height) onPages(readingStops({ width, height, length, start: z }));
    }, [width, height, length, z, onPages]);
    return (
        <Text position={[x, .01, z]} rotation={[-Math.PI / 2, 0, 0]}
            onSync={measure} onAfterRender={markMenuArtworkRendered}
            fontSize={.35} maxWidth={6.5} lineHeight={1.42} color="#202020"
            font={sceneFont(text, FONT_REGULAR)} anchorX="center" anchorY="top" textAlign="left">
            {text}
        </Text>
    );
};

const FloorText = ({ release, x, z, richText = false, fullDescriptionOnly = false, startupReady = false, onPages }) => {
    const language = useSiteLanguage();
    const description = localizedField(release, 'description', language);
    const fullDescription = language === 'ru'
        ? release.fullDescriptionRu || (fullDescriptionOnly ? release.fullDescription : release.descriptionRu || release.fullDescription)
        : release.fullDescription;
    const meta = release.releaseDate ? `${language === 'ru' ? 'ДАТА РЕЛИЗА' : 'RELEASE DATE'} · ${release.releaseDate}` : '';
    const html = richText
        ? (fullDescriptionOnly ? (fullDescription || '') : (fullDescription || description || ''))
        : '';
    const plain = richText ? '' : stripHtml(description);
    if (onPages) {
        const text = stripHtml(html || description) || release.title || 'MUVS';
        return <ReadingText text={text} x={x} z={z + .7} onPages={onPages} />;
    }

    return (
        <group>
        <group position={[x, 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <Text
                position={[0, 0, 0]}
                fontSize={0.22}
                color="#888888"
                anchorX="center"
                anchorY="top"
                letterSpacing={0.18}
                font={sceneFont(meta, FONT_REGULAR)}
            >
                {meta}
            </Text>

            {richText && html ? (
                <Html
                    transform
                    position={[0, -0.85, 0]}
                    scale={0.02}
                    pointerEvents="none"
                    zIndexRange={[5, 0]}
                >
                    <div
                        className="hn-floor-rich"
                        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(html) }}
                    />
                </Html>
            ) : !richText ? (
                <Text
                    position={[0, -0.7, 0]}
                    onAfterRender={startupReady && plain ? markMenuArtworkRendered : undefined}
                    fontSize={0.32}
                    color="#222222"
                    anchorX="center"
                    anchorY="top"
                    maxWidth={6.5}
                    textAlign="center"
                    lineHeight={1.55}
                    font={sceneFont(plain, FONT_REGULAR)}
                >
                    {plain}
                </Text>
            ) : null}
        </group>
        </group>
    );
};

const CodeShortDescription = ({ release, x, codeCaption = DEFAULT_CODE_CAPTION }) => {
    const description = localizedField(release, 'description', useSiteLanguage());
    const caption = {
        ...DEFAULT_CODE_CAPTION,
        ...codeCaption,
        pos: { ...DEFAULT_CODE_CAPTION.pos, ...(codeCaption?.pos || {}) },
    };
    const fits = useRef([{ object: null, bounds: new Float32Array(4), ready: false }]);
    const captionObserver = useRef(null);
    const setCaptionNode = useCallback(node => {
        captionObserver.current?.disconnect();
        captionObserver.current = null;
        const fit = fits.current[0];
        fit.ready = false;
        if (!node) return;
        const measure = (width, height) => {
            const ratio = caption.scale / 400;
            fit.bounds.set([-width * ratio / 2, -height * ratio / 2, width * ratio / 2, height * ratio / 2]);
            fit.ready = width > 0 && height > 0;
        };
        measure(node.offsetWidth, node.offsetHeight);
        captionObserver.current = new ResizeObserver(entries => {
            const rectangle = entries[0]?.contentRect;
            if (rectangle) measure(rectangle.width, rectangle.height);
        });
        captionObserver.current.observe(node);
    }, [caption.scale]);
    useEffect(() => () => captionObserver.current?.disconnect(), []);
    usePhoneTextFit(fits);
    if (!description) return null;
    return (
        <group>
        <group position={[x + caption.pos.x, caption.pos.y, caption.pos.z]}>
            <group ref={object => { fits.current[0].object = object; }} rotation={[-Math.PI / 2 + THREE.MathUtils.degToRad(caption.tilt), 0, THREE.MathUtils.degToRad(caption.rotation)]}>
                <Html
                    transform
                    center
                    distanceFactor={caption.scale}
                    pointerEvents="none"
                    zIndexRange={[5, 0]}
                >
                    <div
                        ref={setCaptionNode}
                        className="mp3d-rich-caption hn-code-short"
                        style={{
                            width: `${caption.width}px`,
                            maxWidth: 'none',
                            maxHeight: `${caption.maxHeight}em`,
                            fontSize: `${caption.fontSize}px`,
                            lineHeight: caption.lineHeight,
                            letterSpacing: '0.035em',
                        }}
                        dangerouslySetInnerHTML={{ __html: sanitizeCaptionHtml(description) }}
                    />
                </Html>
            </group>
        </group>
        </group>
    );
};

// Polaroid card geometry (lying on the floor inside a parent group rotated -π/2 around X).
// Slightly portrait preview with the original paper caption strip below.
const POLAROID_W = 1.55;
const POLAROID_H = 2.16;
const POLAROID_PHOTO_W = 1.35;
const POLAROID_PHOTO_H = 1.65;
const POLAROID_PHOTO_OFFSET_Y = 0.18; // photo sits above center, leaving caption room below
const POLAROID_CAPTION_Y = -0.86;

const FLOOR_PHOTO_BASE = [
    { x: -2.4, y: -0.3, r: -0.22 },
    { x:  0.5, y:  0.5, r:  0.14 },
    { x: -1.0, y:  0.95, r:  0.25 },
];

// Card footprint with rotation slack baked in.
const FLOOR_CARD_W = POLAROID_W + 0.15;
const FLOOR_CARD_H = POLAROID_H + 0.15;
const FLOOR_CARD_AREA = FLOOR_CARD_W * FLOOR_CARD_H;
const FLOOR_MAX_OVERLAP = 0.2 * FLOOR_CARD_AREA;

const aabbOverlap = (a, b) => {
    const dx = Math.max(0, Math.min(a.x + FLOOR_CARD_W / 2, b.x + FLOOR_CARD_W / 2) - Math.max(a.x - FLOOR_CARD_W / 2, b.x - FLOOR_CARD_W / 2));
    const dy = Math.max(0, Math.min(a.y + FLOOR_CARD_H / 2, b.y + FLOOR_CARD_H / 2) - Math.max(a.y - FLOOR_CARD_H / 2, b.y - FLOOR_CARD_H / 2));
    return dx * dy;
};

const generateFloorSheets = (gallery, seed) => {
    let state = (seed + 1) >>> 0;
    const rand = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
    const placed = [];
    return releaseGalleryItems(gallery).map((item, i) => {
        const base = FLOOR_PHOTO_BASE[i];
        let candidate;
        for (let attempt = 0; attempt < 30; attempt++) {
            candidate = {
                x: base.x + (rand() - 0.5) * 1.6,
                y: base.y + (rand() - 0.5) * 0.7,
            };
            const worst = placed.reduce((m, p) => Math.max(m, aabbOverlap(candidate, p)), 0);
            if (worst <= FLOOR_MAX_OVERLAP) break;
        }
        placed.push(candidate);
        return {
            ...item,
            ...candidate,
            r: base.r + (rand() - 0.5) * 0.5,
        };
    });
};

const tmpVec = new THREE.Vector3();

const PolaroidPhoto = ({ image, loadFull }) => {
    const tex = useProgressiveTexture(image, { loadFull, previewWidth: 160 });
    const geometry = useMemo(() => {
        const plane = new THREE.PlaneGeometry(POLAROID_PHOTO_W, POLAROID_PHOTO_H);
        const { width, height } = tex?.image || {};
        if (width > 0 && height > 0) {
            const ratio = (POLAROID_PHOTO_W / POLAROID_PHOTO_H) / (width / height);
            const sx = Math.min(1, ratio);
            const sy = Math.min(1, 1 / ratio);
            const uv = plane.getAttribute('uv');
            for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * sx, 0.5 + (uv.getY(i) - 0.5) * sy);
        }
        return plane;
    }, [tex]);
    useEffect(() => () => geometry.dispose(), [geometry]);
    return (
        <mesh position={[0, POLAROID_PHOTO_OFFSET_Y, 0.008]} geometry={geometry}>
            <meshBasicMaterial key={tex?.uuid || 'empty'} map={tex || null} color={tex ? '#ffffff' : '#d8dcde'} toneMapped={false} />
        </mesh>
    );
};

const PaperCard = () => {
    const tex = useTexture('/images/textures/paper.webp');
    useEffect(() => {
        if (!tex) return;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
    }, [tex]);
    return (
        <mesh position={[0, 0, 0.004]}>
            <planeGeometry args={[POLAROID_W, POLAROID_H]} />
            <meshStandardMaterial map={tex} roughness={0.95} metalness={0} />
        </mesh>
    );
};

const FloorPhotoSheet = ({ sheet, index, loadFull, onOpenVideo, ru }) => {
    const groupRef = useRef(null);
    const [active, setActive] = useState(false);
    const { camera } = useThree();
    const hasVideo = Boolean(sheet.video || sheet.instagram);

    const restPos = useMemo(() => new THREE.Vector3(sheet.x, sheet.y, index * 0.01), [sheet.x, sheet.y, index]);
    const restQuat = useMemo(() => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, sheet.r)), [sheet.r]);
    const scratch = useMemo(() => ({ worldPosition: new THREE.Vector3(), targetRotation: new THREE.Quaternion() }), []);

    useFrame(() => {
        const obj = groupRef.current;
        if (!obj) return;
        const parent = obj.parent;
        if (!parent) return;
        if (active) {
            tmpVec.set(0, -0.1, -1.6).applyQuaternion(camera.quaternion);
            const wp = camera.getWorldPosition(scratch.worldPosition).add(tmpVec);
            parent.updateMatrixWorld();
            const local = parent.worldToLocal(wp);
            obj.position.lerp(local, 0.14);
            const target = parent.getWorldQuaternion(scratch.targetRotation).invert().multiply(camera.quaternion);
            obj.quaternion.slerp(target, 0.14);
        } else {
            if (obj.position.distanceToSquared(restPos) < 1e-10 && obj.quaternion.angleTo(restQuat) < 1e-5) return;
            obj.position.lerp(restPos, 0.16);
            obj.quaternion.slerp(restQuat, 0.16);
        }
    });

    const onClick = (e) => {
        e.stopPropagation();
        if (hasVideo) {
            onOpenVideo?.(sheet);
            return;
        }
        setActive((v) => !v);
    };

    return (
        <group ref={groupRef} position={restPos} quaternion={restQuat} onClick={onClick}>
            {/* paper polaroid card */}
            <Suspense fallback={
                <mesh position={[0, 0, 0.004]}>
                    <planeGeometry args={[POLAROID_W, POLAROID_H]} />
                    <meshStandardMaterial color="#efe9d9" roughness={0.95} metalness={0} />
                </mesh>
            }>
                <PaperCard />
            </Suspense>
            {/* photo (or placeholder) */}
            {sheet.image ? (
                <PolaroidPhoto image={sheet.image} loadFull={loadFull} />
            ) : (
                <mesh position={[0, POLAROID_PHOTO_OFFSET_Y, 0.008]}>
                    <planeGeometry args={[POLAROID_PHOTO_W, POLAROID_PHOTO_H]} />
                    <meshStandardMaterial color="#d8dcde" roughness={0.86} metalness={0} />
                </mesh>
            )}
            {hasVideo && onOpenVideo && (
                <Html transform center position={[0, POLAROID_PHOTO_OFFSET_Y, 0.016]} distanceFactor={3}
                    pointerEvents="none" zIndexRange={[3, 1]}>
                    <button type="button" className="release-gallery-play" aria-haspopup="dialog"
                        aria-label={sheet.caption
                            ? (ru ? `Смотреть: ${sheet.caption}` : `Watch: ${sheet.caption}`)
                            : (ru ? 'Смотреть видео релиза' : 'Watch release video')}
                        onClick={(event) => { event.stopPropagation(); onOpenVideo(sheet); }}>
                        <span aria-hidden="true">▶</span>
                    </button>
                </Html>
            )}
            {/* caption */}
            {sheet.caption && (
                <Text
                    position={[0, POLAROID_CAPTION_Y, 0.012]}
                    fontSize={0.18}
                    color="#1a1a1a"
                    anchorX="center"
                    anchorY="middle"
                    maxWidth={POLAROID_W - 0.2}
                    textAlign="center"
                    lineHeight={1.15}
                    font={sceneFont(sheet.caption, FONT_HANDWRITTEN)}
                >
                    {sheet.caption}
                </Text>
            )}
        </group>
    );
};

const FloorPhotoSheets = ({ x, z, seed, gallery, loadFull, onOpenVideo, ru }) => {
    const sheets = useMemo(() => generateFloorSheets(gallery, seed), [gallery, seed]);
    return (
        <group>
        <group position={[x, 0.018, z]} rotation={[-Math.PI / 2, 0, 0]}>
            {sheets.map((sheet, index) => (
                <FloorPhotoSheet key={sheet.id} sheet={sheet} index={index} loadFull={loadFull}
                    onOpenVideo={onOpenVideo} ru={ru} />
            ))}
        </group>
        </group>
    );
};

const Floor = ({ big = false }) => (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        {/* hub mode hosts section worlds ~90 units out — the floor must reach them */}
        <planeGeometry args={big ? [260, 260] : [160, 80]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
    </mesh>
);

const PlatformBox = ({ pos, size, platformKey, color, url }) => {
    const tex = useMemo(() => buildLogoTexture(platformKey, color), [platformKey, color]);

    const onClick = (e) => {
        e.stopPropagation();
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
    };

    return (
        <mesh position={pos} onClick={onClick}>
            <boxGeometry args={[size, size, size]} />
            <meshStandardMaterial map={tex} roughness={0.45} metalness={0.05} />
        </mesh>
    );
};

// Pyramid: row 0 = 3 bottom boxes (i=0,1,2), row 1 = 2 top boxes (i=3,4) sitting
// in the valleys between adjacent bottom boxes. Z splits the bottom row into a
// shallow front/back so the top boxes have a stable triangular footprint.
const PYRAMID_LAYOUT = [
    { col: -1, row: 0, dz: 0 },
    { col:  0, row: 0, dz: 0 },
    { col:  1, row: 0, dz: 0 },
    { col: -0.5, row: 1, dz: 0 },
    { col:  0.5, row: 1, dz: 0 },
];

const PlatformStack = ({ release, x, stackCfg }) => {
    const { pos, boxSize, gap } = stackCfg;
    const baseX = x + pos.x;
    const D = boxSize + gap;
    return PLATFORMS.map((p, i) => {
        const layout = PYRAMID_LAYOUT[i] || { col: 0, row: 0, dz: 0 };
        const px = baseX + layout.col * D;
        const py = pos.y + boxSize / 2 + layout.row * (boxSize + gap);
        const pz = pos.z + layout.dz;
        return (
            <PlatformBox
                key={p.key}
                pos={[px, py, pz]}
                size={boxSize}
                platformKey={p.key}
                color={p.color}
                url={release?.[p.urlField]}
            />
        );
    });
};

const SupportFloorText = ({ x, support }) => {
    const ru = useSiteLanguage() === 'ru';
    const label = ru ? 'ПОДДЕРЖАТЬ РЕЛИЗ' : 'SUPPORT THE RELEASE';
    const action = ru ? 'СЛУШАТЬ' : 'LISTEN';
    return (
    <group>
    <group position={[x + support.pos.x, support.pos.y, support.pos.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <Text
            position={[0, 0, 0]}
            fontSize={support.metaSize}
            color="#888888"
            anchorX="center"
            anchorY="top"
            letterSpacing={0.18}
            font={sceneFont(label, FONT_REGULAR)}
        >
            {label}
        </Text>
        <Text
            position={[0, -0.28, 0]}
            fontSize={support.fontSize}
            color="#1a1a1a"
            anchorX="center"
            anchorY="top"
            letterSpacing={0.04}
            font={sceneFont(action, FONT_BOLD, CYRILLIC_DISPLAY)}
        >
            {action}
        </Text>
    </group>
    </group>
    );
};

const useCameraHandheld = () => {
    const rig = useMemo(() => createHandheldCamera(), []);
    const enabled = useRef(false);
    useEffect(() => {
        const stop = observeAtmosphereMotion(mode => {
            enabled.current = mode === 'running';
            if (!enabled.current) cancelSceneMotion();
        });
        return () => { stop(); rig.reset(); cancelSceneMotion(); };
    }, [rig]);
    return { rig, enabled };
};

const ScrollCamera = ({ cfgRef, progressRef, releaseOffsetRef, sectionRef, visualEffectsRef }) => {
    const lookAt = useRef(new THREE.Vector3());
    const sectionFrame = useMemo(() => createCenteredCameraFrame(), []);
    const handheld = useCameraHandheld();

    useFrame(({ camera, size }, delta) => {
        const c = cfgRef.current;
        sampleCenteredFlatFrame(sectionFrame, sampleStops(c.stops, progressRef.current), releaseOffsetRef.current);
        const { pos, look, fov } = sectionFrame.pose;
        if (sectionRef?.current) sectionRef.current.position.set(sectionFrame.originX, 0, 0);
        applyStartupDivePose(pos, look, getStartupDiveProgress());
        reportSceneMotionPose(pos, look, fov, sectionFrame.originX);

        camera.position.set(pos.x, pos.y, pos.z);
        lookAt.current.set(look.x, look.y, look.z);
        camera.lookAt(lookAt.current);

        if (Math.abs(camera.fov - fov) > 0.01) {
            camera.fov = fov;
            camera.updateProjectionMatrix();
        }
        handheld.rig.apply(camera, delta, handheld.enabled.current, camera.position.distanceTo(lookAt.current), size.height, visualEffectsRef.current.handheld);
    });

    return null;
};

// Camera master for hub mode: linear menu switching, menu↔section travel
// ('travel'), stop-scroll inside the section ('section'), and fog-out toward
// a section that still lives on its own route ('foreign'). The section world
// sits along the MUSIC ray: local → world is rotY(π) then translate -sectionDist.
const HubCamera = ({ cfgRef, stRef, progressRef, releaseOffsetRef, onPhase, onForeignLeft, ringRef, sectionRef, visualEffectsRef }) => {
    const lookAt = useRef(new THREE.Vector3());
    const sectionFrame = useMemo(() => createCenteredCameraFrame(), []);
    const handheld = useCameraHandheld();

    useFrame(({ camera, size }, delta) => {
        const cfg = cfgRef.current;
        const hub = cfg.hub || DEFAULT_HUB;
        const st = stRef.current;
        const step = document.hidden ? 0 : sceneMotionDelta(delta);
        const transitionDuration = sceneTransitionDuration(visualEffectsRef.current.transition.durationSeconds);
        if (camera.zoom !== 1) { camera.zoom = 1; camera.updateProjectionMatrix(); }

        const targetA = st.menuIndex * HUB_SPACING;
        if (st.phase === 'menu') {
            st.angle += (targetA - st.angle) * sceneDampingAlpha(step, transitionDuration, HUB_SPACING, .001);
            if (Math.abs(targetA - st.angle) < 0.001) {
                const count = HUB_ITEMS.length;
                if (st.menuIndex < count) {
                    st.menuIndex += count;
                    st.angle += count * HUB_SPACING;
                    st.dustRebaseX = (st.dustRebaseX || 0) + count * HUB_SPACING;
                } else if (st.menuIndex >= count * 2) {
                    st.menuIndex -= count;
                    st.angle -= count * HUB_SPACING;
                    st.dustRebaseX = (st.dustRebaseX || 0) - count * HUB_SPACING;
                }
            }
        }

        const D = hub.sectionDist;
        const laneX = hubCameraLane(st);
        if (st.phase === 'section' || st.phase === 'travel') {
            sampleCenteredHubFrame(sectionFrame, sampleStops(cfg.stops, progressRef.current), laneX, D, releaseOffsetRef.current);
            if (sectionRef?.current) sectionRef.current.position.set(sectionFrame.originX, 0, -D);
        }

        let pose;
        if (st.phase === 'section') {
            pose = sectionFrame.pose;
        } else if (st.phase === 'travel') {
            st.tt = Math.max(0, Math.min(1, st.tt + (step / transitionDuration) * st.dir));
            const a = hubMenuPose(hub, laneX);
            const b = sectionFrame.pose;
            // Double smoothstep exaggerates the symmetric acceleration profile:
            // softer endpoints and a substantially faster midpoint.
            pose = lerpPose(a, b, hubDynamicEase(st.tt));
            if (st.dir > 0 && st.tt >= 1) {
                st.phase = 'section';
                onPhase('section');
            } else if (st.dir < 0 && st.tt <= 0) {
                st.phase = 'menu';
                onPhase('menu');
            }
        } else if (st.phase === 'foreign') {
            st.tt = Math.max(0, Math.min(1, st.tt + (step / transitionDuration) * st.dir));
            const e = hubSmoothstep(st.tt);
            const menuPose = hubMenuPose(hub, laneX);
            pose = {
                pos: { x: menuPose.pos.x, y: hub.camY + 0.8 * e, z: menuPose.pos.z - 26 * e },
                look: menuPose.look,
                fov: hub.fov,
            };
            if (st.dir > 0 && st.tt >= 1 && !st.done) {
                st.done = true;
                onForeignLeft();
            } else if (st.dir < 0 && st.tt <= 0) {
                st.phase = 'menu';
                st.dir = 0;
                onPhase('menu');
            }
        } else {
            pose = hubMenuPose(hub, laneX);
        }

        rebaseHiddenHubLane(st, HUB_SPACING);
        if (ringRef?.current) {
            ringRef.current.position.x = st.menuOffset || 0;
            ringRef.current.visible = st.phase !== 'section' && !(st.phase === 'travel' && st.tt > .55);
        }
        if (sectionRef?.current) {
            sectionRef.current.visible = st.phase === 'section' || (st.phase === 'travel' && st.tt > .45);
        }

        applyStartupDivePose(pose.pos, pose.look, getStartupDiveProgress());
        reportSceneMotionPose(pose.pos, pose.look, pose.fov, sectionFrame.originX);
        camera.position.set(pose.pos.x, pose.pos.y, pose.pos.z);
        lookAt.current.set(pose.look.x, pose.look.y, pose.look.z);
        camera.lookAt(lookAt.current);
        if (Math.abs(camera.fov - pose.fov) > 0.01) {
            camera.fov = pose.fov;
            camera.updateProjectionMatrix();
        }
        handheld.rig.apply(camera, delta, handheld.enabled.current, camera.position.distanceTo(lookAt.current), size.height, visualEffectsRef.current.handheld);
    });

    return null;
};

const CamDolly = ({ cfgRef, restZRef, playing, playZ, visualEffectsRef }) => {
    useFrame((_, delta) => {
        const stops = cfgRef.current?.stops;
        if (!stops || !stops[0]) return;
        const target = playing ? playZ : restZRef.current;
        if (target == null) return;
        const damping = sceneDampingAlpha(document.hidden ? 0 : delta, visualEffectsRef.current.transition.durationSeconds, 1, .001);
        stops[0].pos.z = THREE.MathUtils.lerp(stops[0].pos.z, target, damping);
    });
    return null;
};

const FogSync = ({ cfgRef }) => {
    useFrame(({ scene }) => {
        const c = cfgRef.current;
        if (scene.fog) {
            scene.fog.near = c.fogNear;
            scene.fog.far = c.fogFar;
        }
    });
    return null;
};

// TV-shaped element (mixes_pic.png — TV in jungle plants with transparent screen cutout).
// Renders the YouTube iframe behind the PNG so the cutout reveals it as if on the screen.
// Image native 900 × 607 px; transparent screen ratios at x=23.4..71.2%, y=31.4..68.6%.
const TV_NATIVE = { w: 900, h: 607 };

const TV_STATIC_VERTEX = `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

const TV_STATIC_FRAGMENT = `
    uniform float uTime;
    varying vec2 vUv;

    float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
        float frame = floor(uTime * 24.0);
        vec2 grainUv = floor(vUv * vec2(420.0, 260.0));
        float grain = hash(grainUv + frame * vec2(17.0, 43.0));
        float fine = hash(floor(vUv * vec2(900.0, 520.0)) - frame * 7.0);
        float scanline = 0.82 + 0.18 * sin(vUv.y * 1100.0 + uTime * 13.0);
        float tearBand = step(0.985, hash(vec2(floor(vUv.y * 90.0), floor(uTime * 7.0))));
        float tear = tearBand * hash(vec2(floor(uTime * 19.0), floor(vUv.y * 120.0)));
        float vignette = smoothstep(0.72, 0.18, distance(vUv, vec2(0.5)));
        float value = clamp((grain * 0.72 + fine * 0.28 + tear * 0.5) * scanline, 0.0, 1.0);
        value *= 0.72 + vignette * 0.28;
        gl_FragColor = vec4(vec3(value), 1.0);
    }
`;

const TVStaticScreen = ({ position, width, height }) => {
    const title = useSiteLanguage() === 'ru' ? 'СКОРО' : 'COMING SOON';
    const materialRef = useRef(null);
    const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
    useFrame(({ clock }) => {
        if (materialRef.current) materialRef.current.uniforms.uTime.value = clock.elapsedTime;
    });
    return (
        <group position={position}>
            <mesh>
                <planeGeometry args={[width, height]} />
                <shaderMaterial
                    ref={materialRef}
                    vertexShader={TV_STATIC_VERTEX}
                    fragmentShader={TV_STATIC_FRAGMENT}
                    uniforms={uniforms}
                    toneMapped={false}
                />
            </mesh>
            <Text
                position={[0, 0, 0.012]}
                fontSize={Math.min(width * 0.11, height * 0.22)}
                color="#ffffff"
                anchorX="center"
                anchorY="middle"
                letterSpacing={0.16}
                font={sceneFont(title, FONT_BOLD, CYRILLIC_DISPLAY)}
                outlineWidth={Math.min(width, height) * 0.004}
                outlineColor="#000000"
            >
                {title}
            </Text>
        </group>
    );
};

const extractYouTubeId = (raw) => {
    if (!raw) return null;
    const s = String(raw).trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    const m = s.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([\w-]{11})/);
    return m ? m[1] : null;
};

const TVScreen = ({ mix, tv = DEFAULT_TV, playing = false, comingSoon = false }) => {
    const tex = useTexture('/images/mixes-tv.webp');
    useEffect(() => { if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true; } }, [tex]);
    const W = tv.scale;
    const H = W * (TV_NATIVE.h / TV_NATIVE.w);
    const sw = W * (tv.screen.x1 - tv.screen.x0);
    const sh = H * (tv.screen.y1 - tv.screen.y0);
    const cx = (tv.screen.x0 + tv.screen.x1) / 2 - 0.5;
    const cy = 0.5 - (tv.screen.y0 + tv.screen.y1) / 2;
    const ox = cx * W + tv.iframeShift.x;
    const oy = cy * H + tv.iframeShift.y;
    const iz = tv.iframeShift.z || 0;
    const ytId = extractYouTubeId(mix?.youtubeUrl);
    const src = ytId
        ? `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1&playsinline=1${playing ? '&autoplay=1' : ''}`
        : '';
    // drei <Html transform> bakes a 1/40 matrix multiplier (DREI_FACTOR).
    // Combined with group.scale=1/PX, the clip wrapper renders at exactly sw×sh
    // worldunits when its CSS box is sw*PX*DREI_FACTOR × sh*PX*DREI_FACTOR.
    // We then render the iframe at a *small* native size (so YouTube emits a
    // readable, click-target-sized UI) and CSS-scale it up to fill the clip,
    // so on screen the UI ends up large but still slotted into the cutout.
    const PX = 32;
    const DREI_FACTOR = 40;
    const clipW = Math.round(sw * PX * DREI_FACTOR);
    const clipH = Math.round(sh * PX * DREI_FACTOR);
    const ifNative = Math.max(280, Math.min(1280, Math.round(tv.iframeScale * 15))); // 40 → 600px native
    const ifW = ifNative;
    const ifH = Math.round(ifNative * sh / sw);
    const sx = clipW / ifW;
    const sy = clipH / ifH;
    return (
        <group position={[tv.pos.x, tv.pos.y, tv.pos.z]}>
            {comingSoon ? (
                <TVStaticScreen position={[ox, oy, iz - 0.02]} width={sw} height={sh} />
            ) : src ? (
                <Html
                    transform
                    position={[ox, oy, iz - 0.02]}
                    scale={1 / PX}
                    pointerEvents="auto"
                >
                    <div
                        style={{
                            width: `${clipW}px`,
                            height: `${clipH}px`,
                            overflow: 'hidden',
                            background: '#000',
                            position: 'relative',
                        }}
                    >
                        <iframe
                            key={src}
                            src={src}
                            title={mix?.title || 'mix'}
                            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture"
                            allowFullScreen
                            style={{
                                width: `${ifW}px`,
                                height: `${ifH}px`,
                                border: 0,
                                background: '#000',
                                display: 'block',
                                position: 'absolute',
                                left: 0,
                                top: 0,
                                transform: `scale(${sx}, ${sy})`,
                                transformOrigin: 'top left',
                            }}
                        />
                    </div>
                </Html>
            ) : (
                <mesh position={[ox, oy, iz - 0.015]}>
                    <planeGeometry args={[sw, sh]} />
                    <meshBasicMaterial color="#0a0a0a" toneMapped={false} />
                </mesh>
            )}
            <mesh onAfterRender={() => { if (tex) markMenuArtworkRendered(); }}>
                <planeGeometry args={[W, H]} />
                <meshBasicMaterial map={tex} transparent toneMapped={false} />
            </mesh>
        </group>
    );
};

const PortfolioImage = ({ image, w, h }) => {
    const tex = useProgressiveTexture(image, { loadFull: true });
    return (
        <mesh>
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial key={tex?.uuid || 'empty'} map={tex || null} color={tex ? '#ffffff' : '#d8dcde'} toneMapped={false} />
        </mesh>
    );
};

const PortfolioItem = ({ pos, image, url, label, description, size = [4.5, 6] }) => {
    const [w, h] = size;
    const onClick = () => {
        if (url) window.open(url, '_blank', 'noopener,noreferrer');
    };
    return (
        <group position={pos}>
            <group position={[0, h / 2 + 0.1, 0]} onClick={onClick}>
                {image ? (
                    <Suspense fallback={null}>
                        <PortfolioImage image={image} w={w} h={h} />
                    </Suspense>
                ) : (
                    <mesh>
                        <planeGeometry args={[w, h]} />
                        <meshBasicMaterial color="#dcdcdc" toneMapped={false} />
                    </mesh>
                )}
            </group>
            {label && (
                <Text
                    position={[0, -0.05, 0]}
                    fontSize={0.32}
                    color="#1a1a1a"
                    anchorX="center"
                    anchorY="top"
                    letterSpacing={0.08}
                    font={FONT_BOLD}
                >
                    {label.toUpperCase()}
                </Text>
            )}
            {description && (
                <Text
                    position={[0, -0.55, 0]}
                    fontSize={0.18}
                    color="#444444"
                    anchorX="center"
                    anchorY="top"
                    maxWidth={w + 1}
                    textAlign="center"
                    lineHeight={1.4}
                    font={FONT_REGULAR}
                >
                    {description}
                </Text>
            )}
        </group>
    );
};

const DEFAULT_PORTFOLIO_LAYOUT = [
    { x:  6, z: 14 },
    { x: -6, z: 22 },
    { x:  6, z: 30 },
];

const PortfolioItems = ({ items }) => (
    <>
        {items.map((it, i) => (
            <group key={it.id ?? i}>
            <PortfolioItem
                pos={[it.x ?? DEFAULT_PORTFOLIO_LAYOUT[i]?.x ?? 0, 0, it.z ?? DEFAULT_PORTFOLIO_LAYOUT[i]?.z ?? 0]}
                image={it.image}
                url={it.url}
                label={it.label}
                description={it.description}
            />
            </group>
        ))}
    </>
);

const Scene = ({ releases, activeItemIndex = 0, activeItemOnly = false, sectionApproached = true, cfgRef, progressRef, releaseOffsetRef, floorTextZ, photoZ, billboard, stack, support, codeCaption, showCodeCaption, fullDescriptionOnly, simple, portfolio, richText, tvMix, tvPlaying, tv, tvComingSoon, dollyRestZRef, dollyPlayZ, dollyEnabled, hideBillboard = false, hideBillboardArtist = false, hub = null, artworkMotion = false, floorView = false, visualEffectsRef, shadowSettings, radioShadowProfiles, radioSection = false, onOpenGalleryVideo, ru }) => {
    const visibleReleaseEntries = (hub?.phase === 'menu' ? [] : releases)
        .map((release, index) => ({ release, index }))
        .filter(({ index }) => Math.abs(index - activeItemIndex) <= (activeItemOnly ? 0 : 1));
    const sectionContent = (
        // Hidden section fonts/assets must not suspend the menu or its camera.
        <Suspense fallback={null}>
            {visibleReleaseEntries.map(({ release, index }) => (
                !hideBillboard && (
                        <Billboard
                            key={release.id ?? index}
                            release={release}
                            x={index * RELEASE_SPACING}
                            billboard={billboard}
                            fitPhoneText={showCodeCaption || !simple}
                            projectCover={showCodeCaption && !radioSection}
                            projectCamera={showCodeCaption && !radioSection && hub?.onPages ? cfgRef : null}
                            hideArtist={hideBillboardArtist}
                            hideCover={!!tvMix}
                            loadFull={index === activeItemIndex}
                            motionEnabled={artworkMotion && index === activeItemIndex}
                            shadowSettings={shadowSettings}
                            radioShadowProfiles={radioShadowProfiles}
                            radioShadowTarget={radioSection ? release.slug : undefined}
                            isMotionSettled={() => Math.abs(releaseOffsetRef.current - index * RELEASE_SPACING) < 0.025
                                && progressRef.current < 0.001 && (!hub || hub.stateRef.current.phase === 'section')}
                        />
                )
            ))}
            {sectionApproached && (
                // New detail fonts may suspend without hiding the eager cover
                // shell/fallback. The latch keeps this subtree on return/reentry.
                <Suspense fallback={null}>
                    {!simple && (!hub || hub.engaged) && visibleReleaseEntries.map(({ release, index }) => (
                        <PlatformStack key={`stack-${release.id ?? index}`} release={release} x={index * RELEASE_SPACING} stackCfg={stack} />
                    ))}
                    {visibleReleaseEntries.map(({ release, index }) => (
                        <React.Fragment key={release.id ?? index}>
                            {!hub?.onPages && (!hub || hub.engaged) && <FloorPhotoSheets x={index * RELEASE_SPACING} z={photoZ} seed={index * 7} gallery={release.gallery}
                                loadFull={Math.abs(index - activeItemIndex) <= 1}
                                onOpenVideo={index === activeItemIndex ? onOpenGalleryVideo : undefined} ru={ru} />}
                            {!tvMix && <FloorText release={release} x={index * RELEASE_SPACING} z={floorTextZ} richText={richText} fullDescriptionOnly={fullDescriptionOnly} startupReady={hideBillboard}
                                onPages={index === activeItemIndex ? hub?.onPages : undefined} />}
                            {showCodeCaption && !hub?.onPages && <CodeShortDescription release={release} x={index * RELEASE_SPACING} codeCaption={codeCaption} />}
                            {!simple && <SupportFloorText x={index * RELEASE_SPACING} support={support} />}
                        </React.Fragment>
                    ))}
                    {portfolio && portfolio.length > 0 && <PortfolioItems items={portfolio} />}
                    {tvMix && hub?.phase !== 'menu' && <TVScreen mix={tvMix} playing={tvPlaying} tv={tv} comingSoon={tvComingSoon} />}
                </Suspense>
            )}
        </Suspense>
    );

    const ringRef = useRef(null);
    const sectionRef = useRef(null);

    return (
        <>
            {hub ? (
                <HubCamera
                    cfgRef={cfgRef}
                    stRef={hub.stateRef}
                    progressRef={progressRef}
                    releaseOffsetRef={releaseOffsetRef}
                    onPhase={hub.onPhase}
                    onForeignLeft={hub.onForeignLeft}
                    ringRef={ringRef}
                    sectionRef={sectionRef}
                    visualEffectsRef={visualEffectsRef}
                />
            ) : (
                <ScrollCamera cfgRef={cfgRef} progressRef={progressRef} releaseOffsetRef={releaseOffsetRef} sectionRef={sectionRef} visualEffectsRef={visualEffectsRef} />
            )}
            {dollyEnabled && <CamDolly cfgRef={cfgRef} restZRef={dollyRestZRef} playing={tvPlaying} playZ={dollyPlayZ} visualEffectsRef={visualEffectsRef} />}
            <FogSync cfgRef={cfgRef} />
            <fog attach="fog" args={['#ffffff', 14, 32]} />
            <ambientLight intensity={0.75} />
            <directionalLight position={[6, 12, 8]} intensity={0.55} />
            <SceneGrainient floorView={floorView} />
            <Floor big={!!hub} />
            <WorldDust hubStateRef={hub?.stateRef} />
            {hub && hub.phase !== 'section' && (
                <group ref={ringRef}>
                    <Suspense fallback={null}>
                    <RingMenu
                        hub={hub.cfg}
                        covers={hub.covers}
                        captions={hub.captions}
                        particleSettings={hub.particleSettings}
                        onSelect={hub.onSelect}
                        activeIndex={hub.activeIndex}
                        activeOnly={hub.phase !== 'menu' || !hub.engaged}
                        captionsVisible={hub.phase === 'menu'}
                        particlesVisible={hub.phase === 'menu'}
                        videosEnabled={hub.phase === 'menu'}
                        decorationsEnabled={hub.phase === 'menu' || hub.phase === 'travel'}
                        stateRef={hub.stateRef}
                        shadowSettings={shadowSettings}
                        radioShadowProfiles={radioShadowProfiles}
                    />
                    </Suspense>
                </group>
            )}
            {hub ? (
                // One unified world: the ring sits at the origin, the music
                // section lives along the MUSIC ray (θ=0), rotated to face the
                // approaching camera. local → world: rotY(π), then -sectionDist.
                <group ref={sectionRef} rotation={[0, Math.PI, 0]} position={[0, 0, -hub.cfg.sectionDist]}>
                    {sectionContent}
                </group>
            ) : (
                <group ref={sectionRef}>{sectionContent}</group>
            )}
        </>
    );
};

// ================ playlist player ================

const FAKE_BARS = Array.from({ length: 48 }).map((_, i) => {
    const v = Math.sin(i * 0.55) * 0.5 + Math.sin(i * 1.3) * 0.3 + 0.5;
    return Math.max(0.18, Math.min(1, v));
});

const WAVE_BINS = 48;

const waveformCache = new Map();

const analyzeWaveform = async (url, bins = WAVE_BINS) => {
    if (!url) return null;
    if (waveformCache.has(url)) return waveformCache.get(url);
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        const ctx = new Ctx();
        const res = await fetch(url);
        if (!res.ok) { ctx.close?.(); return null; }
        const buf = await res.arrayBuffer();
        const audio = await ctx.decodeAudioData(buf);
        const data = audio.getChannelData(0);
        const step = Math.max(1, Math.floor(data.length / bins));
        const out = new Array(bins);
        let max = 0;
        for (let i = 0; i < bins; i++) {
            let sum = 0;
            const start = i * step;
            const end = Math.min(data.length, start + step);
            for (let j = start; j < end; j++) {
                const v = data[j] || 0;
                sum += v * v;
            }
            const rms = Math.sqrt(sum / Math.max(1, end - start));
            out[i] = rms;
            if (rms > max) max = rms;
        }
        const normalized = out.map((v) => Math.max(0.12, max > 0 ? v / max : 0.5));
        waveformCache.set(url, normalized);
        ctx.close?.();
        return normalized;
    } catch { return null; }
};

const getTrackUrl = (t) => t?.audioFile || t?.audioUrl || t?.audio || t?.url || '';
const getTrackTitle = (t, i) => t?.title || `TRACK ${String(i + 1).padStart(2, '0')}`;
const formatTime = (seconds) => {
    if (!isFinite(seconds) || seconds < 0) return '';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
};

const usePlaylistPlayer = (tracks) => {
    const audioRef = useRef(null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);
    const [waveform, setWaveform] = useState(null);
    const trackCount = tracks.length;

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const a = new Audio();
        a.preload = 'metadata';
        audioRef.current = a;
        return () => {
            try { a.pause(); a.src = ''; } catch { /* ignore */ }
        };
    }, []);

    const currentTrack = trackCount > 0 ? tracks[currentIndex % trackCount] : null;
    const currentUrl = getTrackUrl(currentTrack);

    useEffect(() => {
        const a = audioRef.current;
        if (!a) return;
        const onTime = () => {
            if (a.duration > 0) setProgress(a.currentTime / a.duration);
        };
        const onMeta = () => setDuration(a.duration || 0);
        const onPlay = () => setPlaying(true);
        const onPause = () => setPlaying(false);
        const onEnd = () => {
            setPlaying(false);
            if (trackCount > 1) {
                setCurrentIndex((i) => (i + 1) % trackCount);
            }
        };
        a.addEventListener('timeupdate', onTime);
        a.addEventListener('loadedmetadata', onMeta);
        a.addEventListener('play', onPlay);
        a.addEventListener('pause', onPause);
        a.addEventListener('ended', onEnd);
        return () => {
            a.removeEventListener('timeupdate', onTime);
            a.removeEventListener('loadedmetadata', onMeta);
            a.removeEventListener('play', onPlay);
            a.removeEventListener('pause', onPause);
            a.removeEventListener('ended', onEnd);
        };
    }, [trackCount]);

    // Track change: load new src + waveform
    useEffect(() => {
        const a = audioRef.current;
        if (!a) return;
        setProgress(0);
        setWaveform(null);
        setDuration(0);
        if (!currentUrl) {
            try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* ignore */ }
            return;
        }
        try { a.src = currentUrl; a.load(); } catch { /* ignore */ }
        let cancelled = false;
        analyzeWaveform(currentUrl).then((w) => { if (!cancelled && w) setWaveform(w); });
        return () => { cancelled = true; };
    }, [currentUrl]);

    const toggle = useCallback(() => {
        const a = audioRef.current;
        if (!a || !currentUrl) return;
        if (a.paused) {
            a.play().catch(() => setPlaying(false));
        } else {
            a.pause();
        }
    }, [currentUrl]);

    const next = useCallback(() => {
        if (trackCount < 2) return;
        setCurrentIndex((i) => (i + 1) % trackCount);
    }, [trackCount]);

    const prev = useCallback(() => {
        if (trackCount < 2) return;
        setCurrentIndex((i) => (i - 1 + trackCount) % trackCount);
    }, [trackCount]);

    const seek = useCallback((rel) => {
        const a = audioRef.current;
        if (!a || !a.duration) return;
        a.currentTime = rel * a.duration;
        if (a.paused) a.play().catch(() => setPlaying(false));
    }, []);

    const playIndex = useCallback((idx) => {
        if (idx < 0 || idx >= trackCount) return;
        setCurrentIndex(idx);
        // play after src change in next tick
        const a = audioRef.current;
        if (a) {
            const onCanPlay = () => {
                a.removeEventListener('canplay', onCanPlay);
                a.play().catch(() => setPlaying(false));
            };
            a.addEventListener('canplay', onCanPlay);
        }
    }, [trackCount]);

    return {
        currentIndex,
        currentTrack,
        currentUrl,
        playing,
        progress,
        duration,
        waveform,
        toggle, next, prev, seek, playIndex,
    };
};

const PlayPauseIcon = ({ playing }) => (
    playing ? (
        <svg viewBox="0 0 24 24" width="20" height="20"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" /></svg>
    ) : (
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M7 4 L20 12 L7 20 Z" fill="currentColor" /></svg>
    )
);

const PlayingPulse = () => (
    <span className="hn-pulse" aria-hidden="true">
        <span /><span /><span />
    </span>
);

const Player = ({ release }) => {
    const ru = useSiteLanguage() === 'ru';
    const tracks = useMemo(() => (release?.tracks?.length ? release.tracks : []), [release]);
    const releaseTitle = release ? `${release.artists || ''} — ${release.title || ''}`.replace(/^—\s*|\s*—\s*$/g, '') : '';
    const player = usePlaylistPlayer(tracks);
    const [expanded, setExpanded] = useState(false);
    const hasTracks = tracks.length > 0;
    const bars = player.waveform || FAKE_BARS;
    const liveTitle = player.currentTrack ? `${player.currentTrack.artist || release?.artists || ''} — ${getTrackTitle(player.currentTrack, player.currentIndex)}`.replace(/^—\s*|\s*—\s*$/g, '') : '';
    const title = liveTitle || releaseTitle;

    const onWaveClick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        player.seek(rel);
    };
    const onWaveKeyDown = (event) => {
        const next = keyboardSeek(event.key, player.progress, player.duration);
        if (next === null || !player.currentUrl) return;
        event.preventDefault();
        event.stopPropagation();
        player.seek(next);
    };

    return (
        <div className={`hn-player${expanded ? ' expanded' : ''}`}>
            <AnimatePresence initial={false}>
                {expanded && hasTracks && (
                    <motion.div
                        key="drawer"
                        className="hn-player-drawer"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
                    >
                        <div className="hn-player-drawer-inner">
                            <div className="hn-player-drawer-head">
                                <span>{ru ? 'ПЛЕЙЛИСТ' : 'NOW PLAYING'}</span>
                                <span>{ru ? `ТРЕКИ: ${tracks.length}` : `${tracks.length} ${tracks.length === 1 ? 'TRACK' : 'TRACKS'}`}</span>
                            </div>
                            <ul className="hn-player-tracks">
                                {tracks.map((t, i) => {
                                    const active = i === player.currentIndex;
                                    const url = getTrackUrl(t);
                                    return (
                                        <li
                                            key={t.id || i}
                                        >
                                            <button type="button" disabled={!url}
                                                className={`hn-player-track${active ? ' active' : ''}${!url ? ' disabled' : ''}`}
                                                aria-current={active ? 'true' : undefined}
                                                onClick={() => player.playIndex(i)}>
                                            <span className="hn-player-track-num">{String(i + 1).padStart(2, '0')}</span>
                                            <span className="hn-player-track-title">{getTrackTitle(t, i)}</span>
                                            <span className="hn-player-track-meta">
                                                {active && player.playing ? <PlayingPulse /> : (t.duration || formatTime(active ? player.duration : 0) || '')}
                                            </span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <div className="hn-player-bar-row">
                <button
                    className="hn-player-nav"
                    onClick={player.prev}
                    disabled={tracks.length < 2}
                    aria-label={ru ? 'Предыдущий трек' : 'Previous track'}
                >
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>

                <div className="hn-player-pill">
                    <div className="hn-player-title">{title || (ru ? 'НЕТ АУДИО' : 'NO TRACK')}</div>
                    <div className="hn-player-row">
                        <button
                            className="hn-player-play"
                            onClick={player.toggle}
                            disabled={!player.currentUrl}
                            aria-label={player.playing ? (ru ? 'Пауза' : 'Pause') : (ru ? 'Воспроизвести' : 'Play')}
                        >
                            <PlayPauseIcon playing={player.playing} />
                        </button>

                        <div
                            className="hn-player-wave"
                            role="slider"
                            aria-label={ru ? 'Позиция в треке' : 'Track position'}
                            aria-valuemin={0}
                            aria-valuemax={1}
                            aria-valuenow={player.progress}
                            aria-valuetext={`${formatTime(player.progress * player.duration)} ${ru ? 'из' : 'of'} ${formatTime(player.duration)}`}
                            tabIndex={player.currentUrl ? 0 : -1}
                            aria-disabled={!player.currentUrl}
                            onClick={player.currentUrl ? onWaveClick : undefined}
                            onKeyDown={onWaveKeyDown}
                        >
                            {bars.map((h, i) => {
                                const pos = (i + 0.5) / bars.length;
                                const played = pos <= player.progress;
                                return (
                                    <span
                                        key={i}
                                        className={`hn-player-bar${played ? ' played' : ''}`}
                                        style={{ height: `${h * 100}%` }}
                                    />
                                );
                            })}
                        </div>

                        <button
                            className="hn-player-expand"
                            onClick={() => setExpanded((v) => !v)}
                            disabled={!hasTracks}
                            aria-label={expanded ? (ru ? 'Свернуть плейлист' : 'Collapse playlist') : (ru ? 'Развернуть плейлист' : 'Expand playlist')}
                            aria-expanded={expanded}
                        >
                            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" style={{ transform: expanded ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.25s ease' }}>
                                <path d="M6 14 L12 8 L18 14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </button>
                    </div>
                </div>

                <button
                    className="hn-player-nav"
                    onClick={player.next}
                    disabled={tracks.length < 2}
                    aria-label={ru ? 'Следующий трек' : 'Next track'}
                >
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>
            </div>
        </div>
    );
};

// ================ mix switcher ================

function MixPlaylist({ mix, detail, ru, onStop }) {
    const tracks = (Array.isArray(mix.tracks) ? mix.tracks : []).filter(track => track?.title || track?.artist);
    const playlist = ru ? 'Треклист' : 'Tracklist';
    const soon = ru ? 'Первый микс — в конце декабря' : 'First mix coming at the end of December';
    if (!detail) return <button className={'mix-down' + (mix.pending ? '' : ' with-player')} onClick={() => onStop(1)}>
        {mix.pending ? soon : playlist} <span aria-hidden="true">↓</span>
    </button>;
    return <section className="mix-list" aria-label={playlist}>
        <div>
            <span className="mix-kicker">Gunfingers TV · {playlist}</span>
            <h2>{mix.pending ? (ru ? 'Скоро' : 'Coming soon') : mix.title}</h2>
            {tracks.length ? <ol tabIndex={0} aria-label={playlist}>
                {tracks.map((track, i) => <li key={track.id || i}>
                    <small>{String(i + 1).padStart(2, '0')}</small>
                    <span>{[track.artist, track.title].filter(Boolean).join(' — ')}</span>
                </li>)}
            </ol> : <p>{mix.pending ? soon : (ru ? 'Треклист скоро появится' : 'Tracklist coming soon')}</p>}
        </div>
        <button onClick={() => onStop(0)}>↑ {ru ? 'К телевизору' : 'Back to TV'}</button>
    </section>;
}

const MixSwitcher = ({ mixes, currentIndex, onIndex, playing, onTogglePlay }) => {
    const mix = mixes?.[currentIndex];
    const title = mix ? `${mix.artists ? mix.artists + ' — ' : ''}${mix.title || ''}`.trim() : 'NO MIX';
    const canPrev = mixes?.length > 1;
    const canNext = mixes?.length > 1;
    const prev = () => onIndex((currentIndex - 1 + mixes.length) % mixes.length);
    const next = () => onIndex((currentIndex + 1) % mixes.length);
    return (
        <div className="hn-player">
            <div className="hn-player-bar-row">
                <button className="hn-player-nav" onClick={prev} disabled={!canPrev} aria-label="Previous mix">
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>
                <div className="hn-player-pill">
                    <div className="hn-player-title">{title}</div>
                    <div className="hn-player-row">
                        <button
                            className="hn-player-play"
                            onClick={onTogglePlay}
                            disabled={!mix?.youtubeUrl}
                            aria-label={playing ? 'Pause mix' : 'Play mix'}
                        >
                            <PlayPauseIcon playing={playing} />
                        </button>
                        <div className="hn-mix-meta">
                            <span>MIX {String(currentIndex + 1).padStart(2, '0')} / {String(mixes.length).padStart(2, '0')}</span>
                            {mix?.recordDate && <span>{mix.recordDate}</span>}
                        </div>
                    </div>
                </div>
                <button className="hn-player-nav" onClick={next} disabled={!canNext} aria-label="Next mix">
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>
            </div>
        </div>
    );
};

// ================ bottom action ================

const BottomAction = ({ label, href, contact, onPrev, onNext, canPrev, canNext, single = false, light = false, disabled = false, status = null }) => {
    const ru = useSiteLanguage() === 'ru';
    const dialog = useRef(null);
    const [brief,setBrief] = useState('');
    const onClick = () => {
        if (contact) {
            measure('brief','about');
            dialog.current.showModal();
            return;
        }
        if (href) window.open(href, '_blank', 'noopener,noreferrer');
    };
    return (
        <div className={`hn-player${light ? ' hn-player-light' : ''}`}>
            {status && <span className="hn-a11y-status" role="status">{status}</span>}
            {contact && <dialog className="project-dialog" aria-label={label} ref={dialog}>
                <div className="project-sheet">
                    <div className="project-head"><strong>MUVS</strong>
                        <button aria-label={ru ? 'Закрыть' : 'Close'} onClick={()=>dialog.current.close()}>×</button>
                    </div>
                    <Enquiry ru={ru} subject="about" context="MUVS" chat={/^https:\/\/t\.me\//.test(href) ? href : null}
                        brief={brief} setBrief={setBrief} />
                </div>
            </dialog>}
            <div className="hn-player-bar-row">
                {!single && <button className="hn-player-nav" onClick={onPrev} disabled={!canPrev} aria-label={ru ? 'Назад' : 'Previous'}>
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>}

                <button type="button" className="hn-action-pill" onClick={onClick} disabled={disabled}>
                    {disabled && <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>}
                    {label}
                </button>

                {!single && <button className="hn-player-nav" onClick={onNext} disabled={!canNext} aria-label={ru ? 'Далее' : 'Next'}>
                    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                        <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                    </svg>
                </button>}
            </div>
        </div>
    );
};

// ================ debug panel ================

const Row = ({ label, value, onChange, min = -30, max = 30, step = 0.1 }) => (
    <div className="dbg-row">
        <span className="dbg-label">{label}</span>
        <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
        <input type="number" step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="dbg-num" />
    </div>
);

const SelectRow = ({ label, value, onChange, options }) => (
    <label className="dbg-select-row">
        <span className="dbg-label">{label}</span>
        <select value={value} onChange={(e) => onChange(e.target.value)}>
            {options.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
            ))}
        </select>
    </label>
);

const Vec3Block = ({ title, vec, setVec }) => (
    <div className="dbg-block">
        <div className="dbg-title">{title}</div>
        {['x', 'y', 'z'].map((k) => (
            <Row key={k} label={k.toUpperCase()} value={vec[k]} onChange={(v) => setVec({ ...vec, [k]: v })} />
        ))}
    </div>
);

const DebugPanel = ({
    cfg, setCfg, currentIndex, goTo, progressRef, onSaveToServer, onResetServer,
    hubMode = false, hubPhase = 'section', sectionKey = 'music', sectionEntryStop = 0,
    simple = false, hasTv = false, hideBillboard = false, showCodeCaption = false,
    tunerItems = [], tunerItemIndex = 0, tunerScope = 'item', onTunerItem,
    visibleStopCount = null,
}) => {
    const [open, setOpen] = useState(true);
    const [editIdx, setEditIdx] = useState(currentIndex);
    const [progress, setProgress] = useState(0);
    const [tunerPage, setTunerPage] = useState(0);
    const [tunerPageCount, setTunerPageCount] = useState(1);
    const panelRef = useRef(null);
    const pageViewportRef = useRef(null);
    const lastPageWheelRef = useRef(0);
    const inMenu = hubMode && hubPhase === 'menu';
    const inTransition = hubMode && hubPhase === 'travel';
    const inSection = !hubMode || hubPhase === 'section';
    const tunerStopCount = visibleStopCount ?? cfg.stops.length;

    useEffect(() => { setEditIdx(currentIndex); }, [currentIndex]);

    useLayoutEffect(() => {
        if (!open || !pageViewportRef.current) return undefined;
        const viewport = pageViewportRef.current;
        const measure = () => {
            const count = Math.max(1, Math.ceil(viewport.scrollHeight / Math.max(1, viewport.clientHeight)));
            setTunerPageCount(count);
            setTunerPage((current) => Math.min(current, count - 1));
        };
        const frameId = requestAnimationFrame(measure);
        const observer = new ResizeObserver(measure);
        observer.observe(viewport);
        if (viewport.firstElementChild) observer.observe(viewport.firstElementChild);
        return () => {
            cancelAnimationFrame(frameId);
            observer.disconnect();
        };
    }, [open, inMenu, inTransition, inSection, editIdx, sectionKey, hasTv, simple, hideBillboard, showCodeCaption, tunerScope, tunerItemIndex, tunerStopCount]);

    useEffect(() => {
        const viewport = pageViewportRef.current;
        if (!viewport) return;
        viewport.scrollTo({ top: tunerPage * viewport.clientHeight, behavior: 'smooth' });
    }, [tunerPage]);

    useEffect(() => {
        setTunerPage(0);
    }, [inMenu, inTransition, inSection, editIdx, sectionKey, tunerScope, tunerItemIndex]);

    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return undefined;
        const stopSceneGesture = (event) => {
            event.stopPropagation();
            if (event.type !== 'wheel') return;
            event.preventDefault();
            if (!event.target.closest('.dbg-page-viewport') || Math.abs(event.deltaY) < 8) return;
            const now = Date.now();
            if (now - lastPageWheelRef.current < 320) return;
            lastPageWheelRef.current = now;
            setTunerPage((current) => Math.max(0, Math.min(tunerPageCount - 1, current + (event.deltaY > 0 ? 1 : -1))));
        };
        panel.addEventListener('wheel', stopSceneGesture, { passive: false });
        panel.addEventListener('touchstart', stopSceneGesture, { passive: true });
        panel.addEventListener('touchmove', stopSceneGesture, { passive: true });
        panel.addEventListener('touchend', stopSceneGesture, { passive: true });
        return () => {
            panel.removeEventListener('wheel', stopSceneGesture);
            panel.removeEventListener('touchstart', stopSceneGesture);
            panel.removeEventListener('touchmove', stopSceneGesture);
            panel.removeEventListener('touchend', stopSceneGesture);
        };
    }, [tunerPageCount]);

    useEffect(() => {
        let raf;
        const loop = () => {
            setProgress(progressRef.current || 0);
            raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(raf);
    }, [progressRef]);

    const updateStop = (idx, patch) => {
        const stops = cfg.stops.map((s, i) => (i === idx ? { ...s, ...patch } : s));
        setCfg({ ...cfg, stops });
    };

    const stop = cfg.stops[editIdx];
    const contextLabel = inMenu
        ? 'menu'
        : inTransition
            ? 'transition'
            : `${sectionKey} · frame ${editIdx - sectionEntryStop + 1}`;

    const [savedFlash, setSavedFlash] = useState(false);
    const exportCfg = () => {
        const txt = JSON.stringify(cfg, null, 2);
        navigator.clipboard?.writeText(txt);
        console.log('camera config:', cfg);
    };
    const saveCfg = async () => {
        try {
            await onSaveToServer?.(cfg);
            setSavedFlash(true);
            setTimeout(() => setSavedFlash(false), 900);
        } catch (e) { console.error('save failed', e); }
    };
    const clearSaved = async () => {
        await onResetServer?.();
    };

    if (!open) return <button className="dbg-toggle" onClick={() => setOpen(true)}>cam</button>;

    return (
        <div className="dbg-panel" ref={panelRef}>
            <div className="dbg-head">
                <span>camera tuner · {contextLabel}</span>
                <span className="dbg-progress">{(progress * 100).toFixed(0)}%</span>
                <button onClick={saveCfg} className={`dbg-btn dbg-btn-primary ${savedFlash ? 'flash' : ''}`}>{savedFlash ? 'saved!' : 'save'}</button>
                <button onClick={clearSaved} className="dbg-btn">reset</button>
                <button onClick={exportCfg} className="dbg-btn">copy</button>
                <button onClick={() => setOpen(false)} className="dbg-btn">×</button>
            </div>

            <div className="dbg-page-viewport" ref={pageViewportRef}>
            <div className="dbg-page-content">

            {inSection && tunerItems.length > 0 && (
                <label className="dbg-select-row">
                    <span className="dbg-label">item</span>
                    <select
                        value={tunerScope === 'section' ? 'section' : `item:${tunerItemIndex}`}
                        onChange={(e) => onTunerItem?.(e.target.value)}
                    >
                        <option value="section">SECTION DEFAULT</option>
                        {tunerItems.map((item, index) => (
                            <option key={sceneItemKey(item, index)} value={`item:${index}`}>
                                {String(index + 1).padStart(2, '0')} · {item.title || item.name || `Item ${index + 1}`}
                            </option>
                        ))}
                    </select>
                </label>
            )}

            {inSection && <div className="dbg-stops">
                {cfg.stops.map((_, i) => i >= sectionEntryStop && i < tunerStopCount && (
                    <button
                        key={i}
                        onClick={() => { goTo(i); setEditIdx(i); }}
                        className={`dbg-stop ${currentIndex === i ? 'active' : ''} ${editIdx === i ? 'editing' : ''}`}
                    >
                        frame {i - sectionEntryStop + 1}
                    </button>
                ))}
            </div>}

            {inSection && <div className="dbg-edit-hint">camera and objects visible in this frame</div>}

            {inMenu && (
                <div className="dbg-block">
                    <div className="dbg-title">hub menu (ring)</div>
                    <Row label="ring r"   value={cfg.hub?.ringRadius ?? 9}  min={4}   max={24}  step={0.1}  onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, ringRadius: v } })} />
                    {window.matchMedia('(min-width: 769px)').matches ? (
                        <Row label="cam dist desktop" value={cfg.hub?.camDistDesktop ?? 9.5} min={3} max={30} step={0.1} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, camDistDesktop: v } })} />
                    ) : (
                        <Row label="cam dist mobile" value={cfg.hub?.camDistMobile ?? 11} min={3} max={30} step={0.1} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, camDistMobile: v } })} />
                    )}
                    <Row label="cam y"    value={cfg.hub?.camY ?? 2.6}      min={0.2} max={10}  step={0.05} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, camY: v } })} />
                    <Row label="look y"   value={cfg.hub?.lookY ?? 2.5}     min={0}   max={8}   step={0.05} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, lookY: v } })} />
                    <Row label="fov"      value={cfg.hub?.fov ?? 50}        min={25}  max={100} step={1}    onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, fov: v } })} />
                    <Row label="sect dist" value={cfg.hub?.sectionDist ?? 56} min={24} max={140} step={1}   onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, sectionDist: v } })} />
                    <Row label="item sz"  value={cfg.hub?.itemSize ?? 3.4}  min={1}   max={7}   step={0.05} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, itemSize: v } })} />
                    <Row label="item y"   value={cfg.hub?.itemY ?? 2.45}    min={0}   max={6}   step={0.05} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, itemY: v } })} />
                    <Row label="caption gap" value={cfg.hub?.captionOffset ?? DEFAULT_HUB.captionOffset} min={-8} max={8} step={0.05} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, captionOffset: v } })} />
                    <Row label="caption y" value={cfg.hub?.captionY ?? DEFAULT_HUB.captionY} min={-1} max={5} step={0.02} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, captionY: v } })} />
                    <Row label="caption tilt" value={cfg.hub?.captionTilt ?? DEFAULT_HUB.captionTilt} min={-90} max={90} step={1} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, captionTilt: v } })} />
                    <Row label="caption size" value={cfg.hub?.captionSize ?? DEFAULT_HUB.captionSize} min={0.05} max={2} step={0.01} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, captionSize: v } })} />
                    <p className="dbg-hint">Transition timing: Settings → Визуальный стиль.</p>
                </div>
            )}

            {inTransition && (
                <div className="dbg-block">
                    <div className="dbg-title">menu → section transition</div>
                    <p className="dbg-hint">Transition timing: Settings → Визуальный стиль.</p>
                    <Row label="distance" value={cfg.hub?.sectionDist ?? 56} min={24} max={140} step={1} onChange={(v) => setCfg({ ...cfg, hub: { ...cfg.hub, sectionDist: v } })} />
                </div>
            )}

            {inSection && <Vec3Block title="camera position" vec={stop.pos} setVec={(v) => updateStop(editIdx, { pos: v })} />}
            {inSection && <Vec3Block title="camera look at"  vec={stop.look} setVec={(v) => updateStop(editIdx, { look: v })} />}

            {inSection && <div className="dbg-block">
                <div className="dbg-title">fov · stop {editIdx}</div>
                <Row label="fov" value={stop.fov} min={10} max={120} step={1} onChange={(v) => updateStop(editIdx, { fov: v })} />
            </div>}

            {inSection && editIdx === 0 && !hideBillboard && <div className="dbg-block">
                <div className="dbg-title">billboard</div>
                <Row label="cov sz" value={cfg.billboard.coverSize}  min={0.5} max={6}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, coverSize: v } })} />
                <Row label="cov y"  value={cfg.billboard.coverY}     min={-3}  max={3}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, coverY: v } })} />
                <Row label="ttl y"  value={cfg.billboard.titleY}     min={-3}  max={5}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, titleY: v } })} />
                <Row label="ttl z"  value={cfg.billboard.titleZ}     min={-3}  max={3}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, titleZ: v } })} />
                <Row label="ttl sz" value={cfg.billboard.titleSize}  min={0.1} max={3}  step={0.02} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, titleSize: v } })} />
                <SelectRow label="title font" value={cfg.billboard.titleFont} options={RELEASE_FONT_OPTIONS} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, titleFont: v } })} />
                {sectionKey !== 'music' && <>
                    <Row label="art y"  value={cfg.billboard.artistY}    min={-3}  max={5}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, artistY: v } })} />
                    <Row label="art z"  value={cfg.billboard.artistZ}    min={-3}  max={3}  step={0.05} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, artistZ: v } })} />
                    <Row label="art sz" value={cfg.billboard.artistSize} min={0.1} max={2}  step={0.02} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, artistSize: v } })} />
                    <SelectRow label="artist font" value={cfg.billboard.artistFont} options={RELEASE_FONT_OPTIONS} onChange={(v) => setCfg({ ...cfg, billboard: { ...cfg.billboard, artistFont: v } })} />
                </>}
            </div>}

            {inSection && editIdx === sectionEntryStop && showCodeCaption && <div className="dbg-block">
            <div className="dbg-title">object caption</div>
                <Row label="x" value={cfg.codeCaption.pos.x} min={-15} max={15} step={0.05} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, pos: { ...cfg.codeCaption.pos, x: v } } })} />
                <Row label="y" value={cfg.codeCaption.pos.y} min={-2} max={8} step={0.01} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, pos: { ...cfg.codeCaption.pos, y: v } } })} />
                <Row label="z" value={cfg.codeCaption.pos.z} min={-15} max={20} step={0.05} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, pos: { ...cfg.codeCaption.pos, z: v } } })} />
                <Row label="tilt" value={cfg.codeCaption.tilt} min={-90} max={90} step={1} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, tilt: v } })} />
                <Row label="turn" value={cfg.codeCaption.rotation} min={-180} max={180} step={1} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, rotation: v } })} />
                <Row label="scale" value={cfg.codeCaption.scale} min={0.5} max={15} step={0.1} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, scale: v } })} />
                <Row label="width" value={cfg.codeCaption.width} min={160} max={900} step={10} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, width: v } })} />
                <Row label="font" value={cfg.codeCaption.fontSize} min={8} max={40} step={1} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, fontSize: v } })} />
                <Row label="line" value={cfg.codeCaption.lineHeight} min={0.8} max={2.5} step={0.05} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, lineHeight: v } })} />
                <Row label="space" value={cfg.codeCaption.letterSpacing} min={0} max={0.5} step={0.01} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, letterSpacing: v } })} />
                <Row label="height" value={cfg.codeCaption.maxHeight} min={1} max={30} step={0.5} onChange={(v) => setCfg({ ...cfg, codeCaption: { ...cfg.codeCaption, maxHeight: v } })} />
            </div>}

            {inSection && editIdx === 2 && !simple && <div className="dbg-block">
                <div className="dbg-title">stack (links)</div>
                <Row label="x"      value={cfg.stack.pos.x}  min={-15} max={15} step={0.1} onChange={(v) => setCfg({ ...cfg, stack: { ...cfg.stack, pos: { ...cfg.stack.pos, x: v } } })} />
                <Row label="y"      value={cfg.stack.pos.y}  min={-3}  max={10} step={0.05} onChange={(v) => setCfg({ ...cfg, stack: { ...cfg.stack, pos: { ...cfg.stack.pos, y: v } } })} />
                <Row label="z"      value={cfg.stack.pos.z}  min={-5}  max={30} step={0.1} onChange={(v) => setCfg({ ...cfg, stack: { ...cfg.stack, pos: { ...cfg.stack.pos, z: v } } })} />
                <Row label="size"   value={cfg.stack.boxSize} min={0.2} max={2} step={0.02} onChange={(v) => setCfg({ ...cfg, stack: { ...cfg.stack, boxSize: v } })} />
                <Row label="gap"    value={cfg.stack.gap}     min={0}   max={0.5} step={0.01} onChange={(v) => setCfg({ ...cfg, stack: { ...cfg.stack, gap: v } })} />
            </div>}

            {inSection && editIdx === 2 && !simple && <div className="dbg-block">
                <div className="dbg-title">support text</div>
                <Row label="x"        value={cfg.support.pos.x}    min={-15} max={15} step={0.1} onChange={(v) => setCfg({ ...cfg, support: { ...cfg.support, pos: { ...cfg.support.pos, x: v } } })} />
                <Row label="y"        value={cfg.support.pos.y}    min={-1}  max={3}  step={0.01} onChange={(v) => setCfg({ ...cfg, support: { ...cfg.support, pos: { ...cfg.support.pos, y: v } } })} />
                <Row label="z"        value={cfg.support.pos.z}    min={-5}  max={30} step={0.1} onChange={(v) => setCfg({ ...cfg, support: { ...cfg.support, pos: { ...cfg.support.pos, z: v } } })} />
                <Row label="meta sz"  value={cfg.support.metaSize} min={0.1} max={1}  step={0.02} onChange={(v) => setCfg({ ...cfg, support: { ...cfg.support, metaSize: v } })} />
                <Row label="text sz"  value={cfg.support.fontSize} min={0.1} max={2}  step={0.02} onChange={(v) => setCfg({ ...cfg, support: { ...cfg.support, fontSize: v } })} />
            </div>}

            {inSection && editIdx === 0 && hasTv && <div className="dbg-block">
                <div className="dbg-title">tv (mixes)</div>
                <Row label="x"     value={cfg.tv.pos.x}  min={-15} max={15} step={0.05} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, pos: { ...cfg.tv.pos, x: v } } })} />
                <Row label="y"     value={cfg.tv.pos.y}  min={-3}  max={10} step={0.05} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, pos: { ...cfg.tv.pos, y: v } } })} />
                <Row label="z"     value={cfg.tv.pos.z}  min={-5}  max={30} step={0.05} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, pos: { ...cfg.tv.pos, z: v } } })} />
                <Row label="scale" value={cfg.tv.scale}  min={1}   max={20} step={0.05} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, scale: v } })} />
                <Row label="iframe x" value={cfg.tv.iframeShift.x} min={-3} max={3} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, iframeShift: { ...cfg.tv.iframeShift, x: v } } })} />
                <Row label="iframe y" value={cfg.tv.iframeShift.y} min={-3} max={3} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, iframeShift: { ...cfg.tv.iframeShift, y: v } } })} />
                <Row label="iframe z" value={cfg.tv.iframeShift.z || 0} min={-2} max={2} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, iframeShift: { ...cfg.tv.iframeShift, z: v } } })} />
                <Row label="iframe scale" value={cfg.tv.iframeScale} min={1} max={200} step={0.5} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, iframeScale: v } })} />
                <Row label="play stop0 z" value={cfg.tv.playStop0Z ?? 5.6} min={-5} max={30} step={0.05} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, playStop0Z: v } })} />
                <Row label="screen x0" value={cfg.tv.screen.x0} min={0} max={1} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, screen: { ...cfg.tv.screen, x0: v } } })} />
                <Row label="screen x1" value={cfg.tv.screen.x1} min={0} max={1} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, screen: { ...cfg.tv.screen, x1: v } } })} />
                <Row label="screen y0" value={cfg.tv.screen.y0} min={0} max={1} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, screen: { ...cfg.tv.screen, y0: v } } })} />
                <Row label="screen y1" value={cfg.tv.screen.y1} min={0} max={1} step={0.005} onChange={(v) => setCfg({ ...cfg, tv: { ...cfg.tv, screen: { ...cfg.tv.screen, y1: v } } })} />
            </div>}

            {inSection && editIdx === 1 && <div className="dbg-block">
                <div className="dbg-title">captions and photos</div>
                <Row label="floor txt z" value={cfg.floorTextZ} min={-15} max={20} onChange={(v) => setCfg({ ...cfg, floorTextZ: v })} />
                <Row label="photo z"     value={cfg.photoZ}     min={-15} max={20} onChange={(v) => setCfg({ ...cfg, photoZ: v })} />
            </div>}

            {inSection && editIdx === tunerStopCount - 1 && <div className="dbg-block">
                <div className="dbg-title">scene depth</div>
                <Row label="fog near"    value={cfg.fogNear}    min={0}   max={50} step={0.5} onChange={(v) => setCfg({ ...cfg, fogNear: v })} />
                <Row label="fog far"     value={cfg.fogFar}     min={5}   max={120} step={1} onChange={(v) => setCfg({ ...cfg, fogFar: v })} />
            </div>}
            </div>
            </div>

            <div className="dbg-pagination">
                <button
                    type="button"
                    className="dbg-page-btn"
                    onClick={() => setTunerPage((current) => Math.max(0, current - 1))}
                    disabled={tunerPage === 0}
                    aria-label="Previous tuner page"
                >
                    ‹
                </button>
                <span>page {tunerPage + 1} / {tunerPageCount}</span>
                <button
                    type="button"
                    className="dbg-page-btn"
                    onClick={() => setTunerPage((current) => Math.min(tunerPageCount - 1, current + 1))}
                    disabled={tunerPage >= tunerPageCount - 1}
                    aria-label="Next tuner page"
                >
                    ›
                </button>
            </div>
        </div>
    );
};

const StopIndicator = ({ count, currentIndex, goTo, startIndex = 0 }) => (
    <nav className="hn-dots" aria-label="Scene stops">
        {Array.from({ length: Math.max(0, count - startIndex) }).map((_, offset) => {
            const i = offset + startIndex;
            return (
            <button
                key={i}
                className={`hn-dot ${currentIndex === i ? 'active' : ''}`}
                onClick={() => goTo(i)}
                aria-label={`Go to stop ${i + 1}`}
                aria-current={currentIndex === i ? 'step' : undefined}
            />
            );
        })}
    </nav>
);

// ================ shell ================

// Configurable 3D shell. Accepts a flat list of "items" (release-like records:
// title, artists, description, releaseDate, coverImage, *Url). When `simple`,
// the platform stack, support text and player are hidden — useful for
// non-music pages that only need the billboard + floor text. cfgStorageKey
// scopes the camera/billboard tuner config per page so /about can be tuned
// independently from /. serverCfgKey, when provided, also persists the cfg
// into siteSettings under that key (used only by the music home for now).
export const Scene3DShell = ({
    items: itemsProp = null,
    simple = false,
    cfgStorageKey = CFG_STORAGE_KEY,
    serverCfgKey = null,
    stopCount = 4,
    showDebug = false,
    bottomAction = null,
    portfolio = null,
    richText = false,
    tvMixes = null,
    hub = false,
    initialKey = null,
    initialStop = 0,
    defaultStopOffset = 0,
    returnToHubKey = null,
    initialReleaseSlug = null,
    initialItemSlug = null,
}) => {
    const { releases, mixes, projects, about, siteSettings, updateSiteSettings, isLoaded } = useData();
    const language = useSiteLanguage();
    const ru = language === 'ru';
    const navigate = useNavigate();
    const filmLocation = useLocation();
    const visualEffects = useMemo(() => normalizeVisualEffects(siteSettings?.visualEffects), [siteSettings?.visualEffects]);
    const visualEffectsRef = useRef(visualEffects);
    useLayoutEffect(() => { visualEffectsRef.current = visualEffects; }, [visualEffects]);

    const displayItems = React.useMemo(() => {
        const source = itemsProp ?? releases;
        const sorted = (source || [])
            .filter((item) => item.active !== false)
            .sort((a, b) => (a.order || 0) - (b.order || 0));
        return sorted;
    }, [itemsProp, releases]);

    const initialCfg = useMemo(() => ({
        ...DEFAULT_CFG,
        stops: buildDefaultStops(stopCount + defaultStopOffset).slice(defaultStopOffset),
    }), [stopCount, defaultStopOffset]);

    const [cfg, setCfg] = useState(initialCfg);
    const [cfgReady, setCfgReady] = useState(false);
    const cfgRef = useRef(cfg);

    // ---- hub (3D ring menu) state ----
    // Returning from a foreign section: the initializer only READS (StrictMode
    // double-invokes initializers, so a destructive read here would eat the
    // token on the first invocation); the idempotent delete happens in an effect.
    const [hubInit] = useState(() => {
        if (!hub) return null;
        if (initialKey && HUB_IN_CANVAS.has(initialKey)) {
            const idx = Math.max(0, HUB_ITEMS.findIndex((item) => item.key === initialKey));
            return { idx, returning: false, entered: initialKey };
        }
        let info = null;
        try {
            const raw = sessionStorage.getItem(HUB_RETURN_KEY);
            if (raw) {
                const v = JSON.parse(raw);
                if (v?.key && Date.now() - (v.ts || 0) < 3600000) info = v;
            }
        } catch { /* ignore */ }
        const idx = info ? Math.max(0, HUB_ITEMS.findIndex((m) => m.key === info.key)) : 0;
        return { idx, returning: !!info, entered: null };
    });
    useEffect(() => {
        if (!hub) return;
        try { sessionStorage.removeItem(HUB_RETURN_KEY); } catch { /* ignore */ }
    }, [hub]);
    const hubStateRef = useRef(hub ? {
        phase: hubInit.entered ? 'section' : (hubInit.returning ? 'foreign' : 'menu'),
        tt: (hubInit.entered || hubInit.returning) ? 1 : 0,
        dir: hubInit.returning ? -1 : 0,
        menuIndex: hubInit.idx + HUB_ITEMS.length,
        angle: (hubInit.idx + HUB_ITEMS.length) * HUB_SPACING,
        menuOffset: 0,
        dustRebaseX: 0,
        travelAnchorX: (hubInit.idx + HUB_ITEMS.length) * HUB_SPACING,
        foreignKey: null,
        done: false,
    } : null);
    const [hubPhase, setHubPhase] = useState(() => (hub ? hubStateRef.current.phase : 'section'));
    const [sectionApproached, approachSection] = useReducer(sectionApproachReducer,
        { hub, phase: hubPhase }, initialSectionApproached);
    const [ringIndex, setRingIndex] = useState(hubInit?.idx ?? 0);
    const [activeKey, setActiveKey] = useState(hubInit?.entered || 'music');
    const reading = hub && (activeKey === 'about' || activeKey === 'code') && !showDebug && !siteSettings?.cameraTunerEnabled;
    const [pages, setPages] = useState([]);
    const activeStopCount = hub && activeKey === 'radio' ? 1
        : hub && activeKey === 'mixes' ? 2
        : reading ? 1 + Math.max(1, pages.length)
        : hub && activeKey === 'music' ? Math.min(3, stopCount) : stopCount;
    useLayoutEffect(() => {
        const stops = reading && pages.length ? [cfg.stops[0], ...pages] : cfg.stops.slice(0, activeStopCount);
        cfgRef.current = { ...cfg, stops };
    }, [activeStopCount, cfg, pages, reading]);
    const sectionControls = !hub || hubPhase === 'section';
    const cfgContext = hub && hubPhase === 'menu' ? 'menu' : activeKey;
    const activeServerCfgKey = cfgContext === 'menu'
        ? serverCfgKey
        : (HUB_SECTION_CONFIG_KEYS[cfgContext] || serverCfgKey);

    const musicSection = useMemo(() => ({
        items: displayItems,
        simple,
        tvMixes,
        portfolio,
        richText,
        bottomAction,
    }), [displayItems, simple, tvMixes, portfolio, richText, bottomAction]);

    const mixesItems = useMemo(() => {
        const source = (mixes || []).filter(visibleMix);
        if (!source.length) return [{ id: 'upcoming', title: 'Mixes', pending: true }];
        return [...source]
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map((mix) => ({
                ...mix,
                artists: mix.artists || 'MUVS',
                releaseDate: mix.releaseDate || mix.recordDate || mix.date || '',
                coverImage: mix.coverImage || mix.backgroundImage || '',
            }));
    }, [mixes]);

    const codeItems = useMemo(() => {
        const source = (projects || []).filter(visibleProject);
        return [...source]
            .sort((a, b) => (a.order || 0) - (b.order || 0))
            .map((project) => ({
                ...project,
                artists: project.artists || project.type || 'PROJECT',
                artistsRu: project.artistsRu || project.typeRu,
                releaseDate: project.releaseDate || project.date || '',
                coverImage: project.coverImage || project.thumbnail || '',
                description: project.description || '',
                fullDescription: project.fullDescription || project.description || '',
            }));
    }, [projects]);

    const aboutItems = useMemo(() => (
        about?.title || about?.content || about?.backgroundImage
            ? [{
                id: about.id || 'about',
                title: about.title || '',
                artists: 'MUVS',
                description: about.content || '',
                descriptionRu: about.contentRu,
                releaseDate: '',
                coverImage: about.backgroundImage || '',
            }]
            : []
    ), [about]);

    const requestUrl = siteSettings?.socialLinks?.telegram || '';
    const hubSections = useMemo(() => ({
        music: musicSection,
        mixes: {
            items: mixesItems,
            simple: true,
            tvMixes: mixesItems,
            comingSoon: !!mixesItems[0]?.pending,
            portfolio: null,
            richText: true,
            bottomAction: null,
        },
        code: {
            items: codeItems,
            simple: true,
            tvMixes: null,
            portfolio: null,
            richText: true,
            showCodeCaption: true,
            fullDescriptionOnly: true,
            bottomAction: { label: ru ? 'НАПИСАТЬ' : 'MAKE REQUEST', href: requestUrl },
        },
        about: {
            items: aboutItems,
            simple: true,
            tvMixes: null,
            portfolio: null,
            richText: false,
            bottomAction: { label: ru ? 'НАПИСАТЬ' : 'MAKE REQUEST', href: requestUrl },
            entryStop: 1,
            hideBillboard: true,
        },
        radio: {
            items: RADIO_STATIONS,
            simple: true,
            tvMixes: null,
            portfolio: null,
            richText: true,
            showCodeCaption: true,
            fullDescriptionOnly: true,
            comingSoon: true,
            bottomAction: { label: ru ? 'СКОРО' : 'COMING SOON', disabled: true },
        },
    }), [musicSection, mixesItems, codeItems, aboutItems, requestUrl, ru]);
    const activeSection = hub ? (hubSections[activeKey] || musicSection) : musicSection;
    const effectiveItems = activeSection.items;
    const sectionEntryStop = activeSection.entryStop ?? 0;
    const [mixIndex, setMixIndex] = useState(0);
    const [mixPlaying, setMixPlaying] = useState(false);
    const [tunerScope, setTunerScope] = useState('item');
    const effectiveMixes = activeSection.tvMixes;
    const currentMix = effectiveMixes?.[mixIndex] || null;

    const startTravelBack = useCallback((swipe = false) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'section') return;
        if (!swipe) beginSceneMotion('hub-return');
        captureHubTravelLane(st);
        st.phase = 'travel';
        st.dir = -1;
        setHubPhase('travel');
    }, []);

    const returnToHub = useCallback(() => {
        if (!returnToHubKey) return;
        try {
            sessionStorage.setItem(HUB_RETURN_KEY, JSON.stringify({ key: returnToHubKey, ts: Date.now() }));
        } catch { /* ignore */ }
        navigate(ROUTES.HOME);
    }, [navigate, returnToHubKey]);

    const { progressRef, currentIndex, goTo } = useSnapScroll(activeStopCount, {
        enabled: sectionControls,
        visualEffectsRef,
        onOverscrollUp: hub ? startTravelBack : (returnToHubKey ? returnToHub : undefined),
        initialIndex: hub && hubInit?.entered ? sectionEntryStop : initialStop,
        minIndex: hub ? sectionEntryStop : 0,
    });
    // Mount the addressed case first. Warm the surrounding scene on intent,
    // before the gesture ends, not while the visitor is still reading.
    const [engaged, setEngaged] = useState(false);
    useEffect(() => {
        if (!hub || engaged) return;
        const controller = new AbortController();
        const prepare = () => {
            controller.abort();
            setEngaged(true);
        };
        for (const event of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'click']) {
            window.addEventListener(event, prepare, { capture: true, passive: true, signal: controller.signal });
        }
        return () => controller.abort();
    }, [hub, engaged]);
    const requestedItem = initialReleaseSlug || initialItemSlug;
    const releaseSwitcher = useReleaseSwitcher(
        effectiveItems.length,
        useCallback(() => goTo(0), [goTo]),
        { enabled: sectionControls, visualEffectsRef, initial: requestedItem
            ? Math.max(0, effectiveItems.findIndex(item => toSlug(item) === toSlug({ slug: requestedItem }))) : 0 },
    );
    const jumpSectionItem = releaseSwitcher.jumpTo;
    const currentRelease = effectiveItems[Math.min(releaseSwitcher.current, effectiveItems.length - 1)];
    const [galleryVideo, setGalleryVideo] = useState(null);
    const albumRelease = cfgReady && sectionControls && !activeSection.simple && activeKey === 'music' ? currentRelease : null;
    const selectAlbumRelease = releaseSwitcher.select;
    useLayoutEffect(() => {
        if (albumRelease) return albumSession.show({ release: albumRelease, releases: effectiveItems, select: selectAlbumRelease });
    }, [albumRelease, effectiveItems, selectAlbumRelease]);
    useEffect(() => onAudioFocus((source) => {
        if (source !== 'mix') setMixPlaying(false);
    }), []);
    const openGalleryVideo = useCallback((clip) => {
        claimAudioFocus('gallery');
        setGalleryVideo(clip);
    }, []);
    const toggleMixPlayback = () => {
        if (!mixPlaying) measure('mixVideo', 'mixes');
        if (!mixPlaying) claimAudioFocus('mix');
        setMixPlaying(!mixPlaying);
    };
    const selectStop = useCallback((index, immediate = false, minOverride = null) => {
        const floor = minOverride ?? (hub ? sectionEntryStop : 0);
        const next = Math.max(floor, Math.min(activeStopCount - 1, index));
        if (next !== currentIndex) beginSceneMotion('section-stop');
        goTo(next, immediate, minOverride);
    }, [activeStopCount, currentIndex, goTo, hub, sectionEntryStop]);
    const selectMix = useCallback((index) => {
        if (index === mixIndex) return;
        beginSceneMotion('section-mix');
        setMixIndex(index);
    }, [mixIndex]);
    const tunerItemIndex = effectiveMixes ? mixIndex : releaseSwitcher.current;
    const tunerItem = effectiveMixes ? currentMix : currentRelease;
    const tunerItemKey = tunerItem ? sceneItemKey(tunerItem, tunerItemIndex) : null;
    const tunerConfigKey = tunerScope === 'item' ? tunerItemKey : null;

    useLayoutEffect(() => {
        if (!isLoaded) return;

        const legacyServerCfg = serverCfgKey ? siteSettings?.[serverCfgKey] : null;
        const sectionServerCfg = activeServerCfgKey ? siteSettings?.[activeServerCfgKey] : null;
        let localFallback = null;
        if (!activeServerCfgKey) {
            try {
                const raw = localStorage.getItem(cfgStorageKey);
                if (raw) localFallback = hydrateCfg(JSON.parse(raw), stopCount);
            } catch { /* ignore invalid legacy cache */ }
        }

        if (cfgContext === 'menu') {
            setCfg(hydrateCfg(sectionServerCfg, stopCount) || localFallback || initialCfg);
            setCfgReady(true);
            return;
        }

        const sectionCfg = hydrateCfg(sectionServerCfg, stopCount)
            // A new radio scene must not inherit an unrelated CMS release pose.
            || (cfgContext === 'radio' ? hydrateCfg(DEFAULT_RADIO_CFG, stopCount) : null)
            || hydrateCfg(legacyServerCfg, stopCount)
            || localFallback
            || initialCfg;
        const itemCfg = tunerConfigKey
            ? hydrateCfg(siteSettings?.sceneItemConfigs?.[cfgContext]?.[tunerConfigKey], stopCount)
            : null;
        const menuCfg = hydrateCfg(legacyServerCfg, stopCount) || initialCfg;
        setCfg({ ...(itemCfg || sectionCfg), hub: menuCfg.hub || DEFAULT_HUB });
        setCfgReady(true);
    }, [
        activeServerCfgKey, cfgContext, cfgStorageKey, initialCfg, isLoaded,
        serverCfgKey, siteSettings, stopCount, tunerConfigKey,
    ]);

    const previousActiveKeyRef = useRef(activeKey);
    useEffect(() => {
        const sectionChanged = previousActiveKeyRef.current !== activeKey;
        previousActiveKeyRef.current = activeKey;
        if (sectionChanged) {
            releaseSwitcher.jumpTo(0);
            setTunerScope('item');
        }
        const nextStop = hub ? sectionEntryStop : initialStop;
        goTo(nextStop, true, nextStop);
    }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

    const startTravelIn = useCallback((entryStop = 0, swipe = false) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'menu') return;
        approachSection('enter');
        if (!swipe) beginSceneMotion('hub-entry');
        captureHubTravelLane(st);
        goTo(entryStop, true, entryStop);
        st.phase = 'travel';
        st.dir = 1;
        st.tt = Math.max(0, st.tt);
        setHubPhase('travel');
    }, [goTo]);

    const startForeign = useCallback((item) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'menu') return;
        beginSceneMotion('hub-route');
        captureHubTravelLane(st);
        st.phase = 'foreign';
        st.dir = 1;
        st.tt = 0;
        st.done = false;
        st.foreignKey = item.key;
        setHubPhase('foreign');
    }, []);

    const hubEnter = useCallback((swipe = false) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'menu') return;
        const item = HUB_ITEMS[hubMod(st.menuIndex)];
        if (HUB_IN_CANVAS.has(item.key)) {
            const entryStop = hubSections[item.key]?.entryStop ?? 0;
            if (item.key !== activeKey) jumpSectionItem(0);
            setActiveKey(item.key);
            startTravelIn(entryStop, swipe === true);
        } else {
            startForeign(item);
        }
    }, [activeKey, hubSections, jumpSectionItem, startTravelIn, startForeign]);

    const hubRotateBy = useCallback((d, swipe = false) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'menu' || !Number.isFinite(d) || d === 0) return;
        if (!swipe) beginSceneMotion('hub-item');
        st.menuIndex += d;
        setRingIndex(hubMod(st.menuIndex));
    }, []);

    const hubRotateByButton = useCallback((direction) => {
        const desktop = window.matchMedia('(min-width: 769px)').matches;
        hubRotateBy(desktop ? -direction : direction);
    }, [hubRotateBy]);

    const hubSelect = useCallback((index) => {
        const st = hubStateRef.current;
        if (!st || st.phase !== 'menu') return;
        const current = hubMod(st.menuIndex);
        let d = index - current;
        if (d > HUB_ITEMS.length / 2) d -= HUB_ITEMS.length;
        if (d < -HUB_ITEMS.length / 2) d += HUB_ITEMS.length;
        if (d === 0) hubEnter();
        else hubRotateBy(d);
    }, [hubEnter, hubRotateBy]);

    const hubForeignLeft = useCallback(() => {
        const st = hubStateRef.current;
        const item = HUB_ITEMS.find((m) => m.key === st?.foreignKey) || HUB_ITEMS[hubMod(st?.menuIndex ?? 0)];
        try {
            sessionStorage.setItem(HUB_RETURN_KEY, JSON.stringify({ key: item.key, ts: Date.now() }));
        } catch { /* ignore */ }
        navigate(item.route);
    }, [navigate]);

    const hubOnPhase = useCallback((p) => setHubPhase(p), []);

    // Menu input mirrors the horizontal release switcher; a
    // deliberate downward scroll / upward swipe / Enter dives into the section.
    useEffect(() => {
        if (!hub || hubPhase !== 'menu') return undefined;
        const mountT = Date.now();
        let lastWheel = 0;
        let vAcc = 0;
        let vAccT = 0;

        const tryEnter = (swipe = false) => {
            if (Date.now() - mountT < 700) return;
            hubEnter(swipe);
        };

        const onWheel = (e) => {
            if (!ownsSceneGesture(e)) return;
            e.preventDefault();
            const ax = Math.abs(e.deltaX);
            const ay = Math.abs(e.deltaY);
            const now = Date.now();
            if (ax > ay) {
                if (now - lastWheel < 650 || ax < 6) return;
                lastWheel = now;
                hubRotateBy(e.deltaX > 0 ? 1 : -1);
            } else if (e.deltaY > 0) {
                if (now - vAccT > 500) vAcc = 0;
                vAccT = now;
                vAcc += e.deltaY;
                if (vAcc > 180) {
                    vAcc = 0;
                    tryEnter();
                }
            }
        };

        let touchY = null;
        let touchX = null;
        const onTouchStart = (e) => {
            if (!ownsSceneGesture(e) || e.touches.length > 1) { touchY = null; touchX = null; return; }
            touchY = e.touches[0].clientY;
            touchX = e.touches[0].clientX;
        };
        const onTouchMove = (e) => {
            if (e.touches.length > 1) { touchY = null; touchX = null; }
        };
        const onTouchEnd = (e) => {
            if (touchY == null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchY;
            const endX = e.changedTouches[0]?.clientX ?? touchX;
            const dy = touchY - endY;
            const dx = touchX - endX;
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
                hubRotateBy(dx > 0 ? -1 : 1, true);
            } else if (dy > Math.abs(dx) && dy > 70) {
                tryEnter(true);
            }
            touchY = null;
            touchX = null;
        };

        const onKey = (e) => {
            if (!ownsSceneGesture(e)) return;
            if (e.target?.closest?.('button, a, input, textarea, select, [contenteditable]')) return;
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                hubRotateBy(1);
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                hubRotateBy(-1);
            } else if (['ArrowDown', 'Enter', ' '].includes(e.key)) {
                e.preventDefault();
                tryEnter();
            }
        };

        window.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('touchstart', onTouchStart, { passive: true });
        window.addEventListener('touchmove', onTouchMove, { passive: true });
        window.addEventListener('touchend', onTouchEnd, { passive: true });
        window.addEventListener('keydown', onKey);
        return () => {
            window.removeEventListener('wheel', onWheel);
            window.removeEventListener('touchstart', onTouchStart);
            window.removeEventListener('touchmove', onTouchMove);
            window.removeEventListener('touchend', onTouchEnd);
            window.removeEventListener('keydown', onKey);
        };
    }, [hub, hubPhase, hubEnter, hubRotateBy]);

    const hubCovers = useMemo(() => {
        if (!hub) return null;
        const menuCovers = {
            music: MENU_ARTWORK[0],
            mixes: '/images/menu/mixes-trans.webp',
            code: '/images/menu/code2.webp',
            about: MENU_ARTWORK[3],
            radio: MENU_ARTWORK[4],
        };
        const releaseCovers = HUB_ITEMS.map((_, i) => {
            const r = displayItems.length ? displayItems[i % displayItems.length] : null;
            return r?.coverImage || '/images/logo.png';
        });
        return HUB_ITEMS.map((item, i) => {
            if (Object.hasOwn(menuCovers, item.key)) return menuCovers[item.key];
            return releaseCovers[i];
        });
    }, [hub, displayItems]);

    useEffect(() => {
        if (hub && (hubPhase !== 'section' || !engaged)) return;
        const center = effectiveMixes ? mixIndex : releaseSwitcher.current;
        [center - 1, center, center + 1]
            .filter((index) => index >= 0 && index < effectiveItems.length)
            .flatMap((index) => itemImageUrls(effectiveItems[index], !reading))
            .forEach((url) => preloadImage(getObjectPosterSrc(url), 'low'));
    }, [effectiveItems, effectiveMixes, hub, hubPhase, mixIndex, releaseSwitcher.current, reading, engaged]);

    const hubProps = hub ? {
        engaged,
        cfg: cfg.hub || DEFAULT_HUB,
        covers: hubCovers,
        captions: ru ? { ...russianMenuCaptions, ...siteSettings?.menuCaptionsRu } : { radio: RADIO_MENU_CAPTION, ...siteSettings?.menuCaptions },
        particleSettings: siteSettings?.menuParticles,
        phase: hubPhase,
        activeIndex: ringIndex,
        stateRef: hubStateRef,
        onSelect: hubSelect,
        onPages: reading ? setPages : undefined,
        onPhase: hubOnPhase,
        onForeignLeft: hubForeignLeft,
    } : null;
    const swipeHintTarget = hub && hubPhase === 'section'
        ? (currentIndex <= sectionEntryStop ? 'MENU' : SECTION_SWIPE_TARGETS[activeKey])
        : null;

    // Deep link: prefer the clean /:slug route, but keep legacy #slug links.
    const itemNavigatedRef = useRef('');
    useEffect(() => {
        if (!effectiveItems.length || activeKey === 'mixes') return;
        let requestedSlug = initialReleaseSlug || initialItemSlug || window.location.hash.replace(/^#/, '');
        try { requestedSlug = decodeURIComponent(requestedSlug); } catch { /* use the raw value */ }
        const slug = toSlug({ slug: requestedSlug });
        if (!slug) return;
        const requestKey = `${activeKey}:${slug}`;
        if (itemNavigatedRef.current === requestKey) return;
        itemNavigatedRef.current = requestKey;
        const idx = effectiveItems.findIndex((r) => toSlug(r) === slug);
        if (idx >= 0) releaseSwitcher.jumpTo(idx);
    }, [activeKey, effectiveItems, initialItemSlug, initialReleaseSlug, releaseSwitcher]);

    // Keep head/share links aligned with native scene navigation, including a
    // return to the central menu. replaceState avoids remounting the canvas.
    useEffect(() => {
        const next = scenePublicPath({ hub, phase: hubPhase, section: activeKey,
            item: effectiveMixes ? (currentMix?.pending ? null : currentMix) : currentRelease, search: window.location.search });
        if (!next) return;
        if (`${window.location.pathname}${window.location.search}` !== next || window.location.hash) {
            window.history.replaceState(null, '', next);
            window.dispatchEvent(new Event('muvs:permalink-change'));
        }
    }, [activeKey, currentMix, currentRelease, effectiveMixes, hub, hubPhase]);

    useEffect(() => {
        const requestedSlug = toSlug({ slug: initialItemSlug });
        const requestedIndex = activeKey === 'mixes' && requestedSlug
            ? effectiveItems.findIndex((item) => toSlug(item) === requestedSlug)
            : -1;
        setMixIndex(requestedIndex >= 0 ? requestedIndex : 0);
        setMixPlaying(false);
    }, [activeKey, effectiveItems, initialItemSlug]);
    useEffect(() => { setMixPlaying(false); }, [mixIndex]);

    // Camera dolly toward TV when playing — reads rest z from current cfg.
    // Only refresh the captured rest z when cfg changes via setCfg (full object
    // reference change). useFrame mutation of stops[0].pos.z keeps the array
    // ref stable so this effect never fires from animation, only from user
    // edits in the debug panel or initial load.
    const dollyRestZRef = useRef(cfg.stops[0].pos.z);
    useEffect(() => {
        dollyRestZRef.current = cfg.stops[0].pos.z;
    }, [cfg]);

    useEffect(() => {
        document.body.classList.add('home-new-active');
        return () => document.body.classList.remove('home-new-active');
    }, []);

    const saveCfg = useCallback(async (nextCfg) => {
        const hydrated = hydrateCfg(nextCfg, stopCount);
        if (!hydrated) return;

        if (hub && cfgContext !== 'menu' && tunerConfigKey) {
            const sectionItems = siteSettings?.sceneItemConfigs?.[cfgContext] || {};
            await updateSiteSettings({
                sceneItemConfigs: {
                    ...(siteSettings?.sceneItemConfigs || {}),
                    [cfgContext]: { ...sectionItems, [tunerConfigKey]: hydrated },
                },
            });
            return;
        }

        if (activeServerCfgKey) {
            await updateSiteSettings({ [activeServerCfgKey]: hydrated });
            return;
        }

        localStorage.setItem(cfgStorageKey, JSON.stringify(hydrated));
    }, [
        activeServerCfgKey, cfgContext, cfgStorageKey, hub, siteSettings,
        stopCount, tunerConfigKey, updateSiteSettings,
    ]);

    const clearCfg = useCallback(async () => {
        if (hub && cfgContext !== 'menu' && tunerConfigKey) {
            const sectionItems = { ...(siteSettings?.sceneItemConfigs?.[cfgContext] || {}) };
            delete sectionItems[tunerConfigKey];
            await updateSiteSettings({
                sceneItemConfigs: {
                    ...(siteSettings?.sceneItemConfigs || {}),
                    [cfgContext]: sectionItems,
                },
            });
            return;
        }

        if (activeServerCfgKey) {
            await updateSiteSettings({ [activeServerCfgKey]: null });
            return;
        }

        localStorage.removeItem(cfgStorageKey);
        setCfg(initialCfg);
    }, [
        activeServerCfgKey, cfgContext, cfgStorageKey, hub, initialCfg,
        siteSettings, tunerConfigKey, updateSiteSettings,
    ]);

    if (!cfgReady) return <div className="home-new-page" aria-hidden="true" />;

    return (
        <div className="home-new-page" style={{ '--menu-caption-color': visualEffects.menuCaptions.color }}>
            <FilmLeakOverlay routeKey={filmLocation.pathname} settings={visualEffects} />
            {(hub || effectiveItems.length > 0) && (
                <div className={`home-new-canvas${reading && sectionControls && currentIndex > 0 ? ' is-reading' : ''}`}>
                    <Canvas
                        camera={hub
                            ? { position: [0, (cfg.hub || DEFAULT_HUB).camY, -((cfg.hub || DEFAULT_HUB).ringRadius + hubCameraDistance(cfg.hub || DEFAULT_HUB))], fov: (cfg.hub || DEFAULT_HUB).fov }
                            : { position: [0, 3, 7], fov: cfg.stops[0].fov }}
                        gl={{ antialias: true, alpha: true }}
                        onCreated={({ gl }) => { if (import.meta.env.PROD) gl.debug.checkShaderErrors = false; }}
                        dpr={[1, 2]}
                    >
                        <Scene
                            releases={effectiveItems}
                            sectionApproached={sectionApproached}
                            activeItemIndex={releaseSwitcher.current}
                            activeItemOnly={activeKey === 'music' || (hub && !engaged)}
                            floorView={!!(sectionControls && currentIndex > 0)}
                            artworkMotion={sectionControls && activeKey === 'code' && currentIndex === 0}
                            hub={hubProps}
                            visualEffectsRef={visualEffectsRef}
                            shadowSettings={visualEffects.shadows}
                            radioShadowProfiles={siteSettings?.radioShadows}
                            radioSection={activeKey === 'radio'}
                            cfgRef={cfgRef}
                            progressRef={progressRef}
                            releaseOffsetRef={releaseSwitcher.offsetRef}
                            floorTextZ={cfg.floorTextZ}
                            photoZ={cfg.photoZ}
                            onOpenGalleryVideo={sectionControls && currentIndex > 0 ? openGalleryVideo : undefined}
                            ru={ru}
                            billboard={cfg.billboard}
                            stack={cfg.stack}
                            support={cfg.support}
                            codeCaption={cfg.codeCaption}
                            showCodeCaption={!!activeSection.showCodeCaption}
                            fullDescriptionOnly={!!activeSection.fullDescriptionOnly}
                            simple={activeSection.simple}
                            portfolio={activeSection.portfolio}
                            richText={activeSection.richText}
                            hideBillboard={!!effectiveMixes || !!activeSection.hideBillboard}
                            hideBillboardArtist={activeKey === 'music'}
                            tvMix={currentMix}
                            tvPlaying={mixPlaying}
                            tv={cfg.tv}
                            tvComingSoon={!!activeSection.comingSoon}
                            dollyEnabled={!!effectiveMixes && !activeSection.comingSoon}
                            dollyRestZRef={dollyRestZRef}
                            dollyPlayZ={cfg.tv.playStop0Z ?? 5.6}
                        />
                    </Canvas>
                </div>
            )}

            <div
                className={`home-new-gradient${sectionControls && currentIndex > 0 ? ' is-floor-view' : ''}`}
                aria-hidden="true"
            />
            <Header
                theme={!hub || hubPhase === 'section' ? (currentIndex === 0 ? 'light' : 'dark') : 'light'}
                swipeHintTarget={swipeHintTarget}
            />
            {reading && sectionControls && currentIndex > 0 && (
                <div className="hn-reading-title">{activeKey === 'about' ? (ru ? 'Обо мне' : 'About') : localizedField(currentRelease, 'title', language)}</div>
            )}
            {sectionControls && activeStopCount > sectionEntryStop + 1 && (
                <StopIndicator count={activeStopCount} currentIndex={currentIndex} goTo={selectStop} startIndex={sectionEntryStop} />
            )}
            {sectionControls && activeKey === 'mixes' && currentMix && (
                <MixPlaylist key={currentMix.id} mix={currentMix} ru={ru} detail={currentIndex > 0} onStop={selectStop} />
            )}

            {sectionControls && activeKey === 'music' && currentIndex === 0 && effectiveItems.length > 1 && (
                <div className="hn-release-edge-nav" aria-label={ru ? 'Навигация по релизам' : 'Release navigation'}>
                    <button
                        type="button"
                        className="mp3d-nav hn-release-edge-button hn-release-edge-button-left"
                        onClick={releaseSwitcher.prev}
                        disabled={releaseSwitcher.current === 0}
                        aria-label={ru ? 'Предыдущий релиз' : 'Previous release'}
                    >
                        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                            <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        className="mp3d-nav hn-release-edge-button hn-release-edge-button-right"
                        onClick={releaseSwitcher.next}
                        disabled={releaseSwitcher.current >= effectiveItems.length - 1}
                        aria-label={ru ? 'Следующий релиз' : 'Next release'}
                    >
                        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                            <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                    </button>
                </div>
            )}

            {hub && hubPhase === 'menu' && (
                <>
                    {HUB_ITEMS[ringIndex].key === 'music' && displayItems[0]?.title && (
                        <a className="hn-latest" href={scenePublicPath({ hub, phase: 'section', section: 'music', item: displayItems[0], search: window.location.search })}
                            onClick={event => {
                                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                                event.preventDefault();
                                jumpSectionItem(0);
                                hubEnter();
                            }}>
                            <span className="hn-record" aria-hidden="true" />
                            <span className="hn-latest-label">{ru ? 'Новый релиз' : 'Latest release'}</span>
                            <strong>{displayItems[0].title}</strong>
                            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
                                <path d="M4 16 16 4M5 4h11v11" fill="none" stroke="currentColor" strokeWidth="1.7" />
                            </svg>
                        </a>
                    )}
                    <div className="mp3d-counter" aria-hidden="true">
                        {String(hubDisplayIndex(ringIndex) + 1).padStart(2, '0')} / {String(HUB_ITEMS.length).padStart(2, '0')}
                    </div>
                    <div className="mp3d-swipe-arrow" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="22" height="22">
                            <path d="M6 9 L12 15 L18 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                    </div>
                    <div className="mp3d-ui">
                        <button className="mp3d-nav" onClick={() => hubRotateByButton(1)} aria-label={window.matchMedia('(min-width: 769px)').matches ? (ru ? 'Предыдущий раздел' : 'Previous section') : (ru ? 'Следующий раздел' : 'Next section')}>
                            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                                <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </button>
                        <button className="mp3d-pill" onClick={hubEnter}>{ru ? hubActionRu[HUB_ITEMS[ringIndex].key] : `OPEN ${HUB_ITEMS[ringIndex].label}`}</button>
                        <button className="mp3d-nav" onClick={() => hubRotateByButton(-1)} aria-label={window.matchMedia('(min-width: 769px)').matches ? (ru ? 'Следующий раздел' : 'Next section') : (ru ? 'Предыдущий раздел' : 'Previous section')}>
                            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                                <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </button>
                    </div>
                    <div className="mp3d-mobile-gestures" aria-hidden="true">
                        <span className="mp3d-mobile-gesture-arrow is-left">
                            <svg viewBox="0 0 24 24" width="21" height="21">
                                <path d="M15 6 L9 12 L15 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </span>
                        <span className="mp3d-mobile-gesture-copy">
                            <span>{ru ? 'ВЛЕВО / ВПРАВО — ВЫБОР' : 'SWIPE TO CHOOSE'}</span>
                            <span>{ru ? 'ВНИЗ — В РАЗДЕЛ' : 'DOWN TO DIVE IN'}</span>
                        </span>
                        <span className="mp3d-mobile-gesture-arrow is-right">
                            <svg viewBox="0 0 24 24" width="21" height="21">
                                <path d="M9 6 L15 12 L9 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </span>
                        <span className="mp3d-mobile-gesture-arrow is-down">
                            <svg viewBox="0 0 24 24" width="21" height="21">
                                <path d="M6 9 L12 15 L18 9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                            </svg>
                        </span>
                    </div>
                    <div className="mp3d-hint" aria-hidden="true">{ru ? 'вниз — в раздел · влево / вправо — выбор' : 'scroll down to enter · swipe to switch'}</div>
                </>
            )}
            {sectionControls && effectiveMixes && currentIndex === 0 && !activeSection.comingSoon ? (
                <MixSwitcher
                    mixes={effectiveMixes}
                    currentIndex={mixIndex}
                    onIndex={selectMix}
                    playing={mixPlaying}
                    onTogglePlay={toggleMixPlayback}
                />
            ) : sectionControls && activeKey === 'code' && reading && currentRelease ? (
                <ProjectDock key={currentRelease.id} project={currentRelease} language={language}
                    index={releaseSwitcher.current} count={effectiveItems.length} telegram={requestUrl}
                    detail={currentIndex > 0} onDetails={selectStop} onPrev={releaseSwitcher.prev} onNext={releaseSwitcher.next} />
            ) : sectionControls && activeSection.bottomAction ? (
                <BottomAction
                    single={activeKey === 'about' && activeStopCount === sectionEntryStop + 1}
                    label={activeKey === 'about' ? (ru ? 'Написать мне' : 'Get in touch') : activeSection.bottomAction.label}
                    href={activeSection.bottomAction.href}
                    contact={activeKey === 'about'}
                    disabled={activeSection.bottomAction.disabled}
                    status={activeKey === 'radio' ? `${currentRelease?.title}. ${localizedField(currentRelease, 'era', language)}. ${releaseSwitcher.current + 1} ${ru ? 'из' : 'of'} ${effectiveItems.length}. ${ru ? 'Скоро.' : 'Coming soon.'}` : null}
                    onPrev={activeKey === 'about' ? () => selectStop(currentIndex - 1) : releaseSwitcher.prev}
                    onNext={activeKey === 'about' ? () => selectStop(currentIndex + 1) : releaseSwitcher.next}
                    canPrev={activeKey === 'about' ? currentIndex > sectionEntryStop : releaseSwitcher.current > 0}
                    canNext={activeKey === 'about' ? currentIndex < activeStopCount - 1 : releaseSwitcher.current < effectiveItems.length - 1}
                    light={activeKey === 'code' || activeKey === 'radio'}
                />
            ) : null}

            {galleryVideo && (
                <ReleaseGalleryVideo clip={galleryVideo} ru={ru} onClose={() => setGalleryVideo(null)} />
            )}

            {(showDebug || siteSettings?.cameraTunerEnabled) && createPortal(
                <DebugPanel
                    cfg={cfg}
                    setCfg={setCfg}
                    currentIndex={currentIndex}
                    goTo={selectStop}
                    progressRef={progressRef}
                    onSaveToServer={saveCfg}
                    onResetServer={clearCfg}
                    hubMode={hub}
                    hubPhase={hubPhase}
                    sectionKey={activeKey}
                    sectionEntryStop={sectionEntryStop}
                    simple={activeSection.simple}
                    hasTv={!!effectiveMixes}
                    hideBillboard={!!activeSection.hideBillboard}
                    showCodeCaption={!!activeSection.showCodeCaption}
                    tunerItems={effectiveItems}
                    tunerItemIndex={tunerItemIndex}
                    tunerScope={tunerScope}
                    visibleStopCount={activeStopCount}
                    onTunerItem={(value) => {
                        if (value === 'section') {
                            setTunerScope('section');
                            return;
                        }
                        const index = Number(value.split(':')[1]);
                        setTunerScope('item');
                        if (effectiveMixes) selectMix(index);
                        else releaseSwitcher.select(index);
                        goTo(sectionEntryStop, true, sectionEntryStop);
                    }}
                />,
                document.body,
            )}
        </div>
    );
};

// '/' — the hub: one unified 3D world (linear menu at the center, the music
// section beyond it).
const debugQueryEnabled = () => /[?&](?:debug|cam)=1\b/.test(window.location.search);

const HomeNewPage = () => (
    <Scene3DShell serverCfgKey="homeNewConfig" showDebug={debugQueryEnabled()} hub />
);

const HubSectionPage = ({ initialKey, initialReleaseSlug = null }) => {
    const showDebug = debugQueryEnabled();
    const location = useLocation();
    const initialItemSlug = new URLSearchParams(location.search).get('item');
    return <Scene3DShell serverCfgKey="homeNewConfig" showDebug={showDebug} hub initialKey={initialKey} initialReleaseSlug={initialReleaseSlug} initialItemSlug={initialItemSlug} />;
};

export const MusicNewPage = ({ releaseSlug = null }) => <HubSectionPage initialKey="music" initialReleaseSlug={releaseSlug} />;
export const MixesHubPage = () => <HubSectionPage initialKey="mixes" />;
export const CodeHubPage = () => <HubSectionPage initialKey="code" />;
export const AboutHubPage = () => <HubSectionPage initialKey="about" />;
export const RadioHubPage = () => <HubSectionPage initialKey="radio" />;

export default HomeNewPage;
