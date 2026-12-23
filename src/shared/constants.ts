import type { EloTier, GameMode } from './types.js';

export const MATCH_ROUNDS_COUNT = 5;
export const ROUND_DURATION_MS = 20_000;
export const ROUND_INTERMISSION_MS = 2_000;
export const EARLY_ROUND_INTERMISSION_MS = 2_000;
export const READY_TIMEOUT_MS = 30_000;
export const COUNTDOWN_DURATION_MS = 2_000;
export const FIRST_SUBMIT_REMAINING_CAP_MS = 2_000;
export const RECONNECT_GRACE_MS = 15_000;
export const AI_RECONNECT_GRACE_MS = 120_000;
export const PLAY_ONLINE_BOT_FALLBACK_MS = 7_000;

export const STARTING_ELO_RATING = 1000;
export const ELO_K_FACTOR = 32;

export const MATCHMAKING_INITIAL_RANGE = 100;
export const MATCHMAKING_STEP_RANGE = 50;
export const MATCHMAKING_STEP_INTERVAL_MS = 5_000;
export const MATCHMAKING_MAX_RANGE = 600;
export const MATCHMAKING_TICK_MS = 1_000;
export const MATCHMAKING_SOFT_TIMEOUT_MS = 120_000;

export const GAME_MODES: readonly GameMode[] = [
  'FLAG_ROULETTE',
  'COUNTRY_HANGMAN',
  'BORDER_BATTLE',
] as const;

export const GAME_MODE_META: Record<
  GameMode,
  { label: string; shortDesc: string; rules: string }
> = {
  FLAG_ROULETTE: {
    label: 'Flag Roulette',
    shortDesc: 'Identify the country from its national flag on the live world map.',
    rules: 'Select the matching sovereign country on the map and lock your answer within 20 seconds.',
  },
  COUNTRY_HANGMAN: {
    label: 'Country Hangman',
    shortDesc: 'Uncover the hidden country name simultaneously on independent boards.',
    rules: 'Guess letters (+10 per distinct correct letter) or enter the country name. Completing the word earns 50 points.',
  },
  BORDER_BATTLE: {
    label: 'Border Battle',
    shortDesc: 'Match the geographic country silhouette to one of four national flags.',
    rules: 'Inspect the border outline and pick the correct national flag as fast as possible.',
  },
};

export const ELO_TIER_THRESHOLDS: Array<{ tier: EloTier; minRating: number }> = [
  { tier: 'Champion', minRating: 1900 },
  { tier: 'Diamond', minRating: 1700 },
  { tier: 'Platinum', minRating: 1500 },
  { tier: 'Gold', minRating: 1300 },
  { tier: 'Silver', minRating: 1100 },
  { tier: 'Bronze', minRating: 0 },
];
