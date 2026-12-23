# Changelog — Country Quest (Country Clash)

## [Unreleased / `agy/ux-overhaul`] - 2026-12-23
### Added
- **Country Ranking Chart**: Backend country aggregation (`getCountryRankings` in SQLite & PostgreSQL), `GET /api/leaderboard/countries`, and interactive `CountryRankingChart` component (`Avg Elo`, `Total Wins`, `Round Accuracy`, `Match Win Rate`, spotlight card, detailed breakdown table) integrated into `/leaderboard` and `/dashboard`.
- **SEO, AEO & GEO Architecture**: Added `/games`, `/flag-quiz`, `/country-quiz`, `/map-quiz`, `/daily-challenge`, `/how-to-play`, `/about`, `/faq`, `/privacy`, `/terms`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, Schema.org JSON-LD helpers (`src/shared/seo.ts`), `SeoLandingShell`, crawlable footer links, and `noindex` layout wrappers for session-only routes.
- **Security & Infrastructure Hardening**: Added `Content-Security-Policy`, `Cache-Control: no-store, private` on authenticated API paths, and updated Nginx security headers (`deploy/nginx.conf`); documented `SECURITY.md`, `SECURITY_AUDIT.md`, `INFRASTRUCTURE.md`, `SEO.md`, `SEO_AUDIT.md`, `KEYWORD_STRATEGY.md`, and `CONTENT_STRATEGY.md`.
- **Original UX & SVG Assets** (`bd16a1d`): Bespoke `/art/*` mode artwork and upgraded `/avatars/*` SVGs, `GameImage` loader/fallback, `TierBadge` rank crests, Globi Atlas Expedition Hangman visual, synthesized Web Audio cues (`Effects.tsx`), frozen lock timer (`MatchHud.tsx`), `RoundResultRevealPanel`, and upgraded `/play-ai`, `/play`, `/matchmaking`, `/daily`, `/emotes`, and error pages.

### Changed
- **Timing Cap Alignment**: Reduced `FIRST_SUBMIT_REMAINING_CAP_MS`, `ROUND_INTERMISSION_MS`, `EARLY_ROUND_INTERMISSION_MS`, and `COUNTDOWN_DURATION_MS` to `2_000` (`2s`) in `src/shared/constants.ts` and `MatchHud.tsx`.
- **X / Twitter Sharing** (`eff6b32`): Enforced weighted grapheme counting and 26-char URL reservation inside 280 chars (`src/shared/share.ts`), omitted uncrawlable localhost/raw-IP URLs from share tweets, added 1-click **Copy Card** PNG clipboard button (`ShareOnXButton.tsx`), and resolved forwarded host headers in `/share`.
