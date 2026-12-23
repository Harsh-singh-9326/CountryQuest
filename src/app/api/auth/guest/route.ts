import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { signSessionToken } from '../../../../../server/auth/session.js';
import { getDb } from '../../../../../server/db/index.js';
import {
  detectCountryFromRequest,
  findCountryByIso2,
} from '../../../../../server/geo/ip-country.js';
import { logger } from '../../../../../server/logger.js';
import {
  apiRateLimiter,
  attachSessionCookie,
  AVATAR_OPTIONS,
  getClientIp,
} from '../../../../lib/server-auth.js';

const GuestPlaySchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(20, 'Name must be 20 characters or less')
      .regex(
        /^[a-zA-Z0-9_\- ]+$/,
        'Name can only contain letters, numbers, spaces, hyphens, or underscores',
      ),
    countryIso2: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
      z.string().trim().length(2).optional(),
    ),
    timezone: z.string().max(64).optional(),
    avatarUrl: z.string().optional(),
  })
  .strict();

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!apiRateLimiter.consume(`guest:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = GuestPlaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid name' },
      { status: 400 },
    );
  }

  const { displayName, countryIso2, timezone, avatarUrl } = parsed.data;
  const safeAvatar =
    avatarUrl && AVATAR_OPTIONS.includes(avatarUrl)
      ? avatarUrl
      : AVATAR_OPTIONS[crypto.randomInt(0, AVATAR_OPTIONS.length)];

  try {
    // Resolve country flag: explicit override if provided, otherwise IP / header / timezone detection
    const explicit = countryIso2 ? findCountryByIso2(countryIso2) : undefined;
    const resolvedCountry = explicit
      ? {
          iso2: explicit.iso2,
          iso3: explicit.iso3,
          countryName: explicit.name,
          flagUrl: explicit.flagUrl,
        }
      : await detectCountryFromRequest({
          headers: request.headers,
          clientIp: ip,
          timezoneHint: timezone,
        });

    // Normalize display name into a clean unique username (DB constraint: 3-20 chars)
    const sanitizedBase = displayName
      .replace(/\s+/g, '_')
      .replace(/[^a-zA-Z0-9_]/g, '')
      .slice(0, 14);
    const base = sanitizedBase.length >= 2 ? sanitizedBase : 'Player';
    const db = await getDb();

    let finalUsername = base.length >= 3 ? base : `${base}_${crypto.randomInt(10, 99)}`;
    for (let i = 0; i < 6; i++) {
      const existing = await db.getPlayerProfile({ username: finalUsername });
      if (!existing) break;
      finalUsername = `${base.slice(0, 14)}_${crypto.randomInt(100, 9999)}`;
    }

    let created: Awaited<ReturnType<typeof db.createGuestUser>> | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const candidate =
        attempt === 0 ? finalUsername : `${base.slice(0, 13)}_${crypto.randomInt(10000, 99999)}`;
      try {
        created = await db.createGuestUser({
          id: crypto.randomUUID(),
          username: candidate,
          avatarUrl: safeAvatar,
          countryIso2: resolvedCountry.iso2,
          countryIso3: resolvedCountry.iso3,
          countryName: resolvedCountry.countryName,
          flagUrl: resolvedCountry.flagUrl,
        });
        break;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (attempt < 3 && /unique|duplicate/i.test(msg)) {
          continue;
        }
        throw err;
      }
    }
    if (!created) {
      throw new Error('Unable to allocate unique guest username');
    }

    const sessionUser = { id: created.id, username: created.username, email: created.email };
    const socketToken = signSessionToken(sessionUser, 60 * 60 * 24);
    const restoreToken = signSessionToken(sessionUser);
    const summary = await db.getPlayerSummary(created.id);

    logger.info('auth.guest_started', {
      userId: created.id,
      username: created.username,
      countryIso2: resolvedCountry.iso2,
    });

    const res = NextResponse.json({ user: summary, socketToken, restoreToken }, { status: 201 });
    return attachSessionCookie(res, sessionUser);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to start guest session';
    logger.error('auth.guest_error', { error: msg });
    const safeReason = /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|timeout|SSL|certificate|password authentication/i.test(
      msg,
    )
      ? 'Database connection failed'
      : /EROFS|READONLY|EACCES|ENOENT/i.test(msg)
        ? 'Storage unavailable (configure DATABASE_URL)'
        : null;
    return NextResponse.json(
      { error: safeReason ? `Unable to start session: ${safeReason}` : 'Unable to start session' },
      { status: 500 },
    );
  }
}
