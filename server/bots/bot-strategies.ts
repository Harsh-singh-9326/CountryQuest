import type {
  BotDifficulty,
  BotPersonality,
} from '../../src/shared/ai-types.js';
import type { CountryRecord, HangmanBoardState } from '../../src/shared/types.js';
import {
  getEligibleCountriesForMode,
  type ServerBorderChoice,
} from '../geo/country-store.js';
import { getDifficultyProfile } from './bot-difficulty.js';
import {
  computeCalibratedAccuracy,
  getPersonalityProfile,
  sampleNaturalResponseDelayMs,
} from './bot-personalities.js';

const GLOBAL_LETTER_FREQUENCY = 'ETAOINSRHDLUCMFYWGPBVKXQJZ';

export interface FlagRouletteDecision {
  shouldTimeout: boolean;
  delayMs: number;
  selectedIso3: string | null;
  intendedCorrect: boolean;
}

export function decideFlagRouletteAction(params: {
  targetCountry: CountryRecord;
  difficulty: BotDifficulty;
  personality: BotPersonality;
  rng?: () => number;
}): FlagRouletteDecision {
  const rng = params.rng ?? Math.random;
  const diff = getDifficultyProfile(params.difficulty);

  if (rng() < diff.timeoutProbability) {
    return {
      shouldTimeout: true,
      delayMs: 20_000,
      selectedIso3: null,
      intendedCorrect: false,
    };
  }

  const accuracy = computeCalibratedAccuracy({
    difficulty: params.difficulty,
    personality: params.personality,
    mode: 'FLAG_ROULETTE',
    countryAreaKm2: params.targetCountry.areaKm2,
    rng,
  });

  const delayMs = sampleNaturalResponseDelayMs({
    difficulty: params.difficulty,
    personality: params.personality,
    rng,
  });

  const isCorrect = rng() < accuracy;
  if (isCorrect) {
    return {
      shouldTimeout: false,
      delayMs,
      selectedIso3: params.targetCountry.iso3,
      intendedCorrect: true,
    };
  }

  // Pick a plausible wrong country (preferring same region to simulate realistic confusion)
  const pool = getEligibleCountriesForMode('FLAG_ROULETTE').filter(
    (c) => c.iso3 !== params.targetCountry.iso3
  );
  const sameRegion = pool.filter((c) => c.region === params.targetCountry.region);
  const distractors = sameRegion.length > 0 && rng() < 0.7 ? sameRegion : pool;
  const wrong = distractors[Math.floor(rng() * distractors.length) % distractors.length];

  return {
    shouldTimeout: false,
    delayMs,
    selectedIso3: wrong.iso3,
    intendedCorrect: false,
  };
}

export interface BorderBattleDecision {
  shouldTimeout: boolean;
  delayMs: number;
  selectedChoiceId: string | null;
  intendedCorrect: boolean;
}

export function decideBorderBattleAction(params: {
  targetCountry: CountryRecord;
  choices: ServerBorderChoice[];
  difficulty: BotDifficulty;
  personality: BotPersonality;
  rng?: () => number;
}): BorderBattleDecision {
  const rng = params.rng ?? Math.random;
  const diff = getDifficultyProfile(params.difficulty);

  if (rng() < diff.timeoutProbability) {
    return {
      shouldTimeout: true,
      delayMs: 20_000,
      selectedChoiceId: null,
      intendedCorrect: false,
    };
  }

  const accuracy = computeCalibratedAccuracy({
    difficulty: params.difficulty,
    personality: params.personality,
    mode: 'BORDER_BATTLE',
    countryAreaKm2: params.targetCountry.areaKm2,
    rng,
  });

  const delayMs = sampleNaturalResponseDelayMs({
    difficulty: params.difficulty,
    personality: params.personality,
    rng,
  });

  const correctChoice = params.choices.find((c) => c.isCorrect);
  const wrongChoices = params.choices.filter((c) => !c.isCorrect);

  if (rng() < accuracy && correctChoice) {
    return {
      shouldTimeout: false,
      delayMs,
      selectedChoiceId: correctChoice.choiceId,
      intendedCorrect: true,
    };
  }

  const wrong =
    wrongChoices[Math.floor(rng() * wrongChoices.length) % wrongChoices.length] ??
    params.choices[0];

  return {
    shouldTimeout: false,
    delayMs,
    selectedChoiceId: wrong.choiceId,
    intendedCorrect: false,
  };
}

export interface HangmanStepDecision {
  action: 'guess_letter' | 'solve_name' | 'wait';
  letter?: string;
  solveGuess?: string;
}

/**
 * Matches eligible country names strictly against the bot's visible Hangman board
 * (never peeks at hidden letters!). Uses letter-frequency analysis across remaining
 * candidate countries to choose strategic guesses or attempt a full solve.
 */
export function decideHangmanNextStep(params: {
  board: HangmanBoardState;
  difficulty: BotDifficulty;
  personality: BotPersonality;
  rng?: () => number;
}): HangmanStepDecision {
  const rng = params.rng ?? Math.random;
  const { board } = params;
  if (board.completed) return { action: 'wait' };

  const diff = getDifficultyProfile(params.difficulty);
  const pers = getPersonalityProfile(params.personality);
  const guessedSet = new Set(board.guessedLetters.map((l) => l.toUpperCase()));
  const incorrectSet = new Set(board.incorrectLetters.map((l) => l.toUpperCase()));

  const masked = board.maskedCharacters;
  const totalLetterSlots = masked.filter((ch) => ch === '_' || /^[A-Z]$/.test(ch)).length;
  const revealedSlots = masked.filter((ch) => /^[A-Z]$/.test(ch)).length;
  const revealRatio = totalLetterSlots > 0 ? revealedSlots / totalLetterSlots : 0;

  // Find candidate countries matching visible pattern & excluded incorrect letters
  const candidates = getEligibleCountriesForMode('COUNTRY_HANGMAN').filter((c) => {
    const chars = Array.from(c.name);
    if (chars.length !== masked.length) return false;
    for (let i = 0; i < chars.length; i++) {
      const targetCh = chars[i].toUpperCase();
      const maskCh = masked[i];
      if (maskCh === '_') {
        if (!/[A-Z]/.test(targetCh)) return false;
        if (guessedSet.has(targetCh)) return false; // Already guessed letter would have been revealed!
      } else if (maskCh !== targetCh) {
        return false;
      }
    }
    for (const bad of incorrectSet) {
      if (c.name.toUpperCase().includes(bad)) return false;
    }
    return true;
  });

  // Attempt full-name solve if narrowed down or reveal threshold reached
  const shouldAttemptSolve =
    candidates.length > 0 &&
    ((candidates.length === 1 && revealRatio >= 0.35 && rng() < 0.85) ||
      (candidates.length <= 3 && revealRatio >= pers.hangmanSolveThreshold && rng() < 0.72));

  if (shouldAttemptSolve) {
    // Higher difficulty picks the right candidate reliably when <= 3 remain; lower difficulty may guess wrong candidate or keep guessing letters
    const accuracy = computeCalibratedAccuracy({
      difficulty: params.difficulty,
      personality: params.personality,
      mode: 'COUNTRY_HANGMAN',
      rng,
    });
    if (candidates.length === 1 && rng() < accuracy + 0.08) {
      return { action: 'solve_name', solveGuess: candidates[0].name };
    }
    if (candidates.length > 1) {
      const pick = candidates[Math.floor(rng() * candidates.length) % candidates.length];
      return { action: 'solve_name', solveGuess: pick.name };
    }
  }

  // Build frequency table of unguessed letters among matching candidates
  const freq = new Map<string, number>();
  for (const cand of candidates) {
    const uniqueLetters = new Set(
      cand.name
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .split('')
    );
    for (const ch of uniqueLetters) {
      if (!guessedSet.has(ch)) {
        freq.set(ch, (freq.get(ch) ?? 0) + 1);
      }
    }
  }

  const rankedLetters = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([l]) => l);

  for (const fallback of GLOBAL_LETTER_FREQUENCY) {
    if (!guessedSet.has(fallback) && !rankedLetters.includes(fallback)) {
      rankedLetters.push(fallback);
    }
  }

  if (rankedLetters.length === 0) return { action: 'wait' };

  // Inject calibrated noise so Easy/Beginner bots don't always make optimal information-theoretic guesses
  let chosenLetter = rankedLetters[0];
  if (rankedLetters.length > 2 && rng() < diff.hangmanNoiseProbability) {
    const maxOffset = Math.min(rankedLetters.length - 1, 6);
    const idx = 1 + Math.floor(rng() * maxOffset);
    chosenLetter = rankedLetters[idx];
  }

  return { action: 'guess_letter', letter: chosenLetter };
}
