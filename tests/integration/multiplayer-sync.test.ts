import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, signSessionToken } from '../../server/auth/session.js';
import { resetDbForTests } from '../../server/db/index.js';
import { createGameServer, type GameServerRuntime } from '../../server/index.js';
import { MatchmakingQueue } from '../../server/matchmaking/queue.js';
import type {
  ClientToServerEvents,
  RoundStartEvent,
  ServerToClientEvents,
} from '../../src/shared/events.js';
import type { ActiveMatchSnapshot, MatchEndPayload } from '../../src/shared/types.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForEvent<T>(
  socket: ClientSocket,
  event: keyof ServerToClientEvents,
  timeoutMs = 10000,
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

describe('Multiplayer Integration & Reconnection', () => {
  let tmpDir: string;
  let runtime: GameServerRuntime;
  let serverUrl: string;
  let user1: { id: string; username: string; token: string };
  let user2: { id: string; username: string; token: string };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-int-'));
    const db = await resetDbForTests(path.join(tmpDir, 'test.sqlite'));
    runtime = await createGameServer();
    await new Promise<void>((resolve) => {
      runtime.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = runtime.httpServer.address() as { port: number };
    serverUrl = `http://127.0.0.1:${addr.port}`;

    const pHash = await hashPassword('Password123!');
    const u1 = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 'p1@example.com',
      username: 'alpha_geo',
      passwordHash: pHash,
    });
    const u2 = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 'p2@example.com',
      username: 'beta_geo',
      passwordHash: pHash,
    });

    user1 = {
      id: u1.id,
      username: u1.username,
      token: signSessionToken({ id: u1.id, username: u1.username, email: u1.email }),
    };
    user2 = {
      id: u2.id,
      username: u2.username,
      token: signSessionToken({ id: u2.id, username: u2.username, email: u2.email }),
    };
  });

  afterAll(async () => {
    await runtime.stop();
    const db = await resetDbForTests();
    await db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('widens matchmaking search range over time and never fabricates bots past 20s', () => {
    const q = new MatchmakingQueue();
    const now = Date.now();
    q.enqueue({ playerId: 'solo', username: 'solo', rating: 1000, joinedAt: now - 30_000 });
    expect(MatchmakingQueue.computeAllowedRange(0)).toBe(100);
    expect(MatchmakingQueue.computeAllowedRange(15_000)).toBe(250);
    expect(MatchmakingQueue.computeAllowedRange(30_000)).toBe(400);
    expect(q.findMatches(now)).toHaveLength(0);
    expect(q.size).toBe(1);
  });

  it('matches two authenticated players, prevents duplicate queuing, synchronizes 5 rounds, handles reconnect, and updates Elo', async () => {
    const c1: ClientSocket = createClient(serverUrl, {
      auth: { token: user1.token },
      transports: ['websocket'],
    });
    const c2: ClientSocket = createClient(serverUrl, {
      auth: { token: user2.token },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise<void>((res) => c1.on('connect', () => res())),
      new Promise<void>((res) => c2.on('connect', () => res())),
    ]);

    const matchFound1 = waitForEvent<{ matchId: string; mode: string }>(c1, 'match:found');
    const matchFound2 = waitForEvent<{ matchId: string; mode: string }>(c2, 'match:found');

    const q1 = await new Promise<{ ok: boolean }>((res) => c1.emit('queue:join', {}, res));
    expect(q1.ok).toBe(true);

    // Duplicate queue entry rejected
    const q1Dup = await new Promise<{ ok: boolean; error?: string }>((res) =>
      c1.emit('queue:join', {}, res),
    );
    expect(q1Dup.ok).toBe(false);

    const q2 = await new Promise<{ ok: boolean }>((res) => c2.emit('queue:join', {}, res));
    expect(q2.ok).toBe(true);

    const [mf1, mf2] = await Promise.all([matchFound1, matchFound2]);
    expect(mf1.matchId).toBe(mf2.matchId);
    const matchId = mf1.matchId;

    const startP1 = waitForEvent(c1, 'match:start');
    const startP2 = waitForEvent(c2, 'match:start');

    // Buffer round:start events cleanly so Round 1's immediate round:start is never missed
    const roundQueue1: RoundStartEvent[] = [];
    const roundQueue2: RoundStartEvent[] = [];
    let c2Socket = c2;
    const attachRoundListener = (sock: ClientSocket, queue: RoundStartEvent[]) => {
      sock.on('round:start', (payload) => queue.push(payload));
    };
    attachRoundListener(c1, roundQueue1);
    attachRoundListener(c2, roundQueue2);

    const nextQueuedRound = async (
      queue: RoundStartEvent[],
      timeoutMs = 10000,
    ): Promise<RoundStartEvent> => {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        if (queue.length > 0) return queue.shift()!;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('Timeout waiting for buffered round:start');
    };

    const r1Ack = await new Promise<{ ok: boolean }>((res) =>
      c1.emit('match:ready', { matchId, ready: true }, res),
    );
    const r2Ack = await new Promise<{ ok: boolean }>((res) =>
      c2.emit('match:ready', { matchId, ready: true }, res),
    );
    expect(r1Ack.ok).toBe(true);
    expect(r2Ack.ok).toBe(true);

    await Promise.all([startP1, startP2]);

    // Play through 5 rounds! On round 2, disconnect c2 and reconnect to verify snapshot restoration.
    const matchEndP1 = waitForEvent<MatchEndPayload>(c1, 'match:end', 25000);

    for (let r = 1; r <= 5; r++) {
      const [rs1, rs2] = await Promise.all([
        nextQueuedRound(roundQueue1),
        nextQueuedRound(roundQueue2),
      ]);

      expect(rs1.round.roundNumber).toBe(r);
      expect(rs2.round.roundNumber).toBe(r);

      if (r === 2) {
        const discNotice = waitForEvent(c1, 'player:disconnect', 5000);
        c2Socket.disconnect();
        await discNotice;

        const notice = waitForEvent<{ snapshot?: ActiveMatchSnapshot }>(c1, 'player:reconnect');
        c2Socket = createClient(serverUrl, {
          auth: { token: user2.token },
          transports: ['websocket'],
        });
        attachRoundListener(c2Socket, roundQueue2);
        await new Promise<void>((res) => c2Socket.on('connect', () => res()));
        const reconAck = await new Promise<{ ok: boolean; snapshot?: ActiveMatchSnapshot | null }>(
          (res) => c2Socket.emit('player:reconnect', { matchId }, res),
        );
        expect((await notice).snapshot).toBeUndefined();
        expect(reconAck.ok).toBe(true);
        expect(reconAck.snapshot?.matchId).toBe(matchId);
        expect(reconAck.snapshot?.currentRoundNumber).toBe(2);
      }

      // Access authoritative match on server in integration test to verify mode-specific interaction
      const active = runtime.matchManager.getMatchById(matchId)!;
      expect(active).toBeDefined();
      const roundId = rs1.round.roundId;

      const roundEnd1 = waitForEvent(c1, 'round:end', 10000);
      const roundEnd2 = waitForEvent(c2Socket, 'round:end', 10000);

      if (rs1.round.mode === 'FLAG_ROULETTE') {
        // p1 submits correct country fast, p2 submits wrong
        const targetIso3 = (active as unknown as { rounds: Array<{ country: { iso3: string } }> })
          .rounds[r - 1].country.iso3;
        const wrongIso3 = targetIso3 === 'FRA' ? 'DEU' : 'FRA';
        await new Promise((res) =>
          c1.emit('answer:submit', { matchId, roundId, answer: targetIso3 }, res),
        );
        await new Promise((res) =>
          c2Socket.emit('answer:submit', { matchId, roundId, answer: wrongIso3 }, res),
        );
      } else if (rs1.round.mode === 'BORDER_BATTLE') {
        const choices = (
          active as unknown as {
            rounds: Array<{ choices: Array<{ choiceId: string; isCorrect: boolean }> }>;
          }
        ).rounds[r - 1].choices;
        const correctChoice = choices.find((c) => c.isCorrect)!;
        const wrongChoice = choices.find((c) => !c.isCorrect)!;
        await new Promise((res) =>
          c1.emit('answer:submit', { matchId, roundId, answer: correctChoice.choiceId }, res),
        );
        await new Promise((res) =>
          c2Socket.emit('answer:submit', { matchId, roundId, answer: wrongChoice.choiceId }, res),
        );
      } else {
        // COUNTRY_HANGMAN: p1 solves full country name, p2 solves too (after p1)
        const countryName = (active as unknown as { rounds: Array<{ country: { name: string } }> })
          .rounds[r - 1].country.name;
        const s1 = await new Promise<{ ok: boolean; correct?: boolean }>((res) =>
          c1.emit('hangman:solve', { matchId, roundId, guess: countryName }, res),
        );
        expect(s1.ok && s1.correct).toBe(true);
        const s2 = await new Promise<{ ok: boolean; correct?: boolean }>((res) =>
          c2Socket.emit('hangman:solve', { matchId, roundId, guess: 'NotACountry' }, res),
        );
        expect(s2.ok && s2.correct === false).toBe(true);
        await new Promise((res) =>
          c2Socket.emit('hangman:solve', { matchId, roundId, guess: countryName }, res),
        );
      }

      await Promise.all([roundEnd1, roundEnd2]);
    }

    const matchEnd = await matchEndP1;
    expect(matchEnd.state).toBe('MATCH_COMPLETED');
    expect(matchEnd.winnerId).toBe(user1.id);
    expect(matchEnd.players[user1.id].ratingAfter).toBeGreaterThan(1000);
    expect(matchEnd.players[user2.id].ratingAfter).toBeLessThan(1000);
    expect(matchEnd.rounds).toHaveLength(5);
    for (const p of Object.values(matchEnd.players)) {
      expect(p.totalScore).toBe(
        matchEnd.rounds.reduce((sum, r) => sum + r.playerResults[p.playerId].pointsAwarded, 0),
      );
    }

    const db = await resetDbForTests();
    const leaderboard = await db.getLeaderboard({ period: 'global', limit: 10 });
    expect(leaderboard[0].playerId).toBe(user1.id);
    expect(leaderboard[1].playerId).toBe(user2.id);

    c1.disconnect();
    c2Socket.disconnect();
  }, 30000);
});
