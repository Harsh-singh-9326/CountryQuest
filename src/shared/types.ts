export type GameMode = 'FLAG_ROULETTE' | 'COUNTRY_HANGMAN' | 'BORDER_BATTLE';

export type MatchState =
  | 'WAITING'
  | 'MATCHED'
  | 'READY'
  | 'COUNTDOWN'
  | 'ACTIVE'
  | 'ROUND_COMPLETED'
  | 'MATCH_COMPLETED'
  | 'ABANDONED'
  | 'CANCELLED';

export type EloTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Champion';

export interface CountryRecord {
  id: string;
  iso2: string;
  iso3: string;
  numericCode: string;
  name: string;
  officialName: string;
  region: string;
  subregion: string;
  acceptedNames: string[];
  flagUrl: string;
  centroid: [number, number];
  bbox: [number, number, number, number];
  areaKm2: number;
  eligibleFlagRoulette: boolean;
  eligibleCountryHangman: boolean;
  eligibleBorderBattle: boolean;
  sovereigntyStatus: 'sovereign';
}

export interface SilhouetteGeometry {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: number[][][] | number[][][][];
  bbox: [number, number, number, number];
}

export interface PlayerSummary {
  id: string;
  username: string;
  avatarUrl: string;
  rating: number;
  tier: EloTier;
  wins: number;
  losses: number;
  draws: number;
  ready?: boolean;
  connected?: boolean;
  isGuest?: boolean;
  isAi?: boolean;
  aiDifficulty?: 'easy' | 'medium' | 'hard' | 'expert';
  aiPersonality?: string;
  countryIso2?: string;
  countryIso3?: string;
  countryName?: string;
  flagUrl?: string;
}

export interface BorderBattleChoice {
  choiceId: string;
  flagUrl: string;
}

export interface HangmanBoardState {
  maskedCharacters: string[];
  guessedLetters: string[];
  correctLetters: string[];
  incorrectLetters: string[];
  completed: boolean;
  solvedByFullName: boolean;
  pointsEarned: number;
}

export type RoundChallengeClientPayload =
  | {
      mode: 'FLAG_ROULETTE';
      roundId: string;
      roundNumber: number;
      totalRounds: number;
      flagUrl: string;
      durationMs: number;
      startedAt: number;
      endsAt: number;
    }
  | {
      mode: 'COUNTRY_HANGMAN';
      roundId: string;
      roundNumber: number;
      totalRounds: number;
      pattern: string[];
      wordLengths: number[];
      board: HangmanBoardState;
      durationMs: number;
      startedAt: number;
      endsAt: number;
    }
  | {
      mode: 'BORDER_BATTLE';
      roundId: string;
      roundNumber: number;
      totalRounds: number;
      silhouette: SilhouetteGeometry;
      choices: BorderBattleChoice[];
      durationMs: number;
      startedAt: number;
      endsAt: number;
    };

export interface PlayerRoundResult {
  playerId: string;
  username: string;
  submitted: boolean;
  isCorrect: boolean;
  pointsAwarded: number;
  basePoints: number;
  firstBonus: number;
  speedBonus: number;
  responseTimeMs: number | null;
  submittedAnswerLabel: string | null;
  submittedChoiceId?: string | null;
}

export interface RoundEndPayload {
  matchId: string;
  roundId: string;
  roundNumber: number;
  mode: GameMode;
  correctCountry: {
    iso3: string;
    iso2: string;
    name: string;
    flagUrl: string;
    centroid: [number, number];
  };
  correctChoiceId?: string;
  roundWinnerId?: string | null;
  playerResults: Record<string, PlayerRoundResult>;
  scores: Record<string, number>;
  nextRoundStartsAt: number | null;
}

export interface MatchPlayerFinalStats {
  playerId: string;
  username: string;
  avatarUrl: string;
  totalScore: number;
  correctCount: number;
  accuracyPercent: number;
  avgResponseTimeMs: number | null;
  cumulativeCorrectTimeMs: number;
  ratingBefore: number;
  ratingAfter: number;
  ratingDelta: number;
  tierAfter: EloTier;
  leaderboardPosition: number | null;
  isAi?: boolean;
  flagUrl?: string;
  countryName?: string;
}

export interface MatchEndPayload {
  matchId: string;
  mode: GameMode;
  state: 'MATCH_COMPLETED' | 'ABANDONED';
  isAiMatch?: boolean;
  isDraw: boolean;
  winnerId: string | null;
  loserId: string | null;
  abandonmentReason?: 'disconnect_timeout' | 'forfeit' | null;
  players: Record<string, MatchPlayerFinalStats>;
  rounds: RoundEndPayload[];
  completedAt: string;
}

export interface ActiveMatchSnapshot {
  readyDeadlineAt?: number;
  ownAnswer?: string;
  matchId: string;
  state: MatchState;
  mode: GameMode;
  isAiMatch?: boolean;
  players: PlayerSummary[];
  scores: Record<string, number>;
  currentRoundNumber: number;
  totalRounds: number;
  round: RoundChallengeClientPayload | null;
  submittedPlayerIds: string[];
  opponentDisconnected: boolean;
  reconnectGraceEndsAt: number | null;
  countdownEndsAt: number | null;
  completedRounds: RoundEndPayload[];
  finalResult: MatchEndPayload | null;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  username: string;
  avatarUrl: string;
  rating: number;
  tier: EloTier;
  wins: number;
  losses: number;
  draws: number;
  totalMatches: number;
  winRate: number;
  periodScore?: number;
  flagUrl?: string;
  countryName?: string;
}

export interface CountryRankingEntry {
  rank: number;
  countryIso2: string;
  countryIso3?: string;
  countryName: string;
  flagUrl: string;
  playerCount: number;
  avgRating: number;
  topRating: number;
  totalWins: number;
  totalMatches: number;
  winRate: number;
  accuracyRate: number;
}

export interface PlayerProfileData {
  id: string;
  username: string;
  avatarUrl: string;
  countryIso2?: string;
  countryName?: string;
  flagUrl?: string;
  isGuest?: boolean;
  createdAt: string;
  rating: number;
  tier: EloTier;
  globalRank: number | null;
  wins: number;
  losses: number;
  draws: number;
  totalMatches: number;
  winPercentage: number;
  highestScore: number;
  currentWinStreak: number;
  bestWinStreak: number;
  favoriteGameMode: GameMode | null;
  weeklyScore: number;
  monthlyScore: number;
  ratingHistory: Array<{
    rating: number;
    delta: number;
    matchId: string | null;
    recordedAt: string;
  }>;
}

export interface MatchHistorySummary {
  matchId: string;
  mode: GameMode;
  state: MatchState;
  playedAt: string;
  opponent: {
    id: string;
    username: string;
    avatarUrl: string;
    rating: number;
  };
  myScore: number;
  opponentScore: number;
  myCorrect: number;
  opponentCorrect: number;
  outcome: 'WIN' | 'LOSS' | 'DRAW' | 'ABANDONED';
  ratingDelta: number;
  accuracyPercent: number;
}
