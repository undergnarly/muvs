# 08-10 — Drop countdown for Reels Studio

- Added a second template to the unlisted editor. A silent 4/4 countdown
  changes numbers exactly on ideal bar boundaries, never displays zero,
  and supports fractional BPM and 1–64 bars. The UI exposes exact duration
  and disallows exports longer than two minutes instead of truncating them.
- Optional, initially on, progress ring drains from 12 o'clock clockwise at
  a constant rate, independently of each numeral. Font, color, key color,
  size and position are editable, and portrait 1080×1920 remains the default.
- Playback and frame-based export use the same canvas renderer. Timeline
  tests cover all supported frame rates and guarantee every numeral; preview
  starts only on request, allows scrubbing and goes blank at the exact end.
- Scoped lint, five timer tests, eight existing Reels tests, production build,
  desktop and 320 px browser workflows, font upload, real MP4 and waveform
  export regression passed. Decoded 1080×1920 file showed 16→15 across
  frames 51→52, about half the arc at 8, and 1 on frame 822; 823 frames at
  30 fps give 27.433 seconds for the mathematically ideal 27.429 seconds.
- Production `/reels` at `a4fc297fc796` passed the cutoff, smooth ring toggle,
  font change and 16-bar export checks without browser errors or uploads.
- Full Windows suite completed with 541 passed, four skipped and three flaky
  failures in unchanged Dubplates analytics and LUFS tests; one failure was
  a temp-file EPERM rename error. No server, CMS or dependency changes.
