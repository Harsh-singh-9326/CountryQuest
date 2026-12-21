import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '../../../../../server/db/index.js';
import { getCountryByIso3 } from '../../../../../server/geo/country-store.js';
import { logger } from '../../../../../server/logger.js';
import { getAuthenticatedUser } from '../../../../lib/server-auth.js';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'Invalid match ID' }, { status: 400 });
  }

  const session = await getAuthenticatedUser(request);
  const db = await getDb();
  const detail = await db.getMatchDetail(id, session?.id ?? null);

  if (!detail) {
    if (session) {
      logger.security('match_detail_denied_or_not_found', {
        matchId: id,
        requesterId: session.id,
      });
    }
    return NextResponse.json({ error: 'Match not found or access denied' }, { status: 404 });
  }

  // Enrich completed round countries cleanly (countryIso3 is null if round is not finished)
  const enrichedRounds = detail.rounds.map((r) => {
    const country = r.countryIso3 ? getCountryByIso3(r.countryIso3) : undefined;
    return {
      ...r,
      country: country
        ? { iso3: country.iso3, iso2: country.iso2, name: country.name, flagUrl: country.flagUrl }
        : null,
    };
  });

  return NextResponse.json({
    match: {
      ...detail,
      rounds: enrichedRounds,
    },
  });
}
