import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getConfig } from '../../../../server/config.js';
import { getDb } from '../../../../server/db/index.js';
import {
  deterministicDailySeed,
  getCountryByIso3,
  challengeFlag,
  getSilhouetteByIso3,
  type ServerBorderChoice,
} from '../../../../server/geo/country-store.js';
import {
  createInitialHangmanBoard,
  isCountryNameMatch,
} from '../../../../src/shared/country-matching.js';
import { calculateSpeedBonus } from '../../../../src/shared/scoring.js';
import { getAuthenticatedUser } from '../../../lib/server-auth.js';

function getTodayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function signDailyStartToken(challengeId: string, playerId: string, startedAt: number): string {
  const cfg = getConfig();
  const payload = `${challengeId}:${playerId}:${startedAt}`;
  const sig = crypto.createHmac('sha256', cfg.sessionSecret).update(payload).digest('base64url');
  return `${startedAt}.${sig}`;
}

function verifyDailyStartToken(
  challengeId: string,
  playerId: string,
  token: string,
): number | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const startedAt = Number(parts[0]);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  const expected = signDailyStartToken(challengeId, playerId, startedAt);
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return startedAt;
}

const DailySubmitSchema = z
  .object({
    answer: z.string().trim().min(1).max(120),
    startToken: z.string().min(10).max(128),
  })
  .strict();

export async function GET(request: Request) {
  const dateKey = getTodayUtcKey();
  const seed = deterministicDailySeed(dateKey);
  const db = await getDb();
  const challenge = await db.getOrCreateDailyChallenge({
    id: crypto.randomUUID(),
    challengeDate: dateKey,
    mode: seed.mode,
    countryIso3: seed.country.iso3,
    choicesJson: seed.choices,
  });

  const country = getCountryByIso3(challenge.countryIso3) ?? seed.country;
  const session = await getAuthenticatedUser(request);
  const attempt = session ? await db.getDailyAttempt(challenge.id, session.id) : null;
  const leaderboard = (await db.getDailyLeaderboard(challenge.id, 25)).map(
    ({ id, username, avatarUrl, score, isCorrect, responseTimeMs }) => ({
      id,
      username,
      avatarUrl,
      score,
      isCorrect,
      responseTimeMs,
    }),
  );

  let challengePayload: Record<string, unknown>;
  if (challenge.mode === 'FLAG_ROULETTE') {
    challengePayload = {
      mode: 'FLAG_ROULETTE',
      flagUrl: challengeFlag(country.flagUrl),
    };
  } else if (challenge.mode === 'COUNTRY_HANGMAN') {
    const board = createInitialHangmanBoard(country.name, dateKey);
    const wordLengths = country.name
      .split(' ')
      .map((w) => w.replace(/[^A-Za-z]/g, '').length)
      .filter((len) => len > 0);
    challengePayload = {
      mode: 'COUNTRY_HANGMAN',
      region: country.subregion || country.region,
      pattern: board.maskedCharacters,
      wordLengths,
    };
  } else {
    const sil = getSilhouetteByIso3(country.iso3);
    const choices = (challenge.choicesJson as ServerBorderChoice[] | null) ?? [];
    challengePayload = {
      mode: 'BORDER_BATTLE',
      silhouette: sil,
      choices: choices.map((c) => ({ choiceId: c.choiceId, flagUrl: c.flagUrl })),
    };
  }

  return NextResponse.json({
    challengeId: challenge.id,
    challengeDate: challenge.challengeDate,
    mode: challenge.mode,
    payload: challengePayload,
    startToken:
      session && !attempt ? signDailyStartToken(challenge.id, session.id, Date.now()) : null,
    attempt,
    revealedCountry: attempt
      ? {
          iso3: country.iso3,
          iso2: country.iso2,
          name: country.name,
          flagUrl: country.flagUrl,
          region: country.region,
        }
      : null,
    leaderboard,
  });
}

export async function POST(request: Request) {
  const session = await getAuthenticatedUser(request);
  if (!session) {
    return NextResponse.json(
      { error: 'Player session required to submit Daily Challenge' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = DailySubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid submission payload' }, { status: 400 });
  }

  const dateKey = getTodayUtcKey();
  const seed = deterministicDailySeed(dateKey);
  const db = await getDb();
  const challenge = await db.getOrCreateDailyChallenge({
    id: crypto.randomUUID(),
    challengeDate: dateKey,
    mode: seed.mode,
    countryIso3: seed.country.iso3,
    choicesJson: seed.choices,
  });

  const existing = await db.getDailyAttempt(challenge.id, session.id);
  if (existing) {
    return NextResponse.json(
      { error: "You have already completed today's challenge" },
      { status: 409 },
    );
  }

  const startedAt = verifyDailyStartToken(challenge.id, session.id, parsed.data.startToken);
  if (!startedAt) {
    return NextResponse.json({ error: 'Invalid or tampered challenge token' }, { status: 400 });
  }

  const responseTimeMs = Math.max(100, Math.min(300_000, Date.now() - startedAt));
  const country = getCountryByIso3(challenge.countryIso3) ?? seed.country;

  let isCorrect = false;
  let submittedAnswerLabel = parsed.data.answer;

  if (challenge.mode === 'FLAG_ROULETTE') {
    submittedAnswerLabel = parsed.data.answer.toUpperCase();
    isCorrect = submittedAnswerLabel === country.iso3;
  } else if (challenge.mode === 'COUNTRY_HANGMAN') {
    isCorrect = isCountryNameMatch(country, parsed.data.answer);
  } else {
    const choices = (challenge.choicesJson as ServerBorderChoice[] | null) ?? [];
    const chosen = choices.find((c) => c.choiceId === parsed.data.answer);
    if (!chosen) {
      return NextResponse.json({ error: 'Invalid flag choice' }, { status: 400 });
    }
    isCorrect = chosen.isCorrect;
    submittedAnswerLabel = chosen.iso3;
  }

  const score = isCorrect ? 100 + calculateSpeedBonus(Math.min(20_000, responseTimeMs)) : 0;

  const attempt = {
    id: crypto.randomUUID(),
    dailyChallengeId: challenge.id,
    playerId: session.id,
    submittedAnswer: submittedAnswerLabel,
    isCorrect,
    score,
    responseTimeMs,
    completedAt: new Date().toISOString(),
  };

  try {
    await db.saveDailyAttempt(attempt);
  } catch (error) {
    if (await db.getDailyAttempt(challenge.id, session.id))
      return NextResponse.json({ error: 'Already submitted today' }, { status: 409 });
    throw error;
  }
  const leaderboard = (await db.getDailyLeaderboard(challenge.id, 25)).map(
    ({ id, username, avatarUrl, score, isCorrect, responseTimeMs }) => ({
      id,
      username,
      avatarUrl,
      score,
      isCorrect,
      responseTimeMs,
    }),
  );

  return NextResponse.json({
    attempt,
    revealedCountry: {
      iso3: country.iso3,
      iso2: country.iso2,
      name: country.name,
      flagUrl: country.flagUrl,
      region: country.region,
    },
    leaderboard,
  });
}
