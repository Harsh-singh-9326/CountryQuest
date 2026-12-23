import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyAuthToken,
  type SessionUser,
} from '../../server/auth/session.js';
import { getConfig } from '../../server/config.js';
import { SlidingWindowRateLimiter } from '../../server/security/rate-limiter.js';

export const AVATAR_OPTIONS = [
  '/avatars/globe.svg',
  '/avatars/compass.svg',
  '/avatars/atlas.svg',
  '/avatars/peak.svg',
  '/avatars/ocean.svg',
  '/avatars/meridian.svg',
];

export const apiRateLimiter = new SlidingWindowRateLimiter();

export async function getAuthenticatedUser(request?: Request): Promise<SessionUser | null> {
  if (request) {
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const user = await verifyAuthToken(token);
      if (user) return user;
    }
  }

  const cookieStore = await cookies();
  const cookieToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!cookieToken) return null;
  return verifyAuthToken(cookieToken);
}

export function attachSessionCookie(
  res: NextResponse,
  user: SessionUser
): NextResponse {
  const token = signSessionToken(user);
  const cfg = getConfig();
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cfg.isProduction && cfg.appUrl.startsWith('https://'),
    path: '/',
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return '127.0.0.1';
}
