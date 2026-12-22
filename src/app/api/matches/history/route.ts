import { NextResponse } from 'next/server';
import { getDb } from '../../../../../server/db/index.js';
import { getAuthenticatedUser } from '../../../../lib/server-auth.js';

export async function GET(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 25));

  const db = await getDb();
  const matches = await db.getMatchHistory(session.id, limit);
  return NextResponse.json({ matches });
}
