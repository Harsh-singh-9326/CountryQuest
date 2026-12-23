import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { signSessionToken, verifyPassword } from '../../../../../server/auth/session.js';
import { getConfig } from '../../../../../server/config.js';
import { getDb } from '../../../../../server/db/index.js';
import { logger } from '../../../../../server/logger.js';
import { apiRateLimiter, attachSessionCookie, getClientIp } from '../../../../lib/server-auth.js';

const LoginSchema = z.object({
  identifier: z.string().trim().min(2).max(120),
  password: z.string().min(1).max(128),
}).strict();

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!apiRateLimiter.consume(`login:${ip}`, 30, 60_000)) {
    return NextResponse.json({ error: 'Too many login attempts' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid credentials format' }, { status: 400 });
  }

  const { identifier, password } = parsed.data;
  const cfg = getConfig();
  const db = await getDb();

  try {
    if (cfg.authProvider === 'supabase' && cfg.supabaseUrl && cfg.supabaseAnonKey) {
      const supabase = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabase.auth.signInWithPassword({
        email: identifier,
        password,
      });
      if (error || !data.user) {
        logger.security('auth.login_failed_supabase', { ip });
        return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
      }
      const rawMeta = data.user.user_metadata as Record<string, unknown> | undefined;
      const username =
        typeof rawMeta?.username === 'string'
          ? rawMeta.username
          : `player_${data.user.id.replace(/-/g, '').slice(0, 8)}`;

      const profile = await db.ensureExternalUserProfile({
        id: data.user.id,
        email: data.user.email ?? identifier,
        username,
      });
      const sessionUser = { id: profile.id, username: profile.username, email: profile.email };
      const socketToken = signSessionToken(sessionUser, 60 * 60 * 24);
      const restoreToken = signSessionToken(sessionUser);
      const summary = await db.getPlayerSummary(profile.id);
      const res = NextResponse.json({ user: summary, socketToken, restoreToken });
      return attachSessionCookie(res, sessionUser);
    }

    const userRecord = await db.findLocalUserByEmailOrUsername(identifier);
    if (!userRecord || !userRecord.passwordHash) {
      logger.security('auth.login_failed', { ip });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const valid = await verifyPassword(password, userRecord.passwordHash);
    if (!valid) {
      logger.security('auth.login_failed_bad_password', { userId: userRecord.id, ip });
      return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
    }

    const sessionUser = {
      id: userRecord.id,
      username: userRecord.username,
      email: userRecord.email,
    };
    const socketToken = signSessionToken(sessionUser, 60 * 60 * 24);
    const restoreToken = signSessionToken(sessionUser);
    const summary = await db.getPlayerSummary(userRecord.id);

    const res = NextResponse.json({ user: summary, socketToken, restoreToken });
    return attachSessionCookie(res, sessionUser);
  } catch (err) {
    logger.error('auth.login_error', {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: 'Login failed' }, { status: 500 });
  }
}
