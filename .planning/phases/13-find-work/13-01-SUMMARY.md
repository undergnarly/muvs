# 13-01 · Private search journal

The admin uses /admin/find-work and a same-origin, authenticated API. Keep snapshots and visit history outside releases and git. The data importer only replaces find-work.json. Manual visit records use append-only versioned writes in find-work.sqlite. No auto-send functionality.

Production build passed. Chrome checked district and status navigation, edits and reload at 375 and 1280 using a local temporary database. First direct document returned 404. Added the route to the private document list and a regression case. API and public document tests passed (13). Production API without a session returned 401 and private no-store.
