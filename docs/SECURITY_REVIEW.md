# Country Clash — Security Architecture & Review

## Controls Implemented
1. **Server-Authoritative Gameplay & Timers**:
   - All round timers (20s), countdowns (3s), ready deadlines (30s), and disconnect grace periods (15s) are owned by `MatchManager` on the backend.
   - Scores are computed exclusively in `src/shared/scoring.ts` on the server using server receipt timestamps (`Date.now()`) and monotonic `submissionSeq` tie-breakers.
2. **Zero Answer Leakage**:
   - **Flag Roulette**: Initial payload contains only `flagUrl` and round timestamps.
   - **Country Hangman**: Initial payload contains only `pattern` (`_` / space / punctuation) and `wordLengths`; country name is never sent until `round:end`.
   - **Border Battle**: `silhouette` geometry has all `id` and `properties` stripped; `choices` use opaque random UUID `choiceId`s.
   - **Daily Challenge**: Answer is withheld until submitted; response time is verified via an HMAC-SHA256 signed `startToken`.
3. **Authentication & Authorization**:
   - Socket.IO middleware verifies session tokens or Supabase JWTs before accepting connections.
   - Every match event verifies `isParticipant(match, userId)`. Cross-match submissions and snapshot queries are rejected and logged via `logger.security(...)`.
   - Password hashing uses per-user random 16-byte salts with `crypto.scrypt` and `crypto.timingSafeEqual`.
4. **Replay & Duplicate Prevention**:
   - `round.submissions.has(playerId)` and `UNIQUE(round_id, player_id)` prevent duplicate round submissions.
   - `rating_applied` boolean guard inside `finalize_match_transaction` prevents duplicate Elo or stats updates.
   - Late submissions (`now > round.endsAtMs + 250`) and stale `roundId` submissions are rejected.
5. **Input Validation, Rate Limiting & Headers**:
   - Every Socket.IO event and REST mutation is validated with strict Zod `.strict()` schemas.
   - Sliding-window per-user/IP rate limiters guard auth endpoints and WebSocket events.
   - `maxHttpBufferSize` caps Socket.IO frames at 16 KB.
   - Next.js response headers enforce `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
6. **Database Row Level Security (RLS)**:
   - `supabase/migrations/002_rls_and_functions.sql` enables RLS on all tables, blocks client writes to `player_ratings`, `player_stats`, `matches`, `match_rounds`, and `player_answers`, and hides uncompleted `match_rounds` answers.
