import { NextResponse } from 'next/server';
import { getDb } from '../../../../../server/db/index.js';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Math.trunc(Number(url.searchParams.get('limit'))) || 24));
  const db = await getDb();
  const countries = await db.getCountryRankings(limit);

  return NextResponse.json({
    countries,
  });
}
