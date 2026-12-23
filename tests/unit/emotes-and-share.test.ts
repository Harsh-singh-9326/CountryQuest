import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  mapBotToEmotePersonality,
  selectBotEmoteForRoundEvent,
} from '../../server/bots/bot-emote-engine.js';
import {
  DEFAULT_EQUIPPED_EMOTES,
  EMOTE_CATALOG,
  getUnlockedLaunchEmotes,
  isValidEquippedDeck,
} from '../../src/shared/emotes.js';
import {
  buildDailyShareText,
  buildMatchShareQuery,
  buildMatchShareText,
  buildProfileShareQuery,
  buildProfileShareText,
  buildXIntentUrl,
  countXWeightedChars,
  X_CHAR_LIMIT,
} from '../../src/shared/share.js';

describe('Globi Original Emotes & Deck Validation', () => {
  it('provides 24 unlocked launch emotes with valid static fallback SVGs and zero text watermarks', () => {
    const launch = getUnlockedLaunchEmotes();
    expect(launch).toHaveLength(24);
    expect(new Set(EMOTE_CATALOG.map((e) => e.id)).size).toBe(EMOTE_CATALOG.length);

    for (const emote of launch) {
      const svgPath = path.resolve(
        process.cwd(),
        'public',
        emote.staticFallbackPath.replace(/^\//, '')
      );
      expect(fs.existsSync(svgPath)).toBe(true);
      const svgContent = fs.readFileSync(svgPath, 'utf8');
      expect(svgContent).toContain('<svg');
      expect(svgContent).not.toContain('<text');
    }
  });

  it('validates 8-slot equipped emote deck strictly', () => {
    expect(isValidEquippedDeck(DEFAULT_EQUIPPED_EMOTES)).toBe(true);
    expect(isValidEquippedDeck(DEFAULT_EQUIPPED_EMOTES.slice(0, 7))).toBe(false);
    expect(
      isValidEquippedDeck([...DEFAULT_EQUIPPED_EMOTES.slice(0, 7), DEFAULT_EQUIPPED_EMOTES[0]])
    ).toBe(false);
    expect(
      isValidEquippedDeck([...DEFAULT_EQUIPPED_EMOTES.slice(0, 7), 'frosty_compass'])
    ).toBe(false);
  });

  it('triggers distinct AI event-driven emote personalities', () => {
    expect(mapBotToEmotePersonality('SPEEDSTER')).toBe('confident');
    expect(mapBotToEmotePersonality('GEOGRAPHY_EXPERT')).toBe('competitive');
    expect(mapBotToEmotePersonality('BALANCED')).toBe('friendly');
    expect(mapBotToEmotePersonality('CHALLENGER')).toBe('funny');

    const finalFriendly = selectBotEmoteForRoundEvent({
      emotePersonality: 'friendly',
      humanCorrect: true,
      humanResponseTimeMs: 3000,
      botCorrect: true,
      isFinalRound: true,
      botAheadOnScore: false,
      rng: () => 0.1,
    });
    expect(finalFriendly).toBe('good_game');

    const competitiveFast = selectBotEmoteForRoundEvent({
      emotePersonality: 'competitive',
      humanCorrect: true,
      humanResponseTimeMs: 1800,
      botCorrect: false,
      isFinalRound: false,
      botAheadOnScore: false,
      rng: () => 0.1,
    });
    expect(['suspicious_globe', 'how_did_you_know']).toContain(competitiveFast);
  });
});

describe('Share on X Formatter (280-Char Limit)', () => {
  it('leads with correct answers even when the winner scored fewer points', () => {
    const result = {
      mode: 'COUNTRY_HANGMAN',
      meName: 'Ada',
      opponentName: 'Sam',
      myCorrect: 1,
      opponentCorrect: 0,
      myScore: 90,
      opponentScore: 200,
      isDraw: false,
      didWin: true,
      accuracyPercent: 20,
    } as const;
    expect(buildMatchShareText(result)).toContain('[WIN] 1-0 correct (90-200 pts)');
    const query = new URLSearchParams(buildMatchShareQuery(result));
    expect(Object.fromEntries(query)).toMatchObject({
      status: 'WIN', myCorrect: '1', oppCorrect: '0', myScore: '90', oppScore: '200',
    });
  });

  it('formats match, daily, and profile share payloads strictly within 280 characters', () => {
    const matchText = buildMatchShareText({
      mode: 'FLAG_ROULETTE',
      myCorrect: 5,
      opponentCorrect: 4,
      myScore: 680,
      opponentScore: 540,
      opponentName: 'SuperLongChallengerName',
      opponentCountry: 'Japan',
      isAiMatch: false,
      isDraw: false,
      didWin: true,
      accuracyPercent: 100,
      ratingAfter: 1016,
      ratingDelta: 16,
      leaderboardRank: 3,
    });
    expect(matchText.length).toBeLessThanOrEqual(X_CHAR_LIMIT);
    expect(matchText).toContain('[WIN]');
    expect(matchText).toContain('Japan');
    expect(matchText).toContain('Rank #3');
    expect(matchText).toContain('#CountryClash');

    const aiMatchText = buildMatchShareText({
      mode: 'COUNTRY_HANGMAN',
      myCorrect: 4,
      opponentCorrect: 4,
      decision: 'Points tiebreak',
      myScore: 420,
      opponentScore: 490,
      opponentName: 'GeoNinja',
      opponentCountry: 'India',
      isAiMatch: true,
      isDraw: false,
      didWin: false,
      accuracyPercent: 80,
    });
    expect(aiMatchText.length).toBeLessThanOrEqual(X_CHAR_LIMIT);
    expect(aiMatchText).toContain('[LOSS]');
    expect(aiMatchText).toContain('4-4 correct (420-490 pts · Points tiebreak)');
    expect(aiMatchText).toContain('India');
    expect(aiMatchText).toContain('[AI]');

    const dailyText = buildDailyShareText({
      challengeDate: '2026-12-21',
      mode: 'BORDER_BATTLE',
      isCorrect: true,
      score: 125,
      responseTimeMs: 3400,
    });
    expect(dailyText.length).toBeLessThanOrEqual(X_CHAR_LIMIT);

    const profText = buildProfileShareText({
      username: 'atlas_master',
      rating: 1420,
      tier: 'Gold',
      wins: 24,
      losses: 10,
      winPercentage: 70.6,
    });
    expect(profText.length).toBeLessThanOrEqual(X_CHAR_LIMIT);

    const intent = buildXIntentUrl(matchText, 'https://countryclash.example.com/share?type=match');
    expect(intent.startsWith('https://twitter.com/intent/tweet?')).toBe(true);
    const intentUrlParams = new URLSearchParams(intent.split('?')[1]);
    expect((intentUrlParams.get('text') ?? '').length).toBeLessThanOrEqual(X_CHAR_LIMIT - 26);
    expect(intentUrlParams.get('url')).toBe('https://countryclash.example.com/share?type=match');

    // Localhost/raw-IP URLs are omitted from X intent so X never overflows 280 chars with an uncrawlable link
    const localIntent = buildXIntentUrl(matchText, 'http://127.0.0.1:3100/share?type=match');
    const localParams = new URLSearchParams(localIntent.split('?')[1]);
    expect(localParams.get('url')).toBeNull();
    expect(countXWeightedChars(localParams.get('text') ?? '')).toBeLessThanOrEqual(X_CHAR_LIMIT);

    // Weighted truncation handles CJK & multi-codepoint emoji strictly inside X free limit
    const emojiHeavy = '🌍'.repeat(160);
    const trimmed = new URLSearchParams(
      buildXIntentUrl(emojiHeavy, 'https://countryclash.example.com').split('?')[1],
    ).get('text') ?? '';
    expect(countXWeightedChars(trimmed)).toBeLessThanOrEqual(X_CHAR_LIMIT - 26);

    const matchQuery = buildMatchShareQuery({
      mode: 'FLAG_ROULETTE',
      meName: 'Tester',
      myCorrect: 5,
      opponentCorrect: 4,
      myScore: 680,
      opponentScore: 540,
      opponentName: 'GeoNinja',
      opponentCountry: 'Japan',
      isDraw: false,
      didWin: true,
      accuracyPercent: 100,
      ratingAfter: 1016,
      ratingDelta: 16,
      leaderboardRank: 3,
    });
    const parsedMatch = new URLSearchParams(matchQuery);
    expect(parsedMatch.get('type')).toBe('match');
    expect(parsedMatch.get('status')).toBe('WIN');
    expect(parsedMatch.get('oppCountry')).toBe('Japan');
    expect(parsedMatch.get('rank')).toBe('3');

    const rankQuery = buildProfileShareQuery({
      username: 'atlas_master',
      rating: 1420,
      tier: 'Gold',
      wins: 24,
      losses: 10,
      winPercentage: 70.6,
      globalRank: 4,
    });
    expect(new URLSearchParams(rankQuery).get('rank')).toBe('4');
  });
});
