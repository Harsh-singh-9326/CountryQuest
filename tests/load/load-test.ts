import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { io as createClient, type Socket } from 'socket.io-client';
import { hashPassword, signSessionToken } from '../../server/auth/session.js';
import { resetDbForTests } from '../../server/db/index.js';
import { createGameServer } from '../../server/index.js';
import type { ClientToServerEvents, ServerToClientEvents } from '../../src/shared/events.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-load-'));
  const dbPath = path.join(tmpDir, 'load.sqlite');
  const db = await resetDbForTests(dbPath);
  const runtime = await createGameServer();

  await new Promise<void>((resolve) => {
    runtime.httpServer.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = runtime.httpServer.address() as { port: number };
  const serverUrl = `http://127.0.0.1:${addr.port}`;

  const totalPlayers = 20; // 10 concurrent 1v1 matches
  const pwHash = await hashPassword('LoadTest123!');
  const sockets: ClientSocket[] = [];
  const matchedIds = new Set<string>();

  const t0 = Date.now();
  for (let i = 0; i < totalPlayers; i++) {
    const u = await db.createLocalUser({
      id: crypto.randomUUID(),
      email: `load_${i}@example.com`,
      username: `load_player_${i}`,
      passwordHash: pwHash,
    });
    const token = signSessionToken({ id: u.id, username: u.username, email: u.email });
    const s: ClientSocket = createClient(serverUrl, {
      auth: { token },
      transports: ['websocket'],
    });
    s.on('match:found', (m) => {
      matchedIds.add(m.matchId);
    });
    sockets.push(s);
  }

  await Promise.all(
    sockets.map((s) => new Promise<void>((res) => s.on('connect', () => res())))
  );
  const connectMs = Date.now() - t0;

  const q0 = Date.now();
  await Promise.all(
    sockets.map(
      (s) => new Promise<void>((res) => s.emit('queue:join', {}, () => res()))
    )
  );

  // Wait for all 10 matches to be formed
  const deadline = Date.now() + 10_000;
  while (matchedIds.size < totalPlayers / 2 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 100));
  }
  const matchMs = Date.now() - q0;
  assert.equal(
    matchedIds.size,
    totalPlayers / 2,
    `Expected 10 concurrent matches, got ${matchedIds.size}`
  );

  for (const s of sockets) s.disconnect();
  await runtime.stop();
  await db.close();

  // Database backup & recovery verification
  const backupPath = path.join(tmpDir, 'backup.sqlite');
  fs.copyFileSync(dbPath, backupPath);
  const recoveredDb = new DatabaseSync(backupPath);
  const integrity = recoveredDb.prepare('PRAGMA integrity_check;').get() as {
    integrity_check: string;
  };
  const count = recoveredDb.prepare('SELECT COUNT(*) AS cnt FROM profiles').get() as {
    cnt: number;
  };
  recoveredDb.close();
  assert.equal(integrity.integrity_check, 'ok');
  assert.equal(count.cnt, totalPlayers);

  fs.rmSync(tmpDir, { recursive: true, force: true });

  console.log(
    JSON.stringify({
      concurrentPlayers: totalPlayers,
      concurrentMatchesCreated: matchedIds.size,
      connectDurationMs: connectMs,
      matchmakingDurationMs: matchMs,
      dbRecoveryIntegrity: integrity.integrity_check,
      recoveredProfiles: count.cnt,
    })
  );
}

main().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
