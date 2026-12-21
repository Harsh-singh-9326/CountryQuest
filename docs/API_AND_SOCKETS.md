# API & Socket.IO Event Contract

## REST API Endpoints
| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Web & DB health status |
| `/api/auth/register` | `POST` | Public | Register player account & set HTTP-only `cc_session` |
| `/api/auth/login` | `POST` | Public | Authenticate & issue session + `socketToken` |
| `/api/auth/logout` | `POST` | Public | Clear `cc_session` cookie |
| `/api/auth/me` | `GET` | Required | Current player summary, settings, fresh `socketToken` |
| `/api/profile` | `GET` | Optional/Required | Fetch own or `?username=` profile |
| `/api/profile` | `PATCH` | Required | Update safe preferences (`avatarUrl`, `preferredRegion`, `soundEnabled`, `animationsEnabled`) |
| `/api/leaderboard` | `GET` | Optional (`friends` requires auth) | `?period=global\|weekly\|monthly\|friends&limit=50` |
| `/api/matches/history` | `GET` | Required | Authenticated player's completed/abandoned match history |
| `/api/matches/[id]` | `GET` | Conditional | Completed match breakdown (active matches restricted to participants; active round country never exposed) |
| `/api/friends` | `GET/POST/PATCH` | Required | List, send, accept/decline/remove friendships |
| `/api/daily` | `GET/POST` | Optional (`POST` requires auth) | Fetch today's Daily Challenge (answer hidden) & submit signed attempt |
| `/api/countries` | `GET` | Public | Sovereign country metadata & mode eligibility |

## Socket.IO Events (`src/shared/events.ts`)

### Client -> Server (Zod-Validated)
- `queue:join` `{ preferredRegion? }`
- `queue:leave`
- `match:ready` `{ matchId, ready }`
- `answer:submit` `{ matchId, roundId, answer }` (`iso3` for Flag Roulette, `choiceId` for Border Battle)
- `hangman:guess` `{ matchId, roundId, letter }` (`A-Z`)
- `hangman:solve` `{ matchId, roundId, guess }`
- `match:rematch` `{ matchId, accept }`
- `player:reconnect` `{ matchId? }`

### Server -> Client
- `queue:status` `{ inQueue, waitTimeMs, currentRatingRange, queueSize, statusText }`
- `match:found` `{ matchId, mode, state, players, readyDeadlineAt }`
- `match:ready` `{ matchId, state, readyPlayerIds, countdownEndsAt }`
- `match:start` `{ matchId, mode, state, players, totalRounds }`
- `round:start` `{ matchId, round, scores }`
- `answer:result` `{ matchId, roundId, accepted, reason?, hangmanBoard?, locked, pointsAwarded? }`
- `score:update` `{ matchId, roundId, scores, submittedPlayerIds, completedPlayerIds? }`
- `round:end` `{ matchId, roundId, roundNumber, mode, correctCountry, correctChoiceId?, playerResults, scores, nextRoundStartsAt }`
- `match:end` `{ matchId, mode, state, isDraw, winnerId, loserId, abandonmentReason?, players, rounds, completedAt }`
- `player:disconnect` `{ matchId, playerId, username, gracePeriodMs, graceEndsAt }`
- `player:reconnect` `{ matchId, playerId, username, snapshot? }`
- `match:cancelled` `{ matchId, reason, message }`
- `match:rematch` `{ matchId, requestedByPlayerId, acceptedPlayerIds, declinedByPlayerId?, newMatchId? }`
