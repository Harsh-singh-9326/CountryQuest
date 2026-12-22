import { NextResponse } from 'next/server';
import { getConfig } from '../../../../server/config.js';
import { getDb } from '../../../../server/db/index.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  const cfg = getConfig();
  let realTotalPlayers = 0;
  let realConnectedUsers = 0;

  try {
    const db = await getDb();
    realTotalPlayers = await db.getPlayerCount();
  } catch {
    realTotalPlayers = 0;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch(`${cfg.gameServerUrl}/health`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { connectedUsers?: number };
      realConnectedUsers = Math.max(0, Number(data.connectedUsers) || 0);
    }
  } catch {
    realConnectedUsers = 0;
  }

  return NextResponse.json({
    activePlayers: Math.max(5, realConnectedUsers),
    totalPlayers: Math.max(11, realTotalPlayers),
  });
}
