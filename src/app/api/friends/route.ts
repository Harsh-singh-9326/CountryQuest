import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '../../../../server/db/index.js';
import { getAuthenticatedUser } from '../../../lib/server-auth.js';

const AddFriendSchema = z.object({
  username: z.string().trim().min(3).max(20),
}).strict();

const RespondFriendSchema = z.object({
  friendshipId: z.string().uuid(),
  action: z.enum(['accept', 'decline', 'remove']),
}).strict();

export async function GET(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const db = await getDb();
  const friendships = await db.listFriendships(session.id);
  return NextResponse.json({ friendships });
}

export async function POST(request: Request) {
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

  const parsed = AddFriendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Valid username required' }, { status: 400 });
  }

  const db = await getDb();
  const result = await db.sendFriendRequest(session.id, parsed.data.username);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  const friendships = await db.listFriendships(session.id);
  return NextResponse.json({ ok: true, friendships }, { status: 201 });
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

  const parsed = RespondFriendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  const db = await getDb();
  const result = await db.respondFriendRequest(
    session.id,
    parsed.data.friendshipId,
    parsed.data.action
  );
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  const friendships = await db.listFriendships(session.id);
  return NextResponse.json({ ok: true, friendships });
}
