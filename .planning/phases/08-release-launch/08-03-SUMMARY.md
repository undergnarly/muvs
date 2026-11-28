# 08-03 — Veiled website media and video cards

- The matching Google Drive folder supplied four 44.1 kHz, 24-bit stereo WAV
  masters and a 1280-square cover. Size and decode verification preceded CBR
  MP3 encoding; ffprobe confirmed 192000 bit/s for every output.
- Public /veiled was updated with Shanti Koto, Veiled, Oud 2810, Javanese Dub
  in that order. Existing 3D artwork, bilingual content, and the home entry
  stayed in place. /api/data and the document preview reflect the new content.
  All four MP3 URLs responded with HTTP 206 and audio/mpeg. A private DB backup
  and a checksum-checked atomic update were used.
- The admin gallery accepts previews, captions and a first-party MP4/WebM or
  an Instagram post link. Portrait cards open an accessible player for native
  clips; Instagram stays an external link. An empty gallery shows no dummy
  cards. Album audio pauses when opening a clip.
- Focused tests and production build passed. Gallery build 5dfc7f563d2d is
  active on the site. In a loopback-only fixture, two
  card activations, video metadata, Escape and focus restoration worked.
  Both test card buttons fit at 390 px and the dialog fit the viewport.
- Still needed: the owner's clip files or links and captions, and the subsequent
  SoundCloud and Bandcamp step. Use original lossless media on those platforms;
  do not alter old releases. Keep the stated release date unless the owner
  explicitly chooses a different publication time.
  The four verified original WAVs remain in the protected server staging
  directory, outside the public uploads tree; workstation copies are in progress.
