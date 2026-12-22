# API & Socket.IO Event Contract

## REST API Endpoints
| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Web & DB health status |
| `/api/auth/guest` | `POST` | Public | Start frictionless guest session (name + IP/locale/override country flag), set HTTP-only `cc_session`, return `socketToken` |
| `/api/auth/me` | `GET` | Optional/Required (`?optional`) | Current player summary, settings, fresh `socketToken` |
| `/api/auth/logout` | `POST` | Public | Clear `cc_session` cookie |
| `/api/auth/register` | `POST` | Public | Legacy/API account creation endpoint |
| `/api/auth/login` | `POST` | Public | Legacy/API credential authentication endpoint |
| `/api/geo/detect` | `GET` | Public | Detect country code & flag URL from CDN/request headers, IP, or `?tz=` hint |
| `/api/countries` | `GET` | Public | Sovereign country metadata & mode eligibility |
| `/api/profile` | `GET` | Optional/Required | Fetch own or `?username=` profile |
| `/api/profile` | `PATCH` | Required | Update safe preferences (`avatarUrl`, `countryIso2`, `preferredRegion`, `soundEnabled`, `animationsEnabled`) |
| `/api/leaderboard` | `GET` | Optional (`friends` requires auth) | `?period=global\|weekly\|monthly\|friends&limit=50` |
| `/api/matches/history` | `GET` | Required | Authenticated player's completed/abandoned ranked match history |
| `/api/matches/[id]` | `GET` | Conditional | Completed match breakdown (active matches restricted to participants; active round country never exposed) |
| `/api/ai/opponents` | `GET` | Public | AI bot roster, difficulty profiles, 40-country pool, and enabled modes |
| `/api/ai/history` | `GET` | Required | Authenticated player's unranked AI match history & aggregate stats |
| `/api/admin/bot-config` | `GET/PATCH` | Admin (`x-admin-api-key`) | Inspect or update global bot configuration |
| `/api/emotes/deck` | `GET/PATCH` | Optional/Required | Get default or saved 8-slot Globi emote deck & mute preference (`PATCH` requires session) |
| `/api/friends` | `GET/POST/PATCH` | Required | List, send, accept/decline/remove friendships |
| `/api/daily` | `GET/POST` | Optional (`POST` requires session) | Fetch today's Daily Challenge (answer hidden) & submit signed attempt |

## Socket.IO Events (`src/shared/events.ts`)

### Client -> Server (Zod-Validated)
- `queue:join` `{ preferredRegion? }`
- `queue:leave`
- `match:create-ai` `{ botId?, randomizeBot?, difficulty?, countrySelectionMode?, preferredCountryIso3?, botCountryIso3?, mode? }`
- `match:leave` `{ matchId }` (cancels before round 1 or forfeits active match)
- `match:ready` `{ matchId, ready }`
- `answer:submit` `{ matchId, roundId, answer }` (`iso3` for Flag Roulette, `choiceId` for Border Battle)
- `hangman:guess` `{ matchId, roundId, letter }` (`A-Z`)
- `hangman:solve` `{ matchId, roundId, guess }`
- `match:rematch` `{ matchId, accept }`
- `player:reconnect` `{ matchId? }`
- `emote:send` `{ matchId, emoteId }`

### Server -> Client
- `queue:status` `{ inQueue, waitTimeMs, currentRatingRange, queueSize, statusText }`
- `match:found` `{ matchId, mode, state, isAiMatch?, players, readyDeadlineAt }`
- `match:ready` `{ matchId, state, readyPlayerIds, countdownEndsAt }`
- `match:start` `{ matchId, mode, state, isAiMatch?, players, totalRounds }`
- `round:start` `{ matchId, round, scores }`
- `answer:result` `{ matchId, roundId, accepted, reason?, hangmanBoard?, locked, pointsAwarded? }`
- `score:update` `{ matchId, roundId, scores, submittedPlayerIds, completedPlayerIds? }`
- `round:end` `{ matchId, roundId, roundNumber, mode, correctCountry, correctChoiceId?, playerResults, scores, nextRoundStartsAt }`
- `match:end` `{ matchId, mode, state, isAiMatch?, isDraw, winnerId, loserId, abandonmentReason?, players, rounds, completedAt }`
- `player:disconnect` `{ matchId, playerId, username, gracePeriodMs, graceEndsAt }`
- `player:reconnect` `{ matchId, playerId, username, snapshot? }`
- `match:cancelled` `{ matchId, reason, message }`
- `match:rematch` `{ matchId, requestedByPlayerId, acceptedPlayerIds, declinedByPlayerId?, newMatchId? }`
- `emote:received` `{ matchId, senderId, senderUsername, isAi, emoteId, sentAt }`
- `error:event` `{ code, message }`
