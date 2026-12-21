import type { CountryRecord, HangmanBoardState } from './types.js';

/**
 * Normalizes user-entered country names for comparison (case-insensitive,
 * strips diacritics and punctuation, collapses spaces).
 */
export function normalizeCountryGuess(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isCountryNameMatch(
  country: Pick<CountryRecord, 'name' | 'acceptedNames'>,
  guess: string
): boolean {
  const normalizedGuess = normalizeCountryGuess(guess);
  if (normalizedGuess.length < 2) return false;
  if (normalizeCountryGuess(country.name) === normalizedGuess) return true;
  return country.acceptedNames.some(
    (alias) => normalizeCountryGuess(alias) === normalizedGuess
  );
}

/**
 * Builds the initial sanitized pattern for Country Hangman without leaking letters.
 * - Letters A-Z become '_'
 * - Spaces remain ' '
 * - Punctuation ('-', "'", '.', '&') are pre-revealed so players are not stuck guessing punctuation.
 */
export function buildHangmanPattern(countryName: string): {
  pattern: string[];
  wordLengths: number[];
} {
  const chars = Array.from(countryName);
  const pattern = chars.map((ch) => {
    if (/[A-Za-z]/.test(ch)) return '_';
    return ch;
  });
  const wordLengths = countryName
    .split(' ')
    .map((w) => w.replace(/[^A-Za-z]/g, '').length)
    .filter((len) => len > 0);

  return { pattern, wordLengths };
}

export function createInitialHangmanBoard(countryName: string): HangmanBoardState {
  const { pattern } = buildHangmanPattern(countryName);
  return {
    maskedCharacters: pattern,
    guessedLetters: [],
    correctLetters: [],
    incorrectLetters: [],
    completed: false,
    solvedByFullName: false,
    pointsEarned: 0,
  };
}

export interface HangmanLetterOutcome {
  accepted: boolean;
  reason?: string;
  isCorrect: boolean;
  newlyRevealedCount: number;
  pointsAwarded: number;
  completedWord: boolean;
  board: HangmanBoardState;
}

/**
 * Applies a single-letter guess to a player's independent Hangman board.
 * Awards +10 points per unique correctly guessed letter (not per occurrence).
 */
export function applyHangmanLetterGuess(
  countryName: string,
  board: HangmanBoardState,
  rawLetter: string
): HangmanLetterOutcome {
  if (board.completed) {
    return {
      accepted: false,
      reason: 'Board is already completed and locked',
      isCorrect: false,
      newlyRevealedCount: 0,
      pointsAwarded: 0,
      completedWord: true,
      board,
    };
  }

  const letter = rawLetter.trim().toUpperCase();
  if (!/^[A-Z]$/.test(letter)) {
    return {
      accepted: false,
      reason: 'Guess must be a single letter A-Z',
      isCorrect: false,
      newlyRevealedCount: 0,
      pointsAwarded: 0,
      completedWord: false,
      board,
    };
  }

  if (board.guessedLetters.includes(letter)) {
    return {
      accepted: false,
      reason: `Letter "${letter}" was already guessed`,
      isCorrect: false,
      newlyRevealedCount: 0,
      pointsAwarded: 0,
      completedWord: false,
      board,
    };
  }

  const chars = Array.from(countryName);
  const nextMasked = [...board.maskedCharacters];
  let revealedCount = 0;

  chars.forEach((ch, idx) => {
    if (ch.toUpperCase() === letter) {
      nextMasked[idx] = ch.toUpperCase();
      revealedCount += 1;
    }
  });

  const isCorrect = revealedCount > 0;
  const pointsAwarded = isCorrect ? 10 : 0;
  const completedWord = !nextMasked.includes('_');

  const nextBoard: HangmanBoardState = {
    maskedCharacters: nextMasked,
    guessedLetters: [...board.guessedLetters, letter],
    correctLetters: isCorrect
      ? [...board.correctLetters, letter]
      : board.correctLetters,
    incorrectLetters: isCorrect
      ? board.incorrectLetters
      : [...board.incorrectLetters, letter],
    completed: completedWord,
    solvedByFullName: false,
    pointsEarned: board.pointsEarned + pointsAwarded,
  };

  return {
    accepted: true,
    isCorrect,
    newlyRevealedCount: revealedCount,
    pointsAwarded,
    completedWord,
    board: nextBoard,
  };
}

export function revealFullHangmanBoard(
  countryName: string,
  board: HangmanBoardState,
  bonusPoints: number
): HangmanBoardState {
  const revealed = Array.from(countryName).map((ch) =>
    /[A-Za-z]/.test(ch) ? ch.toUpperCase() : ch
  );
  return {
    ...board,
    maskedCharacters: revealed,
    completed: true,
    solvedByFullName: true,
    pointsEarned: board.pointsEarned + bonusPoints,
  };
}
