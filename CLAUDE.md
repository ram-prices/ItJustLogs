# ItJustLogs

Client-side pull-history tracker for Arknights: Endfield, a rewrite of
`ram-prices/eftracker`. Vite + TypeScript, no framework, no backend: everything
lives in the visitor's browser: IndexedDB for pull history and avatar/header
images, localStorage only for small settings and the banner cache. Keep it that
way: localStorage's ~5 MB is shared with every site on `ram-prices.github.io`
(the old eftracker filled it with base64 images, which broke imports).
Deploys as static files via `.github/workflows/deploy.yml` on push to `main`
and daily at 06:17 UTC (so pages made from ef-assets data stay current)
(`npm run build` → `dist/`) to GitHub Pages at the custom domain
`itjustlogs.dev` (the old `ram-prices.github.io/ItJustLogs` redirects there).
Served from the domain root (`base: '/'`). Every clean path, item, banner and
event gets a built page with its Discord embed (`pageCopies` in
`vite.config.ts`; add new pages to its `PAGES` list): see `docs/pages.md`.

## Area notes (read the one you're working in)

- `docs/rotations.md`: Rotations tab, DPS sim (`src/domain/sim/`), the
  gameplay-recording Parser, parsed runs.
- `docs/ui.md`: styles in full, icons, Home widgets, routing, what each page
  file holds.
- `docs/sync.md`: Google Drive sync, version history, operator art, profile
  picture, Google Cloud setup.
- `docs/tabs.md`: Achievements, Archive, Story, AIC, Essences (and their
  screen readers), Contracts.
- `docs/income.md`: Stats → By patch free pull income.
- `docs/pages.md`: built pages, Discord embeds, event pages, legacy links.
- `docs/testing.md`: test servers, preview data, off-screen checks, browser-pane and editing traps.
- `docs/hub.md`: coordinator sessions: project rules, open items, parked ideas, the Android apps.
- `docs/history-handoff.md`: what was tried, removed or ruled out, and why.
- `docs/new-version.md`: checklist for a new game version (dump stages, which art paths the site
  actually loads, wiki pull request, CDN timing).

Keep these up to date when you change an area; keep this file short.

## Commands

- `preview_start` name `itjustlogs-test`, port 5175. 5173 (`npm run dev`, `itjustlogs-dev`) and
  5174 hold real data: view only.
- `npm test` (Vitest), `npm run typecheck`, `npm run build`
- Keep output short (it stays in the conversation): `npx vitest run --reporter=dot`
  (dots, failures, summary), `npm run typecheck` (silent when clean),
  `npm run build 2>&1 | tail -4` (PowerShell: `| Select-Object -Last 4`). Scratch sim tests (`src/domain/sim/dbg*`,
  gitignored, excluded from both) run only on purpose:
  `DBG=1 npx vitest run src/domain/sim/dbg81.test.ts`.

## Deploying

Only when the owner says "deploy" (that batch only; afterwards changes stay local again).

1. `git fetch`, `git status --short`, `git diff --stat`: know what's going out. Sessions still
   editing site files must be idle and done; otherwise commit only the finished files by name.
2. Never commit: `fixtures/`, `tools/ai-parser/`, `.claude/launch.json`, `src/domain/sim/dbg*`,
   `essence-icon-preview.html`, `essence.svg`. Stage files by name, never `git add -A`.
3. `npm run typecheck`, `npx vitest run --reporter=dot`, `npm run build 2>&1 | tail -4` (PowerShell: `| Select-Object -Last 4`): all clean.
4. Commit (message ends with the Co-Authored-By line) and `git push origin main` (no PRs; `gh`
   isn't installed). Pages deploys from the push.
5. Confirm: poll `https://api.github.com/repos/ram-prices/ItJustLogs/actions/runs?head_sha=<sha>`
   for `"conclusion": "success"` (in the background).

ef-assets (the data repo) may be pushed directly, as `ram-prices` / `celestriad@pm.me`, from its
permanent checkout `C:\Users\Albert\Development\EF Assets` (quote the path: it has a space). Before
working there: `git status` must be clean and `git pull --ff-only` first; if it's dirty, stop and
report, never reset someone else's changes. One worker at a time; parallel ef-assets work goes in a
`git worktree` of it. Leave it clean (committed and pushed, or nothing changed) when done.

After a game update, follow `docs/new-version.md`, and check the live pages (Home's banners, new
banner and database pages) before calling it done: in 1.7 every file check passed while cards were
blank, because the art sat in folders the site doesn't load. The owner never sees bot pull requests;
ef-assets' workflows report problems in its "ef-assets: needs attention" issue.

## Layout

- `src/domain/`: pure logic, no DOM. `parse.ts` (import formats, merge/dedupe),
  `banners.ts` (pool ids → category/patch/rate-up, asset URLs), `pity.ts`
  (probability model), `analyze.ts` (per-banner pity/guarantee/luck),
  `patches.ts` (patch + weekly aggregation). Covered by `domain.test.ts`.
- `src/state.ts`: app state + `subscribe` (redraws) and `onChange` (what the
  player changed: history, settings, a picture; sync listens to it).
- `src/store.ts`: persistence (localStorage, IndexedDB, ef-assets fetch).
- UI essentials (more in `docs/ui.md`): Geist tokens and type classes as a
  baseline, drifting toward the old eftracker "acrylic" feel. Styles live in
  `src/styles/*.css` by area (base, components, banners, home, database,
  collections, loadout, story, aic, contracts, rotations), imported in cascade order by
  `src/styles.css`; light theme is `:root[data-theme='light']`; phone
  tweaks in `max-width: 640px` blocks; pages up to 1600px (`.container`).
  Borders are shadows (`--shadow-border`); weights 400/500/600; Jost
  everywhere, Geist Mono only for code; colour for data only; sentence-case
  labels; inline styles only for data-driven values. Icons: Material Symbols
  Rounded, add names to `icon_names=` in index.html (alphabetical). Rarity is
  the game's emblem (`stars`, `withStars`), Potential is written "P3".
  Escape every user/game string with the `html` template (`ui/html.ts`).
- Readers (medals, findings, essences, gameplay recordings) are Tesseract.js +
  rules, no AI, pinned by tests with real samples.
- Production CSP: a `<meta>` built by `contentSecurityPolicy()` in `vite.config.ts` (builds only);
  any new external origin (CDN, API, image host) must be added there. Settings from outside
  (localStorage, backup, Drive) pass `sanitizeSettings` (`src/settingsSanitize.ts`).
- `scripts/export-pulls.ps1`: the PowerShell exporter, shown in Settings → Get
  your data via `?raw`. Keep it readable and dependency-free, with no comments:
  the explanation beside it is `EXPORTER_PARTS` in `ui/guide.ts` (update it with
  the script; `guide.test.ts` checks they line up). Its only network
  target must stay `ef-webview.gryphline.com`. Character pool types are a fixed
  list; the server stopped listing valid values in its error message.

## Domain rules worth knowing

- Chartered Headhunting 6★ pity is shared across all Chartered banners; the
  120-pull rate-up guarantee is per banner. Basic, New Horizons and each Joint
  pool keep their own pity. Any other character pool (unknown or missing id) is
  `'other'`: its own pity, no guarantee, no rewards. RE-Factor reruns (`rerun_chr_*`) are Chartered (shared pity,
  own 120 guarantee) and `rerun_wpn_*` are Arsenal Issues, but neither gets estimated rewards (only listed gifts);
  their patch comes from the schedule (`patchOf`). Pools are spelled `weponbox_` and `weaponbox_`: match both. Weapon pity and the 80-pull guarantee are per banner.
  A free rate-up 6★ on a Chartered banner counts as a copy but never touches pity or the 120 guarantee
  (a later paid rate-up at 120 is still `guaranteed`; luck counts paid copies only, `paidCopy`). Some
  banners gave a Token at 120 without consuming pity; not modelled (1.4+ exports list those Tokens as gift records).
- Arsenal Issues are pulled in sets of 10 and the game treats each set as one
  pull: weapon pity is out of 4 sets, the rate-up guarantee is the 8th set.
  Rewards: a Selector on set 10 (non-rate-up weapons, not a copy), then every 8
  sets alternating a rate-up copy and a Selector (18 copy, 26 Selector, ...). `analyze.ts` stores weapon pity,
  guarantee and rewards in sets (`setOf`); rulers and labels show set numbers.
- Imports check they're from the same player (`compareHistories` in
  `parse.ts`): within the saved history's time span, an export of the same
  account has the same pulls (time + item; seqId is ignored since some
  exporters omit it). Under 90% matching, or no overlap at all, the app asks
  (Cancel / Replace saved pulls / Add anyway) instead of merging.
- Free pulls never touch pity. Banner rewards are listed in the export but are
  not pulls and are filtered out (`isGift`: any `kind: gift_*`):
  `gift_intel_book` (Headhunting Dossier), `gift_operator_token` (Token),
  `gift_weapon` (Arsenal rate-up copy, no `weaponId`), `gift_weapon_box`
  (Selector). Reward counts come from the schedule in `analyze.ts`, not these.
  Exception: copies owned (`domain/owned.ts`) use the Token and `gift_weapon`
  records where the export lists them (only banners from 1.4 on do; it gave
  Arcane a Token at 130 pulls, which the schedule wouldn't), and fall back to
  the schedule, marked estimated, for older banners. `analysis.gifts` holds them.
- `rateUpPmf` clamps `startPity` to `hardPity - 1`. Pity resets on hit, so
  `hardPity` itself is not a real state.
- Operator/weapon/gear info comes from ef-assets `wiki/*.json`, snapshotted
  weekly from endfield.wiki.gg by ef-assets `scripts/update-wiki.mjs`
  (`domain/wiki.ts` has the types and the text markup). It's CC BY-SA 4.0:
  any page showing it must credit "endfield.wiki.gg, CC BY-SA 4.0". Too big
  for localStorage, so it's fetched on demand (`loadWikiFile` in store.ts).
- Every ef-assets file, pictures and data alike, loads from `https://assets.itjustlogs.dev`
  (`EF_ASSETS` in banners.ts): Cloudflare Pages deploys ef-assets' main there on every push
  (about a minute), the whole repo at the root, so paths are the repo's. Its `_headers` let
  browsers keep pictures and clips a day and revalidate JSON on every load. A browser's copy
  of a changed picture only goes with a new URL (see "Stale pictures" in `docs/new-version.md`;
  game-screen banner art gets one by itself through banners.json's `gameArtV`, portraits
  through `PORTRAIT_V`). URLs that data gives on GitHub (schedule art, the medal and Archive
  snapshots) go through `assetUrl`. A failed load tries GitHub once (`EF_ASSETS_GITHUB`,
  raw.githubusercontent: `mirrorUrl`, `data-fallback` images, `dataUrls` for fetches); CSS
  masks have no fallback. jsDelivr serves only Tesseract.js and HiGHS now.
  The screen readers, the cropper and the Essences page are loaded on first
  use (`lazy` in app.ts, dynamic imports), so every visit downloads less.
- Banner names/rate-ups come from `ram-prices/ef-assets/banners.json`
  (snapshot in `src/data/` for offline/tests, refreshed at runtime). Fix bad
  banner data there, not with special cases here.
- The banner schedule is ef-assets `schedule.json` (snapshot in `src/data/`,
  types and helpers in `domain/schedule.ts`), the single hand-editable master:
  every entry has a `source`, event dates come from the dump (the TimeRangeTable
  row; wiki only for past events the dump lacks). ef-assets
  `scripts/update-schedule.mjs` (a workflow runs it every 3 days and opens a PR)
  writes the news feed's own result to `schedule-news.json` (regenerated, never
  edited) and fills in entries `schedule.json` lacks, `source: "news feed"`,
  until verified; any other source is never overwritten. Times are per server: dated banners open at
  the same local time on Americas/Europe (UTC-5) and Asia (UTC+8), 13 hours
  apart; version updates are one instant. `end` is null while it depends on
  an unannounced banner. `events` come from each version's update notes
  ("New Events"); some have separate windows per server. An event's `art`
  comes from the official New Version Guide (replaced every version), which
  the same workflow saves to ef-assets `events/`; Home's event rows show it,
  else an icon. Arsenal Issue art is `issues/<weapon>.webp` (text-free,
  made with ef-assets `scripts/issue-banner.py`). The player's server is a setting (guessed from the
  time zone until chosen).
- **Game data: the EndfieldData dump is the primary source.** When verifying event timings, engine rules, or any game value, always confirm against the dump tables (`C:\Users\Albert\Development\EndfieldDataDump\output\Data\TableCfg\`), not the site's `src/data/` snapshot, ef-assets `schedule.json`/`wiki/*.json`, or the wiki — those are derivative and may lag or be wrong. Footage only confirms mechanics, never a DPS target.
- `fixtures/` is gitignored and holds the owner's real export. Never commit it.
