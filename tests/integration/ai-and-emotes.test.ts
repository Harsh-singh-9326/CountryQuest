import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, signSessionToken } from '../../server/auth/session.js';
import { resetDbForTests } from '../../server/db/index.js';
import { createGameServer, type GameServerRuntime } from '../../server/index.js';
import type {
  ClientToServerEvents,
  EmoteReceivedEvent,
  RoundStartEvent,
  ServerToClientEvents,
} from '../../src/shared/events.js';
import type { MatchEndPayload } from '../../src/shared/types.js';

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

describe('AI Match Integration, Elo Isolation & Emote Controls', () => {
  let tmpDir: string;
  let runtime: GameServerRuntime;
  let serverUrl: string;
  let human: { id: string; username: string; token: string };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-ai-int-'));
    const db = await resetDbForTests(path.join(tmpDir, 'ai-int.sqlite'));
    runtime = await createGameServer();
    await new Promise<void>((resolve) => {
      runtime.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = runtime.httpServer.address() as { port: number };
    serverUrl = `http://127.0.0.1:${addr.port}`;

    const pw = await hashPassword('Password123!');
    const u = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 'human_ai@example.com',
      username: 'human_tester',
      passwordHash: pw,
    });
    human = {
      id: u.id,
      username: u.username,
      token: signSessionToken({ id: u.id, username: u.username, email: u.email }),
    };
  });

  afterAll(async () => {
    await runtime.stop();
    const db = await resetDbForTests();
    await db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('plays a complete 5-round Human vs AI match, enforces emote cooldowns & post-match lock, saves AI history, and preserves human Elo', async () => {
    const sock: ClientSocket = createClient(serverUrl, {
      auth: { token: human.token },
      transports: ['websocket'],
    });
    await new Promise<void>((res) => sock.on('connect', () => res()));

    const roundQueue: RoundStartEvent[] = [];
    sock.on('round:start', (r) => roundQueue.push(r));
    const nextRound = async (): Promise<RoundStartEvent> => {
      const deadline = Date.now() + 10000;
      while (Date.now() < deadline) {
        if (roundQueue.length > 0) return roundQueue.shift()!;
        await new Promise((r) => setTimeout(r, 25));
      }
      throw new Error('Timeout waiting for AI match round:start');
    };

    const matchFoundP = waitForEvent<{
      matchId: string;
      isAiMatch?: boolean;
      players: Array<{ isAi?: boolean }>;
    }>(sock, 'match:found');

    const createAck = await new Promise<{ ok: boolean; matchId?: string }>((res) =>
      sock.emit(
        'match:create-ai',
        {
          botId: 'bot-geo-ninja',
          randomizeBot: false,
          difficulty: 'expert',
          countrySelectionMode: 'auto_weighted',
          preferredCountryIso3: 'IND',
          mode: 'FLAG_ROULETTE',
        },
        res,
      ),
    );
    expect(createAck.ok).toBe(true);

    const mf = await matchFoundP;
    expect(mf.isAiMatch).toBe(true);
    expect(mf.players.some((p) => p.isAi)).toBe(true);
    const matchId = mf.matchId;

    // Ready up human (bot auto-readies after 600ms)
    const startP = waitForEvent(sock, 'match:start', 8000);
    await new Promise((res) => sock.emit('match:ready', { matchId, ready: true }, res));
    await startP;

    // Test Emote send + 3s server cooldown + invalid emote rejection
    const emoteP = waitForEvent<EmoteReceivedEvent>(sock, 'emote:received', 5000);
    const em1 = await new Promise<{ ok: boolean }>((res) =>
      sock.emit('emote:send', { matchId, emoteId: 'geography_genius' }, res),
    );
    expect(em1.ok).toBe(true);
    const receivedEmote = await emoteP;
    expect(receivedEmote.emoteId).toBe('geography_genius');
    expect(receivedEmote.isAi).toBe(false);

    // Cooldown rejects immediate second emote
    const emCooldown = await new Promise<{ ok: boolean; retryAfterMs?: number }>((res) =>
      sock.emit('emote:send', { matchId, emoteId: 'respect' }, res),
    );
    expect(emCooldown.ok).toBe(false);
    expect(emCooldown.retryAfterMs).toBeGreaterThan(0);

    // Locked/invalid emote rejected
    const emLocked = await new Promise<{ ok: boolean }>((res) =>
      sock.emit('emote:send', { matchId, emoteId: 'frosty_compass' }, res),
    );
    expect(emLocked.ok).toBe(false);

    const matchEndP = waitForEvent<MatchEndPayload>(sock, 'match:end', 125000);

    for (let r = 1; r <= 5; r++) {
      const rs = await nextRound();
      const roundEndP = waitForEvent(sock, 'round:end', 22000);
      const active = runtime.matchManager.getMatchById(matchId) as unknown as {
        rounds: Array<{ country: { iso3: string } }>;
      };
      const targetIso3 = active.rounds[r - 1].country.iso3;
      await new Promise((res) =>
        sock.emit('answer:submit', { matchId, roundId: rs.round.roundId, answer: targetIso3 }, res),
      );
      await roundEndP;
    }

    const matchEnd = await matchEndP;
    expect(matchEnd.isAiMatch).toBe(true);
    expect(matchEnd.state).toBe('MATCH_COMPLETED');
    expect(matchEnd.players[human.id].ratingDelta).toBe(0);

    // Emotes blocked after match completion
    await new Promise((r) => setTimeout(r, 50));
    const emPostMatch = await new Promise<{ ok: boolean }>((res) =>
      sock.emit('emote:send', { matchId, emoteId: 'good_game' }, res),
    );
    expect(emPostMatch.ok).toBe(false);

    // Verify human Elo & ranked matches untouched, while AI history & stats updated!
    const db = await resetDbForTests();
    const profile = await db.getPlayerProfile({ id: human.id });
    expect(profile?.rating).toBe(1000);
    expect(profile?.totalMatches).toBe(0);

    const aiHistory = await db.getAiMatchHistory(human.id, 10);
    expect(aiHistory).toHaveLength(1);
    expect(aiHistory[0].id).toBe(matchId);
    expect(aiHistory[0].botUsername).toBe('GeoNinja');

    const aiStats = await db.getAiPlayerStats(human.id);
    expect(aiStats.matchesPlayed).toBe(1);

    sock.disconnect();
  }, 130000);

  it('counts a full solve once, rejects overlapping matches and allows a rematch after forfeit', async () => {
    const socket: ClientSocket = createClient(serverUrl, {
      auth: { token: human.token },
      transports: ['websocket'],
    });
    try {
      await new Promise<void>((resolve) => socket.on('connect', resolve));
      const options = {
        randomizeBot: true,
        difficulty: 'easy',
        countrySelectionMode: 'random',
        mode: 'COUNTRY_HANGMAN',
      } as const;
      const create = () =>
        new Promise<{ ok: boolean; matchId?: string }>((resolve) =>
          socket.emit('match:create-ai', options, resolve),
        );
      const pair = await Promise.all([create(), create()]);
      expect(pair.filter((r) => r.ok)).toHaveLength(1);
      const matchId = pair.find((r) => r.ok)!.matchId!;
      const start = waitForEvent<RoundStartEvent>(socket, 'round:start');
      socket.emit('match:ready', { matchId, ready: true });
      const { round } = await start;
      const match = runtime.matchManager.getMatchById(matchId)!;
      const answer = match.rounds[0].country.name;
      const solved = await runtime.matchManager.handleHangmanSolve(
        human.id,
        matchId,
        round.roundId,
        answer,
      );
      expect(solved.correct).toBe(true);
      expect(solved.board?.pointsEarned).toEqual(match.scores[human.id]);
      expect(solved.board?.pointsEarned).toBeLessThanOrEqual(100);
      const end = waitForEvent<MatchEndPayload>(socket, 'match:end');
      expect((await socket.emitWithAck('match:leave', { matchId })).ok).toBe(true);
      expect((await end).loserId).toBe(human.id);
      const replay = waitForEvent<{ matchId: string; mode: string }>(socket, 'match:found');
      socket.emit('match:rematch', { matchId, accept: true });
      const next = await replay;
      expect(next.matchId).not.toBe(matchId);
      expect(next.mode).toBe(options.mode);
      expect((await socket.emitWithAck('match:leave', { matchId: next.matchId })).ok).toBe(true);
      expect(runtime.matchManager.getActiveMatchCount()).toBe(0);
    } finally {
      socket.disconnect();
    }
  });
});
