# Country Clash — Application Architecture

## System Topology
Country Clash separates web presentation/REST endpoints from real-time authoritative game execution without introducing unnecessary microservices:

1. **Web Application (`src/app`, Next.js 15 + TypeScript)**:
   - Serves the 17 responsive application pages (`/`, `/auth/login`, `/auth/register`, `/dashboard`, `/play`, `/matchmaking`, `/match/[id]`, `/match/[id]/results`, `/leaderboard`, `/leaderboard/global`, `/leaderboard/weekly`, `/leaderboard/monthly`, `/profile`, `/profile/[username]`, `/history`, `/daily`, `/settings`, `/connection-error`, and `not-found`).
   - Exposes authenticated REST endpoints for account management, profile/settings, leaderboards, match history, friendships, and the Daily Challenge.
2. **Authoritative Game Server (`server/index.ts`, Node.js + Socket.IO)**:
   - Authenticates every WebSocket handshake (`verifyAuthToken`) before joining `user:<id>` rooms.
   - Runs `MatchmakingQueue` with 1-second ticks, competitive Elo matching (`±100` expanding `+50` every `5s` up to `±600`, continuing to search past 20s without fabricating bots).
   - Runs `MatchManager` with server-owned timers (30s ready timeout, 3s countdown, 20s round timers, 3.5s round intermissions, 15s reconnect grace timers).
   - Optionally attaches `@socket.io/redis-adapter` and mirrors queue/match coordination state into Redis (`REDIS_URL`) for horizontal scaling.
3. **Persistence Layer (`server/db/`)**:
   - `PostgresAdapter` (`pg.Pool`) for production PostgreSQL / Supabase deployments, invoking `public.finalize_match_transaction` for atomic idempotent match & Elo updates.
   - `SqliteAdapter` (`node:sqlite` WAL mode) when `DATABASE_URL` is omitted for standalone local development and automated test suites.
4. **Geographic Assets (`data/`, `public/geo/`, `public/flags/`)**:
   - Generated deterministically from `world-atlas` (Natural Earth 50m), `world-countries`, and `flag-icons` via `scripts/build-geo-dataset.ts`.

## Match State Machine (`src/shared/state-machine.ts`)
- `WAITING` -> `MATCHED` | `CANCELLED`
- `MATCHED` -> `READY` | `CANCELLED` | `ABANDONED`
- `READY` -> `COUNTDOWN` | `CANCELLED` | `ABANDONED`
- `COUNTDOWN` -> `ACTIVE` | `CANCELLED` | `ABANDONED`
- `ACTIVE` -> `ROUND_COMPLETED` | `MATCH_COMPLETED` | `ABANDONED`
- `ROUND_COMPLETED` -> `ACTIVE` | `MATCH_COMPLETED` | `ABANDONED`
- Terminal states (`MATCH_COMPLETED`, `ABANDONED`, `CANCELLED`) have zero outgoing transitions.
