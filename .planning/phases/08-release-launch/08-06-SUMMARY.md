# 08-06 — Remove menu ambience

- Removed the opt-in ambient bed, swipe/entry cues, their toggle, and five
  public MP3s. The previous implementation and files remain recoverable in
  Git revision `c6ccb00c9645`; see `docs/MENU-AUDIO-ASSETS.md`.
- Visual menu transitions, release content, and the manually started album
  player are unchanged. Removed only the album-retained subscription that
  previously coordinated the now-removed menu ambience.
- Production build excludes `audio/menu`. Browser QA verified that an old
  saved “menu sound on” setting does not cause media playback, Web Audio
  creation, or cue requests. The player still starts on Play, shows its
  mobile pitch wave, and retains the same track through menu navigation.
- Focused tests passed. The full Windows run reported 530 passed and four
  skipped, plus the known intermittent Dubplates temporary-file rename
  failure; that suite passed all three tests when rerun in isolation.
- Live `5c5b30ad3577`: origin healthy, no published menu-audio directory.
  Fresh mobile Chromium loaded the new bundle and confirmed the silent menu,
  no cue requests, and one native Shanti Koto playback session through menu
  navigation and reopening the player.
