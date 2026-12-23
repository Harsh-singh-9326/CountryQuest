import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  RoundStartEvent,
  ServerToClientEvents,
} from '../../src/shared/events.js';
import type { MatchEndPayload } from '../../src/shared/types.js';
import { buildMatchShareQuery } from '../../src/shared/share.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForEvent<T>(
  socket: ClientSocket,
  event: keyof ServerToClientEvents,
  timeoutMs = 15000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for ${String(event)}`)),
      timeoutMs,
    );
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload as T);
    });
  });
}

async function waitForHttpReady(url: string, timeoutMs = 30000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-e2e-'));
  const sqlitePath = path.join(tmpDir, 'e2e.sqlite');
  const webPort = 3110;
  const gamePort = 3111;
  const webUrl = `http://127.0.0.1:${webPort}`;
  const gameUrl = `http://127.0.0.1:${gamePort}`;

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: 'production',
    DATABASE_URL: process.env.CC_E2E_EMPTY_DATABASE_URL || '',
    REDIS_URL: '',
    AUTH_PROVIDER: 'local',
    WEB_PORT: String(webPort),
    GAME_SERVER_PORT: String(gamePort),
    NEXT_PUBLIC_APP_URL: webUrl,
    NEXT_PUBLIC_GAME_SERVER_URL: gameUrl,
    CORS_ORIGIN: webUrl,
    SQLITE_DB_PATH: sqlitePath,
    SESSION_SECRET: 'e2e-test-session-secret-minimum-32-chars-ok',
  };

  const gameProc = spawn(process.execPath, ['dist-server/server/index.js'], {
    env,
    stdio: 'ignore',
  });
  const webProc = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-p', String(webPort)],
    { env, stdio: 'ignore' },
  );

  try {
    await Promise.all([
      waitForHttpReady(`${webUrl}/api/health`),
      waitForHttpReady(`${gameUrl}/health`),
    ]);
    console.log('E2E: Both web and game-server are healthy.');

    // 1. Verify all application pages respond 200 OK
    const pageRoutes = [
      '/',
      '/auth/login',
      '/auth/register',
      '/dashboard',
      '/play',
      '/play-ai',
      '/ai-history',
      '/emotes',
      '/matchmaking',
      '/leaderboard',
      '/leaderboard/global',
      '/leaderboard/weekly',
      '/leaderboard/monthly',
      '/profile',
      '/history',
      '/daily',
      '/settings',
      '/connection-error',
    ];
    for (const route of pageRoutes) {
      const res = await fetch(`${webUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}, got ${res.status}`);
    }
    const notFoundRes = await fetch(`${webUrl}/non-existent-route-xyz`);
    assert.equal(notFoundRes.status, 404);
    console.log(`E2E: Verified all ${pageRoutes.length} routes + 404 page.`);

    // 2. Test frictionless Guest Play (name only + auto-detected country flag) & Geo Detection
    const geoRes = await fetch(`${webUrl}/api/geo/detect?tz=Asia/Kolkata`);
    assert.equal(geoRes.status, 200);
    const geoData = await geoRes.json();
    assert.equal(geoData.iso2, 'in');
    assert.equal(geoData.flagUrl, '/flags/in.svg');

    const guestRes = await fetch(`${webUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName: 'Quick Guest', timezone: 'Asia/Kolkata' }),
    });
    assert.equal(guestRes.status, 201);
    const guestData = await guestRes.json();
    assert.equal(guestData.user.flagUrl, '/flags/in.svg');
    assert.equal(guestData.user.countryName, 'India');
    assert.equal(guestData.user.isGuest, true);
    assert.ok(guestData.socketToken);

    // 2b. Register two users via real REST API
    const regA = await fetch(`${webUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'e2e_alice@example.com',
        username: 'e2e_alice',
        password: 'Password123!',
      }),
    });
    assert.equal(regA.status, 201);
    const dataA = await regA.json();
    const cookieA = regA.headers.get('set-cookie')?.split(';')[0] ?? '';

    const regB = await fetch(`${webUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'e2e_bob@example.com',
        username: 'e2e_bob',
        password: 'Password123!',
      }),
    });
    assert.equal(regB.status, 201);
    const dataB = await regB.json();
    const cookieB = regB.headers.get('set-cookie')?.split(';')[0] ?? '';

    // 3. Test privilege escalation blocked on PATCH /api/profile
    const escRes = await fetch(`${webUrl}/api/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ rating: 9999 }),
    });
    assert.equal(escRes.status, 400);

    // 4. Test Daily Challenge GET & POST
    const dailyGet = await fetch(`${webUrl}/api/daily`, { headers: { Cookie: cookieA } });
    assert.equal(dailyGet.status, 200);
    const dailyData = await dailyGet.json();
    assert.ok(dailyData.startToken);
    const dailyPost = await fetch(`${webUrl}/api/daily`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        answer: dailyData.mode === 'BORDER_BATTLE' ? dailyData.payload.choices[0].choiceId : 'FRA',
        startToken: dailyData.startToken,
      }),
    });
    assert.equal(dailyPost.status, 200);
    const publicDaily = await (await fetch(webUrl + '/api/daily')).json();
    assert.ok(publicDaily.leaderboard.length);
    assert.ok(!('submittedAnswer' in publicDaily.leaderboard[0]));
    assert.equal(publicDaily.revealedCountry, null);
    const repeat = await fetch(webUrl + '/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({ answer: 'FRA', startToken: dailyData.startToken }),
    });
    assert.equal(repeat.status, 409);

    // 4b. Test Emote Deck GET/PATCH persistence & AI Opponents REST API
    const deckGet = await fetch(`${webUrl}/api/emotes/deck`, { headers: { Cookie: cookieA } });
    assert.equal(deckGet.status, 200);
    const customDeck = [
      'map_upside_down',
      'where_am_i',
      'wrong_country_again',
      'my_last_brain_cell',
      'i_was_so_close',
      'too_easy',
      'atlas_champion',
      'brain_explosion',
    ];
    const deckPatch = await fetch(`${webUrl}/api/emotes/deck`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        equippedEmotes: customDeck,
        favoriteEmotes: ['atlas_champion'],
        muteEmotes: false,
      }),
    });
    assert.equal(deckPatch.status, 200);
    const deckReload = await (
      await fetch(`${webUrl}/api/emotes/deck`, { headers: { Cookie: cookieA } })
    ).json();
    assert.deepEqual(deckReload.deck.equippedEmotes, customDeck);

    const aiOppRes = await fetch(`${webUrl}/api/ai/opponents`);
    assert.equal(aiOppRes.status, 200);
    const aiOppData = await aiOppRes.json();
    assert.ok(aiOppData.identities.length >= 20);
    assert.equal(aiOppData.countries.length, 40);

    // 5. Connect two authenticated Socket.IO clients and play 5 rounds.
    const sockA: ClientSocket = createClient(gameUrl, {
      auth: { token: dataA.socketToken },
      transports: ['websocket'],
    });
    const sockB: ClientSocket = createClient(gameUrl, {
      auth: { token: dataB.socketToken },
      transports: ['websocket'],
    });
    await Promise.all([
      new Promise<void>((res) => sockA.on('connect', () => res())),
      new Promise<void>((res) => sockB.on('connect', () => res())),
    ]);

    const mfA = waitForEvent<{ matchId: string }>(sockA, 'match:found');
    const mfB = waitForEvent<{ matchId: string }>(sockB, 'match:found');
    sockA.emit('queue:join', {});
    sockB.emit('queue:join', {});
    const [{ matchId }] = await Promise.all([mfA, mfB]);

    // Verify match page renders 200
    const matchPageRes = await fetch(`${webUrl}/match/${matchId}`);
    assert.equal(matchPageRes.status, 200);

    const firstRound = Promise.all([
      waitForEvent<RoundStartEvent>(sockA, 'round:start'),
      waitForEvent<RoundStartEvent>(sockB, 'round:start'),
    ]);
    const startA = waitForEvent(sockA, 'match:start');
    sockA.emit('match:ready', { matchId, ready: true });
    sockB.emit('match:ready', { matchId, ready: true });
    await startA;

    const endP = waitForEvent<MatchEndPayload>(sockA, 'match:end', 135000);

    // Let players submit authentic guesses across all 5 rounds (fast timeout/answers)
    for (let r = 1; r <= 5; r++) {
      const [rA, rB] =
        r === 1
          ? await firstRound
          : await Promise.all([
              waitForEvent<RoundStartEvent>(sockA, 'round:start', 10000),
              waitForEvent<RoundStartEvent>(sockB, 'round:start', 10000),
            ]);

      const roundEndP = waitForEvent(sockA, 'round:end', 25000);

      if (rA.round.mode === 'FLAG_ROULETTE') {
        sockA.emit('answer:submit', { matchId, roundId: rA.round.roundId, answer: 'FRA' });
        sockB.emit('answer:submit', { matchId, roundId: rB.round.roundId, answer: 'DEU' });
      } else if (rA.round.mode === 'BORDER_BATTLE' && rB.round.mode === 'BORDER_BATTLE') {
        sockA.emit('answer:submit', {
          matchId,
          roundId: rA.round.roundId,
          answer: rA.round.choices[0].choiceId,
        });
        sockB.emit('answer:submit', {
          matchId,
          roundId: rB.round.roundId,
          answer: rB.round.choices[1].choiceId,
        });
      } else {
        // Hangman: guess common letters and let 20s round complete or solve
        for (const ch of ['E', 'A', 'I', 'O', 'U', 'N', 'R', 'S', 'T', 'L']) {
          sockA.emit('hangman:guess', { matchId, roundId: rA.round.roundId, letter: ch });
        }
        sockB.emit('hangman:guess', { matchId, roundId: rB.round.roundId, letter: 'Z' });
      }

      await roundEndP;
    }

    const matchEnd = await endP;
    assert.equal(matchEnd.state, 'MATCH_COMPLETED');
    assert.equal(matchEnd.rounds.length, 5);

    // 6. Verify REST leaderboard, match history, and match detail updated (Quick Guest + Alice + Bob = 3)
    const lbRes = await fetch(`${webUrl}/api/leaderboard?period=global`);
    const lbData = await lbRes.json();
    assert.equal(lbData.entries.length, 3);
    assert.ok(lbData.entries.some((e: { flagUrl?: string }) => e.flagUrl === '/flags/in.svg'));

    const histRes = await fetch(`${webUrl}/api/matches/history`, { headers: { Cookie: cookieA } });
    const histData = await histRes.json();
    assert.equal(histData.matches.length, 1);
    assert.equal(histData.matches[0].matchId, matchId);
    const me = matchEnd.players[dataA.user.id];
    const opponent = matchEnd.players[dataB.user.id];
    assert.equal(histData.matches[0].myCorrect, me.correctCount);
    assert.equal(histData.matches[0].opponentCorrect, opponent.correctCount);
    assert.equal(histData.matches[0].myScore, me.totalScore);
    assert.equal(histData.matches[0].opponentScore, opponent.totalScore);
    assert.equal(histData.matches[0].accuracyPercent, me.accuracyPercent);

    const detailRes = await fetch(`${webUrl}/api/matches/${matchId}`, {
      headers: { Cookie: cookieB },
    });
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    for (const p of Object.values(matchEnd.players)) {
      assert.equal(detail.match.ratings[p.playerId].after, p.ratingAfter);
      assert.equal(detail.match.ratings[p.playerId].before, p.ratingBefore);
    }

    sockA.disconnect();
    sockB.disconnect();

    // 7. Check the public share page and its rendered card with the same result.
    const query = buildMatchShareQuery({
      mode: matchEnd.mode,
      meName: me.username,
      opponentName: opponent.username,
      myCorrect: me.correctCount,
      opponentCorrect: opponent.correctCount,
      myScore: me.totalScore,
      opponentScore: opponent.totalScore,
      isDraw: matchEnd.isDraw,
      didWin: matchEnd.winnerId === me.playerId,
      accuracyPercent: me.accuracyPercent,
    });
    const share = await fetch(`${webUrl}/share?${query}`);
    assert.equal(share.status, 200);
    assert.ok((await share.text()).includes('summary_large_image'));
    const image = await fetch(`${webUrl}/api/og?${query}`);
    assert.equal(image.status, 200);
    assert.match(image.headers.get('content-type') ?? '', /^image\/png/);
    const png = Buffer.from(await image.arrayBuffer());
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
    console.log('E2E: Full user journey passed successfully!');
  } finally {
    gameProc.kill('SIGTERM');
    webProc.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('E2E failed:', err);
  process.exit(1);
});
