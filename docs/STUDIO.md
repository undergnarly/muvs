# Private music studio

Entry point [/admin/studio](https://muvs.dev/admin/studio). The app uses the existing administrator session and the existing login and logout endpoints. The login shell contains no recordings, titles, sessions or user feedback. Every catalog, feedback, recording, voice attachment and Live set request goes through the server's administrator middleware. Media and set links require the same cookie, even for range requests.

## Data and operation

* The persistent root is `DATA_DIR/studio`. Keep it outside static file locations. Its children are `library.json`, immutable `media/<sha256>` and `sets/<sha256>`, `history` with the most recent 64 catalog snapshots and the temporary `incoming` directory. Treat all of these files as private.
* Use a single API writer, as in the supplied production PM2 configuration. The application reads the catalog on demand and keeps a working copy in memory. Uploads hash the bytes, then save media before atomically replacing the catalog. Concurrent form changes return HTTP 409. Refresh before editing stale data.
* A track can have multiple MP3 versions. A Live set on a track is an inventory snapshot. A set on a version is the specific file uploaded with that render or a snapshot deliberately confirmed by the owner. A close timestamp is only a hint. A Live set may need the original project samples and plug-ins.
* Playable music uploads are MP3 only. Allow at most 70 MiB per file, 92 MiB total in the form. The backend uses the existing FFmpeg helper to calculate peaks and integrated loudness. Voice memos are separate attachments up to 16 MiB. Local reference files are decoded in the browser.
* The signed-in feedback export is `/api/studio/feedback`. Follow its version references when making changes. The export contains no session credential.
* Back up the catalog, media and sets together. Include them in the active backup job on the host as described in [Production operations](PRODUCTION-OPERATIONS.md). The release repository and the rolling metadata history are insufficient for disaster recovery. Restore into a private staging directory, verify digests and install only with the writer stopped.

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

The site-wide microphone policy stays disabled. Enable the dedicated `server/studio-nginx.conf` include only in the artist domain's TLS server. Back up the active configuration, run `nginx -t` and reload only after validation. This is a shared host. Other routes retain the existing policy. The browser will still ask the user before recording. File attachment works independently.

## Verification

Run `node --test server/studio.test.js server/publicDocuments.test.js server/dubplates.test.js` after installing the pinned dependencies. Build the frontend with `npm run build`. In a fresh signed-out browser verify a login shell and HTTP 401 for studio resources. In an isolated test catalog check MP3 byte ranges, set checksums, A/B at the same playback time, anchored text and voice, then save and reopen on another viewport. Confirm that logout removes access to media and sets.
