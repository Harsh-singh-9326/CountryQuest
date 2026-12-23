import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resetDbForTests } from '../../server/db/index.js';
import {
  COUNTDOWN_DURATION_MS,
  EARLY_ROUND_INTERMISSION_MS,
  FIRST_SUBMIT_REMAINING_CAP_MS,
  ROUND_INTERMISSION_MS,
} from '../../src/shared/constants.js';

describe('2s Timing Cap & Country Ranking Aggregation', () => {
  let tmpDir: string;

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-country-rank-'));
  });

  afterAll(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('uses 2s timing caps & transitions instead of 5s waits', () => {
    expect(FIRST_SUBMIT_REMAINING_CAP_MS).toBe(2_000);
    expect(ROUND_INTERMISSION_MS).toBe(2_000);
    expect(EARLY_ROUND_INTERMISSION_MS).toBe(2_000);
    expect(COUNTDOWN_DURATION_MS).toBe(2_000);
  });

  it('aggregates players, Elo ratings, wins, and win rates accurately by country', async () => {
    const db = await resetDbForTests(path.join(tmpDir, 'rankings.sqlite'));

    const alice = await db.createGuestUser({
      id: crypto.randomUUID(),
      username: 'Alice_IN',
      countryIso2: 'in',
      countryIso3: 'IND',
      countryName: 'India',
      flagUrl: '/flags/in.svg',
    });
    const bob = await db.createGuestUser({
      id: crypto.randomUUID(),
      username: 'Bob_IN',
      countryIso2: 'in',
      countryIso3: 'IND',
      countryName: 'India',
      flagUrl: '/flags/in.svg',
    });
    const chloe = await db.createGuestUser({
      id: crypto.randomUUID(),
      username: 'Chloe_FR',
      countryIso2: 'fr',
      countryIso3: 'FRA',
      countryName: 'France',
      flagUrl: '/flags/fr.svg',
    });
    await db.createGuestUser({
      id: crypto.randomUUID(),
      username: 'NoCountryUser',
    });

    await db.applyDisguisedOnlineMatchStats({
      humanPlayerId: alice.id,
      mode: 'FLAG_ROULETTE',
      humanScore: 520,
      didWin: true,
      isDraw: false,
      ratingAfter: 1032,
      ratingDelta: 32,
    });
    await db.applyDisguisedOnlineMatchStats({
      humanPlayerId: bob.id,
      mode: 'FLAG_ROULETTE',
      humanScore: 210,
      didWin: false,
      isDraw: false,
      ratingAfter: 984,
      ratingDelta: -16,
    });
    await db.applyDisguisedOnlineMatchStats({
      humanPlayerId: chloe.id,
      mode: 'BORDER_BATTLE',
      humanScore: 600,
      didWin: true,
      isDraw: false,
      ratingAfter: 1040,
      ratingDelta: 40,
    });

    const rankings = await db.getCountryRankings(20);
    expect(rankings.length).toBe(2);

    // France: 1040 avg Elo -> #1
    expect(rankings[0].countryIso2).toBe('fr');
    expect(rankings[0].countryName).toBe('France');
    expect(rankings[0].playerCount).toBe(1);
    expect(rankings[0].avgRating).toBe(1040);
    expect(rankings[0].totalWins).toBe(1);
    expect(rankings[0].winRate).toBe(100);
    expect(rankings[0].flagUrl).toBe('/flags/fr.svg');

    // India: (1032 + 984) / 2 = 1008 avg Elo -> #2
    expect(rankings[1].countryIso2).toBe('in');
    expect(rankings[1].countryName).toBe('India');
    expect(rankings[1].playerCount).toBe(2);
    expect(rankings[1].avgRating).toBe(1008);
    expect(rankings[1].topRating).toBe(1032);
    expect(rankings[1].totalWins).toBe(1);
    expect(rankings[1].totalMatches).toBe(2);
    expect(rankings[1].winRate).toBe(50);

    await db.close();
  });
});
