import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getBotConfig } from '../../server/bots/bot-config.js';
import {
  getCuratedBotCountries,
  selectBotCountry,
} from '../../server/bots/bot-country-selection.js';
import {
  generateRandomBotIdentity,
  listBotIdentities,
} from '../../server/bots/bot-identities.js';
import {
  computeCalibratedAccuracy,
  sampleNaturalResponseDelayMs,
} from '../../server/bots/bot-personalities.js';
import {
  decideBorderBattleAction,
  decideFlagRouletteAction,
  decideHangmanNextStep,
} from '../../server/bots/bot-strategies.js';
import { getAllCountries, generateBorderBattleChoices } from '../../server/geo/country-store.js';
import {
  applyHangmanLetterGuess,
  createInitialHangmanBoard,
} from '../../src/shared/country-matching.js';

function createDeterministicRng(seed = 42): () => number {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

describe('AI Bot Identities & 40-Country Pool', () => {
  it('provides 20+ distinct AI identities with valid flags and AI markers', () => {
    const bots = listBotIdentities();
    expect(bots.length).toBeGreaterThanOrEqual(20);
    expect(new Set(bots.map((b) => b.username)).size).toBe(bots.length);
    for (const bot of bots) {
      expect(bot.isAi).toBe(true);
      const flagPath = path.resolve(process.cwd(), 'public', bot.flagUrl.replace(/^\//, ''));
      expect(fs.existsSync(flagPath)).toBe(true);
    }

    const procedural = generateRandomBotIdentity({
      difficulty: 'hard',
      useProceduralName: true,
      rng: createDeterministicRng(7),
    });
    expect(procedural.isAi).toBe(true);
    expect(procedural.difficulty).toBe('hard');
  });

  it('contains exact 40 curated countries with valid flags and strictly constrains selection to pool', () => {
    const pool = getCuratedBotCountries();
    expect(pool).toHaveLength(40);
    const poolIso3 = new Set(pool.map((c) => c.iso3));

    for (const c of pool) {
      const flagPath = path.resolve(process.cwd(), 'public', c.flagUrl.replace(/^\//, ''));
      expect(fs.existsSync(flagPath)).toBe(true);
    }

    const rng = createDeterministicRng(123);
    for (let i = 0; i < 200; i++) {
      const pick = selectBotCountry({
        mode: 'auto_weighted',
        anchorCountryIso3: 'IND',
        recentIso3s: [],
        rng,
      });
      expect(poolIso3.has(pick.country.iso3)).toBe(true);
    }
  });

  it('validates 40/60 weighted country selection distribution over 10,000 simulations and avoids repeats', () => {
    const rng = createDeterministicRng(9999);
    const totalRuns = 10_000;
    let assocCount = 0;
    let randomCount = 0;

    for (let i = 0; i < totalRuns; i++) {
      const res = selectBotCountry({
        mode: 'auto_weighted',
        anchorCountryIso3: 'IND',
        recentIso3s: [],
        rng,
      });
      if (res.strategyUsed === 'associated') assocCount++;
      else if (res.strategyUsed === 'random') randomCount++;
    }

    const assocRatio = assocCount / totalRuns;
    const randomRatio = randomCount / totalRuns;
    expect(assocRatio).toBeGreaterThan(0.37);
    expect(assocRatio).toBeLessThan(0.43);
    expect(randomRatio).toBeGreaterThan(0.57);
    expect(randomRatio).toBeLessThan(0.63);

    // Deterministic repeatability test
    const a1 = selectBotCountry({ mode: 'auto_weighted', anchorCountryIso3: 'RUS', recentIso3s: [], rng: createDeterministicRng(55) });
    const a2 = selectBotCountry({ mode: 'auto_weighted', anchorCountryIso3: 'RUS', recentIso3s: [], rng: createDeterministicRng(55) });
    expect(a1.country.iso3).toBe(a2.country.iso3);
    expect(a1.strategyUsed).toBe(a2.strategyUsed);

    // Anti-repeat check
    const picked = selectBotCountry({
      mode: 'random',
      recentIso3s: ['IND', 'PAK', 'CHN'],
      rng: createDeterministicRng(1),
    });
    expect(['IND', 'PAK', 'CHN']).not.toContain(picked.country.iso3);

    // North Korea must never be selected; China stays rare for bots and excluded for disguised online matches
    const poolCheck = getCuratedBotCountries();
    expect(poolCheck.some((c) => c.iso3 === 'PRK')).toBe(false);

    let chnBotCount = 0;
    const realismRng = createDeterministicRng(2027);
    for (let i = 0; i < 2000; i++) {
      const botPick = selectBotCountry({ mode: 'random', recentIso3s: [], rng: realismRng });
      expect(botPick.country.iso3).not.toBe('PRK');
      if (botPick.country.iso3 === 'CHN') chnBotCount++;

      const onlineBot = generateRandomBotIdentity({
        useProceduralName: true,
        countrySelectionMode: 'random',
        excludeCountryIso3s: ['PRK', 'CHN'],
        rng: realismRng,
      });
      expect(['PRK', 'CHN']).not.toContain(onlineBot.countryIso3);
    }
    expect(chnBotCount).toBeLessThan(20);
  });
});

describe('AI Difficulties, Personalities & Mode Strategies', () => {
  it('calibrates accuracy & response timing monotonically from Easy to Expert', () => {
    const rng = createDeterministicRng(2026);
    const difficulties = ['easy', 'medium', 'hard', 'expert'] as const;
    const avgAcc: Record<string, number> = {};
    const avgDelay: Record<string, number> = {};

    for (const diff of difficulties) {
      let accSum = 0;
      let delaySum = 0;
      const N = 1000;
      for (let i = 0; i < N; i++) {
        accSum += computeCalibratedAccuracy({
          difficulty: diff,
          personality: 'BALANCED',
          mode: 'FLAG_ROULETTE',
          rng,
        });
        const d = sampleNaturalResponseDelayMs({
          difficulty: diff,
          personality: 'BALANCED',
          rng,
        });
        expect(d).toBeGreaterThanOrEqual(950);
        expect(d).toBeLessThanOrEqual(19000);
        delaySum += d;
      }
      avgAcc[diff] = accSum / N;
      avgDelay[diff] = delaySum / N;
    }

    expect(avgAcc.easy).toBeLessThan(avgAcc.medium);
    expect(avgAcc.medium).toBeLessThan(avgAcc.hard);
    expect(avgAcc.hard).toBeLessThan(avgAcc.expert);
    expect(avgAcc.expert).toBeLessThanOrEqual(0.96);

    expect(avgDelay.easy).toBeGreaterThan(avgDelay.medium);
    expect(avgDelay.medium).toBeGreaterThan(avgDelay.hard);
    expect(avgDelay.hard).toBeGreaterThan(avgDelay.expert);

    // Speedster is faster than Geography Expert
    const speedsterAvg =
      Array.from({ length: 200 }, () =>
        sampleNaturalResponseDelayMs({ difficulty: 'hard', personality: 'SPEEDSTER', rng })
      ).reduce((a, b) => a + b, 0) / 200;
    const expertAvg =
      Array.from({ length: 200 }, () =>
        sampleNaturalResponseDelayMs({ difficulty: 'hard', personality: 'GEOGRAPHY_EXPERT', rng })
      ).reduce((a, b) => a + b, 0) / 200;
    expect(speedsterAvg).toBeLessThan(expertAvg);
  });

  it('executes Flag Roulette, Border Battle, and Hangman strategies without duplicate guesses', () => {
    const countries = getAllCountries();
    const france = countries.find((c) => c.iso3 === 'FRA')!;
    const rng = createDeterministicRng(77);

    const flagDec = decideFlagRouletteAction({
      targetCountry: france,
      difficulty: 'hard',
      personality: 'GEOGRAPHY_EXPERT',
      rng,
    });
    if (!flagDec.shouldTimeout) {
      expect(flagDec.selectedIso3).toHaveLength(3);
      expect(flagDec.delayMs).toBeLessThan(20000);
    }

    const choices = generateBorderBattleChoices(france);
    const borderDec = decideBorderBattleAction({
      targetCountry: france,
      choices,
      difficulty: 'expert',
      personality: 'BALANCED',
      rng,
    });
    if (!borderDec.shouldTimeout) {
      expect(choices.some((c) => c.choiceId === borderDec.selectedChoiceId)).toBe(true);
    }

    // Hangman: simulate step-by-step guessing on independent board
    let board = createInitialHangmanBoard('Brazil');
    const seenLetters = new Set<string>();
    for (let step = 0; step < 12 && !board.completed; step++) {
      const dec = decideHangmanNextStep({
        board,
        difficulty: 'hard',
        personality: 'GEOGRAPHY_EXPERT',
        rng,
      });
      if (dec.action === 'guess_letter' && dec.letter) {
        expect(seenLetters.has(dec.letter)).toBe(false);
        seenLetters.add(dec.letter);
        const applied = applyHangmanLetterGuess('Brazil', board, dec.letter);
        expect(applied.accepted).toBe(true);
        board = applied.board;
      } else if (dec.action === 'solve_name' && dec.solveGuess) {
        if (dec.solveGuess.toLowerCase() === 'brazil') {
          board = { ...board, completed: true };
        }
      }
    }
    expect(seenLetters.size).toBeGreaterThan(0);

    // Ensure admin bot config exposes expected keys
    const cfg = getBotConfig();
    expect(cfg.enabledModes).toContain('FLAG_ROULETTE');
  });
});
