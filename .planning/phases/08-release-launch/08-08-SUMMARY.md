# 08-08 — Letter the waveform contour

- Reels Studio's default “По контуру” puts top and bottom letters on the
  same connected, periodically sampled waveform as the line, not on inset
  arcs. The bottom caption runs left to right. Small glyph outlines preserve
  readability without removing either whole arc. Locally eased amplitude
  steadies the letters, and optional text rotation follows the contour.
- The existing straight-inside option and the common preview/export
  renderer remain; no additional template was introduced.
- Scoped lint/build and 537 tests passed / four skipped. Desktop and 320 px
  mobile preview exercised the mode, text and rotation. Decoded frame from
  a real downloaded H.264 MP4 confirmed the phone composition at 1080×1920,
  30 fps, 60 frames, 2.000 s.
- Live `/reels` at `e7518f592106` reproduced the contour mode and exported a
  matching MP4, with no page errors or requests to upload media.
