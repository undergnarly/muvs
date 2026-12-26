# Private music studio

Entry point [/admin/studio](https://muvs.dev/admin/studio). The app uses the existing administrator session and the existing login and logout endpoints. The login shell contains no recordings, titles, sessions or user feedback. Every catalog, feedback, recording, voice attachment and Live set request goes through the server's administrator middleware. Media and set links require the same cookie, even for range requests.

## Data and operation

* The persistent root is `DATA_DIR/studio`. Keep it outside static file locations. Its children are `library.json`, immutable `media/<sha256>` and `sets/<sha256>`, `history` with the most recent 64 catalog snapshots and the temporary `incoming` directory. Treat all of these files as private.
* Use a single API writer, as in the supplied production PM2 configuration. The application reads the catalog on demand and keeps a working copy in memory. Uploads hash the bytes, then save media before atomically replacing the catalog. Concurrent form changes return HTTP 409. Refresh before editing stale data.
* A track can have multiple MP3 versions. A Live set on a track is an inventory snapshot. A set on a version is the specific file uploaded with that render or a snapshot deliberately confirmed by the owner. A close timestamp is only a hint. A Live set may need the original project samples and plug-ins.
* Playable music uploads are MP3 only. Allow at most 70 MiB per file, 92 MiB total in the form. The backend uses the existing FFmpeg helper to calculate peaks and integrated loudness. Voice memos are separate attachments up to 16 MiB. Local reference files are decoded in the browser.
* The signed-in feedback export is `/api/studio/feedback`. Follow its version references when making changes. The export contains no session credential.
* Back up the catalog, media and sets together. Include them in the active backup job on the host as described in [Production operations](PRODUCTION-OPERATIONS.md). The release repository and the rolling metadata history are insufficient for disaster recovery. Restore into a private staging directory, verify digests and install only with the writer stopped.

## Lyrics

Use **Новый проект** to create a song with an optional tempo and beat description. Inside the project, **Новая версия** adds a standalone draft. **Из текстов** links an existing unassigned document. The copy icon duplicates a version, including its notes, translations, decisions and prepared rehearsal. Changes to the copy stay separate. File imports and **Новый текст** create unassigned documents. Searching a version title or lyric also finds its parent project.

Project links use `#project/<id>`. Existing document and rehearsal links keep their original IDs. Private `<id>.project.json` files in the lyrics data directory contain metadata, revision and ordered `versionIds` from oldest to newest. The reader shows newest first. Keep this directory in the Studio backup. Audio may be hard-linked across copies. Replace an immutable recording by atomic rename if it ever needs correction.

Open [Тексты](/admin/studio/lyrics) from Studio. This collection is independent of tracks and releases. A fragment containing the document ID opens the reader. Append `/play` to the fragment for a prepared rehearsal. Studio login is required. The editor uses explicit saves and offers a separate copy on revision conflicts. Search includes the words. The import preview reads UTF-8 TXT, Markdown, LRC or SRT locally, skips duplicate bodies and submits selected texts without subtitle timings.

Back up `DATA_DIR/studio/lyrics/data` with the other private Studio data. Keep it outside static hosting. A document is a UUID-named JSON file with a previous snapshot on update. For a prepared take, the same ID pairs an MP3 with a rehearsal JSON snapshot containing duration, tempo, sections and phrase timings. Media, documents and rehearsal data use the same admin session. Do not commit any of these files.

Tap a line in the reader or its pencil in rehearsal to edit it. The player pauses and retains the source and position. A standalone **Оставить** or **Переписать** choice saves immediately. Tap the same choice again to clear it. When changing words, Russian translations or notes, save the changes together. Translations are authored per line. Show them with **Перевод** in the reader or **RU** in rehearsal.

`PUT /api/studio/lyrics/:id/line` checks the document revision and accepts a zero-based raw line index including blank lines and headings in the count. Only lyric lines are editable. Optional `annotations[index]` stores `ru`, `note` and `needsEdit` (true for rewrite, false for keep, absent for undecided). The request may send null to clear a decision. Single-line changes update matching timed phrases through the document's `takeEdits` overlay. A changed word count interpolates approximate word starts inside the original phrase. Whole-document edits leave the timed text intact and preserve annotations for confidently matched rows. Ambiguous or unmatched rehearsal lines remain playable with editing disabled.

For word highlighting, add an optional `words` array to a rehearsal line. Use one absolute start time in seconds per whitespace-separated word. Times must increase and stay in the interval from `t` up to but excluding `end`. The player keeps phrase highlighting on lines without word cues. Validate the take and the text together before installing the document.

Place a time-aligned `<id>.quiet.mp3` beside the original to enable **Голос тише**. Both recordings use the same protected streaming route and support seeking. **Мой бит** opens a local file for this rehearsal only. Enter the time in the recording when the local file starts, or zero for matching starts. The file must cover the take at the same tempo. It stays on the device and closing the player releases it.

### Rhythm pads

Open **Ритм** from a lyric or its player. The direct link ends in `#<version-id>/rhythm`. For a text without a prepared take, choose an instrumental from the device each time. Its file stays local. The tempo starts at the rehearsal BPM or project tempo, with 85 as the fallback. The first section defines beat one for a prepared take. Tap the BPM to change the downbeat in seconds, the grid tempo or the pad volume. When using Мой бит on a prepared take, the existing recording offset still applies.

Tap a pad for a syllable or hold for evenly spaced repeats. The four pads play one, two, three or four syllables per quarter note. Paused playback auditions the sound. During playback the first tap sounds immediately and is recorded on its nearest subdivision. Repeats follow the media clock. A tap at an occupied position replaces the existing syllable. **Слушать** starts at the first bar containing notes. Undo removes the previous gesture. The eraser clears the current bar. Copy exports timed bars for writing, including silent positions and triplet divisions. If clipboard access fails, Studio offers the same text as a file.

Drafts on this device contain timing data only. **Сохранить** writes a private `<id>.rhythm.json` alongside that lyric, separately from the text and rehearsal. A copy of a version gets its own rhythm. The administrator-only `GET /api/studio/lyrics/:id/rhythm` returns revision zero when empty. PUT checks the rhythm revision and accepts bpm, origin in recording seconds, and sorted unique [tick, division] entries. There are 12 ticks per quarter and 48 per bar. A division of 3 advances 4 ticks. Note time in seconds is `origin + tick * 60 / (12 * bpm)`. No recording, rendered sound or lyrics are part of this payload. A stale write returns 409 and keeps the draft available to copy before reloading.

## DJ mixes

[DJ mixes](/admin/studio/dj) opens the private editor. Each position holds a working track and alternatives. Listening never changes the pick. Confirmation protects that recording until a separate unlock. Drag the handle, use the arrow keys on it, or use the arrow buttons in the inspector. Dropping a library result on a position adds an alternative. Dropping on the end zone appends a position.

Timing assumes four beats per bar at the mix tempo. A zero bar count uses the full track adjusted to that tempo when the original BPM is known. Cue points are listening shortcuts. Energy, BPM and key are supplied metadata. Unknown keys and uncertain keys are excluded from key matching.

The admin-only router writes per-mix revisioned JSON with one previous copy under `DATA_DIR/studio/dj/data/mixes`. DJ uploads live in `dj/data/media` with digest names and analysis metadata. Existing Studio renders are referenced in place. Include `studio/dj/data` and the Studio catalog/media in the installed backup job. Exclude the sibling incoming directory. Conflicting edits return 409 and the editor can save a separate copy.

The TXT export uses the current working order. JSON stores the complete decisions and audio references for the same library. The optional binary import package uses a four-byte little-endian JSON byte length, UTF-8 manifest with format `muvsdj-1`, `mix` and ordered `audio` entries (SHA-256 `hash` and integer `bytes`), followed by their audio payloads. The browser sends individual recordings over the authenticated API and can reuse existing hashes on retry. Keep exports and packages private.

## Workspace

The private views share the header and release selector at `/admin/studio`, `/admin/studio/mastering`, `/admin/studio/padtake`, `/admin/studio/content` and `/admin/studio/calendar`. A track hash takes precedence over a release in the listening, Pad Take and mastering views. The Content view keeps the original hash routes for each card, review and publication view.

* The Content view uses the existing same-origin `/content/api` service and its administrator session. Existing links under `/content/` still work. The adapted editors and review tools use the same card revisions, file parts, drafts and history. Keep changes to their API contracts aligned with the standalone client. Studio does not automatically publish anything.
* Explicit release and track links are saved alongside calendar entries. With no saved binding, only unique matching names are paired. An explicit unlink disables inference. A shoot can span releases. The all-releases view includes unbound material.
* The planner reads the current library, mastering results, content cards, media and publications. Dates use local calendar days in UTC+8. The start and end of a work cycle stay distinct from a planned release. A month alone does not specify a publication date. Readiness uses the selection target, ready tracks and outstanding notes. Manual overrides apply to one scheduled event. Changing or removing one leaves music, shots, and publication records intact.
* The private `/api/studio/planning` endpoint stores schedule and link changes in `DATA_DIR/studio/planning.json` using a single writer with revision checks and atomic replacement. Include this file, `studio/planning-history` and `studio/mastering` in backups. Original content objects and media remain under the Content service's separate backup routine.
* Blind A/B tests add one point per win and compare tied leaders until a winner emerges. Uploaded masters and ongoing tests remain private, separate from the track revision and the night queue.

## Pad Take

Use [Pad Take](https://muvs.dev/admin/studio/padtake) to attach a portable project to a track and optionally to one of its renders. A new archive creates an immutable snapshot. Recordings appear under the snapshot used on the phone. The page refreshes every 30 seconds while visible. Preview the mix and download WAV and MIDI separately. None of these operations edits the source track, notes, render or Live set.

The owner creates independent phone and agent keys in **Устройства**. Each key is shown once. Replacing or revoking it invalidates the previous credential for that role. Provision the phone through **Проекты → Подключить Studio** and the workstation through the environment variable `MUVS_PADTAKE_AGENT`. Keep these credentials out of Git, shell history, media and reports. The workstation uses `desktop/studio.py tracks` and `desktop/studio.py publish FILE --track ID [--version ID]` from the Pad Take kit.

All paths below are relative to `/api/studio/padtake`. Require HTTPS. The browser uses the administrator session. Phone and workstation requests carry `Authorization: Bearer <key>`. All writes include `X-Muvs-Studio: 1`.

| Access | Operation |
| --- | --- |
| Owner | List key issuance dates with `GET /keys`. Create or revoke by `POST` or `DELETE /keys/{phone,agent}`. |
| Agent | `GET /tracks` returns track and render identifiers and available set fingerprints. Submit a project with track, optional version and archive size. |
| Phone | `GET /projects` and `GET /projects/:id/archive` return the catalog and range-capable downloads. Submit a take with project ID, name, date in milliseconds, BPM, timing, MIDI and WAV sizes and digests. Rename via `PATCH /takes/:id`. |
| Owner | `GET /takes` and `GET /takes/:id/{wav,midi}` expose take metadata and private media. Use `?play=1` for the WAV player. |

Start or resume with `POST /uploads/:uuid` with a JSON manifest. Use a stable UUID per transfer. Example fields for agent uploads are `{"track":"TRACK_ID","version":"RENDER_ID","files":{"archive":1234},"hashes":{"archive":"SHA256_HEX"}}`. For recordings, use `wav` and `midi` in both maps. If the receipt has `done: true`, the transaction has already committed. Otherwise continue from `offsets` via sequential `PUT /uploads/:uuid/:part/:offset` requests of at most 4 MiB each, with type `application/octet-stream`. Finish with `POST /uploads/:uuid/finish`. After a lost acknowledgement repeat the start request. Incomplete or invalid pairs do not appear in the library.

The single Studio writer keeps `DATA_DIR/studio/padtake/data/index.json` and immutable SHA-256 files together. Include this directory in the production backup script when installing the updated script on the host. Restore it with the matching Studio library. Provision fresh device keys after restoring. Keep `keys.json` and incomplete `incoming` transfers private and outside the backup. Inactive partial transfers expire on a new upload after seven days. Validate with `node --test server/studio-padtake.test.js`.

## December night worker

The single artist workstation reads the December queue and submits version pairs through the dedicated `/api/studio/night` router. The laptop stores a high-entropy bearer credential using Windows DPAPI for the current user. The repository contains its one-way SHA-256 verifier. For rotation, provision a new random credential on the workstation and deploy the corresponding verifier. Never add credentials or notes to Git. Studio's administrator-only pause switch immediately suspends worker access and cancels reservations. The normal login and all other releases are independent.

Only outstanding December notes generate tasks. Track metadata, ratings and selection alone do not request edits. The worker processes notes in creation order with a single 55-minute reservation and at most three starts per rolling hour. Writes require the Singapore night window, 22:00 through 08:59. The server rejects concurrent changes, incomplete pairs and mismatched file hashes. A delivery records its note IDs, leaves the result for review and preserves earlier versions. The artist can accept or requeue each note. Pausing via the administrator account, expiration and recovery never mark a task as completed. Standalone tests use a separate verifier, simulated clock and synthetic audio.

Only planning is available outside the production window. A plan adds a separate work brief once, and can set aside an explicitly deferred note. The artist can requeue it at any time. Original comments and recordings are preserved.

## Microphone

Apply the shared MUVS security base with microphone=(self) across the artist site. Camera and geolocation stay disabled. Back up the active configuration, run `nginx -t` and reload only after validation. Beatmaker requests microphone access only from a record gesture. File input works independently. The optional legacy Studio-only snippet is unnecessary for this policy.

## Beatmaker

**Muvs Samples** is available from the magnifying glass on each extended drum lane. Search by source name, preview with the play button, and tap the name to substitute it. The arrows cycle through recurring sounds and the original kit. A manually selected library sound stays available in the quick list. Audio downloads only on demand.

Private bank entries may add a display label, a group (frequent, library, design or breaks) and uses, the count of distinct project folders with an audio clip. New takes choose among frequent sounds for each lane, balancing mean spectral distance against a bounded frequency preference. With no detected hits, the most used choice wins. Lanes without recurring samples retain their previous matching behavior. Demo defaults use the first sound per lane. The personal voice profile still controls classification. Existing takes keep their saved sample IDs.

The initial bank generator below produces the basic kit only. To extend it, keep every existing ID, lane and WAV unchanged. Install new immutable WAVs privately first, then atomically replace bank.json on the same volume with the merged manifest. Keep a private rollback copy. Never commit the manifest, paths, audio or project names. Do not add lanes without migrating saved patterns.

Open [Beatmaker](https://muvs.dev/admin/studio/beatmaker) with the administrator session. Choose **Мои звуки** and make four separated repetitions of each desired sound. Examples can be reviewed, replaced and deleted. A spectral nearest-example match can override the baseline on future takes. No training audio goes to external inference services.

**Новый бит** accepts voice recordings or a file up to 24 MiB and 60 seconds. Use headphones. With the click on, set the tempo and optionally choose 1, 2, 4 or 8 bars. A four-beat count precedes recording. File imports and free recording estimate tempo. Change the tempo to retime an existing sequence or use **Пересчитать по BPM** to rebuild from the untouched detected onset times. Zero grid strength retains the timing. The bank arrows switch samples live and the pads edit hits. Save edits before leaving. The demo is disposable.

**+ Слой** records a single pass over the entire beat including existing layers, up to eight layers. Bass and synth modes also estimate a monophonic melody. Switch between voice and notes, adjust gain and correct device latency with the shift control. Voice playback rate follows tempo, affecting pitch. MIDI exports the audible drum rows and the detected notes of unmuted melodic layers. WAV prints the chosen sound of each layer. Standalone voice layers stay audio only. Original files are available separately.

**Mix** compares the beat and original on one transport. Use the endpoints for solos or the center button for equal power. The memo follows the analysis start, selected bar and tempo ratio. **Вся запись** separately plays the entire file. Mix is monitoring only. Overdubs, WAV and MIDI exclude the comparison signal. Playback requests the native memo first. An unsupported browser codec can fall back to a private 44.1 kHz / 24-bit PCM monitor generated from the untouched original. The 16 kHz analysis stream stays out of the mix. WAV exports use stereo 24-bit PCM at the native 44.1 kHz kit rate, frame-aligned drum starts and a linked gain trim only if peaks exceed −1 dBFS.

The private API under `/api/studio/beatmaker` uses Studio admin middleware, its write header and revision checks. Preserve `DATA_DIR/studio/beatmaker/data` as a unit, including bank, profile and takes. Exclude incoming files. Generate the selected kit with `node scripts/beatmaker-bank.cjs IMPORTED NEW_DIRECTORY` and provision the resulting directory as private bank, outside the repository and static serving. Keep IDs stable. The kit has 44 GS_GHST hits, four KDR3 claps, one Lex shaker and two generated bass notes.

Model attribution and license are in THIRD_PARTY_NOTICES.md. To reproduce, run `node scripts/beatmaker-features.cjs AVP_Dataset.zip > output/features.json` then `python scripts/beatmaker-train.py output/features.json server/beatmaker/avp.json` with NumPy. Participants 1–22 provide training data. The 12 improvisations from participants 23–28 were used for evaluation during development. A greedy 50 ms match found 813 of 896 labels, with 33 extra triggers. 553 of 813 matched onsets received the correct one of four labels. This is a development benchmark, not an accuracy guarantee for the owner. Closed hats, open hats and snares can be confused. Training, evaluation and all tests use separate data from the live catalog.

## Verification

Run `node --test server/studio.test.js server/publicDocuments.test.js server/dubplates.test.js` after installing the pinned dependencies. Build the frontend with `npm run build`. In a fresh signed-out browser verify a login shell and HTTP 401 for studio resources. In an isolated test catalog check MP3 byte ranges, set checksums, A/B at the same playback time, anchored text and voice, then save and reopen on another viewport. Confirm that logout removes access to media and sets.
