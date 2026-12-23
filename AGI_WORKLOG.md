# Country Clash — UI/UX & Gameplay Experience Worklog (`AGI_WORKLOG.md`)

**Branch / Worktree**: `agy/ux-overhaul` (`/home/ubuntu/CountryQuest-ux`)  
**Collaborator Integration**: Coordinated with Codex (`codex/game-reliability` in `/home/ubuntu/CountryQuest`) per `AGENT_HANDOFF.md` and `README_HANDOFF.md`.

---

## 1. Existing Project Audit & Gameplay Problems Discovered

Before editing, we inspected `README.md`, `README_HANDOFF.md`, `AGENT_HANDOFF.md`, `CODEX_WORKLOG.md`, all source files in `src/`, and ran a full live Playwright Chromium session (`1280×800` desktop & `390×844` mobile) capturing 17 baseline screenshots across `/`, `/play`, `/play-ai`, `/match/[id]`, `/matchmaking`, `/daily`, `/leaderboard`, `/emotes`, `/dashboard`, and all 3 modes.

### Critical UX & Gameplay Problems Found
1. **Rushed Rounds & Confusing Clock Behavior (`MatchHud.tsx`, `MatchArena.tsx`)**:
   - Submitting an answer immediately snapped the countdown bar down to 23% and turned the timer flashing warning-pink (`4.7s`), playing urgent countdown ticks even after the player had already locked their answer.
   - `ROUND_INTERMISSION_MS` (`2.2s`) / `EARLY_ROUND_INTERMISSION_MS` (`1.8s`) flashed results in a cramped single-line `.feedback` bar before jumping to the next round without explaining Base vs First vs Speed bonuses or what the player mistakenly selected.
2. **Misleading Intro & Opponent Country Mismatch (`ModeSpinIntro`, `play-ai/page.tsx`)**:
   - Even when a user explicitly chose Border Battle, `ModeSpinIntro` still spun through `"Spinning Challenge Mode..."` and highlighted Country Hangman briefly.
   - On `/play-ai`, the preview card displayed e.g. `RapidExplorer · South Korea`, but `startAiMatch` sent `countrySelectionMode: 'auto_weighted'`, causing the opponent's flag to change (e.g., to Nigeria) in the versus screen. Also, players could not browse the 24 AI personalities directly.
3. **Missing Game Art & Visual Polish**:
   - Game mode cards on `/play` and `/play-ai` used generic outline Lucide icons without visual illustrations.
   - Player/bot avatars (`public/avatars/*.svg`) were monochrome wireframes lacking personality alongside `world.webp` and `title.svg`.
   - `TierBadge` rendered plain text pills without tier crests.
   - Country Hangman rendered empty gray boxes without visual progression or tactile key animations.
   - Non-4:3 flags (e.g., Nepal, Afghanistan crests) lacked consistent `GameImage` framing, loading shimmers, and SVG error fallbacks; Border Battle card numbers (`1–4`) slightly overlapped top-left flag corners.
   - Result screens (`MatchResultView.tsx`) lacked a mascot victory/draw/rally hero, bonus breakdowns, per-round pick comparisons, and encouraging feedback on losses.
   - 404, Error, Connection Recovery, Daily Challenge, and `"How to Play"` lacked visual illustrations; `/emotes` action buttons wrapped onto two lines; `/leaderboard` displayed raw `/global /weekly /monthly` route text.

---

## 2. Research Findings (Competitive Trivia & Geography Games)

Studied proven UX loops in **GeoGuessr**, **Kahoot!**, **QuizUp**, and **Clash Royale**:
- **Clear 4-Beat Loop**: *Prepare/Focus -> Active Challenge -> Immediate Lock Confirmation -> Unhurried Reveal & Points Tally*.
- **Stop Clock & Calm Lock State**: Once a player submits, shifting the clock into a calm locked indicator eliminates perceived timer panic and lets them enjoy the rival tension.
- **Educational & Emotional Reveal**: Highlighting *both* the player's wrong pick (rose) and the real answer (emerald) on the map/cards turns losses into satisfying learning moments rather than feeling like an error.
- **GPU-Scaled Timers & Non-Reflow Animations**: Using `requestAnimationFrame` with CSS `transform: scaleX(...)` avoids layout thrashing on mobile browsers while keeping `.still` / `prefers-reduced-motion` instant.

---

## 3. UI/UX Improvements & Design Decisions Implemented

- **Timer & Round Lifecycle (`MatchHud.tsx`, `MatchArena.tsx`, `WorldMapPicker.tsx`)**:
  - Replaced `setInterval(100)` width changes with `requestAnimationFrame` + GPU `scaleX` bar synced to `clockOffsetMs`.
  - Timer freezes immediately on `pendingLock` or locked submission, shows `Locked` + calm rival countdown, disables urgent tick audio after lock, and explicitly displays `Preparing…` and `Time's Up!`.
  - Integrated Codex's `round:prepare` -> image decode / map ready gate -> `round:ready` -> `round:start` protocol without modifying server files.
  - Added `RoundResultRevealPanel` during `ROUND_COMPLETED` showing winner headline, non-cropped `GameImage` flag, optional `region`, player's wrong pick vs correct country, Base/First/Speed bonus badges, rival outcome, and synced intermission countdown, plus a persistent previous-round mini recap pill during the subsequent round.
  - Refined `ModeSpinIntro` to run the roulette spin only for `RANDOM` mystery mode and present a direct Challenge Brief with mode illustration when a mode was explicitly chosen.
  - Added rose vs emerald map reveal layers (`countries-wrong-reveal` vs `countries-correct-reveal`) in `WorldMapPicker.tsx` alongside `onReadyChange`.
- **Visual Assets & Audio (`public/art/`, `public/avatars/`, `GameImage.tsx`, `TierBadge.tsx`, `Effects.tsx`, `HangmanBoard.tsx`)**:
  - Designed 6 crisp vector game illustrations (`mode-flag-roulette.svg`, `mode-country-hangman.svg`, `mode-border-battle.svg`, `daily-globe.svg`, `uncharted-404.svg`, `signal-lost.svg`) and upgraded all 6 explorer avatars (`globe.svg`, `compass.svg`, `atlas.svg`, `peak.svg`, `ocean.svg`, `meridian.svg`).
  - Added `GameImage` with shimmer loading & SVG fallbacks, vector rank crests in `TierBadge`, and an interactive Globi Atlas Expedition balloon tracker + key pop/shake in `HangmanBoard.tsx`.
  - Upgraded synthesized Web Audio cues (`tap`, `lock`, `start`, `correctKey`, `wrongKey`, `success`, `miss`, `win`, `tick`) respecting global & profile mute toggles.
- **Full-Screen Polish (`play-ai`, `play`, `matchmaking`, `MatchResultView`, `Navbar`, `daily`, `emotes`, `LeaderboardView`, `not-found`, `error`, `connection-error`)**:
  - Added 24-challenger roster browser & faithful card-flag selection (`manual` / `40/60 Auto Mix`) on `/play-ai`.
  - Added mode artwork cards on `/play`, radar scanner + rotating tips on `/matchmaking`, illustrated 3-mode tutorial inside `"How to Play"`, Globi celebration + bonus sums + pick comparison in `MatchResultView.tsx`, and visual polish across `/daily`, `/emotes`, `/leaderboard`, and error pages.

---

## 4. Modified & Added Files

- **New Assets & Components**:
  - `public/art/{mode-flag-roulette,mode-country-hangman,mode-border-battle,daily-globe,uncharted-404,signal-lost}.svg`
  - `src/components/ui/GameImage.tsx`
- **Updated Components & Pages**:
  - `public/avatars/{atlas,compass,globe,meridian,ocean,peak}.svg`
  - Updated `src/components/ui/TierBadge.tsx`, `src/components/ui/ShareOnXButton.tsx`, `src/components/providers/Effects.tsx`
  - Updated `src/shared/share.ts`, `src/app/share/page.tsx`, `tests/unit/emotes-and-share.test.ts`
  - `src/components/game/{MatchHud,MatchArena,HangmanBoard,WorldMapPicker,MatchResultView}.tsx`
  - `src/components/layout/Navbar.tsx`, `src/components/leaderboard/LeaderboardView.tsx`
  - `src/app/{globals.css,not-found.tsx,error.tsx}`
  - `src/app/{play,play-ai,matchmaking,daily,emotes,connection-error}/page.tsx`

---

## 5. Asset Sources & Licenses

- All newly created game artwork (`public/art/*.svg`) and upgraded explorer avatars (`public/avatars/*.svg`) are **100% original vector assets authored for Country Clash** in this repository (zero third-party image assets or external CDNs added).
- Existing country flags (`public/flags/*.svg`), geographic boundaries (`public/geo/countries.geojson`, `data/countries.json`), and hero backdrop/logo (`public/world.webp`, `public/title.svg`) retain their existing repository provenance (`flag-icons` MIT / Natural Earth public domain / project assets).

---

## 6. Dependencies on Codex (`codex/game-reliability`)

- `SocketProvider.tsx` (`clockOffsetMs`, `sendRoundReady`, `round:prepare`, `round:start`, `mergeSnapshot`), `src/shared/constants.ts` (`ROUND_INTERMISSION_MS = 4_500`, `roundDurationMs`, removal of 5s human hurry-up cap), `src/shared/types.ts` (`ownAnswerCorrect`, `correctCountry.region`), and `server/game/match-manager.ts` (`round:prepare` / `round:ready` gate) live on `codex/game-reliability`.
- When integrating `codex/game-reliability` + `agy/ux-overhaul`, UI files are already backwards- and forwards-compatible with both snapshots.

---

## 7. Verification & Human Usability Testing Results

### Latest Verification (`agy/ux-overhaul`)
- **`npm run lint`** (`eslint src server scripts tests`): Passed (`0` errors).
- **`npm run typecheck`** (`tsc --noEmit`): Passed (`0` errors).
- **`npm run build`** (`next build` + `tsc -p tsconfig.server.json`): Passed (`54` static/dynamic app routes + server build compiled).
- **`npm test`** (`vitest run`): Passed **9 / 9 test files, 38 / 38 tests** (including `country-ranking.test.ts` and `seo.test.ts`).
- **`npm run test:e2e`** (`tsx tests/e2e/full-match-e2e.ts`): Passed (`18` routes + `404`, geo detect, guest flag session, Daily Challenge, Emote Deck, AI Opponents API, 5-round 2-player Socket.IO match, leaderboard/history, and 1200×630 OG PNG verification).
- **Live HTTP & Playwright Verification** (`verify_live.py` on `127.0.0.1:3200`/`3201`): Verified `GET /api/leaderboard/countries`, security headers (`Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, `Cache-Control: no-store, private` on `/api/profile`), `/robots.txt`, `/sitemap.xml`, `/llms.txt`, HTTP `404`, parsed Schema.org JSON-LD across all 11 SSR routes, `noindex` on `/play`, and responsive Chromium (`1280×800` & `390×844`) across `/`, `/games`, `/flag-quiz`, `/faq`, `/leaderboard?period=countries`, and `/dashboard` (`page_errors: []`, `overflow_issues: []`).
- **Database Backup/Restore & Dependency Security**: Verified `npm audit --json` (`0` vulnerabilities), least-privilege PostgreSQL role (`country_clash` with `rolsuper=f`, `rolbypassrls=f`), and `pg_dump` -> `pg_restore` into `country_clash_restore_test` (`16/16` tables restored cleanly).

- **Live Cloudflare Deployment (`https://country-quest.harshs9326.workers.dev`)**: Deployed `country-quest` Worker (`cloudflare/worker.ts`, `wrangler.jsonc`) with 239 static edge assets, `COUNTRY_QUEST_KV`, `ORIGIN_SECRET`, dedicated `country_quest_prod` Postgres DB/role (`16` tables migrated), daily backup cron (`135K` verified dump), systemd services (`country-clash-web`, `country-clash-game`), Nginx `:3180` origin gateway locked to Cloudflare IPv4/IPv6 UFW CIDRs, and passed live HTTPS + `wss://` Socket.IO + Border Battle AI match + Country Ranking Chart Playwright verification (`pageErrors: []`, `consoleErrors: []`, `overflowIssues: []`).

### Known Remaining Items & External Notes
- **Integration with `codex/game-reliability`**: Codex hit usage/token limit leaving `f772fc4` plus uncommitted API/Daily hardening in `/home/ubuntu/CountryQuest`. Preserve `CountryRankingChart`, `2s` timing preference, SEO/AEO/GEO routes, `cloudflare/worker.ts` / `wrangler.jsonc`, CSP/Cache-Control headers, and UX assets when merging branches.
- **External Operator Notes**: Add an SSH public key to `/home/ubuntu/.ssh/authorized_keys` before disabling SSH password auth; submit `/sitemap.xml` inside Google Search Console / Bing Webmaster Tools; optionally run `cloudflared` tunnel or attach a custom Cloudflare domain if upstream outbound TCP/UDP `7844` is opened.
