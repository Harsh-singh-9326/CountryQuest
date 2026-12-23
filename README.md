# Country Clash

**Country Clash** is a real-time 1v1 multiplayer geography battle game built with Next.js, TypeScript, Tailwind CSS, MapLibre GL JS, Node.js, Socket.IO, PostgreSQL/Supabase, and Redis.

## Working on this project

Agy and Codex share [README_HANDOFF.md](README_HANDOFF.md). Read it before starting a task and update it in the same commit as your changes.

## No-Signup Frictionless Play
- **Instant Guest Entry**: No signup, email, or password is required anywhere in the UI. Pick a display name (and optionally adjust your auto-detected country flag) via the topbar **Quick Play** button or directly on any game page (`/play`, `/play-ai`, `/daily`, `/emotes`, `/history`, `/settings`, `/profile`).
- **Country Flag Detection**: Automatically resolves your country flag from request/CDN headers or browser timezone (`server/geo/ip-country.ts`, `/api/geo/detect`), with manual override in Quick Play and Settings.

## Game Modes & Player Guide
Every 1v1 duel and AI battle selects one mode and runs five 20-second rounds:
1. **Flag Roulette** — Identify the country from its national flag using the interactive MapLibre GL JS world map (or the fallback country selector) and press **Lock Answer**.
2. **Country Hangman** — Race on independent guessing boards to uncover letters (`+10` per unique matching letter, `+50` completion bonus) or solve the full country name directly.
3. **Border Battle** — Match a Natural Earth country silhouette against four randomized national flags (tap a flag or press keys `1`–`4`).

### Scoring, Ties & Daily Challenge
- **Map & Flag Modes**: `+100` base points for a correct answer.
- **First & Speed Bonuses**: `+20` points for finishing correctly first in all modes, plus up to `+30` speed bonus based on server receipt time.
- **Tie-Breakers**: Higher total score wins; ties break by more correct answers, then lower cumulative time on correct answers.
- **Daily Challenge**: One global solo challenge per UTC day (`/daily`, one submission per player session).
- **Play vs AI & Globi Emotes**: Practice unranked against 24 AI personalities across Easy, Medium, Hard, and Expert difficulties (`/play-ai`), customize your 8-slot Globi emote deck (`/emotes`), and share match or daily summaries on X.

## Architecture Overview
- **Frontend & REST API (`src/`)**: Next.js App Router, Tailwind CSS, MapLibre GL JS, session-authenticated API routes.
- **Authoritative Game Server (`server/`)**: Dedicated Node.js + Socket.IO server managing matchmaking, strict match state machine (`WAITING` -> `MATCHED` -> `READY` -> `COUNTDOWN` -> `ACTIVE` -> `ROUND_COMPLETED` -> `MATCH_COMPLETED` / `ABANDONED` / `CANCELLED`), AI bot engines (`server/bots/`), server-authoritative timers, scoring, and 15-second disconnect recovery.
- **Shared Domain Engine (`src/shared/`)**: Typed Socket.IO event contracts, Zod schemas, scoring engine, Elo calculator, state machine, Globi emote catalog, and country matching logic.
- **Database (`supabase/migrations/`)**: PostgreSQL + Supabase Auth schema with UUID keys, Row Level Security, and transactional `finalize_match_transaction` (plus built-in `node:sqlite` WAL adapter for standalone local dev/testing when `DATABASE_URL` is unset).

## Quick Start (Local Development)
1. Copy `.env.example` to `.env` and adjust values as needed.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Build geographic dataset (already committed in `data/` & `public/`):
   ```bash
   npm run geo:build
   ```
4. Initialize database schema:
   ```bash
   npm run db:migrate
   ```
5. Start both the Next.js app (`:3100`) and authoritative Socket.IO game server (`:3101`):
   ```bash
   npm run dev
   ```

## Running Tests
```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm run test:load
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [API & Socket.IO Contract](docs/API_AND_SOCKETS.md)
- [Geography Content Policy](docs/GEOGRAPHY_POLICY.md)
- [Deployment Guide (Docker, VPS & Cloudflare)](docs/DEPLOYMENT.md)
- [Infrastructure & VM Inventory](INFRASTRUCTURE.md)
- [Security Policy](SECURITY.md) & [Security Audit](SECURITY_AUDIT.md)
- [Security Review (Architecture)](docs/SECURITY_REVIEW.md)
- [SEO, AEO & GEO Architecture](SEO.md), [SEO Audit](SEO_AUDIT.md), [Keyword Strategy](KEYWORD_STRATEGY.md), & [Content Strategy](CONTENT_STRATEGY.md)
- [Test Report](docs/TEST_REPORT.md)
- [Changelog](CHANGELOG.md)
