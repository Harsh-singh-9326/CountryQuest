import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DEFAULT_EQUIPPED_EMOTES } from '../../src/shared/emotes.js';
import { getEloTier } from '../../src/shared/elo.js';
import type {
  AiMatchSummary,
  AiPlayerStats,
  BotDifficulty,
  BotPersonality,
} from '../../src/shared/ai-types.js';
import type {
  GameMode,
  LeaderboardEntry,
  MatchHistorySummary,
  MatchState,
  PlayerProfileData,
  PlayerSummary,
} from '../../src/shared/types.js';
import { getUtcPeriodKeys } from './sqlite-adapter.js';
import type {
  AuthUserRecord,
  CreateMatchInput,
  CreateRoundInput,
  DailyAttemptRecord,
  DailyChallengeRecord,
  DatabaseRepository,
  FinalizeMatchInput,
  FriendshipRecord,
  MatchDetailRecord,
  SaveAnswerInput,
  UserEmoteDeckRecord,
  UserSettingsInput,
  UserSettingsRecord,
} from './types.js';

interface StoredProfile {
  id: string;
  email: string;
  username: string;
  passwordHash?: string;
  avatarUrl: string;
  countryIso2?: string;
  countryIso3?: string;
  countryName?: string;
  flagUrl?: string;
  isGuest: boolean;
  preferredRegion: string;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  equippedEmotes: string[];
  favoriteEmotes: string[];
  muteEmotes: boolean;
  rating: number;
  weeklyScore: number;
  monthlyScore: number;
  weeklyKey: string;
  monthlyKey: string;
  wins: number;
  losses: number;
  draws: number;
  totalMatches: number;
  highestScore: number;
  currentWinStreak: number;
  bestWinStreak: number;
  modeCounts: Record<GameMode, number>;
  ratingHistory: Array<{ rating: number; delta: number; matchId: string | null; recordedAt: string }>;
  createdAt: string;
}

interface StoredState {
  profiles: Record<string, StoredProfile>;
  matches: Record<string, {
    id: string;
    mode: GameMode;
    state: MatchState;
    player1Id: string;
    player2Id: string;
    player1Score: number;
    player2Score: number;
    winnerId: string | null;
    isDraw: boolean;
    abandonmentReason: string | null;
    ratingApplied: boolean;
    startedAt: string | null;
    completedAt: string | null;
    createdAt: string;
    rounds: Array<{
      id: string;
      roundNumber: number;
      countryIso3: string;
      completedAt: string | null;
      answers: SaveAnswerInput[];
    }>;
  }>;
  aiMatches: AiMatchSummary[];
  aiStats: Record<string, AiPlayerStats>;
  dailyChallenges: Record<string, DailyChallengeRecord>;
  dailyAttempts: DailyAttemptRecord[];
  friendships: Array<{
    id: string;
    requesterId: string;
    addresseeId: string;
    status: 'pending' | 'accepted' | 'blocked';
    createdAt: string;
  }>;
}

/**
 * Pure-JS persistent fallback repository used automatically when DATABASE_URL is unset
 * and Node <22.5 lacks built-in `node:sqlite`.
 */
export class JsonFileAdapter implements DatabaseRepository {
  private filePath: string;
  private state: StoredState = {
    profiles: {},
    matches: {},
    aiMatches: [],
    aiStats: {},
    dailyChallenges: {},
    dailyAttempts: [],
    friendships: [],
  };

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  async init(): Promise<void> {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      if (fs.existsSync(this.filePath)) {
        this.state = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as StoredState;
      } else {
        this.persist();
      }
    } catch {
      this.filePath = path.join(os.tmpdir(), 'country-clash-store.json');
      if (fs.existsSync(this.filePath)) {
        this.state = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as StoredState;
      } else {
        this.persist();
      }
    }
  }

  private persist(): void {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.state), 'utf8');
    } catch {
      // Best effort if disk constrained
    }
  }

  async close(): Promise<void> {
    this.persist();
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }

  private makeProfile(params: {
    id: string;
    email: string;
    username: string;
    passwordHash?: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
    isGuest: boolean;
  }): StoredProfile {
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const now = new Date().toISOString();
    return {
      id: params.id,
      email: params.email.toLowerCase(),
      username: params.username,
      passwordHash: params.passwordHash,
      avatarUrl: params.avatarUrl || '/avatars/globe.svg',
      countryIso2: params.countryIso2,
      countryIso3: params.countryIso3,
      countryName: params.countryName,
      flagUrl: params.flagUrl,
      isGuest: params.isGuest,
      preferredRegion: 'global',
      soundEnabled: true,
      animationsEnabled: true,
      equippedEmotes: [...DEFAULT_EQUIPPED_EMOTES],
      favoriteEmotes: [],
      muteEmotes: false,
      rating: 1000,
      weeklyScore: 0,
      monthlyScore: 0,
      weeklyKey: weekKey,
      monthlyKey: monthKey,
      wins: 0,
      losses: 0,
      draws: 0,
      totalMatches: 0,
      highestScore: 0,
      currentWinStreak: 0,
      bestWinStreak: 0,
      modeCounts: { FLAG_ROULETTE: 0, COUNTRY_HANGMAN: 0, BORDER_BATTLE: 0 },
      ratingHistory: [],
      createdAt: now,
    };
  }

  async createLocalUser(params: {
    id: string;
    email: string;
    username: string;
    passwordHash: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const p = this.makeProfile({ ...params, isGuest: false });
    this.state.profiles[p.id] = p;
    this.persist();
    return { id: p.id, email: p.email, username: p.username, avatarUrl: p.avatarUrl };
  }

  async createGuestUser(params: {
    id: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const p = this.makeProfile({
      ...params,
      email: `${params.id}@guest.local`,
      isGuest: true,
    });
    this.state.profiles[p.id] = p;
    this.persist();
    return { id: p.id, email: p.email, username: p.username, avatarUrl: p.avatarUrl };
  }

  async ensureExternalUserProfile(params: {
    id: string;
    email: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const existing = this.state.profiles[params.id];
    if (existing) {
      return {
        id: existing.id,
        email: existing.email,
        username: existing.username,
        avatarUrl: existing.avatarUrl,
      };
    }
    return this.createLocalUser({ ...params, passwordHash: '' });
  }

  async findLocalUserByEmailOrUsername(identifier: string): Promise<AuthUserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    const p = Object.values(this.state.profiles).find(
      (u) => !u.isGuest && (u.email.toLowerCase() === norm || u.username.toLowerCase() === norm)
    );
    if (!p) return null;
    return {
      id: p.id,
      email: p.email,
      username: p.username,
      avatarUrl: p.avatarUrl,
      passwordHash: p.passwordHash,
    };
  }

  async getPlayerSummary(playerId: string): Promise<PlayerSummary | null> {
    const p = this.state.profiles[playerId];
    if (!p) return null;
    return {
      id: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      countryIso2: p.countryIso2,
      countryIso3: p.countryIso3,
      countryName: p.countryName,
      flagUrl: p.flagUrl,
      isGuest: p.isGuest,
      rating: p.rating,
      tier: getEloTier(p.rating),
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
    };
  }

  async getPlayerProfile(identifier: { id?: string; username?: string }): Promise<PlayerProfileData | null> {
    const p = identifier.id
      ? this.state.profiles[identifier.id]
      : Object.values(this.state.profiles).find(
          (u) => u.username.toLowerCase() === (identifier.username ?? '').toLowerCase()
        );
    if (!p) return null;
    const rank = await this.getPlayerGlobalRank(p.id);
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const sortedModes = (Object.entries(p.modeCounts) as Array<[GameMode, number]>).sort(
      (a, b) => b[1] - a[1]
    );
    return {
      id: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      countryIso2: p.countryIso2,
      countryName: p.countryName,
      flagUrl: p.flagUrl,
      isGuest: p.isGuest,
      createdAt: p.createdAt,
      rating: p.rating,
      tier: getEloTier(p.rating),
      globalRank: rank,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      totalMatches: p.totalMatches,
      winPercentage: p.totalMatches > 0 ? Math.round((p.wins / p.totalMatches) * 1000) / 10 : 0,
      highestScore: p.highestScore,
      currentWinStreak: p.currentWinStreak,
      bestWinStreak: p.bestWinStreak,
      favoriteGameMode: sortedModes[0][1] > 0 ? sortedModes[0][0] : null,
      weeklyScore: p.weeklyKey === weekKey ? p.weeklyScore : 0,
      monthlyScore: p.monthlyKey === monthKey ? p.monthlyScore : 0,
      ratingHistory: p.ratingHistory.slice(-20),
    };
  }

  async getUserSettings(playerId: string): Promise<UserSettingsRecord | null> {
    const p = this.state.profiles[playerId];
    if (!p) return null;
    return {
      id: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      countryIso2: p.countryIso2,
      countryIso3: p.countryIso3,
      countryName: p.countryName,
      flagUrl: p.flagUrl,
      preferredRegion: p.preferredRegion,
      soundEnabled: p.soundEnabled,
      animationsEnabled: p.animationsEnabled,
    };
  }

  async updateUserSettings(playerId: string, settings: UserSettingsInput): Promise<UserSettingsRecord | null> {
    const p = this.state.profiles[playerId];
    if (!p) return null;
    Object.assign(p, settings);
    this.persist();
    return this.getUserSettings(playerId);
  }

  async getUserEmoteDeck(playerId: string): Promise<UserEmoteDeckRecord | null> {
    const p = this.state.profiles[playerId];
    if (!p) return null;
    return {
      equippedEmotes: p.equippedEmotes,
      favoriteEmotes: p.favoriteEmotes,
      muteEmotes: p.muteEmotes,
    };
  }

  async updateUserEmoteDeck(playerId: string, input: Partial<UserEmoteDeckRecord>): Promise<UserEmoteDeckRecord | null> {
    const p = this.state.profiles[playerId];
    if (!p) return null;
    if (input.equippedEmotes) p.equippedEmotes = input.equippedEmotes;
    if (input.favoriteEmotes) p.favoriteEmotes = input.favoriteEmotes;
    if (input.muteEmotes !== undefined) p.muteEmotes = input.muteEmotes;
    this.persist();
    return this.getUserEmoteDeck(playerId);
  }

  async createMatch(input: CreateMatchInput): Promise<void> {
    this.state.matches[input.id] = {
      ...input,
      player1Score: 0,
      player2Score: 0,
      winnerId: null,
      isDraw: false,
      abandonmentReason: null,
      ratingApplied: false,
      startedAt: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
      rounds: [],
    };
    this.persist();
  }

  async updateMatchState(matchId: string, state: MatchState, extra?: { startedAt?: string; completedAt?: string; abandonmentReason?: string }): Promise<void> {
    const m = this.state.matches[matchId];
    if (!m) return;
    m.state = state;
    if (extra?.startedAt) m.startedAt = extra.startedAt;
    if (extra?.completedAt) m.completedAt = extra.completedAt;
    if (extra?.abandonmentReason) m.abandonmentReason = extra.abandonmentReason;
    this.persist();
  }

  async createMatchRound(input: CreateRoundInput): Promise<void> {
    const m = this.state.matches[input.matchId];
    if (!m) return;
    if (!m.rounds.some((r) => r.roundNumber === input.roundNumber)) {
      m.rounds.push({
        id: input.id,
        roundNumber: input.roundNumber,
        countryIso3: input.countryIso3,
        completedAt: null,
        answers: [],
      });
      this.persist();
    }
  }

  async completeMatchRound(roundId: string, completedAt: string): Promise<void> {
    for (const m of Object.values(this.state.matches)) {
      const r = m.rounds.find((x) => x.id === roundId);
      if (r) {
        r.completedAt = completedAt;
        this.persist();
        return;
      }
    }
  }

  async savePlayerAnswer(input: SaveAnswerInput): Promise<void> {
    const m = this.state.matches[input.matchId];
    const r = m?.rounds.find((x) => x.id === input.roundId);
    if (r && !r.answers.some((a) => a.playerId === input.playerId)) {
      r.answers.push(input);
      this.persist();
    }
  }

  async finalizeMatchTransactional(input: FinalizeMatchInput): Promise<boolean> {
    const m = this.state.matches[input.matchId];
    if (!m || m.ratingApplied) return false;
    m.state = input.finalState;
    m.player1Score = input.player1Score;
    m.player2Score = input.player2Score;
    m.winnerId = input.winnerId;
    m.isDraw = input.isDraw;
    m.abandonmentReason = input.abandonmentReason;
    m.ratingApplied = true;
    m.completedAt = new Date().toISOString();

    const { weekKey, monthKey } = getUtcPeriodKeys();
    const applyPlayer = (id: string, score: number, rAfter: number, delta: number) => {
      const p = this.state.profiles[id];
      if (!p) return;
      p.rating = rAfter;
      p.weeklyScore = (p.weeklyKey === weekKey ? p.weeklyScore : 0) + score;
      p.monthlyScore = (p.monthlyKey === monthKey ? p.monthlyScore : 0) + score;
      p.weeklyKey = weekKey;
      p.monthlyKey = monthKey;
      p.ratingHistory.push({
        rating: rAfter,
        delta,
        matchId: input.matchId,
        recordedAt: m.completedAt!,
      });
      p.totalMatches += 1;
      const won = !input.isDraw && input.winnerId === id;
      const lost = !input.isDraw && input.winnerId !== null && input.winnerId !== id;
      if (won) {
        p.wins += 1;
        p.currentWinStreak += 1;
        p.bestWinStreak = Math.max(p.bestWinStreak, p.currentWinStreak);
      } else {
        if (lost) p.losses += 1;
        else if (input.isDraw) p.draws += 1;
        p.currentWinStreak = 0;
      }
      p.highestScore = Math.max(p.highestScore, score);
      p.modeCounts[m.mode] = (p.modeCounts[m.mode] ?? 0) + 1;
    };

    applyPlayer(m.player1Id, input.player1Score, input.player1RatingAfter, input.player1Delta);
    applyPlayer(m.player2Id, input.player2Score, input.player2RatingAfter, input.player2Delta);
    this.persist();
    return true;
  }

  async getMatchHistory(playerId: string, limit = 25): Promise<MatchHistorySummary[]> {
    return Object.values(this.state.matches)
      .filter(
        (m) =>
          (m.player1Id === playerId || m.player2Id === playerId) &&
          (m.state === 'MATCH_COMPLETED' || m.state === 'ABANDONED')
      )
      .sort((a, b) => (b.completedAt ?? b.createdAt).localeCompare(a.completedAt ?? a.createdAt))
      .slice(0, limit)
      .map((m) => {
        const isP1 = m.player1Id === playerId;
        const oppId = isP1 ? m.player2Id : m.player1Id;
        const opp = this.state.profiles[oppId];
        const correct = m.rounds.filter((r) =>
          r.answers.some((a) => a.playerId === playerId && a.isCorrect)
        ).length;
        let outcome: 'WIN' | 'LOSS' | 'DRAW' | 'ABANDONED' = 'LOSS';
        if (m.isDraw) outcome = 'DRAW';
        else if (m.winnerId === playerId) outcome = 'WIN';
        else if (m.state === 'ABANDONED' && !m.winnerId) outcome = 'ABANDONED';
        return {
          matchId: m.id,
          mode: m.mode,
          state: m.state,
          playedAt: m.completedAt ?? m.createdAt,
          opponent: {
            id: oppId,
            username: opp?.username ?? 'Unknown',
            avatarUrl: opp?.avatarUrl ?? '/avatars/globe.svg',
            rating: opp?.rating ?? 1000,
          },
          myScore: isP1 ? m.player1Score : m.player2Score,
          opponentScore: isP1 ? m.player2Score : m.player1Score,
          outcome,
          ratingDelta: 0,
          accuracyPercent: Math.round((correct / 5) * 100),
        };
      });
  }

  async getMatchDetail(matchId: string, requesterId: string | null): Promise<MatchDetailRecord | null> {
    const m = this.state.matches[matchId];
    if (!m) return null;
    const isFinished = m.state === 'MATCH_COMPLETED' || m.state === 'ABANDONED';
    if (!isFinished && requesterId !== m.player1Id && requesterId !== m.player2Id) return null;
    const p1 = await this.getPlayerSummary(m.player1Id);
    const p2 = await this.getPlayerSummary(m.player2Id);
    if (!p1 || !p2) return null;
    return {
      matchId: m.id,
      mode: m.mode,
      state: m.state,
      player1: p1,
      player2: p2,
      player1Score: m.player1Score,
      player2Score: m.player2Score,
      winnerId: m.winnerId,
      isDraw: m.isDraw,
      abandonmentReason: m.abandonmentReason,
      startedAt: m.startedAt,
      completedAt: m.completedAt,
      rounds: m.rounds.map((r) => ({
        roundNumber: r.roundNumber,
        countryIso3: r.completedAt || isFinished ? r.countryIso3 : null,
        completedAt: r.completedAt,
        answers: r.completedAt || isFinished ? r.answers : [],
      })),
    };
  }

  async getLeaderboard(params: { period: 'global' | 'weekly' | 'monthly' | 'friends'; viewerId?: string; limit?: number }): Promise<LeaderboardEntry[]> {
    const all = Object.values(this.state.profiles);
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const sorted = [...all].sort((a, b) => {
      if (params.period === 'weekly') {
        const sa = a.weeklyKey === weekKey ? a.weeklyScore : 0;
        const sb = b.weeklyKey === weekKey ? b.weeklyScore : 0;
        if (sb !== sa) return sb - sa;
      } else if (params.period === 'monthly') {
        const sa = a.monthlyKey === monthKey ? a.monthlyScore : 0;
        const sb = b.monthlyKey === monthKey ? b.monthlyScore : 0;
        if (sb !== sa) return sb - sa;
      }
      return b.rating - a.rating;
    });
    return sorted.slice(0, params.limit ?? 50).map((p, idx) => ({
      rank: idx + 1,
      playerId: p.id,
      username: p.username,
      avatarUrl: p.avatarUrl,
      flagUrl: p.flagUrl,
      countryName: p.countryName,
      rating: p.rating,
      tier: getEloTier(p.rating),
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      totalMatches: p.totalMatches,
      winRate: p.totalMatches > 0 ? Math.round((p.wins / p.totalMatches) * 1000) / 10 : 0,
      periodScore:
        params.period === 'weekly'
          ? p.weeklyKey === weekKey ? p.weeklyScore : 0
          : params.period === 'monthly'
          ? p.monthlyKey === monthKey ? p.monthlyScore : 0
          : undefined,
    }));
  }

  async getPlayerGlobalRank(playerId: string): Promise<number | null> {
    const target = this.state.profiles[playerId];
    if (!target) return null;
    const higher = Object.values(this.state.profiles).filter((p) => p.rating > target.rating).length;
    return higher + 1;
  }

  async listFriendships(playerId: string): Promise<FriendshipRecord[]> {
    return this.state.friendships
      .filter((f) => f.requesterId === playerId || f.addresseeId === playerId)
      .map((f) => {
        const friendId = f.requesterId === playerId ? f.addresseeId : f.requesterId;
        const fp = this.state.profiles[friendId];
        return {
          id: f.id,
          requesterId: f.requesterId,
          addresseeId: f.addresseeId,
          status: f.status,
          friendId,
          friendUsername: fp?.username ?? 'Player',
          friendAvatarUrl: fp?.avatarUrl ?? '/avatars/globe.svg',
          friendRating: fp?.rating ?? 1000,
          direction: f.requesterId === playerId ? 'outgoing' : 'incoming',
          createdAt: f.createdAt,
        };
      });
  }

  async sendFriendRequest(requesterId: string, targetUsername: string): Promise<{ ok: boolean; error?: string }> {
    const target = Object.values(this.state.profiles).find(
      (p) => p.username.toLowerCase() === targetUsername.trim().toLowerCase()
    );
    if (!target) return { ok: false, error: 'Player username not found' };
    if (target.id === requesterId) return { ok: false, error: 'Cannot add yourself' };
    this.state.friendships.push({
      id: crypto.randomUUID(),
      requesterId,
      addresseeId: target.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    this.persist();
    return { ok: true };
  }

  async respondFriendRequest(playerId: string, friendshipId: string, action: 'accept' | 'decline' | 'remove'): Promise<{ ok: boolean; error?: string }> {
    const idx = this.state.friendships.findIndex((f) => f.id === friendshipId);
    if (idx === -1) return { ok: false, error: 'Not found' };
    if (action === 'accept') {
      this.state.friendships[idx].status = 'accepted';
    } else {
      this.state.friendships.splice(idx, 1);
    }
    this.persist();
    return { ok: true };
  }

  async getOrCreateDailyChallenge(input: DailyChallengeRecord): Promise<DailyChallengeRecord> {
    if (!this.state.dailyChallenges[input.challengeDate]) {
      this.state.dailyChallenges[input.challengeDate] = input;
      this.persist();
    }
    return this.state.dailyChallenges[input.challengeDate];
  }

  async getDailyAttempt(challengeId: string, playerId: string): Promise<DailyAttemptRecord | null> {
    return (
      this.state.dailyAttempts.find(
        (a) => a.dailyChallengeId === challengeId && a.playerId === playerId
      ) ?? null
    );
  }

  async saveDailyAttempt(attempt: DailyAttemptRecord): Promise<void> {
    this.state.dailyAttempts.push(attempt);
    this.persist();
  }

  async getDailyLeaderboard(challengeId: string, limit = 25): Promise<DailyAttemptRecord[]> {
    return this.state.dailyAttempts
      .filter((a) => a.dailyChallengeId === challengeId)
      .sort((a, b) => b.score - a.score || a.responseTimeMs - b.responseTimeMs)
      .slice(0, limit)
      .map((a) => ({
        ...a,
        username: this.state.profiles[a.playerId]?.username ?? 'Player',
        avatarUrl: this.state.profiles[a.playerId]?.avatarUrl ?? '/avatars/globe.svg',
      }));
  }

  async saveAiMatchResult(input: {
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
  }): Promise<void> {
    this.state.aiMatches.unshift({ ...input, playedAt: input.completedAt });
    const prev = this.state.aiStats[input.humanPlayerId] ?? {
      playerId: input.humanPlayerId,
      matchesPlayed: 0,
      wins: 0,
      losses: 0,
      draws: 0,
      highestScore: 0,
    };
    prev.matchesPlayed += 1;
    if (input.winnerType === 'human') prev.wins += 1;
    if (input.winnerType === 'bot') prev.losses += 1;
    if (input.winnerType === 'draw') prev.draws += 1;
    prev.highestScore = Math.max(prev.highestScore, input.humanScore);
    this.state.aiStats[input.humanPlayerId] = prev;
    this.persist();
  }

  async getAiMatchHistory(playerId: string, limit = 30): Promise<AiMatchSummary[]> {
    return this.state.aiMatches
      .filter((m) => m.humanPlayerId === playerId)
      .slice(0, limit);
  }

  async getAiPlayerStats(playerId: string): Promise<AiPlayerStats> {
    return (
      this.state.aiStats[playerId] ?? {
        playerId,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        highestScore: 0,
      }
    );
  }
}
