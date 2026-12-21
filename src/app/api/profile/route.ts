import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '../../../../server/db/index.js';
import { findCountryByIso2 } from '../../../../server/geo/ip-country.js';
import { logger } from '../../../../server/logger.js';
import { AVATAR_OPTIONS, getAuthenticatedUser } from '../../../lib/server-auth.js';

const UpdateSettingsSchema = z.object({
  avatarUrl: z.string().refine((v) => AVATAR_OPTIONS.includes(v), 'Invalid avatar selection').optional(),
  preferredRegion: z.enum(['global', 'europe', 'americas', 'asia', 'africa', 'oceania']).optional(),
  soundEnabled: z.boolean().optional(),
  animationsEnabled: z.boolean().optional(),
  countryIso2: z.string().trim().length(2).optional(),
}).strict();

export async function GET(request: Request) {
  const url = new URL(request.url);
  const username = url.searchParams.get('username');
  const db = await getDb();

  if (username) {
    const profile = await db.getPlayerProfile({ username });
    if (!profile) {
      return NextResponse.json({ error: 'Player not found' }, { status: 404 });
    }
    return NextResponse.json({ profile });
  }

  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const profile = await db.getPlayerProfile({ id: session.id });
  if (!profile) {
    return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
  }
  const settings = await db.getUserSettings(session.id);
  return NextResponse.json({ profile, settings });
}

export async function PATCH(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  // Strictly reject any attempt to send rating/wins/stats fields
  const parsed = UpdateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    logger.security('profile_update_rejected_invalid_fields', { userId: session.id });
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid settings payload' },
      { status: 400 }
    );
  }

  const { countryIso2, ...rest } = parsed.data;
  const countryMatch = countryIso2 ? findCountryByIso2(countryIso2) : undefined;
  const db = await getDb();
  const updated = await db.updateUserSettings(session.id, {
    ...rest,
    ...(countryMatch
      ? {
          countryIso2: countryMatch.iso2,
          countryIso3: countryMatch.iso3,
          countryName: countryMatch.name,
          flagUrl: countryMatch.flagUrl,
        }
      : {}),
  });
  return NextResponse.json({ settings: updated });
}
