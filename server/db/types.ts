import type {
  AiMatchSummary,
  AiPlayerStats,
  BotDifficulty,
  BotPersonality,
} from '../../src/shared/ai-types.js';
import type {
  CountryRankingEntry,
  GameMode,
  LeaderboardEntry,
  MatchHistorySummary,
  MatchState,
  PlayerProfileData,
  PlayerSummary,
} from '../../src/shared/types.js';

export interface AuthUserRecord {
  id: string;
  email: string;
  username: string;
  avatarUrl: string;
  passwordHash?: string;
}

export interface UserEmoteDeckRecord {
  equippedEmotes: string[];
  favoriteEmotes: string[];
  muteEmotes: boolean;
}

export interface UserSettingsInput {
  avatarUrl?: string;
  preferredRegion?: string;
  soundEnabled?: boolean;
  animationsEnabled?: boolean;
  countryIso2?: string;
  countryIso3?: string;
  countryName?: string;
  flagUrl?: string;
}

export interface UserSettingsRecord {
  id: string;
  username: string;
  avatarUrl: string;
  preferredRegion: string;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  countryIso2?: string;
  countryIso3?: string;
  countryName?: string;
  flagUrl?: string;
}

export interface CreateMatchInput {
  id: string;
  mode: GameMode;
  state: MatchState;
  player1Id: string;
  player2Id: string;
}

export interface CreateRoundInput {
  id: string;
  matchId: string;
  roundNumber: number;
  countryIso3: string;
  choicesJson: unknown | null;
  startedAt: string;
  endsAt: string;
}

export interface SaveAnswerInput {
  id: string;
  matchId: string;
  roundId: string;
  playerId: string;
  submittedAnswer: string | null;
  isCorrect: boolean;
  pointsAwarded: number;
  basePoints: number;
  firstBonus: number;
  speedBonus: number;
  responseTimeMs: number | null;
  receivedAt: string;
}

export interface FinalizeMatchInput {
  matchId: string;
  finalState: 'MATCH_COMPLETED' | 'ABANDONED';
  player1Score: number;
  player2Score: number;
  winnerId: string | null;
  isDraw: boolean;
  abandonmentReason: string | null;
  player1RatingAfter: number;
  player2RatingAfter: number;
  player1Delta: number;
  player2Delta: number;
}

export interface DailyChallengeRecord {
  id: string;
  challengeDate: string;
  mode: GameMode;
  countryIso3: string;
  choicesJson: unknown | null;
}

export interface DailyAttemptRecord {
  id: string;
  dailyChallengeId: string;
  playerId: string;
  username?: string;
  avatarUrl?: string;
  submittedAnswer: string | null;
  isCorrect: boolean;
  score: number;
  responseTimeMs: number;
  completedAt: string;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  addresseeId: string;
  status: 'pending' | 'accepted' | 'blocked';
  friendId: string;
  friendUsername: string;
  friendAvatarUrl: string;
  friendRating: number;
  direction: 'incoming' | 'outgoing';
  createdAt: string;
}

export interface MatchDetailRecord {
  ratings: Record<string, { before: number; after: number }>;
  matchId: string;
  mode: GameMode;
  state: MatchState;
  player1: PlayerSummary;
  player2: PlayerSummary;
  player1Score: number;
  player2Score: number;
  winnerId: string | null;
  isDraw: boolean;
  abandonmentReason: string | null;
  startedAt: string | null;
  completedAt: string | null;
  rounds: Array<{
    roundNumber: number;
    countryIso3: string | null;
    completedAt: string | null;
    answers: Array<{
      playerId: string;
      submittedAnswer: string | null;
      isCorrect: boolean;
      pointsAwarded: number;
      basePoints: number;
      firstBonus: number;
      speedBonus: number;
      responseTimeMs: number | null;
    }>;
  }>;
}

export interface DatabaseRepository {
  init(): Promise<void>;
  close(): Promise<void>;
  healthCheck(): Promise<boolean>;

  // Auth & Profiles
  createLocalUser(params: {
    id: string;
    email: string;
    username: string;
    passwordHash: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord>;
  createGuestUser(params: {
    id: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord>;
  ensureExternalUserProfile(params: {
    id: string;
    email: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord>;
  findLocalUserByEmailOrUsername(identifier: string): Promise<AuthUserRecord | null>;
  getPlayerSummary(playerId: string): Promise<PlayerSummary | null>;
  getPlayerProfile(identifier: {
    id?: string;
    username?: string;
  }): Promise<PlayerProfileData | null>;
  getUserSettings(playerId: string): Promise<UserSettingsRecord | null>;
  updateUserSettings(
    playerId: string,
    settings: UserSettingsInput,
  ): Promise<UserSettingsRecord | null>;
  getUserEmoteDeck(playerId: string): Promise<UserEmoteDeckRecord | null>;
  updateUserEmoteDeck(
    playerId: string,
    input: Partial<UserEmoteDeckRecord>,
  ): Promise<UserEmoteDeckRecord | null>;

  // Matches & Rounds
  createMatch(input: CreateMatchInput): Promise<void>;
  updateMatchState(
    matchId: string,
    state: MatchState,
    extra?: { startedAt?: string; completedAt?: string; abandonmentReason?: string },
  ): Promise<void>;
  createMatchRound(input: CreateRoundInput): Promise<void>;
  completeMatchRound(roundId: string, completedAt: string): Promise<void>;
  savePlayerAnswer(input: SaveAnswerInput): Promise<void>;
  finalizeMatchTransactional(input: FinalizeMatchInput): Promise<boolean>;
  getMatchHistory(playerId: string, limit?: number): Promise<MatchHistorySummary[]>;
  getMatchDetail(matchId: string, requesterId: string | null): Promise<MatchDetailRecord | null>;

  // Leaderboards
  getLeaderboard(params: {
    period: 'global' | 'weekly' | 'monthly' | 'friends';
    viewerId?: string;
    limit?: number;
  }): Promise<LeaderboardEntry[]>;
  getCountryRankings(limit?: number): Promise<CountryRankingEntry[]>;
  getPlayerGlobalRank(playerId: string): Promise<number | null>;
  getPlayerCount(): Promise<number>;
  applyDisguisedOnlineMatchStats(input: {
    humanPlayerId: string;
    mode: GameMode;
    humanScore: number;
    didWin: boolean;
    isDraw: boolean;
    ratingAfter: number;
    ratingDelta: number;
  }): Promise<void>;

  // Friendships
  listFriendships(playerId: string): Promise<FriendshipRecord[]>;
  sendFriendRequest(
    requesterId: string,
    targetUsername: string,
  ): Promise<{ ok: boolean; error?: string }>;
  respondFriendRequest(
    playerId: string,
    friendshipId: string,
    action: 'accept' | 'decline' | 'remove',
  ): Promise<{ ok: boolean; error?: string }>;

  // Daily Challenges
  getOrCreateDailyChallenge(input: DailyChallengeRecord): Promise<DailyChallengeRecord>;
  getDailyAttempt(challengeId: string, playerId: string): Promise<DailyAttemptRecord | null>;
  saveDailyAttempt(attempt: DailyAttemptRecord): Promise<void>;
  getDailyLeaderboard(challengeId: string, limit?: number): Promise<DailyAttemptRecord[]>;

  // AI Matches & AI Player Stats (isolated from human competitive Elo)
  saveAiMatchResult(input: {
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
    rounds: AiMatchSummary['rounds'];
    startedAt: string | null;
    completedAt: string;
  }): Promise<void>;
  getAiMatchHistory(playerId: string, limit?: number): Promise<AiMatchSummary[]>;
  getAiPlayerStats(playerId: string): Promise<AiPlayerStats>;
}
