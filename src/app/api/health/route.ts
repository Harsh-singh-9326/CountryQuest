import { NextResponse } from 'next/server';
import { getDb } from '../../../../server/db/index.js';
import { getConfig } from '../../../../server/config.js';

export async function GET() {
  try {
    const db = await getDb();
    const dbOk = await db.healthCheck();
    const cfg = getConfig();
    return NextResponse.json(
      {
        ok: dbOk,
        service: 'country-clash-web',
        db: dbOk ? 'ok' : 'error',
        authProvider: cfg.authProvider,
        timestamp: new Date().toISOString(),
      },
      { status: dbOk ? 200 : 503 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, service: 'country-clash-web', db: 'error' },
      { status: 503 }
    );
  }
}
