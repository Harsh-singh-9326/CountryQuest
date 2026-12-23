import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, signSessionToken } from '../../../../../server/auth/session.js';
import { getConfig } from '../../../../../server/config.js';
import { getDb } from '../../../../../server/db/index.js';
import {
  detectCountryFromRequest,
  findCountryByIso2,
} from '../../../../../server/geo/ip-country.js';
import { logger } from '../../../../../server/logger.js';
import { apiRateLimiter, attachSessionCookie, AVATAR_OPTIONS, getClientIp } from '../../../../lib/server-auth.js';

const RegisterSchema = z.object({
  email: z.string().trim().email('Valid email address required').max(120),
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,20}$/, 'Username must be 3-20 characters (letters, numbers, underscore)'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  avatarUrl: z.string().optional(),
  countryIso2: z.string().trim().length(2).optional(),
  timezone: z.string().max(64).optional(),
}).strict();

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!apiRateLimiter.consume(`register:${ip}`, 15, 60_000)) {
    return NextResponse.json({ error: 'Too many registration attempts' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = RegisterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 }
    );
  }

  const { email, username, password, avatarUrl, countryIso2, timezone } = parsed.data;
  const safeAvatar =
    avatarUrl && AVATAR_OPTIONS.includes(avatarUrl) ? avatarUrl : AVATAR_OPTIONS[0];

  const explicitCountry = countryIso2 ? findCountryByIso2(countryIso2) : undefined;
  const resolvedCountry = explicitCountry
    ? {
        iso2: explicitCountry.iso2,
        iso3: explicitCountry.iso3,
        countryName: explicitCountry.name,
        flagUrl: explicitCountry.flagUrl,
      }
    : await detectCountryFromRequest({
        headers: request.headers,
        clientIp: ip,
        timezoneHint: timezone,
      });

  const cfg = getConfig();
  const db = await getDb();

  try {
    if (cfg.authProvider === 'supabase' && cfg.supabaseUrl && cfg.supabaseServiceRoleKey) {
      const supabaseAdmin = createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username, avatar_url: safeAvatar },
      });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message ?? 'Unable to create Supabase account' },
          { status: 400 }
        );
      }

      const profile = await db.ensureExternalUserProfile({
        id: data.user.id,
        email,
        username,
        avatarUrl: safeAvatar,
        countryIso2: resolvedCountry.iso2,
        countryIso3: resolvedCountry.iso3,
        countryName: resolvedCountry.countryName,
        flagUrl: resolvedCountry.flagUrl,
      });

      const sessionUser = { id: profile.id, username: profile.username, email: profile.email };
      const socketToken = signSessionToken(sessionUser, 60 * 60 * 24);
      const restoreToken = signSessionToken(sessionUser);
      const summary = await db.getPlayerSummary(profile.id);
      const res = NextResponse.json({ user: summary, socketToken, restoreToken }, { status: 201 });
      return attachSessionCookie(res, sessionUser);
    }

    // Local auth path
    const existingByEmail = await db.findLocalUserByEmailOrUsername(email);
    if (existingByEmail) {
      return NextResponse.json({ error: 'Email is already registered' }, { status: 409 });
    }
    const existingByUsername = await db.findLocalUserByEmailOrUsername(username);
    if (existingByUsername) {
      return NextResponse.json({ error: 'Username is already taken' }, { status: 409 });
    }

    const passwordHash = await hashPassword(password);
    const created = await db.createLocalUser({
      id: crypto.randomUUID(),
      email,
      username,
      passwordHash,
      avatarUrl: safeAvatar,
      countryIso2: resolvedCountry.iso2,
      countryIso3: resolvedCountry.iso3,
      countryName: resolvedCountry.countryName,
      flagUrl: resolvedCountry.flagUrl,
    });

    const sessionUser = { id: created.id, username: created.username, email: created.email };
    const socketToken = signSessionToken(sessionUser, 60 * 60 * 24);
    const restoreToken = signSessionToken(sessionUser);
    const summary = await db.getPlayerSummary(created.id);

    logger.info('auth.registered', { userId: created.id, username: created.username });

    const res = NextResponse.json({ user: summary, socketToken, restoreToken }, { status: 201 });
    return attachSessionCookie(res, sessionUser);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    if (msg.toLowerCase().includes('unique')) {
      return NextResponse.json(
        { error: 'Username or email is already in use' },
        { status: 409 }
      );
    }
    logger.error('auth.register_error', { error: msg });
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
