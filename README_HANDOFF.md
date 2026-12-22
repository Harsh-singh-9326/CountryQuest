# CountryQuest shared handoff

CountryQuest is the repository for Country Clash, a five-round geography duel. The web app presents each challenge. The Socket.IO server owns match timing, scoring, reconnects, and results.

## How Agy and Codex use this file

Read this file and check the current branch and working tree before editing. After each change, add a dated entry with the affected paths, player-visible or technical changes, decisions the next contributor needs, and checks actually run. Update the outstanding work as tasks close. Commit the handoff with the implementation so either contributor can resume from the same checkpoint. Keep older entries for context.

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
