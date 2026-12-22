import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import {
  BotConfigUpdateSchema,
  getBotConfig,
  resetBotConfigCache,
  updateBotConfig,
} from '../../../../../server/bots/bot-config.js';
import { logger } from '../../../../../server/logger.js';

function isAdminAuthorized(request: Request): boolean {
  const expectedKey = process.env.ADMIN_API_KEY?.trim();
  const providedKey = request.headers.get('x-admin-key')?.trim() || '';
  if (!expectedKey) return false;
  const a = Buffer.from(providedKey);
  const b = Buffer.from(expectedKey);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!isAdminAuthorized(request)) {
    return NextResponse.json({ error: 'Admin authorization required' }, { status: 403 });
  }
  resetBotConfigCache();
  return NextResponse.json({ config: getBotConfig() });
}

export async function PATCH(request: Request) {
  if (!isAdminAuthorized(request)) {
    logger.security('admin_bot_config_unauthorized');
    return NextResponse.json({ error: 'Admin authorization required' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = BotConfigUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid bot configuration' },
      { status: 400 },
    );
  }

  resetBotConfigCache();
  const updated = updateBotConfig(parsed.data);
  logger.info('admin.bot_config_updated');
  return NextResponse.json({ config: updated });
}
