import { ROUND_DURATION_MS } from './constants.js';

export interface StandardRoundScoreInput {
  isCorrect: boolean;
  responseTimeMs: number;
  isFirstCorrect: boolean;
}

export interface ScoreBreakdown {
  basePoints: number;
  firstBonus: number;
  speedBonus: number;
  totalPoints: number;
}

/**
 * Speed bonus schedule for Flag Roulette and Border Battle (20s round):
 * - 0-2s  : 30
 * - 3-5s  : 25
 * - 6-10s : 15
 * - 11-15s: 10
 * - 16-20s: 5
 */
export function calculateSpeedBonus(responseTimeMs: number): number {
  const clampedMs = Math.max(0, Math.min(ROUND_DURATION_MS, responseTimeMs));
  const seconds = clampedMs / 1000;

  if (seconds <= 2) return 30;
  if (seconds <= 5) return 25;
  if (seconds <= 10) return 15;
  if (seconds <= 15) return 10;
  return 5;
}

/**
 * Server-authoritative score calculation for Flag Roulette & Border Battle.
 */
export function calculateStandardRoundScore(
  input: StandardRoundScoreInput
): ScoreBreakdown {
  if (!input.isCorrect) {
    return {
      basePoints: 0,
      firstBonus: 0,
      speedBonus: 0,
      totalPoints: 0,
    };
  }

  const basePoints = 100;
  const firstBonus = input.isFirstCorrect ? 20 : 0;
  const speedBonus = calculateSpeedBonus(input.responseTimeMs);

  return {
    basePoints,
    firstBonus,
    speedBonus,
    totalPoints: basePoints + firstBonus + speedBonus,
  };
}

/**
 * Hangman remaining-time bonus: up to +30 points proportional to remaining time.
 */
export function calculateHangmanTimeBonus(
  remainingTimeMs: number,
  durationMs: number = ROUND_DURATION_MS
): number {
  if (remainingTimeMs <= 0 || durationMs <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, remainingTimeMs / durationMs));
  return Math.round(ratio * 30);
}

/**
 * Completion score for Country Hangman when a player uncovers all letters or solves the full name.
 */
export function calculateHangmanCompletionBonus(params: {
  isFirstToComplete: boolean;
  remainingTimeMs: number;
  durationMs?: number;
}): {
  completionPoints: number;
  firstBonus: number;
  timeBonus: number;
  totalBonus: number;
} {
  const completionPoints = 50;
  const firstBonus = params.isFirstToComplete ? 20 : 0;
  const timeBonus = calculateHangmanTimeBonus(
    params.remainingTimeMs,
    params.durationMs ?? ROUND_DURATION_MS
  );
  return {
    completionPoints,
    firstBonus,
    timeBonus,
    totalBonus: completionPoints + firstBonus + timeBonus,
  };
}

export interface SubmissionTimestampEntry {
  playerId: string;
  receivedAtMs: number;
  submissionSeq: number;
}

/**
 * Deterministic tie-breaking for simultaneous server receipt timestamps:
 * lowest server receipt timestamp wins; if strictly equal, lowest monotonic sequence number wins.
 */
export function determineFirstCorrectPlayer(
  correctSubmissions: SubmissionTimestampEntry[]
): string | null {
  if (correctSubmissions.length === 0) return null;
  const sorted = [...correctSubmissions].sort((a, b) => {
    if (a.receivedAtMs !== b.receivedAtMs) {
      return a.receivedAtMs - b.receivedAtMs;
    }
    if (a.submissionSeq !== b.submissionSeq) {
      return a.submissionSeq - b.submissionSeq;
    }
    return a.playerId.localeCompare(b.playerId);
  });
  return sorted[0].playerId;
}

export interface PlayerMatchStandingInput {
  playerId: string;
  totalScore: number;
  correctCount: number;
  cumulativeCorrectTimeMs: number;
}

export interface MatchTieBreakOutcome {
  isDraw: boolean;
  winnerId: string | null;
  loserId: string | null;
}

/**
 * Deterministic match tie-breaker:
 * 1. Correct answers out of 5 (both players can earn credit in the same round)
 * 2. Total battle score including speed/first bonuses (higher wins)
 * 3. Cumulative response time on correctly completed challenges (lower wins)
 * 4. Draw if still tied
 */
export function resolveMatchWinner(
  p1: PlayerMatchStandingInput,
  p2: PlayerMatchStandingInput
): MatchTieBreakOutcome {
  if (p1.correctCount !== p2.correctCount) {
    const winner = p1.correctCount > p2.correctCount ? p1 : p2;
    const loser = winner.playerId === p1.playerId ? p2 : p1;
    return { isDraw: false, winnerId: winner.playerId, loserId: loser.playerId };
  }

  if (p1.totalScore !== p2.totalScore) {
    const winner = p1.totalScore > p2.totalScore ? p1 : p2;
    const loser = winner.playerId === p1.playerId ? p2 : p1;
    return { isDraw: false, winnerId: winner.playerId, loserId: loser.playerId };
  }

  if (p1.cumulativeCorrectTimeMs !== p2.cumulativeCorrectTimeMs) {
    const winner =
      p1.cumulativeCorrectTimeMs < p2.cumulativeCorrectTimeMs ? p1 : p2;
    const loser = winner.playerId === p1.playerId ? p2 : p1;
    return { isDraw: false, winnerId: winner.playerId, loserId: loser.playerId };
  }

  return { isDraw: true, winnerId: null, loserId: null };
}

export interface RoundResultStanding {
  playerId: string;
  isCorrect: boolean;
  pointsAwarded: number;
  responseTimeMs: number | null;
}

/**
 * Determines which player won an individual round (`null` if draw / both missed / identical).
 */
export function resolveRoundWinner(
  results: Record<string, RoundResultStanding>
): string | null {
  const entries = Object.values(results);
  if (entries.length < 2) {
    return entries[0]?.isCorrect ? entries[0].playerId : null;
  }
  const [a, b] = entries;
  if (a.isCorrect !== b.isCorrect) {
    return a.isCorrect ? a.playerId : b.playerId;
  }
  if (!a.isCorrect && !b.isCorrect) {
    return null;
  }
  if (a.pointsAwarded !== b.pointsAwarded) {
    return a.pointsAwarded > b.pointsAwarded ? a.playerId : b.playerId;
  }
  if (
    a.responseTimeMs !== null &&
    b.responseTimeMs !== null &&
    a.responseTimeMs !== b.responseTimeMs
  ) {
    return a.responseTimeMs < b.responseTimeMs ? a.playerId : b.playerId;
  }
  return null;
}
