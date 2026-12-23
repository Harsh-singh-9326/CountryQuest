import { NextResponse } from 'next/server';
import { signSessionToken } from '../../../../../server/auth/session.js';
import { getDb } from '../../../../../server/db/index.js';
import { attachSessionCookie, getAuthenticatedUser } from '../../../../lib/server-auth.js';

export async function GET(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json(
      { user: null, socketToken: null, restoreToken: null },
      { status: new URL(request.url).searchParams.has('optional') ? 200 : 401 },
    );
  }

  const db = await getDb();
  const summary = await db.getPlayerSummary(session.id);
  if (!summary) {
    return NextResponse.json(
      { user: null, socketToken: null, restoreToken: null },
      { status: new URL(request.url).searchParams.has('optional') ? 200 : 401 },
    );
  }

  const settings = await db.getUserSettings(session.id);
  const socketToken = signSessionToken(session, 60 * 60 * 24);
  const restoreToken = signSessionToken(session);
  const res = NextResponse.json({
    user: summary,
    settings,
    socketToken,
    restoreToken,
  });
  return attachSessionCookie(res, session);
}
