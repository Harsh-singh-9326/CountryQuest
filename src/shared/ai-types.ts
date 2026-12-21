import type { GameMode } from './types.js';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'expert';

export type BotPersonality =
  | 'SPEEDSTER'
  | 'GEOGRAPHY_EXPERT'
  | 'BALANCED'
  | 'CHALLENGER'
  | 'BEGINNER';

export type BotCountrySelectionMode = 'auto_weighted' | 'random' | 'manual';

export interface BotCountryRecord {
  iso3: string;
  iso2: string;
  name: string;
  flagUrl: string;
  region: string;
}

export interface BotPersonalityProfile {
  key: BotPersonality;
  label: string;
  description: string;
  speedMultiplier: number; // < 1 faster, > 1 slower
  accuracyOffset: number; // additive modifier to difficulty base accuracy
  flagSkillOffset: number;
  borderSkillOffset: number;
  hangmanSolveThreshold: number; // fraction of letters revealed before attempting solve
  riskFactor: number; // 0..1 tendency to guess early or make unexpected errors
}

export interface BotDifficultyProfile {
  key: BotDifficulty;
  label: string;
  targetAccuracyMin: number;
  targetAccuracyMax: number;
  responseMinMs: number;
  responseMaxMs: number;
  timeoutProbability: number;
  hangmanStepMinMs: number;
  hangmanStepMaxMs: number;
  hangmanNoiseProbability: number;
}

export interface BotIdentity {
  id: string;
  username: string;
  avatarUrl: string;
  countryIso3: string;
  countryIso2: string;
  countryName: string;
  flagUrl: string;
  difficulty: BotDifficulty;
  personality: BotPersonality;
  responseSpeedProfile: {
    minMs: number;
    maxMs: number;
    label: string;
  };
  accuracyProfile: {
    targetMin: number;
    targetMax: number;
    label: string;
  };
  stats: {
    matchesPlayed: number;
    wins: number;
    losses: number;
    favoriteMode: GameMode;
  };
  isAi: true;
}

export interface AiMatchSummary {
  id: string;
  humanPlayerId: string;
  botId: string;
  botUsername: string;
  botAvatarUrl: string;
  botCountryIso3: string;
  botCountryName: string;
  botFlagUrl: string;
  botDifficulty: BotDifficulty;
  botPersonality: BotPersonality;
  mode: GameMode;
  state: 'MATCH_COMPLETED' | 'ABANDONED';
  humanScore: number;
  botScore: number;
  winnerType: 'human' | 'bot' | 'draw' | 'abandoned';
  humanAccuracy: number;
  botAccuracy: number;
  rounds: Array<{
    roundNumber: number;
    countryName: string;
    countryIso3: string;
    flagUrl: string;
    humanCorrect: boolean;
    humanPoints: number;
    humanResponseTimeMs: number | null;
    botCorrect: boolean;
    botPoints: number;
    botResponseTimeMs: number | null;
  }>;
  playedAt: string;
}

export interface AiPlayerStats {
  playerId: string;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  highestScore: number;
}
