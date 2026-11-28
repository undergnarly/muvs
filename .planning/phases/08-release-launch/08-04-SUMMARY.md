# 08-04 — Veiled Liquid Glass player

- Replaced the expanded playlist card with a 172 px compact smoky-glass player
  based on the supplied Dribbble reference: 50×50 artwork, current track, release
  context, scrubber, and centered playback. Artwork retains its aspect ratio.
- The left hamburger opens released records and uses normal Music scene/URL
  navigation. The right waveform opens the current release's tracks. Only one
  drawer can open; each scrolls independently and has a close control, native
  buttons and Escape/focus restoration. Mobile uses the release drawer in place
  of overlapping edge arrows. Music's duplicate artist billboard was removed;
  release and track metadata, SEO, and non-Music scene captions were kept.
- Preset lives in `src/utils/albumGlassOptics.js`. Chromium's SVG filter samples
  red, green, and blue separately using a cached normal map. No extra WebGL,
  animation loop, dependency, or static image request. Other browsers keep a
  smoky blur; reduced transparency uses a solid backing.
- Production build and 14 focused checks pass. Full Windows run: 521 passed,
  4 skipped, 1 failure from `EPERM` renaming a temporary Dubplates analytics
  fixture (unchanged code). Scoped lint has the same four existing findings in
  the audio component and no new ones. Chromium checked the chromatic rim,
  desktop 1280 px and simulated mobile 320/390 px, playback, mute, keyboard,
  one/four tracks, direct release navigation, and reduced transparency.
- Public /veiled checked in a fresh mobile browser; all four track titles and
  square cover displayed, both drawers responded, no JS/CSP errors. The public
  catalogue currently contains one release. No media, CMS, or platform posts
  were changed here.
- Final production release `8be6464c06c3`: origin health passed; public
  AppRoot CSS and JS matched the local build with a fresh query. Cloudflare
  briefly cached a pre-deploy 404 on the bare JS URL. After expiration, a
  clean mobile session loaded /veiled and both current assets at their
  ordinary URLs with HTTP 200. For future deploys, wait for the origin
  release switch before probing a new bare asset URL.
