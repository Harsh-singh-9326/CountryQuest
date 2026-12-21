import {
  ELO_K_FACTOR,
  ELO_TIER_THRESHOLDS,
  STARTING_ELO_RATING,
} from './constants.js';
import type { EloTier } from './types.js';

export function getEloTier(rating: number): EloTier {
  for (const entry of ELO_TIER_THRESHOLDS) {
    if (rating >= entry.minRating) {
      return entry.tier;
    }
  }
  return 'Bronze';
}

export function expectedScore(ratingA: number, ratingB: number): number {
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export interface EloMatchResult {
  playerARatingAfter: number;
  playerBRatingAfter: number;
  playerADelta: number;
  playerBDelta: number;
}

/**
 * Standard Elo calculation with zero-sum delta symmetry.
 * actualA = 1 for A win, 0 for B win, 0.5 for draw.
 */
export function calculateEloUpdate(params: {
  ratingA: number;
  ratingB: number;
  outcomeForA: 1 | 0.5 | 0;
  kFactor?: number;
}): EloMatchResult {
  const k = params.kFactor ?? ELO_K_FACTOR;
  const expA = expectedScore(params.ratingA, params.ratingB);
  const deltaA = Math.round(k * (params.outcomeForA - expA));
  const deltaB = -deltaA;

  const ratingAAfter = Math.max(100, params.ratingA + deltaA);
  const ratingBAfter = Math.max(100, params.ratingB + deltaB);

  return {
    playerARatingAfter: ratingAAfter,
    playerBRatingAfter: ratingBAfter,
    playerADelta: ratingAAfter - params.ratingA,
    playerBDelta: ratingBAfter - params.ratingB,
  };
}

export { STARTING_ELO_RATING };
