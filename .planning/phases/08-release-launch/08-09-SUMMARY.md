# 08-09 — Cut the wave around fixed circular lettering

- Arc captions replace their entire sections of wave, including spaces. A
  short smooth taper meets the stationary lettering at its nominal radius.
  Optional intentional rotation moves the captions and gaps together; blank
  and straight layouts retain their uncut stretches.
- The existing scale slider reaches 200% with the same preview/export
  geometry. Above 100% the frame can crop the artwork, but amplification
  does not collapse as the ring gets larger.
- Scoped lint, build, and full test run passed (543 total, 539 passed, four
  skipped). The suite used an isolated temp directory because the default
  Windows temp directory initially locked an unrelated analytics test file.
- Tested two different points of real audio for stable text pixels, a 320 px
  viewport, keyboard/accessible scale value, and H.264 MP4 downloads at the
  default scale and at 200%, both 1080×1920 at 30 fps.
- Live `/reels` at `606b7aba72f2` passed the same scale, caption stability
  and real MP4 download checks, without errors or media uploads.
