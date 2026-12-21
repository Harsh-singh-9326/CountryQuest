import type { BotDifficulty, BotDifficultyProfile } from '../../src/shared/ai-types.js';
import { getBotConfig } from './bot-config.js';

export const BOT_DIFFICULTIES: readonly BotDifficulty[] = [
  'easy',
  'medium',
  'hard',
  'expert',
] as const;

export function getDifficultyProfile(difficulty: BotDifficulty): BotDifficultyProfile {
  const cfg = getBotConfig();
  return cfg.difficulties[difficulty];
}

export function sampleBaseAccuracy(
  difficulty: BotDifficulty,
  rng: () => number = Math.random
): number {
  const profile = getDifficultyProfile(difficulty);
  return (
    profile.targetAccuracyMin +
    rng() * (profile.targetAccuracyMax - profile.targetAccuracyMin)
  );
}
