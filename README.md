# Country Clash

**Country Clash** is a real-time 1v1 multiplayer geography battle game built with Next.js, TypeScript, Tailwind CSS, MapLibre GL JS, Node.js, Socket.IO, PostgreSQL/Supabase, and Redis.

## Working on this project

Agy and Codex share [README_HANDOFF.md](README_HANDOFF.md). Read it before starting a task and update it in the same commit as your changes.

## Game Modes
Every 1v1 match randomly selects one of three modes and runs five 20-second challenges simultaneously for both players:
1. **Flag Roulette** — Identify the country from its national flag using an interactive MapLibre GL JS world map.
2. **Country Hangman** — Race on independent guessing boards to uncover letters (+10 unique) and solve the hidden country name (+50 + speed bonus).
3. **Border Battle** — Match a Natural Earth country border silhouette against four randomized national flags.

## Architecture Overview
- **Frontend & REST API (`src/`)**: Next.js App Router, Tailwind CSS, MapLibre GL JS, authenticated API routes.
- **Authoritative Game Server (`server/`)**: Dedicated Node.js + Socket.IO server managing matchmaking, strict match state machine (`WAITING` -> `MATCHED` -> `READY` -> `COUNTDOWN` -> `ACTIVE` -> `ROUND_COMPLETED` -> `MATCH_COMPLETED` / `ABANDONED` / `CANCELLED`), server-authoritative timers, scoring, and 15-second disconnect recovery.
- **Shared Domain Engine (`src/shared/`)**: Typed Socket.IO event contracts, Zod schemas, scoring engine, Elo calculator, state machine, and country matching logic.
- **Database (`supabase/migrations/`)**: PostgreSQL + Supabase Auth schema with UUID keys, Row Level Security, and transactional `finalize_match_transaction` (plus local SQLite adapter via `node:sqlite` for zero-dependency local dev/testing when `DATABASE_URL` is unset).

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
npm run test:unit
npm run test:integration
npm run test:security
npm run test:e2e
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [API & Socket.IO Contract](docs/API_AND_SOCKETS.md)
- [Geography Content Policy](docs/GEOGRAPHY_POLICY.md)
- [Deployment Guide (Docker & Ubuntu VPS)](docs/DEPLOYMENT.md)
- [Security Review](docs/SECURITY_REVIEW.md)
