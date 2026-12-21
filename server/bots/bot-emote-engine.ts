import type { BotPersonality } from '../../src/shared/ai-types.js';
import type { BotEmotePersonality } from '../../src/shared/emotes.js';

export function mapBotToEmotePersonality(personality: BotPersonality): BotEmotePersonality {
  switch (personality) {
    case 'SPEEDSTER':
      return 'confident';
    case 'GEOGRAPHY_EXPERT':
      return 'competitive';
    case 'BALANCED':
      return 'friendly';
    case 'CHALLENGER':
      return 'funny';
    case 'BEGINNER':
      return 'funny';
  }
}

export interface BotRoundEmoteContext {
  emotePersonality: BotEmotePersonality;
  humanCorrect: boolean;
  humanResponseTimeMs: number | null;
  botCorrect: boolean;
  isFinalRound: boolean;
  botAheadOnScore: boolean;
  rng?: () => number;
}

/**
 * Selects a genuine event-driven Globi emote for an AI opponent, or null when silent.
 * Never spams randomly; reflects real round outcomes and distinct bot reaction personalities.
 */
export function selectBotEmoteForRoundEvent(
  ctx: BotRoundEmoteContext
): string | null {
  const rng = ctx.rng ?? Math.random;

  // Final round always has high chance of friendly or celebratory closing reaction
  if (ctx.isFinalRound) {
    if (ctx.emotePersonality === 'confident' && ctx.botAheadOnScore) {
      return rng() < 0.75 ? 'atlas_champion' : 'good_game';
    }
    if (ctx.emotePersonality === 'friendly') {
      return 'good_game';
    }
    return rng() < 0.7 ? 'good_game' : 'respect';
  }

  // Human got an impressively fast correct answer (< 4s)
  if (ctx.humanCorrect && ctx.humanResponseTimeMs !== null && ctx.humanResponseTimeMs <= 4000) {
    if (rng() > 0.6) return null;
    switch (ctx.emotePersonality) {
      case 'competitive':
        return rng() < 0.55 ? 'suspicious_globe' : 'how_did_you_know';
      case 'friendly':
        return 'respect';
      case 'confident':
        return 'brain_explosion';
      case 'funny':
        return 'how_did_you_know';
    }
  }

  // Bot missed the round
  if (!ctx.botCorrect) {
    if (rng() > 0.55) return null;
    switch (ctx.emotePersonality) {
      case 'funny':
        return rng() < 0.5 ? 'geography_exe_stopped' : 'geography_tears';
      case 'friendly':
        return 'wrong_country_again';
      case 'competitive':
        return 'i_was_so_close';
      case 'confident':
        return 'my_last_brain_cell';
    }
  }

  // Bot answered right while human missed
  if (ctx.botCorrect && !ctx.humanCorrect) {
    if (rng() > 0.5) return null;
    switch (ctx.emotePersonality) {
      case 'funny':
        return 'cant_stop_laughing';
      case 'confident':
        return rng() < 0.5 ? 'too_easy' : 'geography_genius';
      case 'competitive':
        return 'geography_genius';
      case 'friendly':
        return 'respect';
    }
  }

  return null;
}
