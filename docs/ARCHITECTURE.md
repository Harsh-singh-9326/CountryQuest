# Country Clash — Application Architecture

## System Topology
Country Clash separates web presentation/REST endpoints from real-time authoritative game execution without introducing unnecessary microservices:

1. **Web Application (`src/app`, Next.js 15 + TypeScript)**:
   - Serves the arcade main menu (`/`) and responsive App Router views (`/play`, `/play-ai`, `/matchmaking`, `/match/[id]`, `/match/[id]/results`, `/daily`, `/leaderboard`, `/leaderboard/global`, `/leaderboard/weekly`, `/leaderboard/monthly`, `/dashboard`, `/profile`, `/profile/[username]`, `/history`, `/ai-history`, `/emotes`, `/settings`, `/connection-error`, `/auth/*` no-signup guest fallback, and `not-found`).
   - Provides frictionless guest onboarding via `QuickPlayCard` (`POST /api/auth/guest` + `GET /api/geo/detect`) with zero signup barriers across the UI, plus REST endpoints for profiles/settings, leaderboards, match & AI history, emote decks, friendships, and the Daily Challenge.
2. **Authoritative Game Server (`server/index.ts`, Node.js + Socket.IO)**:
   - Authenticates every WebSocket handshake (`verifyAuthToken`) before joining `user:<id>` rooms.
   - Runs `MatchmakingQueue` (`server/matchmaking/queue.ts`) with 1-second ticks, competitive Elo matching (`±100` expanding `+50` every `5s` up to `±600`, continuing to search past 20s without fabricating bots).
   - Runs `MatchManager` (`server/game/match-manager.ts`) and shared state factory (`server/game/match-state.ts`) with server-owned timers (30s ready timeout, 3s countdown, 20s round timers, 3.5s round intermissions, 15s reconnect grace timers) and 3-second server-enforced emote cooldowns.
   - Runs `BotMatchService` and `BotResponseEngine` (`server/bots/`) for unranked Human vs AI matches across 24 personalities and 4 difficulty profiles, driving bot actions through the exact same authoritative `MatchManager` submission/emote paths without ever altering human Elo.
   - Optionally attaches `@socket.io/redis-adapter` and mirrors queue/match coordination state into Redis (`REDIS_URL`) for horizontal scaling.
3. **Persistence Layer (`server/db/`)**:
   - `PostgresAdapter` (`pg.Pool`) for production PostgreSQL / Supabase deployments, invoking `public.finalize_match_transaction` for atomic idempotent match & Elo updates, plus `ai_matches`, `emote_decks`, `daily_challenges`, and `friendships`.
   - `SqliteAdapter` (`node:sqlite` WAL mode) when `DATABASE_URL` is omitted for standalone local development and automated test suites.
4. **Geographic & Mascot Assets (`data/`, `public/geo/`, `public/flags/`, `public/emotes/`)**:
   - Geographic datasets generated deterministically from `world-atlas` (Natural Earth 50m), `world-countries`, and `flag-icons` via `scripts/build-geo-dataset.ts`.
   - Original Globi mascot SVGs (`src/components/emotes/globi-svg-builder.ts`, `public/emotes/`).

## Match State Machine (`src/shared/state-machine.ts`)
- `WAITING` -> `MATCHED` | `CANCELLED`
- `MATCHED` -> `READY` | `CANCELLED` | `ABANDONED`
- `READY` -> `COUNTDOWN` | `CANCELLED` | `ABANDONED`
- `COUNTDOWN` -> `ACTIVE` | `CANCELLED` | `ABANDONED`
- `ACTIVE` -> `ROUND_COMPLETED` | `MATCH_COMPLETED` | `ABANDONED`
- `ROUND_COMPLETED` -> `ACTIVE` | `MATCH_COMPLETED` | `ABANDONED`
- Terminal states (`MATCH_COMPLETED`, `ABANDONED`, `CANCELLED`) have zero outgoing transitions.
