import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applyHangmanLetterGuess,
  buildHangmanPattern,
  createInitialHangmanBoard,
  isCountryNameMatch,
  normalizeCountryGuess,
} from '../../src/shared/country-matching.js';
import { calculateEloUpdate, getEloTier } from '../../src/shared/elo.js';
import {
  calculateHangmanCompletionBonus,
  calculateHangmanTimeBonus,
  calculateSpeedBonus,
  calculateStandardRoundScore,
  determineFirstCorrectPlayer,
  resolveMatchWinner,
  resolveRoundWinner,
} from '../../src/shared/scoring.js';
import {
  assertMatchStateTransition,
  canTransitionMatchState,
} from '../../src/shared/state-machine.js';
import {
  generateBorderBattleChoices,
  getAllCountries,
  getSilhouetteByIso3,
} from '../../server/geo/country-store.js';

describe('Scoring Engine', () => {
  it('computes speed bonus across all time buckets', () => {
    expect(calculateSpeedBonus(0)).toBe(30);
    expect(calculateSpeedBonus(2000)).toBe(30);
    expect(calculateSpeedBonus(2500)).toBe(25);
    expect(calculateSpeedBonus(5000)).toBe(25);
    expect(calculateSpeedBonus(7500)).toBe(15);
    expect(calculateSpeedBonus(10000)).toBe(15);
    expect(calculateSpeedBonus(12000)).toBe(10);
    expect(calculateSpeedBonus(15000)).toBe(10);
    expect(calculateSpeedBonus(18000)).toBe(5);
    expect(calculateSpeedBonus(20000)).toBe(5);
  });

  it('awards 0 points for incorrect answers regardless of speed or first status', () => {
    const score = calculateStandardRoundScore({
      isCorrect: false,
      responseTimeMs: 500,
      isFirstCorrect: true,
    });
    expect(score).toEqual({
      basePoints: 0,
      firstBonus: 0,
      speedBonus: 0,
      totalPoints: 0,
    });
  });

  it('awards base + first + speed bonus for fast first correct answer', () => {
    const score = calculateStandardRoundScore({
      isCorrect: true,
      responseTimeMs: 1500,
      isFirstCorrect: true,
    });
    expect(score).toEqual({
      basePoints: 100,
      firstBonus: 20,
      speedBonus: 30,
      totalPoints: 150,
    });
  });

  it('determines first correct player deterministically on equal timestamps', () => {
    const first = determineFirstCorrectPlayer([
      { playerId: 'p2', receivedAtMs: 1000, submissionSeq: 2 },
      { playerId: 'p1', receivedAtMs: 1000, submissionSeq: 1 },
    ]);
    expect(first).toBe('p1');
  });

  it('resolves match winner using correctCount (1..5) -> battle score -> cumulativeTime -> draw', () => {
    // Player with more correct rounds (4/5 slow) MUST beat player with fewer correct rounds (3/5 fast)
    expect(
      resolveMatchWinner(
        { playerId: 'a', totalScore: 420, correctCount: 4, cumulativeCorrectTimeMs: 18000 },
        { playerId: 'b', totalScore: 450, correctCount: 3, cumulativeCorrectTimeMs: 4500 }
      ).winnerId
    ).toBe('a');

    // Hangman letter spam (0 solved, 200 pts) cannot beat someone who solved 1 country (1 solved, 90 pts)
    expect(
      resolveMatchWinner(
        { playerId: 'spammer', totalScore: 200, correctCount: 0, cumulativeCorrectTimeMs: 0 },
        { playerId: 'solver', totalScore: 90, correctCount: 1, cumulativeCorrectTimeMs: 8000 }
      ).winnerId
    ).toBe('solver');

    // Tied on correctCount -> higher battle score (speed/first bonuses) breaks tie
    expect(
      resolveMatchWinner(
        { playerId: 'a', totalScore: 300, correctCount: 3, cumulativeCorrectTimeMs: 9000 },
        { playerId: 'b', totalScore: 390, correctCount: 3, cumulativeCorrectTimeMs: 5000 }
      ).winnerId
    ).toBe('b');

    expect(
      resolveMatchWinner(
        { playerId: 'a', totalScore: 300, correctCount: 3, cumulativeCorrectTimeMs: 4200 },
        { playerId: 'b', totalScore: 300, correctCount: 3, cumulativeCorrectTimeMs: 6800 }
      ).winnerId
    ).toBe('a');

    expect(
      resolveMatchWinner(
        { playerId: 'a', totalScore: 300, correctCount: 3, cumulativeCorrectTimeMs: 5000 },
        { playerId: 'b', totalScore: 300, correctCount: 3, cumulativeCorrectTimeMs: 5000 }
      )
    ).toEqual({ isDraw: true, winnerId: null, loserId: null });

    // Individual round winner identification
    expect(
      resolveRoundWinner({
        a: { playerId: 'a', isCorrect: true, pointsAwarded: 145, responseTimeMs: 1800 },
        b: { playerId: 'b', isCorrect: true, pointsAwarded: 120, responseTimeMs: 4100 },
      })
    ).toBe('a');
    expect(
      resolveRoundWinner({
        a: { playerId: 'a', isCorrect: false, pointsAwarded: 0, responseTimeMs: 2500 },
        b: { playerId: 'b', isCorrect: true, pointsAwarded: 110, responseTimeMs: 7000 },
      })
    ).toBe('b');
    expect(
      resolveRoundWinner({
        a: { playerId: 'a', isCorrect: false, pointsAwarded: 0, responseTimeMs: null },
        b: { playerId: 'b', isCorrect: false, pointsAwarded: 0, responseTimeMs: null },
      })
    ).toBeNull();
  });

  it('computes Hangman time & completion bonuses', () => {
    expect(calculateHangmanTimeBonus(20000, 20000)).toBe(30);
    expect(calculateHangmanTimeBonus(10000, 20000)).toBe(15);
    expect(calculateHangmanTimeBonus(0, 20000)).toBe(0);

    expect(
      calculateHangmanCompletionBonus({
        isFirstToComplete: true,
        remainingTimeMs: 20000,
      })
    ).toEqual({
      completionPoints: 50,
      firstBonus: 20,
      timeBonus: 30,
      totalBonus: 100,
    });
  });
});

describe('Country Hangman & Name Matching', () => {
  it('masks letters while preserving spaces and punctuation', () => {
    const { pattern } = buildHangmanPattern('Guinea-Bissau');
    expect(pattern.join('')).toBe('______-______');

    const spacePat = buildHangmanPattern('New Zealand');
    expect(spacePat.pattern.join('')).toBe('___ _______');
    expect(spacePat.wordLengths).toEqual([3, 7]);
  });

  it('reveals proportional starter letters by country name length and awards +10 per remaining unique letter', () => {
    const shortBoard = createInitialHangmanBoard('Peru', 'seed-1');
    expect(shortBoard.correctLetters).toHaveLength(1);
    expect(shortBoard.pointsEarned).toBe(0);
    expect(shortBoard.completed).toBe(false);

    const longBoard = createInitialHangmanBoard('United Arab Emirates', 'seed-1');
    expect(longBoard.correctLetters.length).toBeGreaterThanOrEqual(3);
    expect(longBoard.correctLetters.length).toBeGreaterThan(shortBoard.correctLetters.length);
    expect(longBoard.maskedCharacters.filter((c) => c === '_').length).toBeGreaterThanOrEqual(9);

    let board = createInitialHangmanBoard('Canada', 'test-seed');
    expect(board.pointsEarned).toBe(0);
    expect(board.correctLetters.length).toBeGreaterThanOrEqual(1);

    const repeat = applyHangmanLetterGuess('Canada', board, board.correctLetters[0]);
    expect(repeat.accepted).toBe(false);

    const miss = applyHangmanLetterGuess('Canada', board, 'z');
    expect(miss.accepted).toBe(true);
    expect(miss.isCorrect).toBe(false);
    expect(miss.pointsAwarded).toBe(0);
    board = miss.board;

    const remainingLetters = ['C', 'A', 'N', 'D'].filter(
      (ch) => !board.guessedLetters.includes(ch),
    );
    expect(remainingLetters.length).toBeGreaterThan(0);
    for (const ch of remainingLetters) {
      const outcome = applyHangmanLetterGuess('Canada', board, ch);
      expect(outcome.accepted).toBe(true);
      expect(outcome.isCorrect).toBe(true);
      expect(outcome.pointsAwarded).toBe(10);
      board = outcome.board;
    }
    expect(board.completed).toBe(true);
  });

  it('matches country names with diacritics and accepted aliases', () => {
    expect(normalizeCountryGuess("Côte d'Ivoire")).toBe('cote d ivoire');
    expect(
      isCountryNameMatch(
        { name: 'United States', acceptedNames: ['usa', 'united states of america'] },
        'USA'
      )
    ).toBe(true);
    expect(
      isCountryNameMatch(
        { name: 'Turkey', acceptedNames: ['turkiye', 'republic of turkey'] },
        'Türkiye'
      )
    ).toBe(true);
  });
});

describe('Elo Rating & Match State Machine', () => {
  it('resolves Elo tiers accurately', () => {
    expect(getEloTier(950)).toBe('Bronze');
    expect(getEloTier(1100)).toBe('Silver');
    expect(getEloTier(1350)).toBe('Gold');
    expect(getEloTier(1500)).toBe('Platinum');
    expect(getEloTier(1750)).toBe('Diamond');
    expect(getEloTier(1950)).toBe('Champion');
  });

  it('computes symmetric Elo deltas, upsets, draws, and enforces 100 Elo floor', () => {
    const res = calculateEloUpdate({
      ratingA: 1000,
      ratingB: 1000,
      outcomeForA: 1,
    });
    expect(res.playerADelta).toBe(16);
    expect(res.playerBDelta).toBe(-16);
    expect(res.playerARatingAfter).toBe(1016);
    expect(res.playerBRatingAfter).toBe(984);

    const upset = calculateEloUpdate({
      ratingA: 900,
      ratingB: 1300,
      outcomeForA: 1,
    });
    expect(upset.playerADelta).toBeGreaterThan(25);
    expect(upset.playerBDelta).toBe(-upset.playerADelta);

    const draw = calculateEloUpdate({
      ratingA: 1200,
      ratingB: 1000,
      outcomeForA: 0.5,
    });
    expect(draw.playerADelta).toBeLessThan(0);
    expect(draw.playerBDelta).toBe(-draw.playerADelta);

    const floored = calculateEloUpdate({
      ratingA: 105,
      ratingB: 105,
      outcomeForA: 0,
    });
    expect(floored.playerARatingAfter).toBe(100);
  });

  it('enforces valid match state transitions', () => {
    expect(canTransitionMatchState('WAITING', 'MATCHED')).toBe(true);
    expect(canTransitionMatchState('MATCHED', 'READY')).toBe(true);
    expect(canTransitionMatchState('READY', 'COUNTDOWN')).toBe(true);
    expect(canTransitionMatchState('COUNTDOWN', 'ACTIVE')).toBe(true);
    expect(canTransitionMatchState('ACTIVE', 'ROUND_COMPLETED')).toBe(true);
    expect(canTransitionMatchState('ROUND_COMPLETED', 'MATCH_COMPLETED')).toBe(true);

    expect(canTransitionMatchState('WAITING', 'ACTIVE')).toBe(false);
    expect(canTransitionMatchState('MATCH_COMPLETED', 'ACTIVE')).toBe(false);
    expect(() => assertMatchStateTransition('CANCELLED', 'ACTIVE')).toThrow();
  });
});

describe('Geography Dataset Integrity', () => {
  it('contains unique sovereign countries with existing SVG flags and valid Border Battle choices', () => {
    const countries = getAllCountries();
    expect(countries.length).toBeGreaterThanOrEqual(190);

    const seenIso3 = new Set<string>();
    const seenIso2 = new Set<string>();

    for (const c of countries) {
      expect(seenIso3.has(c.iso3)).toBe(false);
      expect(seenIso2.has(c.iso2)).toBe(false);
      seenIso3.add(c.iso3);
      seenIso2.add(c.iso2);

      const flagPath = path.resolve(process.cwd(), 'public', c.flagUrl.replace(/^\//, ''));
      expect(fs.existsSync(flagPath)).toBe(true);

      if (c.eligibleBorderBattle) {
        const sil = getSilhouetteByIso3(c.iso3);
        expect(sil).toBeDefined();
        expect(sil!.coordinates.length).toBeGreaterThan(0);

        const choices = generateBorderBattleChoices(c);
        expect(choices).toHaveLength(4);
        expect(choices.filter((x) => x.isCorrect)).toHaveLength(1);
        expect(new Set(choices.map((x) => x.flagUrl)).size).toBe(4);
      }
    }
  });
});
