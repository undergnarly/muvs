# 08-07 — Reels Studio

- Unlisted, noindex `/reels` v1. Local audio, optional local font, no upload
  API or media persistence. Existing site fonts are discovered from the
  site's public font directory at build time; fresh deploys include new files.
- Circular waveform uses the reel oscilloscope's mono band, period search,
  fundamental crossing, three periods and spatial smoothing. The common
  painter closes the seam and drives both the portrait monitor and the timed
  export. Playback is explicit and isolated from the site player.
- Editor supports in/out length, timeline scrub, guides, top/bottom curved or
  straight captions, font, text/ring scale, vertical position, pitch depth,
  line thickness, rotation direction/speed including optional text rotation,
  and both overlay and key colors. Default 1080×1920, 30 fps and #7fff00.
  Also supports HD portrait, square, landscape and custom even dimensions.
- No audio/preview guides in the export. WebCodecs/Mediabunny encode MP4 H.264
  where supported, or WebM, with deterministic sample timestamps and cancel.
  The editor chunks are lazy, and the encoder is imported only when rendering.
- Build and scoped lint passed. Full tests: 535 passed / four skipped. Actual
  MP4 verified by ffprobe: 1080×1920, H.264, 30 fps, 90 frames, 3.000 s, no
  audio, distinct first/last decoded frames. Mobile-width QA tested font
  loading, dimension rounding, rotation/scale, cancel and forced WebM
  fallback (VP9, 642×960, 25 fps, 1.000 s). Desktop also tested invalid audio,
  a real MP3, custom font, playback, trim and no network upload.
- Live `7023bf97fae6`: /reels HTTP 200 and noindex in initial HTTP HTML,
  excluded from sitemap. Production font and lazy chunks resolved; a browser
  loaded a local WAV and downloaded a silent 1080×1920 H.264 clip at 30 fps,
  60 frames and 2.000 s with no media upload or page errors.
