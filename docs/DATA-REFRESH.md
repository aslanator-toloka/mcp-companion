# Public data refresh

The canonical files live in this repository. Do not run the historical `mcp-companion/scripts` preparation jobs against `app/` and copy that archived app back over Pages.

Jarvis snapshot checked on 2026-11-07: 243 characters, 525 tactic printings, 72 crisis printings and 198 box sets. There are no gameplay, identity or legality changes compared with the reviewed November 4 snapshot. In that earlier snapshot, Drax the Destroyer's Driven by Vengeance and N‘Kantu, the Living Mummy's Spend Captured Soul wording changed on both faces; their parameters, attacks and other powers are unchanged. Both cards and their Jarvis presentation metadata were reviewed, and their existing roles retained. Jubilee now has the source release date 2026-10-30; its unchanged stat card was reviewed and its shooter/support roles retained. Pretty Sneaky, Sis changes standard-timeline legality from legal to rotated. There are no new characters, tactics, crises or boxes in this snapshot. Existing character IDs, variant IDs, collection keys and save formats are retained.

The 2026-10-21 refresh added Red Hulk, The Leader, Sensational She-Hulk, five tactics and current affiliations including Intelligencia and Thunderbolts. These previews have the source release date 2026-11-13; the existing hide-unreleased filter uses that date. The 2026-10-26 refresh corrected Nimrod, the Hunter's base size from 50 to 65 mm.

`data/refresh-audit.json` records added characters/tactics and changed stat cards. The API capture was public English data from `https://www.jarvis-protocol.com/api/characters`, `team_tactics_cards`, `crisis_cards`, `box_sets` and `artworks`, plus each `/characters/<slug>` and `/box_sets/<code>` detail. Raw public responses remain outside the published repository. The capture directory contains `characters.json`, `tactics.json`, `crises.json`, `boxes.json`, `artworks.json`, `cards/`, `boxes/` and per-face `layouts/` captures of changed/new character cards. Local portrait images are downloaded to `assets/avatars/`.

Apply a complete capture from the Pages root:

```
node scripts/apply-jarvis-refresh.mjs /path/to/capture
python3 scripts/sync-rule-references.py
```

The apply step checks that no existing identities or card printings disappear, keeps original gameplay JSON as structured data, derives attack summaries from both faces/forms, and refreshes visual metadata separately. Changed/new character cards require an explicit Jarvis layout capture; a guessed artwork position is not used. API objects unrelated to the app, account metadata and shop links are not published. Existing box cover assets and custom reskin settings remain intact.

Longshanks is still all played results with submitted rosters from rated offline events, including losing records. The complete snapshot is through 2026-12-01: 340 events, 3475 performances and 3554 roster variants (+51, +600 and +609 respectively). All 2945 existing roster IDs and their character memberships are retained byte for byte; no previously published roster row changed. There are 3449 scored performances and 26 provisional performances. The source contains 337 zero-win performances and 284 with four or more losses, and no unresolved encoded character names. Player country coverage is 1850 declared / 10 unknown. 31 text lists carry no identifiable characters and are preserved by raw text, up from 26; the five new ones are placeholders such as “Will submit later” or a bare roster URL.

The 2026-12-03 collection used a rebuilt collector, because the previous external scraper was not present on this machine. It takes events from `/events/` with a date range, sliced weekly on the Wednesday grid the site snaps date filters to, and performances from each event's standings panel: 59 rated in-person events in the new window, 51 of them with submitted lists, 600 performances and 609 roster variants, 600 requests at 20-second spacing and no errors. Do not use `/results/` as a performance source. Its `max_loss` filter has no “all” option and a blank value coerces to 0, so it returns only undefeated players — one row for a 36-player event — and cannot report the 284 performances with four or more losses this snapshot contains. Roster contents come from the list viewer under `/admin/`, which robots.txt disallows; the collector refuses those paths unless `--allow-disallowed-paths` is passed and records the override in the manifest as `robots_override`. Rows through 2026-11-06 were reconstructed from the published snapshot with `merge_published.py`, since their original source archive is gone: `prepare-tournament-data.py` regenerates them identically and the manifest records `reconstructed_through`. Those rows are therefore consistent with the published file by construction rather than re-verified against the site, and the 26 performances that were provisional then remain provisional until their events are re-read. Browser verification waits for asynchronous photo-import completion before inspecting fighters, and audits the editor with its sticky action bar in normal flow to avoid testing partially covered controls.

The 2026-12-07 refresh extends the snapshot through 2026-12-06: 376 events, 3856 performances and 3944 roster variants (+20, +232 and +239), 1950 players. It collected only the new window 2026-12-02..2026-12-06 (20 events, 0 errors, robots override recorded) and merged it onto the published snapshot with `merge_published.py --cutoff 2026-12-01`. All 3705 existing roster rows and 1901 player rows are unchanged. 43 performances are provisional, 17 of them new, from events still open at collection time.

The 2026-12-10 refresh extends the snapshot through 2026-12-09. It re-collected 2026-12-02..2026-12-09 (20 events, 0 errors, robots override recorded) and merged it with `merge_published.py --cutoff 2026-12-01`. No rated in-person events were found for 2026-12-07..2026-12-09, so counts are unchanged; the 17 performances (19 roster variants) left provisional by the 2026-12-07 run are now final and scored. No roster membership or player row changed. 26 provisional performances remain, all in the reconstructed window.

After collecting a complete snapshot with the external `longshanks_scraper/full_results.py` and `build_player_countries.py` jobs, build and validate it with the current repo and scoring core. Add `--allow-disallowed-paths` to capture roster contents, and merge onto the published snapshot with `merge_published.py` when the earlier window's archive is unavailable:

```
python3 scripts/prepare-tournament-data.py --source /path/to/complete-snapshot
node scripts/validate-tournament-data.cjs tournaments/data.js /path/to/complete-snapshot
npm run audit:rating
npm run build
npm test
npm run test:e2e
```

`prepare-tournament-data.py` uses `data/catalog.json` and the frozen spelling aliases in `data/character-aliases.json`; it preserves unresolved source text and never fabricates a character match. Scoring runs through `scripts/score-tournament-snapshot.cjs` and the exact core used by the React UI. Averages, weights and scoring formulas are unchanged. The source snapshot and audit stay outside the web root.

JSON requests revalidate cached data. The build versions the JS/CSS and tournament snapshot URLs. Publishing changes no browser localStorage collection, wishlist, roster or battle records.

### Release dates

`data/releases.json` is the release timeline behind the Релизы screen: every
model and box set with its release date, rebuilt from the same Jarvis API as the
catalogue.

```
node scripts/refresh-releases.mjs
```

It reads `/api/box_sets` and `/api/characters` only, carries no gameplay data,
and drops alternate sculpts so a model is not counted twice. It refuses to
publish if a model or box that was present has disappeared, since that would
rewrite history rather than extend it.

It is deliberately separate from `data/catalog.json`, which holds only released
models because character roles and their provenance must stay in step with it.
`data/releases.json` also carries announced-but-unreleased models and boxes, and
`tests/releases.test.cjs` checks that the two agree on every model that has
shipped. Nothing stores an "upcoming" flag: the screen compares the stored dates
with the current day, so the file cannot go stale on the shelf.

### Character roles after a catalog refresh

Role assignments live in `data/character-roles.json`; their internal card versions,
checksums and source links are in `data/character-role-provenance.json`. Review new
characters and any changed stat cards before updating that provenance. Do not
silently approve old roles just by replacing checksums. `tests/character-roles.test.cjs`
checks complete catalog coverage and pins the reviewed cards. The initial taxonomy,
conditional roles and UI scope are documented in `guides.md`.

Role icons use the vendored Font Awesome Free 7.3.1 CSS and solid WOFF2 in
`assets/fontawesome/7.3.1/`, with the upstream license and SHA-256 manifest. No CDN
or Font Awesome runtime JavaScript is used. If upgrading the library, validate all
ten icon names and update the pinned paths and manifest together.

### Scheduled execution

The checked-in runner is `tools/data-refresh/refresh.py`; the local Temporal worker
runs its stages daily at 10:00 Europe/Amsterdam and waits for review before
publication. See [Temporal operation and recovery](TEMPORAL-REFRESH.md).
