# 08-01 — Release entry delivered; EP content awaiting clarification

## Published technical work

Commitsb0fe51c /059ab9a /c1b917c. Verified functional release
`/var/www/muvs-releases/c1b917c1410a`.

Settings→Стартовая страница now enables root→release entry, either first valid
active Music item in current CMS order or an explicitly pinned release ID. It
defaults off; **no production setting was enabled or data changed**. Strict
small-branch authenticated/origin-checked save and canonical confirmation,
retained drafts/retry/cancel, invalid/missing target handling and initial-read
guard. General settings omit this managed branch to avoid stale overwrites.

Fresh root documents use temporary no-store302 with campaign query retained;
only active valid same-origin release permalinks can be targets. Deleted/hidden
target safely restores menu. `/?menu=1` always opens menu; logos use this path
including new-tab hrefs. Client fallback waits for CMS and captures only the
initial router key; native scene return/history.replaceState never redirects
back into a release. Existing deep/private routes and other effects unchanged.

Two evidence-driven correctness fixes: existing Code phone-safe measured title
fit now also covers Music releases (Veiled was cropped at320px), preserving font
and desktop scale; ops origin health probes `/?menu=1` so a legitimate root302
cannot trigger false monitor failures or guarded-deploy rollback. Existing
200/HTML/exact entry-bundle verification retained.

## Verification

- Full suite with concurrency2:548total /544pass /4existing skips /0fail, before
  the final single Music title-fit wiring addition; final phone-fit4tests pass.
  The first unlimited-parallel run overburdened this desktop and hit a baseline
  compressed-JSON timeout; it was stopped, unchanged test passed in bounded full
  run. Do not represent the aborted run as a source regression or a pass.
- Actual isolated API auth/origin, invalid atomicity, current-snapshot independent
  settings, restart and root302/HEAD/no-store/bypass tests pass; independent
  navigation/source review36tests and ops10pass/3Linux-only skips pass.
- Production build passes. Isolated shared/admin/AppRoot/Logo files lint clean;
  StaggeredMenu4 and Home7 inherited findings unchanged; server index2 inherited
  unused variables unchanged. PublicDocuments CommonJS lint clean with its native
  globals. Diff check clean. No dependency changes.
- Native mobile admin: off/no initial write; enable+pin;500retains draft; retry
  sends only homeEntry; reload persists; cancel; disable with missing target;
  failed read blocks editor; retry reload restores.320/390/1440 form inspected.
- Native root+UTM→release, touch return→menu, logo bypass/new href/reload,
  disabled/missing target menu fallback pass.320title now fits;1440original
  framing preserved. Short copy draft visually tested as5short floor lines at
 320px to avoid right-side scene-dot overlap; **not published**.
- Fresh live320release/title, anonymous admin→login, API/origin health pass.
  Eight public JS/CSS hashes exactly match local build; AppRoot SHA256
  `7e5f050be13883a1f6fcc391998f5e6996e2d251c38933d7ae1bba5f5e87a212`.
  Zero live page errors, attempted API writes, qualified plays or downloads.
  Evidence/screenshots: ignored `output/release-launch/verification.json`.
  Physical handset was not tested.

## Preservation / operations

Public CMS unchanged904de59ea18ffa934130362ffc146459f325fc17ded07613f586ad010bb04eba;
privateDB8997e37e13e0eabd90aea8dade293581ef3a24d0e581aaed7c95f233d03dc38f;
catalog20e5fe92600ce22d6d094a1c3c876e664f8c89f764d048caf7d6b4d4d501e410;
current-owner analytics49c5e3e8294c0b67367e7c7dd731c156d14d9220257192e522bfb0cf5a594fe4.
All before/after live QA hashes match. Current analytics differs legitimately
from October baseline; never restore it. Cover, existing premaster and all other
media/settings untouched. No production content/setting save and no backup/data
migration needed yet. Guarded cron deployed on pushedmain; manual command found
its lock and exited normally. Retention removed only owned old4af5d96791b7,
rebuildable from Git; owner notified. Unrelated services untouched.

Current `/robots.txt` observed200text/plain with correct sitemap and no HTML;
the earlier October stale-CDN-HTML issue is no longer reproduced. SearchConsole,
off-host backup and actual release-content approval remain distinct owner gates.

## Required follow-up — NOT complete content launch

User said **Vault EP**, but both public AND private DB contain only **Veiled**,
id1780980196268/slugveiled. Asked whether same title, rename or separate release;
no answer arrived during implementation. Do not guess/rename. Description is
prepared in08-01-CONTENT-DRAFT, but has **not replaced live copy** pending target
confirmation. Existing old date14/07/26 and4namedslots preserved; first slot has
Deep Rhythm premaster, other3empty. User will provide final4titles/order/audio
and SoundCloud/Bandcamp URLs. Planned launch is2026-11-29 inAsia/Makassar; no
automatic timer or premature entry activation was invented.

RU/EN requested as a separate addition. Browser-language+manual override was
proposed instead of IP inference, with scope question pending. Site is still
English; bilingual draft text is not localization implementation. Owner must
confirm content target/next locale scope before remaining release work can be
finished. All local writes C:/Projects/Muvs, neverOneDrive.
