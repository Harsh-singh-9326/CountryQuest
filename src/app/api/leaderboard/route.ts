import { NextResponse } from 'next/server';
import { getDb } from '../../../../server/db/index.js';
import { getAuthenticatedUser } from '../../../lib/server-auth.js';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const periodParam = url.searchParams.get('period') ?? 'global';
  const period =
    periodParam === 'weekly' || periodParam === 'monthly' || periodParam === 'friends'
      ? periodParam
      : 'global';
  const limit = Math.min(100, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 50));

  const viewer = await getAuthenticatedUser(request);
  if (period === 'friends' && !viewer) {
    return NextResponse.json(
      { error: 'Authentication required for friends leaderboard' },
      { status: 401 },
    );
  }

  const db = await getDb();
  const entries = await db.getLeaderboard({
    period,
    viewerId: viewer?.id,
    limit,
  });

  const personalRank = viewer ? await db.getPlayerGlobalRank(viewer.id) : null;
  return NextResponse.json({
    period,
    entries,
    personalRank,
  });
}
