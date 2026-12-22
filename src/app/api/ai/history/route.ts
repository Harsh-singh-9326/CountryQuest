import { NextResponse } from 'next/server';
import { getDb } from '../../../../../server/db/index.js';
import { getAuthenticatedUser } from '../../../../lib/server-auth.js';

export async function GET(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 30));
  const db = await getDb();

  const [matches, stats] = await Promise.all([
    db.getAiMatchHistory(session.id, limit),
    db.getAiPlayerStats(session.id),
  ]);

  return NextResponse.json({ matches, stats });
}
