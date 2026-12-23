import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { getConfig } from '../config.js';
import { getDb } from '../db/index.js';

export const SESSION_COOKIE_NAME = 'cc_session';
const SESSION_TTL_SEC = 60 * 60 * 24 * 90; // 90 days

export interface SessionUser {
  id: string;
  username: string;
  email: string;
}

interface TokenPayload {
  sub: string;
  username: string;
  email: string;
  iat: number;
  exp: number;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });

  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(user: SessionUser, ttlSec = SESSION_TTL_SEC): string {
  const cfg = getConfig();
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenPayload = {
    sub: user.id,
    username: user.username,
    email: user.email,
    iat: now,
    exp: now + ttlSec,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', cfg.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySignedSessionToken(token: string): SessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const cfg = getConfig();
  const expectedSig = crypto
    .createHmac('sha256', cfg.sessionSecret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as TokenPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.sub || !parsed.username || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= now) return null;
    return {
      id: parsed.sub,
      username: parsed.username,
      email: parsed.email,
    };
  } catch {
    return null;
  }
}

export async function verifyAuthToken(token: string): Promise<SessionUser | null> {
  // First check local HMAC token (used for local auth and short-lived WS tokens)
  const localUser = verifySignedSessionToken(token);
  if (localUser) return localUser;

  const cfg = getConfig();
  if (cfg.authProvider === 'supabase' && cfg.supabaseUrl && cfg.supabaseServiceRoleKey) {
    try {
      const supabaseAdmin = createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data.user) return null;

      const rawMeta = data.user.user_metadata as Record<string, unknown> | undefined;
      const username =
        typeof rawMeta?.username === 'string' && /^[a-zA-Z0-9_]{3,20}$/.test(rawMeta.username)
          ? rawMeta.username
          : `player_${data.user.id.replace(/-/g, '').slice(0, 8)}`;

      const db = await getDb();
      const profile = await db.ensureExternalUserProfile({
        id: data.user.id,
        email: data.user.email ?? `${data.user.id}@supabase.local`,
        username,
      });

      return {
        id: profile.id,
        username: profile.username,
        email: profile.email,
      };
    } catch {
      return null;
    }
  }

  return null;
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}
