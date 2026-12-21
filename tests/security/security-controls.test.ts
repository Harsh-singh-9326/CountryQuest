import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hashPassword, signSessionToken } from '../../server/auth/session.js';
import { resetDbForTests } from '../../server/db/index.js';
import { createGameServer, type GameServerRuntime } from '../../server/index.js';
import { SlidingWindowRateLimiter } from '../../server/security/rate-limiter.js';
import type {
  ClientToServerEvents,
  RoundStartEvent,
  ServerToClientEvents,
} from '../../src/shared/events.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForEvent<T>(socket: ClientSocket, event: keyof ServerToClientEvents, timeoutMs = 8000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${String(event)}`)), timeoutMs);
    socket.once(event, (payload: unknown) => {
      clearTimeout(timer);
      resolve(payload as T);
    });
  });
}

describe('Security & Anti-Cheat Controls', () => {
  let tmpDir: string;
  let runtime: GameServerRuntime;
  let serverUrl: string;
  let p1: { id: string; username: string; token: string };
  let p2: { id: string; username: string; token: string };
  let intruder: { id: string; username: string; token: string };

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-sec-'));
    const db = await resetDbForTests(path.join(tmpDir, 'sec.sqlite'));
    runtime = await createGameServer();
    await new Promise<void>((resolve) => {
      runtime.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = runtime.httpServer.address() as { port: number };
    serverUrl = `http://127.0.0.1:${addr.port}`;

    const pw = await hashPassword('StrongPass123!');
    const u1 = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 's1@example.com',
      username: 'sec_one',
      passwordHash: pw,
    });
    const u2 = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 's2@example.com',
      username: 'sec_two',
      passwordHash: pw,
    });
    const u3 = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: 's3@example.com',
      username: 'sec_intruder',
      passwordHash: pw,
    });

    p1 = { id: u1.id, username: u1.username, token: signSessionToken({ id: u1.id, username: u1.username, email: u1.email }) };
    p2 = { id: u2.id, username: u2.username, token: signSessionToken({ id: u2.id, username: u2.username, email: u2.email }) };
    intruder = { id: u3.id, username: u3.username, token: signSessionToken({ id: u3.id, username: u3.username, email: u3.email }) };
  });

  afterAll(async () => {
    await runtime.stop();
    const db = await resetDbForTests();
    await db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated and forged WebSocket connections', async () => {
    const unauthed = createClient(serverUrl, { transports: ['websocket'], reconnection: false });
    const err1 = await new Promise<Error>((res) => unauthed.on('connect_error', res));
    expect(err1.message).toMatch(/Authentication required/i);
    unauthed.disconnect();

    const forged = createClient(serverUrl, {
      auth: { token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIn0.invalidsig' },
      transports: ['websocket'],
      reconnection: false,
    });
    const err2 = await new Promise<Error>((res) => forged.on('connect_error', res));
    expect(err2.message).toMatch(/Invalid/i);
    forged.disconnect();
  });

  it('prevents cross-match access, duplicate submissions, forged payloads, and answer leakage', async () => {
    const s1: ClientSocket = createClient(serverUrl, { auth: { token: p1.token }, transports: ['websocket'] });
    const s2: ClientSocket = createClient(serverUrl, { auth: { token: p2.token }, transports: ['websocket'] });
    const sIntruder: ClientSocket = createClient(serverUrl, { auth: { token: intruder.token }, transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((res) => s1.on('connect', () => res())),
      new Promise<void>((res) => s2.on('connect', () => res())),
      new Promise<void>((res) => sIntruder.on('connect', () => res())),
    ]);

    const match = await runtime.matchManager.createMatch(p1.id, p2.id);
    const matchId = match.matchId;

    // Intruder cannot ready or request private snapshot
    const intrReady = await new Promise<{ ok: boolean; error?: string }>((res) =>
      sIntruder.emit('match:ready', { matchId, ready: true }, res)
    );
    expect(intrReady.ok).toBe(false);

    const intrSnap = await new Promise<{ ok: boolean }>((res) =>
      sIntruder.emit('player:reconnect', { matchId }, res)
    );
    expect(intrSnap.ok).toBe(false);

    // Ready up real players
    const roundP1 = waitForEvent<RoundStartEvent>(s1, 'round:start', 8000);
    await new Promise((res) => s1.emit('match:ready', { matchId, ready: true }, res));
    await new Promise((res) => s2.emit('match:ready', { matchId, ready: true }, res));
    const rs1 = await roundP1;

    // Verify zero answer leakage in initial payload
    const serialized = JSON.stringify(rs1.round);
    if (rs1.round.mode === 'COUNTRY_HANGMAN') {
      const active = runtime.matchManager.getMatchById(matchId) as unknown as {
        rounds: Array<{ country: { name: string } }>;
      };
      expect(serialized).not.toContain(active.rounds[0].country.name);
    } else if (rs1.round.mode === 'BORDER_BATTLE') {
      expect(serialized).not.toContain('"iso3"');
      expect(serialized).not.toContain('"properties"');
    }

    // Intruder cannot submit answer to active round
    const intrAns = await new Promise<{ ok: boolean }>((res) =>
      sIntruder.emit('answer:submit', { matchId, roundId: rs1.round.roundId, answer: 'FRA' }, res)
    );
    expect(intrAns.ok).toBe(false);

    // Reject extra forged fields (like score) via strict Zod validation
    const forgedPayload = await new Promise<{ ok: boolean; error?: string }>((res) =>
      (s1 as unknown as { emit: (...args: unknown[]) => void }).emit(
        'answer:submit',
        { matchId, roundId: rs1.round.roundId, answer: 'FRA', score: 9999 },
        res
      )
    );
    expect(forgedPayload.ok).toBe(false);

    // Duplicate submissions rejected in standard modes
    if (rs1.round.mode !== 'COUNTRY_HANGMAN') {
      const ans =
        rs1.round.mode === 'FLAG_ROULETTE' ? 'FRA' : rs1.round.choices[0].choiceId;
      const first = await new Promise<{ ok: boolean }>((res) =>
        s1.emit('answer:submit', { matchId, roundId: rs1.round.roundId, answer: ans }, res)
      );
      expect(first.ok).toBe(true);

      const dup = await new Promise<{ ok: boolean; error?: string }>((res) =>
        s1.emit('answer:submit', { matchId, roundId: rs1.round.roundId, answer: ans }, res)
      );
      expect(dup.ok).toBe(false);
    }

    // Replay with invalid/old roundId rejected
    const replay = await new Promise<{ ok: boolean }>((res) =>
      s2.emit(
        'answer:submit',
        { matchId, roundId: crypto.randomUUID(), answer: 'FRA' },
        res
      )
    );
    expect(replay.ok).toBe(false);

    // Cleanly finalize active match so timers don't linger
    await runtime.matchManager.finalizeMatch(match, 'ABANDONED', {
      winnerId: null,
      loserId: null,
      reason: 'forfeit',
    });

    s1.disconnect();
    s2.disconnect();
    sIntruder.disconnect();
  }, 15000);

  it('neutralizes SQL injection and enforces sliding window rate limiting', async () => {
    const db = await resetDbForTests();
    const sqliResult = await db.findLocalUserByEmailOrUsername("' OR '1'='1'; --");
    expect(sqliResult).toBeNull();

    const rl = new SlidingWindowRateLimiter();
    expect(rl.consume('user1', 2, 60_000)).toBe(true);
    expect(rl.consume('user1', 2, 60_000)).toBe(true);
    expect(rl.consume('user1', 2, 60_000)).toBe(false);
  });
});
