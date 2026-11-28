# 08-02 — Vault EP and EN/RU

Owner's later correction supersedes the working title below: the official
release title is **Veiled**. The live CMS title and public document were
corrected and verified, with all other release fields unchanged. Use Veiled
for future Bandcamp and SoundCloud publication. The old preparation script is
historical and should not be rerun.

- 092390e adds a persisted manual language switch in the main menu, locale-aware
  main scenes and accessible document copy, and a Russian release description
  field in the media manager. The document uses Cloudflare visitor country when
  available and browser language as fallback. Paths, IDs and artwork stay stable.
- 1e705b1 contains the guarded content patch. The origin deployed that build.
  Dry run confirmed the single existing record at /veiled; then the patch
  updated the title, Shanti Koto spelling, both descriptions, and 29/11/26
  date. It added Russian About and Code copy. Release data backup was created
  before the atomic write. Existing asset URLs, tracks, and home switch stayed
  unchanged.
- Focused document/SEO/radio/home-entry and content tests passed. Full test
  suite passed on a sequential run; production build and scoped language
  lint passed. Browser menu controls fit at 320px and 390px and keyboard
  selection and locale persistence were exercised. Live public API and
  document respond with Vault EP and Shanti Koto; outside-RU requests choose
  English even with a Russian browser-language preference.

## Distribution pending

Wait for the Drive link with four verified masters, original artwork, and any
final track-order corrections. The four CMS entries are preparation, not a
confirmed distribution tracklist. The existing premaster was not replaced.
Do not publish it as a new master. Use the owner's browser accounts to create
one Bandcamp release and one SoundCloud EP. Resolve required price and sign-in
choices with the owner as needed. Check the public release links before
updating the site and enabling any homepage redirect.
