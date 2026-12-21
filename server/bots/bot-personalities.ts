import type {
  BotDifficulty,
  BotPersonality,
  BotPersonalityProfile,
} from '../../src/shared/ai-types.js';
import type { GameMode } from '../../src/shared/types.js';
import { getBotConfig } from './bot-config.js';
import { getDifficultyProfile } from './bot-difficulty.js';

export const BOT_PERSONALITIES: readonly BotPersonality[] = [
  'SPEEDSTER',
  'GEOGRAPHY_EXPERT',
  'BALANCED',
  'CHALLENGER',
  'BEGINNER',
] as const;

export function getPersonalityProfile(
  personality: BotPersonality
): BotPersonalityProfile {
  const cfg = getBotConfig();
  return cfg.personalities[personality];
}

/**
 * Calibrates final probability of a correct answer given difficulty, personality, and game mode.
 * Never returns 1.0 so bots are never intentionally unbeatable.
 */
export function computeCalibratedAccuracy(params: {
  difficulty: BotDifficulty;
  personality: BotPersonality;
  mode: GameMode;
  countryAreaKm2?: number;
  rng?: () => number;
}): number {
  const rng = params.rng ?? Math.random;
  const diff = getDifficultyProfile(params.difficulty);
  const pers = getPersonalityProfile(params.personality);

  const base =
    diff.targetAccuracyMin +
    rng() * (diff.targetAccuracyMax - diff.targetAccuracyMin);

  let modeMod = 0;
  if (params.mode === 'FLAG_ROULETTE') modeMod = pers.flagSkillOffset;
  if (params.mode === 'BORDER_BATTLE') modeMod = pers.borderSkillOffset;

  // Slightly smaller/less-common countries reduce accuracy slightly unless Geography Expert
  let areaMod = 0;
  if (params.countryAreaKm2 !== undefined && params.countryAreaKm2 < 30_000) {
    areaMod = params.personality === 'GEOGRAPHY_EXPERT' ? -0.02 : -0.05;
  }

  const combined = base + pers.accuracyOffset + modeMod + areaMod;
  return Math.max(0.25, Math.min(0.96, combined));
}

/**
 * Samples a natural backend response delay in milliseconds within difficulty & personality bounds,
 * strictly capped under ROUND_DURATION_MS so valid answers never exceed the server deadline.
 */
export function sampleNaturalResponseDelayMs(params: {
  difficulty: BotDifficulty;
  personality: BotPersonality;
  maxAllowedMs?: number;
  rng?: () => number;
}): number {
  const rng = params.rng ?? Math.random;
  const diff = getDifficultyProfile(params.difficulty);
  const pers = getPersonalityProfile(params.personality);
  const maxCap = params.maxAllowedMs ?? 19_000;

  // Triangular-like sample (average of two uniforms) for natural human-like reaction distribution
  const u = (rng() + rng()) / 2;
  const raw =
    diff.responseMinMs + u * (diff.responseMaxMs - diff.responseMinMs);
  const scaled = Math.round(raw * pers.speedMultiplier);

  return Math.max(950, Math.min(maxCap, scaled));
}
