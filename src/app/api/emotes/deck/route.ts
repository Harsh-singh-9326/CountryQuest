import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '../../../../../server/db/index.js';
import {
  DEFAULT_EQUIPPED_EMOTES,
  EMOTE_CATALOG,
  EMOTE_COLLECTIONS,
  getEmoteById,
  isValidEquippedDeck,
} from '../../../../../src/shared/emotes.js';
import { getAuthenticatedUser } from '../../../../lib/server-auth.js';

const UpdateDeckSchema = z.object({
  equippedEmotes: z
    .array(z.string().min(1).max(64))
    .refine((arr) => isValidEquippedDeck(arr), 'Equipped deck must contain 8 unique unlocked emotes')
    .optional(),
  favoriteEmotes: z
    .array(z.string().min(1).max(64))
    .max(20)
    .refine(
      (arr) => arr.every((id) => Boolean(getEmoteById(id))),
      'Favorites contain invalid emote ID'
    )
    .optional(),
  muteEmotes: z.boolean().optional(),
}).strict();

export async function GET(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json({
      deck: {
        equippedEmotes: DEFAULT_EQUIPPED_EMOTES,
        favoriteEmotes: [],
        muteEmotes: false,
      },
      catalog: EMOTE_CATALOG,
      collections: EMOTE_COLLECTIONS,
    });
  }

  const db = await getDb();
  const deck = await db.getUserEmoteDeck(session.id);
  return NextResponse.json({
    deck: deck ?? {
      equippedEmotes: DEFAULT_EQUIPPED_EMOTES,
      favoriteEmotes: [],
      muteEmotes: false,
    },
    catalog: EMOTE_CATALOG,
    collections: EMOTE_COLLECTIONS,
  });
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

  const parsed = UpdateDeckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid emote deck payload' },
      { status: 400 }
    );
  }

  const db = await getDb();
  const updated = await db.updateUserEmoteDeck(session.id, parsed.data);
  return NextResponse.json({ deck: updated });
}
