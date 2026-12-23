# Security Policy — Country Quest (Country Clash)

## Supported Architecture & Security Model
Country Quest (featuring Country Clash) is a real-time multiplayer geography battle application built with a **server-authoritative** architecture:

- **No Client-Trusted Gameplay State**: All round timing (`round:prepare` / `round:ready` / `round:start`), answer validation, speed bonus calculation, Hangman letter/name validation, Elo updates, and leaderboard aggregations run strictly on the backend (`server/game/match-manager.ts`, `src/shared/scoring.ts`).
- **Zero Answer Leakage**: Initial payloads strip hidden answers, country identifiers, and Hangman country names until round completion (`round:end`).
- **Session & Cookie Security**:
  - Guest and registered sessions use HTTP-only signed session cookies (`cc_session`, `SameSite=Lax`, `Secure` in production HTTPS) via HMAC-SHA256 tokens or Supabase Auth JWTs.
  - Registered local passwords use per-user 16-byte random salts with `crypto.scrypt` and `crypto.timingSafeEqual`.
- **Database Access Control & RLS**:
  - Dedicated non-superuser PostgreSQL application role (`country_clash` with `rolsuper=f`, `rolbypassrls=f`) when PostgreSQL is configured.
  - Row Level Security (`supabase/migrations/002_rls_and_functions.sql`) denies direct client modifications to ratings, stats, matches, rounds, and unrevealed answers.
- **HTTP Security Headers** (`next.config.ts`, `deploy/nginx.conf`):
  - `Content-Security-Policy` with `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production HTTPS)
  - `Cache-Control: no-store, private` on authenticated REST routes (`/api/auth/*`, `/api/profile`, `/api/friends`, `/api/emotes/*`, `/api/matches/*`, `/api/admin/*`, `/api/ai/history`)
- **WebSocket & API Protection**:
  - Strict Zod `.strict()` schema validation on REST and Socket.IO events.
  - Sliding-window rate limiting on authentication and live gameplay events (`SOCKET_MAX_HTTP_BUFFER_SIZE=16384`).

## Reporting Vulnerabilities
If you discover a vulnerability or exposed credential:
1. Do not exploit or publicly disclose sensitive details.
2. Rotate affected secrets (`SESSION_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `ADMIN_API_KEY`) immediately.
3. Document remediation in `SECURITY_AUDIT.md` without committing private credentials.
