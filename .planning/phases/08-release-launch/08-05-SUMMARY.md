# 08-05 — Continuous album listening

- One native album transport lives outside the route tree. A started album
  keeps its audio element, track, time, and mute state across public SPA
  navigation. A 54 px glass speaker opens the full card outside Music; it can
  minimize again, and a paused session can be closed. It sits above existing
  section actions. Menu ambience is blocked during a retained session; starting
  a mix, gallery clip or Dubplate explicitly can take audio focus.
- Reduced glass tint from 63% to 28%, retained contrast at the controls,
  increased optical RGB dispersion, and drifted the warm/cool fringe using
  a slow transform/opacity animation. No extra WebGL context or render loop.
- Source: DaVinci/Spectrawave `audio.py::pitch_period`, `renderer.py::_oscilloscope`,
  and `scripts/shanti20261117/reel_waveforms.py::PitchScope`. The generator
  validates the SHA-256 names of the exact published MP3s, filters the mono
  band 32–900 Hz, estimates the period, aligns to the positive fundamental
  crossing, takes three periods (38 ms fallback), smooths, and time-samples
  the outline. Four 24 Hz/64-point sidecars total 1,289,008 bytes; only an active
  narrow-screen session fetches the current track's sidecar. The white line
  uses the actual native audio clock at 20% from the top and renders statically
  under reduced-motion. No analysis or second audio decoder runs in-browser.
- Build, scoped lint, 560 tests passed / 4 skipped. Chrome tested 320/390 px
  mobile views and desktop: uninterrupted Veiled → Menu → Radio, expand,
  minimize, pause/resume/close, seek, next, no desktop wave request, responsive
  clearance, accessible Escape/focus and reduced preferences. Local playback
  used exact published MP3 bytes. Existing CMS, artwork and tracks unchanged.
- Live `c6ccb00c9645`: origin health passed; the two AppRoot assets and all
  four wave data files matched the local build over the public site. A clean
  mobile Chromium session fetched the actual wave and played the same native
  Shanti Koto element through /veiled → menu → expanded controls without errors.
