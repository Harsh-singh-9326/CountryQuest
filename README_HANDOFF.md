# Country Clash shared handoff

CountryQuest is the repository for Country Clash, a five-round geography duel. The web app presents each challenge. The Socket.IO server owns match timing, scoring, reconnects, and results.

## How Agy and Codex use this file

Read this file and check the current branch and working tree before editing. After each change, add a dated entry with the affected paths, player-visible or technical changes, decisions the next contributor needs, and checks actually run. Update the outstanding work as tasks close. Commit the handoff with the implementation so either contributor can resume from the same checkpoint. Keep older entries for context.

## 2026-12-23 · Antigravity (`agy/ux-overhaul`) · Persistent Browser Session & Auto-Resume Match

| Area | Changes in this checkpoint |
| --- | --- |
| Dual-layer session remember-me | Extended `SESSION_TTL_SEC` and `attachSessionCookie` `maxAge` from 7 days to 90 days (`server/auth/session.ts`, `src/lib/server-auth.ts`); updated `GET /api/auth/me` (`src/app/api/auth/me/route.ts`), `guest`, `login`, and `register` routes to return a 90-day `restoreToken` and refresh the `cc_session` cookie on every `/api/auth/me` check; updated `AuthProvider.tsx` to persist `cc_remember_token` in `localStorage` and automatically restore + re-issue the `HttpOnly` cookie via `Authorization: Bearer` if a browser clears cookies on exit. |
| Resume active match on reopen | Added `AI_RECONNECT_GRACE_MS = 120_000` (2 min grace for AI/disguised solo matches while preserving `15s` `RECONNECT_GRACE_MS` for PvP) in `src/shared/constants.ts` and `server/game/match-manager.ts`; updated `SocketProvider.tsx` (`player:reconnect`) to auto-navigate back to `/match/<id>` on live match restore; added `ReturningUserBanner.tsx` on `/` showing remembered username, Elo, Tier, and `Resume Match`. |

---

## 2026-12-23 · Antigravity (`agy/ux-overhaul`) · Reliable World Map + Zero-WebGL SVG Fallback

| Area | Changes in this checkpoint |
| --- | --- |
| MapLibre load/WebGL fix | Fixed `WorldMapPicker.tsx` `'load'` readiness (`map.isSourceLoaded('countries')` on `'load'` / `'sourcedata'` / `'idle'`), added `supportsWebGL()` detection and `map.resize()` on state updates, and prefetched `/geo/countries-lite.json` during `ModeSpinIntro` (`MatchArena.tsx`). |
| Zero-WebGL SVG World Map | Added compact `217.3 KB` `public/geo/countries-lite.json` (`scripts/generate-world-lite.ts`) and `src/components/game/SvgWorldMap.tsx` (zoom/pan/hover/click/dropdown, wrong/correct highlights, `onReadyChange`) as automatic fallback in `WorldMapPicker.tsx` & `LazyMap.tsx` instead of `"Map unavailable"`. |
| Production HTTPS Socket URL | Updated `resolveGameServerUrl()` in `src/components/providers/SocketProvider.tsx` so HTTPS origins without a port use `window.location.origin` (instead of `:3101`) when `NEXT_PUBLIC_GAME_SERVER_URL` is unset at build time. |

---

## 2026-12-23 · Antigravity (`agy/ux-overhaul`) · Cloudflare Pages Migration (`countryquest.pages.dev`), 301 Legacy Redirect & X/OG Preview Cards

| Area | Changes in this checkpoint |
| --- | --- |
| Canonical URL & Legacy 301 Redirect | Created Cloudflare Pages project `countryquest` (`https://countryquest.pages.dev`) packaged via `cloudflare/pages-worker.ts` (delegating to shared `handleEdgeRequest` in `cloudflare/worker.ts`) with `ORIGIN_URL`, `ORIGIN_SECRET`, and `COUNTRY_QUEST_KV` bindings. Added `REDIRECT_TARGET_URL="https://countryquest.pages.dev"` to `wrangler.jsonc` and `cloudflare/worker.ts` so `https://country-quest.harshs9326.workers.dev` returns `301` permanent redirects (preserving paths/queries) to `https://countryquest.pages.dev`. Updated VM `/etc/country-clash/env` (`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GAME_SERVER_URL`, `CORS_ORIGIN` allowing both hosts) and `/etc/nginx/sites-available/country-clash-origin`. |
| X/Twitter & OG Game-Asset Cards | Generated static `1200×630` game-asset preview PNG `public/og-card.png` (featuring `world.webp`, `title.svg`, flags, 3 mode cards, and Globi mascots) and pointed default metadata in `src/app/layout.tsx`, `src/shared/seo.ts`, and `src/app/share/page.tsx` fallback to `/og-card.png`. Upgraded `src/app/api/og/route.tsx` with pre-rendered `src/app/api/og/og-assets.ts` (`OG_WORLD_BG_URI` + Globi win/draw/loss/home PNG sprites) and buffered `ArrayBuffer` responses with explicit `Content-Length`, stripped `Vary` headers in `cloudflare/worker.ts` on `/og-card.png` and `/api/og`, and updated `src/app/robots.ts` so `Twitterbot` can crawl `/` and `/og-card.png`. |

### Verification (`countryquest.pages.dev` + X Card & 301 Redirect)
- `npm run lint && npm run typecheck && npm test`: passed (`0` errors; `9/9` test files, `38/38` tests).
- `npm run build`: passed (`54/54` app routes + `dist-server`), services `country-clash-game`, `country-clash-web`, and `nginx` active.
- Live checks: direct VM origin `:3180` blocked (`403`); `https://country-quest.harshs9326.workers.dev/` and `/share?...` return `301` to `https://countryquest.pages.dev/...`; `/`, `/play`, `/play-ai`, `/leaderboard`, `/games`, `/robots.txt`, `/sitemap.xml`, `/googled3f9d1e0a198882b.html` all return `200`; `Twitterbot` sees `twitter:image` = `https://countryquest.pages.dev/og-card.png`; `/api/og?...` returns `1200×630` `image/png` with Globi + world backdrop; live Playwright Chromium guest Quick Play + Socket.IO AI match (`/match/738ea6d4-418c-46a7-932a-5281797c42ba`) ran with `0` console/page errors.

## 2026-12-23 · Antigravity (`agy/ux-overhaul`) · Country Ranking Chart, 2s Timing Cap, Security Headers & SEO/AEO/GEO

| Area | Changes in this checkpoint |
| --- | --- |
| Country Ranking Chart & Timing | Added `getCountryRankings` (SQLite & PostgreSQL), `GET /api/leaderboard/countries`, and interactive `CountryRankingChart.tsx` (`Avg Elo`, `Total Wins`, `Round Accuracy`, `Match Win Rate`, spotlight card & breakdown table) on `/leaderboard` (`Country Chart` tab + Global summary) and `/dashboard`. Updated `FIRST_SUBMIT_REMAINING_CAP_MS`, `ROUND_INTERMISSION_MS`, `EARLY_ROUND_INTERMISSION_MS`, and `COUNTDOWN_DURATION_MS` to `2_000` (`2s`) in `src/shared/constants.ts` and `MatchHud.tsx` per user request ("remove -5 do -2"). Added `tests/unit/country-ranking.test.ts`. |
| Security Hardening & VM Audit | Added scoped `Content-Security-Policy`, production HSTS, and `Cache-Control: no-store, private` on authenticated API routes in `next.config.ts`; added matching headers + `client_max_body_size 1m` in `deploy/nginx.conf`. Audited VM (`npm audit`: 0 vulnerabilities, PostgreSQL `localhost:5432` with least-privilege `country_clash` role & `16/16` table `pg_dump`/`pg_restore` verified, Redis loopback-only) and documented Cloudflare / SSH-key blockers in `SECURITY.md`, `SECURITY_AUDIT.md`, and `INFRASTRUCTURE.md`. |
| Technical SEO, AEO & GEO | Added `src/shared/seo.ts` (`getSiteUrl`, Schema.org JSON-LD builders), `/robots.txt` (`robots.ts` allowing search bots + `OAI-SearchBot`/`ChatGPT-User`/`PerplexityBot` and blocking `GPTBot`/`Google-Extended`/`CCBot`), `/sitemap.xml` (`sitemap.ts`), `/llms.txt`, `SeoLandingShell.tsx`, SSR pages (`/games`, `/flag-quiz`, `/country-quiz`, `/map-quiz`, `/daily-challenge`, `/how-to-play`, `/about`, `/faq`, `/privacy`, `/terms`), `noindex` layouts on private routes, footer links in `layout.tsx`, and `tests/unit/seo.test.ts`. Documented in `SEO.md`, `SEO_AUDIT.md`, `KEYWORD_STRATEGY.md`, `CONTENT_STRATEGY.md`, and `CHANGELOG.md`. |
| Live Cloudflare Deployment | Deployed Worker `country-quest` (`cloudflare/worker.ts`, `wrangler.jsonc`, `env.ASSETS` 239 files, KV `f0c9eb1fa9854b89b5e40153f0e42e0d`, Worker Secret `ORIGIN_SECRET`) live at `https://country-quest.harshs9326.workers.dev` without modifying `"tilebound"` or `"opendeskapp.in"`. Configured dedicated Postgres DB `country_quest_prod` + non-superuser role `country_quest_app` (`16` tables migrated), daily `pg_dump` backup cron (`135K` dump verified), loopback systemd services (`country-clash-web`, `country-clash-game`), and Nginx `:3180` gateway locked via UFW to Cloudflare IPv4/IPv6 CIDRs + `X-Origin-Secret`. |

### Verification (`agy/ux-overhaul` + Live Cloudflare)
- `npm run lint && npm run typecheck && npm run build`: passed (`0` errors, `54/54` app routes + `dist-server`).
- `npm test`: passed (`9/9` files, `38/38` tests).
- `npm run test:e2e`: passed (`18` routes + `404` + full 5-round live Socket.IO match).
- **Live Cloudflare (`https://country-quest.harshs9326.workers.dev`)**: Verified `originBypassBlocked: 403`, all `19` HTTPS routes `200`, `404`, live `wss://` Socket.IO AI match, Country Ranking Chart, Google Search Console HTML file & meta tags, `WorldMapPicker` zoom persistence after country selection, Opponent/Enemy stats comparison & profile links, `FooterNav` hidden cleanly on `/` (`0px` on title screen, `~32px` on SEO/leaderboard pages), and `ShareOnXButton` live PNG card preview + clipboard auto-copy on Share click.

---

## 2026-12-23 · Antigravity (`agy/ux-overhaul`) · UI/UX, Visual Assets, Timer Clarity & Round Transitions

| Area | Changes in this checkpoint |
| --- | --- |
| Round Lifecycle, Timer & Reveal UX | Rebuilt `MatchHud.tsx` (`Clock` using `requestAnimationFrame` + GPU `scaleX` `.clock-track`, freezes immediately on `pendingLock` or locked submission, stops urgent ticks once locked, shows streaks & `+pts` deltas, fixes mobile `.portrait` overlap) and `MatchArena.tsx` (`ModeSpinIntro` mystery-only spin + mode illustration, `round:prepare` / `round:ready` / `round:start` integration, `RoundResultRevealPanel` with flag, pick comparison, point breakdown & previous-round pill). Updated `WorldMapPicker.tsx` with `onReadyChange` and rose vs emerald reveal layers (`LazyMap.tsx` height-matched loading skeleton). |
| Visual Assets, Audio & Mode Experiences | Created 6 bespoke game artwork SVGs in `public/art/` (`mode-flag-roulette`, `mode-country-hangman`, `mode-border-battle`, `daily-globe`, `uncharted-404`, `signal-lost`), upgraded all 6 explorer avatars (`public/avatars/*.svg`), added `GameImage.tsx` (shimmer loader + SVG fallback + `img.complete` cache check), upgraded `TierBadge.tsx` with SVG rank crests, added Globi Atlas Expedition tracker & key animations in `HangmanBoard.tsx`, and enriched synthesized Web Audio cues in `Effects.tsx`. |
| Screens, Navigation & Usability Fixes | Upgraded `/play-ai` (24-challenger roster browser + mode artwork + faithful `botCountryIso3` option), `/play`, `/matchmaking` (radar scanner + tips), `MatchResultView.tsx` (Globi Victory/Draw/Defeat hero, bonus sums & answer breakdown), `Navbar.tsx` (illustrated How to Play modal), `/daily`, `/emotes` (`whitespace-nowrap`), `LeaderboardView.tsx` (clean tabs & mobile truncation), `/not-found`, `/error`, and `/connection-error`. Fixed X/Twitter sharing (`src/shared/share.ts`, `ShareOnXButton.tsx`, `src/app/share/page.tsx`) to reserve `26` chars strictly inside the `280` free limit, omit uncrawlable `localhost`/raw-IP query URLs that overflow X's composer, resolve public proxy host headers for `twitter:image`, and provide a 1-click **Copy Card** PNG clipboard button. Added `AGI_WORKLOG.md` & `AGENT_HANDOFF.md` reconciling with `codex/game-reliability`. |

### Verification at handoff (`agy/ux-overhaul`)
- `npm run lint && npm run typecheck`: `0` errors.
- `npm run build` (`40/40` app routes + `dist-server`) and `npm test` (`7` files, `33/33` tests): passed.
- `npm run test:e2e`: passed (`18` routes + `404`, geo detect, guest session, Daily, Emotes, AI API, 5-round Socket.IO match, leaderboard/history, 1200×630 OG PNG).
- Playwright Chromium usability walkthrough (`1280×800` & `390×844` on `http://127.0.0.1:3200`/`3201`): passed across full 5-round Border Battle, Hangman, Flag Roulette, `/play`, `/play-ai`, `/daily`, `/leaderboard`, `/emotes`, and `404` (`0` overflow issues, `0` page errors).

---

## 2026-12-23 · Agy · Round 1–5 scoring, winning mechanism fix, & instant per-round feedback

| Area | Changes in this checkpoint |
| --- | --- |
| Winning mechanism & 1–5 scoreboard | Updated `resolveMatchWinner` (`src/shared/scoring.ts`) so **Rounds Won (`correctCount`, `0..5`)** is primary #1, battle/speed `totalScore` breaks ties (#2), and `cumulativeCorrectTimeMs` breaks any remaining tie (#3). Updated `MatchHud.tsx` to display `0..5` round score (`/ 5`) prominently with the battle `pts` tiebreak score right beneath it plus a live `1 2 3 4 5` round pip strip, and updated `MatchResultView.tsx` similarly. |
| Instant answer & round-winner feedback | Added `isCorrect` on private `answer:result` socket events (`src/shared/events.ts`, `server/game/match-manager.ts`, `SocketProvider.tsx`) and `roundWinnerId` (`resolveRoundWinner`) on `RoundEndPayload` (`src/shared/types.ts`). Updated `MatchArena.tsx` to show immediate `✓ Correct!` / `✗ Incorrect` confirmation on submit (with green/red choice rings) and a clear `You Won Round X!` / `Rival Won Round X` / `Round X Draw` banner during intermissions (`EARLY_ROUND_INTERMISSION_MS = 1800`, `ROUND_INTERMISSION_MS = 2200`). |

---

## 2026-12-23 · Agy · X/Twitter Share Card images, prominent new emotes, & bot country realism

| Area | Changes in this checkpoint |
| --- | --- |
| Dynamic X/Twitter Card images (`/api/og` & `/share`) | Added `src/app/api/og/route.tsx` (`ImageResponse` 1200x630 PNG cards for match results, leaderboard rank, daily challenges, and homepage), `src/app/share/page.tsx` with dynamic `openGraph.images` + `twitter: { card: 'summary_large_image' }`, default `metadataBase`/OG/Twitter metadata in `src/app/layout.tsx`, inline preview + PNG download button in `ShareOnXButton.tsx` & `MatchResultView.tsx`, and query builders in `src/shared/share.ts` (`LeaderboardView.tsx`, `ProfileView.tsx`, `src/app/daily/page.tsx`). |
| Newer Emotes front-and-center | Updated `DEFAULT_EQUIPPED_EMOTES` (`src/shared/emotes.ts`) to equip the new country-themed emotes (`liberty_blaster`, `viking_roar`, `samurai_focus`, `tea_time_sip`, `samba_party`, `spartan_clutch`) by default; added **"My Deck (8)" / "All 24 + New"** switcher in `src/components/game/MatchHud.tsx` (with `.reactions` sized cleanly in `src/app/globals.css`); added `NEW` badges, `"New Country Flair (8)"` filter tab, and unlocked-new-first ordering in `src/app/emotes/page.tsx`. |
| Bot & online country realism | Replaced North Korea (`PRK`) with Poland (`POL`) in `data/bot-config.json` (preserving 40 curated countries); banned `PRK` in `server/bots/bot-country-selection.ts`; weighted `CHN` down to `0.08` for bots and excluded `['PRK', 'CHN']` in disguised online matchmaking (`server/bots/bot-identities.ts`, `server/index.ts`). |

---

## 2026-12-22 · Agy · Gameplay pacing, auto-AI online fallback, Mode Spin, Hangman clues, Emotes & Share on X

| Area | Changes in this checkpoint |
| --- | --- |
| Play Online & matchmaking | Fixed local matchmaking elapsed timer (`src/app/matchmaking/page.tsx`); added automatic disguised AI opponent fallback after 7s in queue (`server/index.ts`, `server/game/match-manager.ts`, `server/db/`) so solo Play Online players get instant 1v1 duels with real Elo updates and zero `AI · ` label; added `Resume Match` / `Forfeit` options on `/play` and `/matchmaking`. |
| Mode Spin, auto-ready & round pacing | Removed manual `Ready Up` step via auto-ready in `src/components/providers/SocketProvider.tsx` and replaced the lobby with an animated Mode Spin Wheel (`ModeSpinIntro` in `src/components/game/MatchArena.tsx`); reduced `ROUND_INTERMISSION_MS` to `1.1s` (`750ms` early finish) and added a `5s` Hurry-Up Cap (`FIRST_SUBMIT_REMAINING_CAP_MS`) on first player lock/solve plus AI round acceleration (`server/bots/bot-response-engine.ts`). |
| Hangman, Play vs AI & modals | Added proportional starter letters by country length in `src/shared/country-matching.ts` and `src/app/api/daily/route.ts`; simplified `src/app/play-ai/page.tsx` to assign & display a random opponent with Reroll; replaced all native browser `confirm()` popups with custom `<dialog className="pop">` modals in `MatchArena.tsx` and `Navbar.tsx`. |
| Emotes, Share on X & live player counts | Expanded unlocked emotes from 16 to 24 with 8 new country-themed/attitude SVGs (`src/shared/emotes.ts`, `src/components/emotes/globi-svg-builder.ts`, `public/emotes/`); added 1-click quick emote bar & large `.emote-bubble` popups in `MatchHud.tsx`; updated `src/shared/share.ts` (`[WIN]/[LOSS]/[DRAW]`, opponent country, rank `#`, Elo, URL-safe `<= 280` limit) and added `Share Rank on X` in `LeaderboardView.tsx` with high-contrast `ShareOnXButton.tsx`; added `GET /api/stats` and `LivePlayersBadge.tsx` (`>= 5` Online, `>= 11` Total Players). |

---

## 2026-12-22 · Agy · No-signup enforcement, host services, browser/Docker E2E & docs reconciliation

| Area | Changes in this checkpoint |
| --- | --- |
| No-signup UI enforcement | Replaced the navbar `Sign In` link with a `Quick Play` modal (`QuickPlayCard`) in `src/components/layout/Navbar.tsx`; removed `Optional: Sign in` from `src/components/auth/QuickPlayCard.tsx`; replaced `/auth/login` links with inline `QuickPlayCard` onboarding across `src/app/history/page.tsx`, `src/app/ai-history/page.tsx`, `src/app/emotes/page.tsx`, `src/app/settings/page.tsx`, `src/components/leaderboard/LeaderboardView.tsx`, `src/components/profile/ProfileView.tsx`, and `src/components/game/MatchArena.tsx`; replaced email/password forms on `src/app/auth/login/page.tsx` and `src/app/auth/register/page.tsx` with guest `QuickPlayCard` and redirected `src/app/auth/page.tsx` to `/play`. |
| Session, Socket & UI edge-case fixes | Scoped `.pop input[type='checkbox']` in `src/app/globals.css` so text inputs inside `QuickPlayCard` render full-width inside `<dialog className="pop">`; guarded non-participant access in `src/components/game/MatchArena.tsx`; guarded zero-width map reset in `src/components/game/WorldMapPicker.tsx`; hardened `src/app/api/auth/guest/route.ts` (treat blank `countryIso2` as undefined, retry concurrent guest username collisions, surface safe DB/storage diagnostic reasons); updated `resolveGameServerUrl()` in `src/components/providers/SocketProvider.tsx` to match `window.location.hostname` (and map port `8080` -> `8081`) when `NEXT_PUBLIC_GAME_SERVER_URL` is unset or points to `localhost`/`127.0.0.1`; updated daily auth message in `src/app/api/daily/route.ts`. |
| Vercel serverless compatibility | Updated `server/config.ts` and `server/db/index.ts` to fall back to `os.tmpdir()` when `data/` is read-only (`/var/task` on Vercel), added `outputFileTracingIncludes` (`./data/**/*`, `./supabase/migrations/**/*`, `./public/flags/**/*`) in `next.config.ts`, enabled non-local SSL (`rejectUnauthorized: false` unless `sslmode=disable`) in `server/db/postgres-adapter.ts`, and documented Vercel + external game-server env vars in `docs/DEPLOYMENT.md`. |
| Host infrastructure & Docker verification | Installed `docker.io`, `docker-compose-v2`, `postgresql`, and `redis-server` on the host; created `country_clash` PostgreSQL role/database and ran `npm run db:migrate`; verified both bare-metal PostgreSQL + Redis and the 4-container `docker compose` stack. |
| Documentation | Reconciled `README.md`, `docs/ARCHITECTURE.md`, `docs/API_AND_SOCKETS.md`, and `docs/TEST_REPORT.md` with the redesigned routes, no-signup guest onboarding, AI bots, Globi emotes, and verification results. |

### Verification at handoff

- `npm test`: 7 files, 32/32 tests passed (after all code edits).
- `npm run lint && npm run typecheck && npm run build`: passed with 0 errors (39 app/API routes + `dist-server` compiled, after all code edits).
- `npm run test:e2e`: passed (18 routes + 404, geo detect, guest flag flow, Daily Challenge, Emote Deck, AI Opponents, 5-round 2-player Socket.IO match, after all code edits).
- `npm run test:load`: passed (20 concurrent clients, 10 matches, `dbRecoveryIntegrity: "ok"`).
- Headless Chromium Playwright E2E (on both SQLite and live PostgreSQL 18 + Redis 8): passed across `1280×800` desktop and `390×844` mobile viewports (no signup/password UI, zero overflow/console errors, 5-round Play vs AI + emotes + rematch + leave + AI history, 2-browser 1v1 multiplayer + Round 2 disconnect/reconnect + mutual rematch, Flag Roulette & Country Hangman UI checks, Daily Challenge, Emote Deck save, Friends request/accept & Friends leaderboard).
- 4-container Docker Compose (`postgres:16-alpine`, `redis:7-alpine`, `game-server`, `web`): built and passed health checks (`db: ok`, `redis: connected`), guest session creation (`201`), and a 2-browser Playwright matchmaking + Round 1 + Forfeit check on `http://localhost:3100` (run immediately prior to the final guest-endpoint and `SocketProvider` hardening edits).

### Where to resume

1. Configure production `.env` (`SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_GAME_SERVER_URL`, `CORS_ORIGIN`, `DATABASE_URL`, `REDIS_URL`, and optional Supabase keys) per `docs/DEPLOYMENT.md` when deploying to a public domain/VPS.

---

## 2026-12-22 · Codex · Redesign checkpoint

The owner requested a checkpoint push and deferred the rest of the redesign.

| Area | Changes in this checkpoint |
| --- | --- |
| Menus and presentation | Reworked the arcade title screen, navigation, settings, AI setup, arena HUD and results. Artwork lives in `public/world.webp` and `public/title.svg`. Shared sound and visual effects live in `src/components/providers/Effects.tsx`. |
| Match play | Updated country selection with a map fallback, corrected duplicate Hangman solve scoring, restored private board state on reconnect, and revised forfeit and replay handling. See `src/components/game/` and `server/game/match-manager.ts`. |
| State and matchmaking | Human and bot matches share initialization in `server/game/match-state.ts`. Match creation and retention handling changed in the server game, bot and matchmaking modules. |
| Persistence and APIs | Updated daily leaderboard filtering, SQLite and PostgreSQL adapters and migrations. Removed the JSON adapter. See `server/db/`, `supabase/migrations/` and `src/app/api/`. |
| Tooling and deployment | Updated dependencies, lint and test configuration, geographic datasets, environment loading, Docker files and launch scripts. Use the scripts in `package.json`. |

### Verification at handoff

The latest Vitest run passed 32 tests across seven files. The latest lint and typecheck logs show no diagnostics. Earlier in this work, a production build, SQLite full-match E2E run, standalone PostgreSQL migration check and 20-client load check succeeded. Browser checks covered a five-round Border Battle and replay, plus Flag Roulette and Hangman interactions. Those earlier checks predate the last edits.

### Where to resume

1. Run the production build and full-match E2E again against this checkpoint. Repeat the deployed multiplayer flow with PostgreSQL and two browser sessions, including disconnect, reconnect and rematch.
2. Finish the responsive layout, menu, controls and accessibility checks. Record the screen sizes, flows and results in `docs/TEST_REPORT.md`.
3. Finish the original audit, changelog, architecture and player documentation requested by the owner. Reconcile the existing docs with the implementation and record remaining limitations before marking the redesign complete.
