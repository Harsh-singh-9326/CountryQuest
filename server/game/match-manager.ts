import crypto from 'node:crypto';
import type { Server } from 'socket.io';
import type Redis from 'ioredis';
import {
  COUNTDOWN_DURATION_MS,
  EARLY_ROUND_INTERMISSION_MS,
  FIRST_SUBMIT_REMAINING_CAP_MS,
  GAME_MODES,
  MATCH_ROUNDS_COUNT,
  READY_TIMEOUT_MS,
  RECONNECT_GRACE_MS,
  AI_RECONNECT_GRACE_MS,
  ROUND_DURATION_MS,
  ROUND_INTERMISSION_MS,
} from '../../src/shared/constants.js';
import {
  applyHangmanLetterGuess,
  buildHangmanPattern,
  createInitialHangmanBoard,
  isCountryNameMatch,
  revealFullHangmanBoard,
} from '../../src/shared/country-matching.js';
import { calculateEloUpdate, getEloTier } from '../../src/shared/elo.js';
import type { ClientToServerEvents, ServerToClientEvents } from '../../src/shared/events.js';
import {
  calculateHangmanCompletionBonus,
  calculateStandardRoundScore,
  determineFirstCorrectPlayer,
  resolveMatchWinner,
  resolveRoundWinner,
} from '../../src/shared/scoring.js';
import {
  assertMatchStateTransition,
  isTerminalMatchState,
} from '../../src/shared/state-machine.js';
import type { BotDifficulty, BotIdentity } from '../../src/shared/ai-types.js';
import type {
  ActiveMatchSnapshot,
  GameMode,
  HangmanBoardState,
  MatchEndPayload,
  MatchPlayerFinalStats,
  MatchState,
  PlayerRoundResult,
  PlayerSummary,
  RoundChallengeClientPayload,
  RoundEndPayload,
} from '../../src/shared/types.js';
import { EMOTE_COOLDOWN_MS, getEmoteById } from '../../src/shared/emotes.js';
import { mapBotToEmotePersonality, selectBotEmoteForRoundEvent } from '../bots/bot-emote-engine.js';
import { BotResponseEngine } from '../bots/bot-response-engine.js';
import { getDb } from '../db/index.js';
import { getSilhouetteByIso3, challengeFlag, getCountryByIso3 } from '../geo/country-store.js';
import { logger } from '../logger.js';

import {
  newMatch,
  type ActiveMatch,
  type InternalRound,
  type InternalHangmanState,
} from './match-state.js';
const BOT_DISPLAY_RATING: Record<BotDifficulty, number> = {
  easy: 850,
  medium: 1050,
  hard: 1350,
  expert: 1650,
};

export class MatchManager {
  private io: Server<ClientToServerEvents, ServerToClientEvents>;
  private redis: Redis | null;
  private botEngine = new BotResponseEngine();
  private isShuttingDown = false;
  private matches = new Map<string, ActiveMatch>();
  private playerActiveMatch = new Map<string, string>();
  private playerLatestMatch = new Map<string, string>();

  constructor(io: Server<ClientToServerEvents, ServerToClientEvents>, redis: Redis | null = null) {
    this.io = io;
    this.redis = redis;
  }

  private creating = new Set<string>();
  private expiryTimers = new Set<ReturnType<typeof setTimeout>>();

  private async reserve(ids: string[], create: () => Promise<ActiveMatch>) {
    if (ids.some((id) => this.creating.has(id) || this.getActiveMatchIdForPlayer(id))) {
      throw new Error('A player already has a match in progress');
    }
    ids.forEach((id) => this.creating.add(id));
    try {
      return await create();
    } finally {
      ids.forEach((id) => this.creating.delete(id));
    }
  }

  async createMatch(player1Id: string, player2Id: string) {
    return this.reserve([player1Id, player2Id], () => this.openRankedMatch(player1Id, player2Id));
  }

  async createAiMatch(params: {
    humanPlayerId: string;
    bot: BotIdentity;
    mode: GameMode;
    disguisedOnlineMatch?: boolean;
  }) {
    return this.reserve([params.humanPlayerId], () => this.openAiMatch(params));
  }

  async createDisguisedOnlineMatch(params: {
    humanPlayerId: string;
    bot: BotIdentity;
    mode: GameMode;
  }) {
    return this.createAiMatch({ ...params, disguisedOnlineMatch: true });
  }

  async leave(playerId: string, matchId: string) {
    const match = this.matches.get(matchId);
    if (!match || !this.isParticipant(match, playerId) || isTerminalMatchState(match.state))
      return { ok: false, error: 'No active match' };
    if (['MATCHED', 'READY', 'COUNTDOWN'].includes(match.state)) {
      await this.cancelMatch(match, 'player_cancelled', 'A player left before the first round.');
    } else {
      const other = match.players.find((p) => p.id !== playerId)!;
      await this.finalizeMatch(match, 'ABANDONED', {
        winnerId: other.id,
        loserId: playerId,
        reason: 'forfeit',
      });
    }
    return { ok: true };
  }

  getActiveMatchIdForPlayer(playerId: string): string | null {
    const matchId = this.playerActiveMatch.get(playerId);
    if (!matchId) return null;
    const match = this.matches.get(matchId);
    if (!match || isTerminalMatchState(match.state)) {
      this.playerActiveMatch.delete(playerId);
      return null;
    }
    return matchId;
  }

  getMatchById(matchId: string): ActiveMatch | undefined {
    return this.matches.get(matchId);
  }

  getActiveMatchCount(): number {
    let count = 0;
    for (const m of this.matches.values()) {
      if (!isTerminalMatchState(m.state)) count++;
    }
    return count;
  }

  shutdown(): void {
    this.isShuttingDown = true;
    for (const timer of this.expiryTimers) clearTimeout(timer);
    this.expiryTimers.clear();
    for (const match of this.matches.values()) {
      this.clearMatchTimers(match);
    }
  }

  private transitionState(match: ActiveMatch, nextState: MatchState): void {
    assertMatchStateTransition(match.state, nextState);
    match.state = nextState;
    if (isTerminalMatchState(nextState)) {
      const timer = setTimeout(() => {
        this.matches.delete(match.matchId);
        for (const p of match.players) {
          if (this.playerLatestMatch.get(p.id) === match.matchId)
            this.playerLatestMatch.delete(p.id);
        }
        this.io.in(this.matchRoom(match.matchId)).socketsLeave(this.matchRoom(match.matchId));
        this.expiryTimers.delete(timer);
      }, 10 * 60_000);
      this.expiryTimers.add(timer);
    }
    void this.persistMatchSnapshotToRedis(match);
  }

  private userRoom(playerId: string): string {
    return `user:${playerId}`;
  }

  private matchRoom(matchId: string): string {
    return `match:${matchId}`;
  }

  private async openRankedMatch(player1Id: string, player2Id: string): Promise<ActiveMatch> {
    if (player1Id === player2Id) {
      throw new Error('Cannot create match with same player');
    }
    if (this.getActiveMatchIdForPlayer(player1Id) || this.getActiveMatchIdForPlayer(player2Id)) {
      throw new Error('One or more players already in an active match');
    }

    const db = await getDb();
    const [p1, p2] = await Promise.all([
      db.getPlayerSummary(player1Id),
      db.getPlayerSummary(player2Id),
    ]);

    if (!p1 || !p2) {
      throw new Error('Player profile missing during match creation');
    }

    const mode = GAME_MODES[crypto.randomInt(0, GAME_MODES.length)];
    const matchId = crypto.randomUUID();

    await db.createMatch({
      id: matchId,
      mode,
      state: 'WAITING',
      player1Id: p1.id,
      player2Id: p2.id,
    });

    const match = newMatch(matchId, mode, p1, p2);
    this.transitionState(match, 'MATCHED');
    await db.updateMatchState(matchId, 'MATCHED');

    this.matches.set(matchId, match);
    this.playerActiveMatch.set(p1.id, matchId);
    this.playerActiveMatch.set(p2.id, matchId);
    this.playerLatestMatch.set(p1.id, matchId);
    this.playerLatestMatch.set(p2.id, matchId);

    // Join both users' active sockets into matchRoom
    const sockets1 = await this.io.in(this.userRoom(p1.id)).fetchSockets();
    const sockets2 = await this.io.in(this.userRoom(p2.id)).fetchSockets();
    for (const s of [...sockets1, ...sockets2]) {
      await s.join(this.matchRoom(matchId));
    }

    const readyDeadlineAt = Date.now() + READY_TIMEOUT_MS;
    match.readyTimer = setTimeout(() => {
      void this.handleReadyTimeout(matchId);
    }, READY_TIMEOUT_MS);

    this.io.to(this.matchRoom(matchId)).emit('match:found', {
      matchId,
      mode,
      state: match.state,
      isAiMatch: false,
      players: match.players,
      readyDeadlineAt,
    });

    logger.info('match.created', {
      matchId,
      mode,
      player1Id: p1.id,
      player2Id: p2.id,
    });

    return match;
  }

  private async openAiMatch(params: {
    humanPlayerId: string;
    bot: BotIdentity;
    mode: GameMode;
    disguisedOnlineMatch?: boolean;
  }): Promise<ActiveMatch> {
    const { humanPlayerId, bot, mode, disguisedOnlineMatch = false } = params;
    if (this.getActiveMatchIdForPlayer(humanPlayerId)) {
      throw new Error('You are already in an active match');
    }

    const db = await getDb();
    const human = await db.getPlayerSummary(humanPlayerId);
    if (!human) {
      throw new Error('Human player profile not found');
    }

    const matchId = crypto.randomUUID();
    const botPlayerId = `${bot.id}:${matchId.slice(0, 8)}`;
    const botRating = disguisedOnlineMatch
      ? Math.max(850, human.rating + crypto.randomInt(-55, 56))
      : BOT_DISPLAY_RATING[bot.difficulty];

    const botSummary: PlayerSummary = {
      id: botPlayerId,
      username: bot.username,
      avatarUrl: bot.avatarUrl,
      rating: botRating,
      tier: getEloTier(botRating),
      wins: bot.stats.wins,
      losses: bot.stats.losses,
      draws: 0,
      ready: false,
      connected: true,
      isAi: !disguisedOnlineMatch,
      aiDifficulty: disguisedOnlineMatch ? undefined : bot.difficulty,
      aiPersonality: disguisedOnlineMatch ? undefined : bot.personality,
      countryIso2: bot.countryIso2,
      countryName: bot.countryName,
      flagUrl: bot.flagUrl,
    };

    const match = newMatch(matchId, mode, human, botSummary, bot, disguisedOnlineMatch);
    this.transitionState(match, 'MATCHED');
    this.matches.set(matchId, match);
    this.playerActiveMatch.set(human.id, matchId);
    this.playerLatestMatch.set(human.id, matchId);

    const sockets = await this.io.in(this.userRoom(human.id)).fetchSockets();
    for (const s of sockets) {
      await s.join(this.matchRoom(matchId));
    }

    const readyDeadlineAt = Date.now() + READY_TIMEOUT_MS;
    match.readyTimer = setTimeout(() => {
      void this.handleReadyTimeout(matchId);
    }, READY_TIMEOUT_MS);

    this.io.to(this.matchRoom(matchId)).emit('match:found', {
      matchId,
      mode,
      state: match.state,
      isAiMatch: match.isAiMatch,
      players: match.players,
      readyDeadlineAt,
    });

    // Bot readies up rapidly through the exact same handlePlayerReady path
    match.botReadyTimer = setTimeout(() => {
      void this.handlePlayerReady(botPlayerId, matchId, true);
    }, 150);

    logger.info(disguisedOnlineMatch ? 'online_match_fallback.created' : 'ai_match.created', {
      matchId,
      mode,
      humanPlayerId: human.id,
      botUsername: bot.username,
      botDifficulty: bot.difficulty,
      botPersonality: bot.personality,
      botCountry: bot.countryIso3,
    });

    return match;
  }

  private async handleReadyTimeout(matchId: string): Promise<void> {
    const match = this.matches.get(matchId);
    if (!match) return;
    if (match.state !== 'MATCHED' && match.state !== 'READY') return;

    await this.cancelMatch(
      match,
      'ready_timeout',
      'Match cancelled because one or both players did not ready up in time.',
    );
  }

  async cancelMatch(
    match: ActiveMatch,
    reason: 'ready_timeout' | 'player_cancelled' | 'server_error',
    message: string,
  ): Promise<void> {
    if (isTerminalMatchState(match.state)) return;
    this.clearMatchTimers(match);
    this.transitionState(match, 'CANCELLED');

    this.playerActiveMatch.delete(match.players[0].id);
    this.playerActiveMatch.delete(match.players[1].id);

    if (!match.botIdentity) {
      const db = await getDb();
      await db.updateMatchState(match.matchId, 'CANCELLED', {
        completedAt: new Date().toISOString(),
        abandonmentReason: reason,
      });
    }

    this.io.to(this.matchRoom(match.matchId)).emit('match:cancelled', {
      matchId: match.matchId,
      reason,
      message,
    });

    logger.info('match.cancelled', { matchId: match.matchId, reason });
  }

  async handlePlayerReady(
    playerId: string,
    matchId: string,
    ready: boolean,
  ): Promise<{ ok: boolean; error?: string }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_match_ready', { playerId, matchId });
      return { ok: false, error: 'Unauthorized match access' };
    }
    if (match.state !== 'MATCHED' && match.state !== 'READY') {
      return { ok: false, error: `Cannot ready in state ${match.state}` };
    }

    if (ready) {
      match.readySet.add(playerId);
    } else {
      match.readySet.delete(playerId);
    }

    match.players = [
      { ...match.players[0], ready: match.readySet.has(match.players[0].id) },
      { ...match.players[1], ready: match.readySet.has(match.players[1].id) },
    ];

    if (match.state === 'MATCHED' && match.readySet.size >= 1) {
      this.transitionState(match, 'READY');
      if (!match.botIdentity) {
        const db = await getDb();
        await db.updateMatchState(matchId, 'READY');
      }
    }

    if (match.readySet.size === 2 && match.state === 'READY') {
      if (match.readyTimer) {
        clearTimeout(match.readyTimer);
        match.readyTimer = null;
      }
      this.transitionState(match, 'COUNTDOWN');
      match.countdownEndsAt = Date.now() + COUNTDOWN_DURATION_MS;

      if (!match.botIdentity) {
        const db = await getDb();
        await db.updateMatchState(matchId, 'COUNTDOWN');
      }

      this.io.to(this.matchRoom(matchId)).emit('match:ready', {
        matchId,
        state: match.state,
        readyPlayerIds: Array.from(match.readySet),
        countdownEndsAt: match.countdownEndsAt,
      });

      match.countdownTimer = setTimeout(() => {
        void this.startMatchPlay(matchId);
      }, COUNTDOWN_DURATION_MS);

      return { ok: true };
    }

    this.io.to(this.matchRoom(matchId)).emit('match:ready', {
      matchId,
      state: match.state,
      readyPlayerIds: Array.from(match.readySet),
      countdownEndsAt: null,
    });

    return { ok: true };
  }

  private async startMatchPlay(matchId: string): Promise<void> {
    const match = this.matches.get(matchId);
    if (!match || match.state !== 'COUNTDOWN') return;

    this.transitionState(match, 'ACTIVE');
    match.countdownEndsAt = null;
    match.startedAtIso = new Date().toISOString();
    if (!match.botIdentity) {
      const db = await getDb();
      await db.updateMatchState(matchId, 'ACTIVE', {
        startedAt: match.startedAtIso,
      });
    }

    this.io.to(this.matchRoom(matchId)).emit('match:start', {
      matchId,
      mode: match.mode,
      state: match.state,
      isAiMatch: match.isAiMatch,
      players: match.players,
      totalRounds: MATCH_ROUNDS_COUNT,
    });

    await this.startNextRound(match);
  }

  private async startNextRound(match: ActiveMatch): Promise<void> {
    if (isTerminalMatchState(match.state)) return;

    if (match.state === 'ROUND_COMPLETED') {
      this.transitionState(match, 'ACTIVE');
      if (!match.botIdentity) {
        const db = await getDb();
        await db.updateMatchState(match.matchId, 'ACTIVE');
      }
    }

    match.currentRoundIndex += 1;
    const round = match.rounds[match.currentRoundIndex];
    if (!round) {
      await this.finalizeMatch(match, 'MATCH_COMPLETED', null);
      return;
    }

    const now = Date.now();
    round.startedAtMs = now;
    round.endsAtMs = now + ROUND_DURATION_MS;

    if (match.mode === 'COUNTRY_HANGMAN') {
      for (const p of match.players) {
        round.hangmanStates.set(p.id, {
          board: createInitialHangmanBoard(round.country.name, round.roundId),
          completedAtMs: null,
          completionSeq: 0,
          completionBonus: 0,
          firstBonus: 0,
          timeBonus: 0,
        });
      }
    }

    if (!match.botIdentity) {
      const db = await getDb();
      await db.createMatchRound({
        id: round.roundId,
        matchId: match.matchId,
        roundNumber: round.roundNumber,
        countryIso3: round.country.iso3,
        choicesJson: round.choices
          ? round.choices.map((c) => ({ choiceId: c.choiceId, iso3: c.iso3 }))
          : null,
        startedAt: new Date(round.startedAtMs).toISOString(),
        endsAt: new Date(round.endsAtMs).toISOString(),
      });
    }

    // Emit tailored payload per player (Hangman boards are independent per player!)
    for (const p of match.players) {
      if (match.botIdentity && p.id === match.players[1].id) continue;
      const payload = this.buildClientRoundPayload(match, round, p.id);
      this.io.to(this.userRoom(p.id)).emit('round:start', {
        matchId: match.matchId,
        round: payload,
        scores: { ...match.scores },
      });
    }

    round.roundTimer = setTimeout(
      () => {
        void this.completeRound(match, round);
      },
      Math.max(0, round.endsAtMs - Date.now()),
    );

    // Schedule backend AI bot decisions through the exact same authoritative engine
    if (match.botIdentity) {
      const botPlayer = match.players[1];
      this.botEngine.scheduleRoundActions({
        matchId: match.matchId,
        roundId: round.roundId,
        roundEndsAtMs: round.endsAtMs,
        mode: match.mode,
        targetCountry: round.country,
        choices: round.choices,
        bot: match.botIdentity,
        sink: {
          submitStandardAnswer: async (answer) => {
            await this.handleAnswerSubmit(botPlayer.id, match.matchId, round.roundId, answer);
          },
          guessHangmanLetter: async (letter) => {
            const res = await this.handleHangmanGuess(
              botPlayer.id,
              match.matchId,
              round.roundId,
              letter,
            );
            return res.board;
          },
          solveHangmanName: async (guess) => {
            const res = await this.handleHangmanSolve(
              botPlayer.id,
              match.matchId,
              round.roundId,
              guess,
            );
            return Boolean(res.correct);
          },
          getHangmanBoard: () => round.hangmanStates.get(botPlayer.id)?.board,
          isRoundActive: () => !round.completed && match.state === 'ACTIVE',
        },
      });
    }
  }

  private buildClientRoundPayload(
    match: ActiveMatch,
    round: InternalRound,
    playerId: string,
  ): RoundChallengeClientPayload {
    if (match.mode === 'FLAG_ROULETTE') {
      return {
        mode: 'FLAG_ROULETTE',
        roundId: round.roundId,
        roundNumber: round.roundNumber,
        totalRounds: MATCH_ROUNDS_COUNT,
        flagUrl: challengeFlag(round.country.flagUrl),
        durationMs: ROUND_DURATION_MS,
        startedAt: round.startedAtMs,
        endsAt: round.endsAtMs,
      };
    }

    if (match.mode === 'COUNTRY_HANGMAN') {
      const { pattern, wordLengths } = buildHangmanPattern(round.country.name);
      const hState = round.hangmanStates.get(playerId);
      const board = hState ? hState.board : createInitialHangmanBoard(round.country.name);
      return {
        mode: 'COUNTRY_HANGMAN',
        roundId: round.roundId,
        roundNumber: round.roundNumber,
        totalRounds: MATCH_ROUNDS_COUNT,
        pattern,
        wordLengths,
        board,
        durationMs: ROUND_DURATION_MS,
        startedAt: round.startedAtMs,
        endsAt: round.endsAtMs,
      };
    }

    // BORDER_BATTLE: strip ALL country identifiers from silhouette geometry!
    const sil = getSilhouetteByIso3(round.country.iso3);
    if (!sil) {
      throw new Error(`Missing silhouette geometry for ${round.country.iso3}`);
    }
    return {
      mode: 'BORDER_BATTLE',
      roundId: round.roundId,
      roundNumber: round.roundNumber,
      totalRounds: MATCH_ROUNDS_COUNT,
      silhouette: {
        type: sil.type,
        coordinates: sil.coordinates,
        bbox: sil.bbox,
      },
      choices: (round.choices ?? []).map((c) => ({
        choiceId: c.choiceId,
        flagUrl: c.flagUrl,
      })),
      durationMs: ROUND_DURATION_MS,
      startedAt: round.startedAtMs,
      endsAt: round.endsAtMs,
    };
  }

  async handleAnswerSubmit(
    playerId: string,
    matchId: string,
    roundId: string,
    answer: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_answer_submit', { playerId, matchId, roundId });
      return { ok: false, error: 'Unauthorized match access' };
    }
    if (match.state !== 'ACTIVE') {
      return { ok: false, error: 'Match is not active' };
    }
    if (match.mode === 'COUNTRY_HANGMAN') {
      return { ok: false, error: 'Use hangman:guess or hangman:solve for Hangman mode' };
    }

    const round = match.rounds[match.currentRoundIndex];
    if (!round || round.roundId !== roundId) {
      logger.security('stale_or_invalid_round_submission', { playerId, matchId, roundId });
      return { ok: false, error: 'Invalid or expired round' };
    }
    if (round.completed) {
      return { ok: false, error: 'Round already completed' };
    }
    const now = Date.now();
    if (now > round.endsAtMs + 250) {
      logger.security('late_answer_rejected', { playerId, matchId, roundId });
      return { ok: false, error: 'Submission deadline has passed' };
    }
    if (round.submissions.has(playerId)) {
      logger.security('duplicate_answer_rejected', { playerId, matchId, roundId });
      return { ok: false, error: 'Duplicate submission rejected' };
    }

    let isCorrect = false;
    let submittedLabel: string | null = null;

    if (match.mode === 'FLAG_ROULETTE') {
      const normalized = answer.trim().toUpperCase();
      if (!getCountryByIso3(normalized)) return { ok: false, error: 'Choose a country on the map' };
      isCorrect = normalized === round.country.iso3;
      submittedLabel = normalized;
    } else if (match.mode === 'BORDER_BATTLE') {
      const matchedChoice = (round.choices ?? []).find((c) => c.choiceId === answer);
      if (!matchedChoice) {
        return { ok: false, error: 'Invalid choice identifier' };
      }
      isCorrect = matchedChoice.isCorrect;
      submittedLabel = matchedChoice.iso3;
    }

    match.submissionSeqCounter += 1;
    round.submissions.set(playerId, {
      playerId,
      submittedAnswer: answer,
      submittedLabel,
      isCorrect,
      receivedAtMs: now,
      submissionSeq: match.submissionSeqCounter,
      responseTimeMs: Math.max(0, Math.min(ROUND_DURATION_MS, now - round.startedAtMs)),
    });

    this.io.to(this.userRoom(playerId)).emit('answer:result', {
      matchId,
      roundId,
      accepted: true,
      isCorrect,
      locked: true,
    });

    if (round.submissions.size === 1) {
      this.applyHurryUpCap(match, round, now);
    }

    // Notify both of submission progress without leaking opponent answer or score yet
    this.io.to(this.matchRoom(matchId)).emit('score:update', {
      matchId,
      roundId,
      scores: { ...match.scores },
      submittedPlayerIds: Array.from(round.submissions.keys()),
      roundEndsAt: round.endsAtMs,
    });

    if (round.submissions.size === 2) {
      await this.completeRound(match, round);
    } else if (match.botIdentity && playerId === match.players[0].id) {
      this.botEngine.accelerateRound(matchId);
    }

    return { ok: true };
  }

  async handleHangmanGuess(
    playerId: string,
    matchId: string,
    roundId: string,
    letter: string,
  ): Promise<{ ok: boolean; error?: string; board?: HangmanBoardState }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_hangman_guess', { playerId, matchId });
      return { ok: false, error: 'Unauthorized' };
    }
    if (match.state !== 'ACTIVE' || match.mode !== 'COUNTRY_HANGMAN') {
      return { ok: false, error: 'Not in an active Hangman round' };
    }

    const round = match.rounds[match.currentRoundIndex];
    if (!round || round.roundId !== roundId || round.completed) {
      return { ok: false, error: 'Invalid or completed round' };
    }
    const now = Date.now();
    if (now > round.endsAtMs + 250) {
      return { ok: false, error: 'Round timer expired' };
    }

    const hState = round.hangmanStates.get(playerId);
    if (!hState) return { ok: false, error: 'Player board not initialized' };

    const outcome = applyHangmanLetterGuess(round.country.name, hState.board, letter);
    if (!outcome.accepted) {
      return { ok: false, error: outcome.reason };
    }

    hState.board = outcome.board;
    match.scores[playerId] = (match.scores[playerId] ?? 0) + outcome.pointsAwarded;

    let totalAddedNow = outcome.pointsAwarded;
    if (outcome.completedWord && hState.completedAtMs === null) {
      const bonus = this.applyHangmanCompletion(match, round, playerId, hState, now);
      totalAddedNow += bonus;
    }

    this.io.to(this.userRoom(playerId)).emit('answer:result', {
      matchId,
      roundId,
      accepted: true,
      isCorrect: outcome.isCorrect,
      hangmanBoard: hState.board,
      locked: hState.board.completed,
      pointsAwarded: totalAddedNow,
    });

    if (this.areBothHangmanBoardsCompleted(match, round)) {
      this.emitHangmanScoreUpdate(match, round);
      await this.completeRound(match, round);
    } else {
      if (outcome.completedWord) {
        const completedCount = Array.from(round.hangmanStates.values()).filter(
          (s) => s.completedAtMs !== null,
        ).length;
        if (completedCount === 1) {
          this.applyHurryUpCap(match, round, now);
        }
        if (match.botIdentity && playerId === match.players[0].id) {
          this.botEngine.accelerateRound(matchId);
        }
      }
      this.emitHangmanScoreUpdate(match, round);
    }

    return { ok: true, board: hState.board };
  }

  async handleHangmanSolve(
    playerId: string,
    matchId: string,
    roundId: string,
    guess: string,
  ): Promise<{
    ok: boolean;
    error?: string;
    board?: HangmanBoardState;
    correct?: boolean;
  }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_hangman_solve', { playerId, matchId });
      return { ok: false, error: 'Unauthorized' };
    }
    if (match.state !== 'ACTIVE' || match.mode !== 'COUNTRY_HANGMAN') {
      return { ok: false, error: 'Not in an active Hangman round' };
    }

    const round = match.rounds[match.currentRoundIndex];
    if (!round || round.roundId !== roundId || round.completed) {
      return { ok: false, error: 'Invalid or completed round' };
    }
    const now = Date.now();
    if (now > round.endsAtMs + 250) {
      return { ok: false, error: 'Round timer expired' };
    }

    const hState = round.hangmanStates.get(playerId);
    if (!hState) return { ok: false, error: 'Board not initialized' };
    if (hState.board.completed) {
      return { ok: false, error: 'Board is already completed and locked' };
    }

    const correct = isCountryNameMatch(round.country, guess);
    if (!correct) {
      this.io.to(this.userRoom(playerId)).emit('answer:result', {
        matchId,
        roundId,
        accepted: true,
        isCorrect: false,
        reason: 'Incorrect country name guess',
        hangmanBoard: hState.board,
        locked: false,
        pointsAwarded: 0,
      });
      return { ok: true, board: hState.board, correct: false };
    }

    const beforeCompletion = hState.board;
    const bonus = this.applyHangmanCompletion(match, round, playerId, hState, now);
    hState.board = revealFullHangmanBoard(round.country.name, beforeCompletion, bonus);

    this.io.to(this.userRoom(playerId)).emit('answer:result', {
      matchId,
      roundId,
      accepted: true,
      isCorrect: true,
      hangmanBoard: hState.board,
      locked: true,
      pointsAwarded: bonus,
    });

    if (this.areBothHangmanBoardsCompleted(match, round)) {
      this.emitHangmanScoreUpdate(match, round);
      await this.completeRound(match, round);
    } else {
      const completedCount = Array.from(round.hangmanStates.values()).filter(
        (s) => s.completedAtMs !== null,
      ).length;
      if (completedCount === 1) {
        this.applyHurryUpCap(match, round, now);
      }
      this.emitHangmanScoreUpdate(match, round);
      if (match.botIdentity && playerId === match.players[0].id) {
        this.botEngine.accelerateRound(matchId);
      }
    }

    return { ok: true, board: hState.board, correct: true };
  }

  private applyHurryUpCap(match: ActiveMatch, round: InternalRound, now: number): void {
    if (round.completed || isTerminalMatchState(match.state)) return;
    if (round.endsAtMs - now <= FIRST_SUBMIT_REMAINING_CAP_MS) return;

    round.endsAtMs = now + FIRST_SUBMIT_REMAINING_CAP_MS;
    if (round.roundTimer) {
      clearTimeout(round.roundTimer);
    }
    round.roundTimer = setTimeout(() => {
      void this.completeRound(match, round);
    }, FIRST_SUBMIT_REMAINING_CAP_MS);
  }

  private applyHangmanCompletion(
    match: ActiveMatch,
    round: InternalRound,
    playerId: string,
    hState: InternalHangmanState,
    now: number,
  ): number {
    const alreadyCompletedCount = Array.from(round.hangmanStates.values()).filter(
      (s) => s.completedAtMs !== null,
    ).length;

    match.submissionSeqCounter += 1;
    hState.completedAtMs = now;
    hState.completionSeq = match.submissionSeqCounter;

    const isFirst = alreadyCompletedCount === 0;
    const originalEndsAt = round.startedAtMs + ROUND_DURATION_MS;
    const remainingTimeMs = Math.max(0, Math.min(ROUND_DURATION_MS, originalEndsAt - now));
    const breakdown = calculateHangmanCompletionBonus({
      isFirstToComplete: isFirst,
      remainingTimeMs,
      durationMs: ROUND_DURATION_MS,
    });

    hState.completionBonus = breakdown.completionPoints;
    hState.firstBonus = breakdown.firstBonus;
    hState.timeBonus = breakdown.timeBonus;

    // Note: if completed via last letter guess, update pointsEarned on board too
    if (!hState.board.solvedByFullName) {
      hState.board = {
        ...hState.board,
        pointsEarned: hState.board.pointsEarned + breakdown.totalBonus,
      };
    }

    match.scores[playerId] = (match.scores[playerId] ?? 0) + breakdown.totalBonus;
    return breakdown.totalBonus;
  }

  private areBothHangmanBoardsCompleted(match: ActiveMatch, round: InternalRound): boolean {
    return match.players.every((p) => round.hangmanStates.get(p.id)?.completedAtMs !== null);
  }

  private emitHangmanScoreUpdate(match: ActiveMatch, round: InternalRound): void {
    const completedIds = match.players
      .filter((p) => round.hangmanStates.get(p.id)?.completedAtMs !== null)
      .map((p) => p.id);

    this.io.to(this.matchRoom(match.matchId)).emit('score:update', {
      matchId: match.matchId,
      roundId: round.roundId,
      scores: { ...match.scores },
      submittedPlayerIds: completedIds,
      completedPlayerIds: completedIds,
      roundEndsAt: round.endsAtMs,
    });
  }

  private async completeRound(match: ActiveMatch, round: InternalRound): Promise<void> {
    if (round.completed || isTerminalMatchState(match.state)) return;
    round.completed = true;
    this.botEngine.clearMatchTimers(match.matchId);
    if (round.roundTimer) {
      clearTimeout(round.roundTimer);
      round.roundTimer = null;
    }

    const db = await getDb();
    const completedAtIso = new Date().toISOString();
    if (!match.botIdentity) {
      await db.completeMatchRound(round.roundId, completedAtIso);
    }

    const playerResults: Record<string, PlayerRoundResult> = {};

    if (match.mode === 'COUNTRY_HANGMAN') {
      for (const p of match.players) {
        const hState = round.hangmanStates.get(p.id)!;
        const solved = hState.completedAtMs !== null;
        const responseTimeMs = solved
          ? Math.max(0, Math.min(ROUND_DURATION_MS, hState.completedAtMs! - round.startedAtMs))
          : null;
        const letterPoints = Math.max(
          0,
          hState.board.pointsEarned - hState.completionBonus - hState.firstBonus - hState.timeBonus,
        );

        const result: PlayerRoundResult = {
          playerId: p.id,
          username: p.username,
          submitted: solved || hState.board.guessedLetters.length > 0,
          isCorrect: solved,
          pointsAwarded: hState.board.pointsEarned,
          basePoints: letterPoints + hState.completionBonus,
          firstBonus: hState.firstBonus,
          speedBonus: hState.timeBonus,
          responseTimeMs,
          submittedAnswerLabel: solved
            ? round.country.name
            : `${hState.board.correctLetters.length} letters`,
        };
        playerResults[p.id] = result;

        if (!match.botIdentity) {
          await db.savePlayerAnswer({
            id: crypto.randomUUID(),
            matchId: match.matchId,
            roundId: round.roundId,
            playerId: p.id,
            submittedAnswer: result.submittedAnswerLabel,
            isCorrect: solved,
            pointsAwarded: result.pointsAwarded,
            basePoints: result.basePoints,
            firstBonus: result.firstBonus,
            speedBonus: result.speedBonus,
            responseTimeMs,
            receivedAt: hState.completedAtMs
              ? new Date(hState.completedAtMs).toISOString()
              : completedAtIso,
          });
        }
      }
    } else {
      const correctEntries = Array.from(round.submissions.values())
        .filter((s) => s.isCorrect)
        .map((s) => ({
          playerId: s.playerId,
          receivedAtMs: s.receivedAtMs,
          submissionSeq: s.submissionSeq,
        }));
      const firstCorrectId = determineFirstCorrectPlayer(correctEntries);

      for (const p of match.players) {
        const sub = round.submissions.get(p.id);
        const isCorrect = sub?.isCorrect ?? false;
        const isFirst = isCorrect && firstCorrectId === p.id;
        const breakdown = calculateStandardRoundScore({
          isCorrect,
          responseTimeMs: sub?.responseTimeMs ?? ROUND_DURATION_MS,
          isFirstCorrect: isFirst,
        });

        match.scores[p.id] = (match.scores[p.id] ?? 0) + breakdown.totalPoints;

        const result: PlayerRoundResult = {
          playerId: p.id,
          username: p.username,
          submitted: Boolean(sub),
          isCorrect,
          pointsAwarded: breakdown.totalPoints,
          basePoints: breakdown.basePoints,
          firstBonus: breakdown.firstBonus,
          speedBonus: breakdown.speedBonus,
          responseTimeMs: sub?.responseTimeMs ?? null,
          submittedAnswerLabel: sub?.submittedLabel ?? null,
          submittedChoiceId: match.mode === 'BORDER_BATTLE' ? (sub?.submittedAnswer ?? null) : null,
        };
        playerResults[p.id] = result;

        if (!match.botIdentity) {
          await db.savePlayerAnswer({
            id: crypto.randomUUID(),
            matchId: match.matchId,
            roundId: round.roundId,
            playerId: p.id,
            submittedAnswer: sub?.submittedLabel ?? null,
            isCorrect,
            pointsAwarded: breakdown.totalPoints,
            basePoints: breakdown.basePoints,
            firstBonus: breakdown.firstBonus,
            speedBonus: breakdown.speedBonus,
            responseTimeMs: sub?.responseTimeMs ?? null,
            receivedAt: sub ? new Date(sub.receivedAtMs).toISOString() : completedAtIso,
          });
        }
      }
    }

    if (isTerminalMatchState(match.state)) return;
    const isLastRound = match.currentRoundIndex >= MATCH_ROUNDS_COUNT - 1;
    const bothCompletedEarly =
      match.mode === 'COUNTRY_HANGMAN'
        ? this.areBothHangmanBoardsCompleted(match, round)
        : round.submissions.size === 2;
    const intermissionMs = bothCompletedEarly ? EARLY_ROUND_INTERMISSION_MS : ROUND_INTERMISSION_MS;
    const nextRoundStartsAt = Date.now() + intermissionMs;
    const correctChoice = round.choices?.find((c) => c.isCorrect);

    const roundEndPayload: RoundEndPayload = {
      matchId: match.matchId,
      roundId: round.roundId,
      roundNumber: round.roundNumber,
      mode: match.mode,
      correctCountry: {
        iso3: round.country.iso3,
        iso2: round.country.iso2,
        name: round.country.name,
        flagUrl: round.country.flagUrl,
        centroid: round.country.centroid,
      },
      correctChoiceId: correctChoice?.choiceId,
      roundWinnerId: resolveRoundWinner(playerResults),
      playerResults,
      scores: { ...match.scores },
      nextRoundStartsAt,
    };

    match.completedRoundPayloads.push(roundEndPayload);

    if (match.state === 'ACTIVE') {
      this.transitionState(match, 'ROUND_COMPLETED');
      if (!match.botIdentity) {
        await db.updateMatchState(match.matchId, 'ROUND_COMPLETED');
      }
    }

    this.io.to(this.matchRoom(match.matchId)).emit('round:end', roundEndPayload);

    // Event-driven AI emote reaction (never spam, respects cooldown)
    if (match.botIdentity) {
      const human = match.players[0];
      const botP = match.players[1];
      const hRes = playerResults[human.id];
      const bRes = playerResults[botP.id];
      const chosenEmote = selectBotEmoteForRoundEvent({
        emotePersonality: mapBotToEmotePersonality(match.botIdentity.personality),
        humanCorrect: Boolean(hRes?.isCorrect),
        humanResponseTimeMs: hRes?.responseTimeMs ?? null,
        botCorrect: Boolean(bRes?.isCorrect),
        isFinalRound: isLastRound,
        botAheadOnScore: (match.scores[botP.id] ?? 0) > (match.scores[human.id] ?? 0),
      });
      if (chosenEmote) {
        setTimeout(() => {
          void this.handleEmoteSend(botP.id, match.matchId, chosenEmote);
        }, 350);
      }
    }

    match.intermissionTimer = setTimeout(() => {
      if (isLastRound) {
        void this.finalizeMatch(match, 'MATCH_COMPLETED', null);
      } else {
        void this.startNextRound(match);
      }
    }, intermissionMs);
  }

  async finalizeMatch(
    match: ActiveMatch,
    finalState: 'MATCH_COMPLETED' | 'ABANDONED',
    abandonmentInfo: {
      winnerId: string | null;
      loserId: string | null;
      reason: 'disconnect_timeout' | 'forfeit';
    } | null,
  ): Promise<void> {
    if (isTerminalMatchState(match.state)) return;
    this.clearMatchTimers(match);
    this.transitionState(match, finalState);

    const [p1, p2] = match.players;
    this.playerActiveMatch.delete(p1.id);
    this.playerActiveMatch.delete(p2.id);

    const computeStatsForPlayer = (playerId: string) => {
      let correctCount = 0;
      let totalResp = 0;
      let respCount = 0;
      let cumulativeCorrectTimeMs = 0;

      for (const r of match.completedRoundPayloads) {
        const res = r.playerResults[playerId];
        if (!res) continue;
        if (res.isCorrect) {
          correctCount += 1;
          cumulativeCorrectTimeMs += res.responseTimeMs ?? ROUND_DURATION_MS;
        }
        if (res.responseTimeMs !== null) {
          totalResp += res.responseTimeMs;
          respCount += 1;
        }
      }

      const roundsPlayed = Math.max(1, match.completedRoundPayloads.length);
      return {
        totalScore: match.scores[playerId] ?? 0,
        correctCount,
        accuracyPercent: Math.round((correctCount / roundsPlayed) * 100),
        avgResponseTimeMs: respCount > 0 ? Math.round(totalResp / respCount) : null,
        cumulativeCorrectTimeMs,
      };
    };

    const s1 = computeStatsForPlayer(p1.id);
    const s2 = computeStatsForPlayer(p2.id);

    let isDraw = false;
    let winnerId: string | null = null;
    let loserId: string | null = null;

    if (abandonmentInfo) {
      winnerId = abandonmentInfo.winnerId;
      loserId = abandonmentInfo.loserId;
      isDraw = winnerId === null;
    } else {
      const outcome = resolveMatchWinner(
        {
          playerId: p1.id,
          totalScore: s1.totalScore,
          correctCount: s1.correctCount,
          cumulativeCorrectTimeMs: s1.cumulativeCorrectTimeMs,
        },
        {
          playerId: p2.id,
          totalScore: s2.totalScore,
          correctCount: s2.correctCount,
          cumulativeCorrectTimeMs: s2.cumulativeCorrectTimeMs,
        },
      );
      isDraw = outcome.isDraw;
      winnerId = outcome.winnerId;
      loserId = outcome.loserId;
    }

    const db = await getDb();
    const completedAtIso = new Date().toISOString();

    if (match.botIdentity) {
      const human = p1;
      const botP = p2;
      const winnerType: 'human' | 'bot' | 'draw' | 'abandoned' =
        finalState === 'ABANDONED' && winnerId === null
          ? 'abandoned'
          : isDraw
            ? 'draw'
            : winnerId === human.id
              ? 'human'
              : 'bot';

      let humanRatingAfter = human.rating;
      let humanDelta = 0;
      let botRatingAfter = botP.rating;
      let botDelta = 0;

      if (match.disguisedOnlineMatch) {
        const outcomeForHuman: 1 | 0.5 | 0 = isDraw ? 0.5 : winnerId === human.id ? 1 : 0;
        const elo = calculateEloUpdate({
          ratingA: human.rating,
          ratingB: botP.rating,
          outcomeForA: outcomeForHuman,
        });
        humanRatingAfter = elo.playerARatingAfter;
        humanDelta = elo.playerADelta;
        botRatingAfter = elo.playerBRatingAfter;
        botDelta = elo.playerBDelta;

        await db.applyDisguisedOnlineMatchStats({
          humanPlayerId: human.id,
          mode: match.mode,
          humanScore: s1.totalScore,
          didWin: winnerId === human.id,
          isDraw,
          ratingAfter: humanRatingAfter,
          ratingDelta: humanDelta,
        });
      } else {
        const roundsSaved = match.completedRoundPayloads.map((r) => {
          const hRes = r.playerResults[human.id];
          const bRes = r.playerResults[botP.id];
          return {
            roundNumber: r.roundNumber,
            countryName: r.correctCountry.name,
            countryIso3: r.correctCountry.iso3,
            flagUrl: r.correctCountry.flagUrl,
            humanCorrect: Boolean(hRes?.isCorrect),
            humanPoints: hRes?.pointsAwarded ?? 0,
            humanResponseTimeMs: hRes?.responseTimeMs ?? null,
            botCorrect: Boolean(bRes?.isCorrect),
            botPoints: bRes?.pointsAwarded ?? 0,
            botResponseTimeMs: bRes?.responseTimeMs ?? null,
          };
        });

        await db.saveAiMatchResult({
          id: match.matchId,
          humanPlayerId: human.id,
          botId: match.botIdentity.id,
          botUsername: match.botIdentity.username,
          botAvatarUrl: match.botIdentity.avatarUrl,
          botCountryIso3: match.botIdentity.countryIso3,
          botCountryName: match.botIdentity.countryName,
          botFlagUrl: match.botIdentity.flagUrl,
          botDifficulty: match.botIdentity.difficulty,
          botPersonality: match.botIdentity.personality,
          mode: match.mode,
          state: finalState,
          humanScore: s1.totalScore,
          botScore: s2.totalScore,
          winnerType,
          humanAccuracy: s1.accuracyPercent,
          botAccuracy: s2.accuracyPercent,
          rounds: roundsSaved,
          startedAt: match.startedAtIso,
          completedAt: completedAtIso,
        });
      }

      const rank1 = await db.getPlayerGlobalRank(human.id);
      const playersFinal: Record<string, MatchPlayerFinalStats> = {
        [human.id]: {
          playerId: human.id,
          username: human.username,
          avatarUrl: human.avatarUrl,
          totalScore: s1.totalScore,
          correctCount: s1.correctCount,
          accuracyPercent: s1.accuracyPercent,
          avgResponseTimeMs: s1.avgResponseTimeMs,
          cumulativeCorrectTimeMs: s1.cumulativeCorrectTimeMs,
          ratingBefore: human.rating,
          ratingAfter: humanRatingAfter,
          ratingDelta: humanDelta,
          tierAfter: getEloTier(humanRatingAfter),
          leaderboardPosition: rank1,
          isAi: false,
          flagUrl: human.flagUrl,
          countryName: human.countryName,
        },
        [botP.id]: {
          playerId: botP.id,
          username: botP.username,
          avatarUrl: botP.avatarUrl,
          totalScore: s2.totalScore,
          correctCount: s2.correctCount,
          accuracyPercent: s2.accuracyPercent,
          avgResponseTimeMs: s2.avgResponseTimeMs,
          cumulativeCorrectTimeMs: s2.cumulativeCorrectTimeMs,
          ratingBefore: botP.rating,
          ratingAfter: botRatingAfter,
          ratingDelta: botDelta,
          tierAfter: getEloTier(botRatingAfter),
          leaderboardPosition: null,
          isAi: !match.disguisedOnlineMatch,
          flagUrl: botP.flagUrl,
          countryName: botP.countryName,
        },
      };

      const payload: MatchEndPayload = {
        matchId: match.matchId,
        mode: match.mode,
        state: finalState,
        isAiMatch: match.isAiMatch,
        isDraw,
        winnerId,
        loserId,
        abandonmentReason: abandonmentInfo?.reason ?? null,
        players: playersFinal,
        rounds: match.completedRoundPayloads,
        completedAt: completedAtIso,
      };

      match.finalResult = payload;
      this.io.to(this.matchRoom(match.matchId)).emit('match:end', payload);
      logger.info(
        match.disguisedOnlineMatch ? 'online_match_fallback.finalized' : 'ai_match.finalized',
        {
          matchId: match.matchId,
          winnerType,
          humanScore: s1.totalScore,
          botScore: s2.totalScore,
        },
      );
      return;
    }

    const outcomeForP1: 1 | 0.5 | 0 = isDraw ? 0.5 : winnerId === p1.id ? 1 : 0;

    const elo = calculateEloUpdate({
      ratingA: p1.rating,
      ratingB: p2.rating,
      outcomeForA: outcomeForP1,
    });

    await db.finalizeMatchTransactional({
      matchId: match.matchId,
      finalState,
      player1Score: s1.totalScore,
      player2Score: s2.totalScore,
      winnerId,
      isDraw,
      abandonmentReason: abandonmentInfo?.reason ?? null,
      player1RatingAfter: elo.playerARatingAfter,
      player2RatingAfter: elo.playerBRatingAfter,
      player1Delta: elo.playerADelta,
      player2Delta: elo.playerBDelta,
    });

    const [rank1, rank2] = await Promise.all([
      db.getPlayerGlobalRank(p1.id),
      db.getPlayerGlobalRank(p2.id),
    ]);

    const playersFinal: Record<string, MatchPlayerFinalStats> = {
      [p1.id]: {
        playerId: p1.id,
        username: p1.username,
        avatarUrl: p1.avatarUrl,
        totalScore: s1.totalScore,
        correctCount: s1.correctCount,
        accuracyPercent: s1.accuracyPercent,
        avgResponseTimeMs: s1.avgResponseTimeMs,
        cumulativeCorrectTimeMs: s1.cumulativeCorrectTimeMs,
        ratingBefore: p1.rating,
        ratingAfter: elo.playerARatingAfter,
        ratingDelta: elo.playerADelta,
        tierAfter: getEloTier(elo.playerARatingAfter),
        leaderboardPosition: rank1,
        flagUrl: p1.flagUrl,
        countryName: p1.countryName,
      },
      [p2.id]: {
        playerId: p2.id,
        username: p2.username,
        avatarUrl: p2.avatarUrl,
        totalScore: s2.totalScore,
        correctCount: s2.correctCount,
        accuracyPercent: s2.accuracyPercent,
        avgResponseTimeMs: s2.avgResponseTimeMs,
        cumulativeCorrectTimeMs: s2.cumulativeCorrectTimeMs,
        ratingBefore: p2.rating,
        ratingAfter: elo.playerBRatingAfter,
        ratingDelta: elo.playerBDelta,
        tierAfter: getEloTier(elo.playerBRatingAfter),
        leaderboardPosition: rank2,
        flagUrl: p2.flagUrl,
        countryName: p2.countryName,
      },
    };

    const payload: MatchEndPayload = {
      matchId: match.matchId,
      mode: match.mode,
      state: finalState,
      isAiMatch: false,
      isDraw,
      winnerId,
      loserId,
      abandonmentReason: abandonmentInfo?.reason ?? null,
      players: playersFinal,
      rounds: match.completedRoundPayloads,
      completedAt: completedAtIso,
    };

    match.finalResult = payload;
    this.io.to(this.matchRoom(match.matchId)).emit('match:end', payload);

    logger.info('match.finalized', {
      matchId: match.matchId,
      finalState,
      winnerId,
      isDraw,
      p1Score: s1.totalScore,
      p2Score: s2.totalScore,
    });
  }

  async handlePlayerDisconnect(playerId: string): Promise<void> {
    if (this.isShuttingDown) return;
    // Check if user still has another connected socket (duplicate connection protection)
    const remainingSockets = await this.io.in(this.userRoom(playerId)).fetchSockets();
    if (remainingSockets.length > 0) return;

    const matchId = this.getActiveMatchIdForPlayer(playerId);
    if (!matchId) return;
    const match = this.matches.get(matchId);
    if (!match || isTerminalMatchState(match.state)) return;

    match.disconnectedPlayers.add(playerId);
    match.players = [
      { ...match.players[0], connected: !match.disconnectedPlayers.has(match.players[0].id) },
      { ...match.players[1], connected: !match.disconnectedPlayers.has(match.players[1].id) },
    ];

    const player = match.players.find((p) => p.id === playerId)!;
    const graceMs = match.botIdentity ? AI_RECONNECT_GRACE_MS : RECONNECT_GRACE_MS;
    const graceEndsAt = Date.now() + graceMs;

    const existing = match.disconnectTimers.get(playerId);
    if (existing) clearTimeout(existing.timer);

    const timer = setTimeout(() => {
      void this.handleReconnectGraceExpired(matchId, playerId);
    }, graceMs);

    match.disconnectTimers.set(playerId, { timer, graceEndsAt });

    this.io.to(this.matchRoom(matchId)).emit('player:disconnect', {
      matchId,
      playerId,
      username: player.username,
      gracePeriodMs: graceMs,
      graceEndsAt,
    });

    logger.info('player.disconnected_in_match', { matchId, playerId, graceEndsAt });
  }

  private async handleReconnectGraceExpired(
    matchId: string,
    disconnectedPlayerId: string,
  ): Promise<void> {
    const match = this.matches.get(matchId);
    if (!match || isTerminalMatchState(match.state)) return;
    if (!match.disconnectedPlayers.has(disconnectedPlayerId)) return;

    if (match.state === 'MATCHED' || match.state === 'READY' || match.state === 'COUNTDOWN') {
      await this.cancelMatch(
        match,
        'player_cancelled',
        'A player disconnected before the match started.',
      );
      return;
    }

    const opponent = match.players.find((p) => p.id !== disconnectedPlayerId)!;
    const bothDisconnected = match.disconnectedPlayers.has(opponent.id);

    await this.finalizeMatch(match, 'ABANDONED', {
      winnerId: bothDisconnected ? null : opponent.id,
      loserId: bothDisconnected ? null : disconnectedPlayerId,
      reason: 'disconnect_timeout',
    });
  }

  async handlePlayerReconnect(
    playerId: string,
    requestedMatchId?: string,
  ): Promise<ActiveMatchSnapshot | null> {
    const matchId =
      requestedMatchId ||
      this.getActiveMatchIdForPlayer(playerId) ||
      this.playerLatestMatch.get(playerId);

    if (!matchId) return null;
    const match = this.matches.get(matchId);
    if (!match) return null;
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_match_snapshot_access', { playerId, matchId });
      return null;
    }

    // Re-bind user's sockets to match room
    const sockets = await this.io.in(this.userRoom(playerId)).fetchSockets();
    for (const s of sockets) {
      await s.join(this.matchRoom(matchId));
    }

    const wasDisconnected = match.disconnectedPlayers.has(playerId);
    if (wasDisconnected) {
      match.disconnectedPlayers.delete(playerId);
      const dt = match.disconnectTimers.get(playerId);
      if (dt) {
        clearTimeout(dt.timer);
        match.disconnectTimers.delete(playerId);
      }
      match.players = [
        { ...match.players[0], connected: !match.disconnectedPlayers.has(match.players[0].id) },
        { ...match.players[1], connected: !match.disconnectedPlayers.has(match.players[1].id) },
      ];
    }

    const snapshot = this.buildSnapshotForPlayer(match, playerId);

    if (wasDisconnected) {
      const player = match.players.find((p) => p.id === playerId)!;
      this.io.to(this.matchRoom(matchId)).emit('player:reconnect', {
        matchId,
        playerId,
        username: player.username,
      });
      logger.info('player.reconnected_in_match', { matchId, playerId });
    }

    return snapshot;
  }

  buildSnapshotForPlayer(match: ActiveMatch, playerId: string): ActiveMatchSnapshot {
    const activeRound = match.currentRoundIndex >= 0 ? match.rounds[match.currentRoundIndex] : null;

    let roundPayload: RoundChallengeClientPayload | null = null;
    let submittedPlayerIds: string[] = [];

    if (activeRound && (match.state === 'ACTIVE' || match.state === 'ROUND_COMPLETED')) {
      roundPayload = this.buildClientRoundPayload(match, activeRound, playerId);
      if (match.mode === 'COUNTRY_HANGMAN') {
        submittedPlayerIds = match.players
          .filter((p) => activeRound.hangmanStates.get(p.id)?.completedAtMs !== null)
          .map((p) => p.id);
      } else {
        submittedPlayerIds = Array.from(activeRound.submissions.keys());
      }
    }

    const opponent = match.players.find((p) => p.id !== playerId)!;
    const oppDisconnect = match.disconnectTimers.get(opponent.id);

    return {
      matchId: match.matchId,
      state: match.state,
      mode: match.mode,
      isAiMatch: match.isAiMatch,
      players: match.players,
      scores: { ...match.scores },
      readyDeadlineAt: match.createdAtMs + READY_TIMEOUT_MS,
      ownAnswer: activeRound?.submissions.get(playerId)?.submittedAnswer,
      currentRoundNumber: Math.max(0, match.currentRoundIndex + 1),
      totalRounds: MATCH_ROUNDS_COUNT,
      round: roundPayload,
      submittedPlayerIds,
      opponentDisconnected: match.disconnectedPlayers.has(opponent.id),
      reconnectGraceEndsAt: oppDisconnect?.graceEndsAt ?? null,
      countdownEndsAt: match.countdownEndsAt,
      completedRounds: match.completedRoundPayloads,
      finalResult: match.finalResult,
    };
  }

  async handleRematch(
    playerId: string,
    matchId: string,
    accept: boolean,
  ): Promise<{ ok: boolean; error?: string }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      return { ok: false, error: 'Unauthorized' };
    }
    if (match.state !== 'MATCH_COMPLETED' && match.state !== 'ABANDONED') {
      return { ok: false, error: 'Rematch only available after match completion' };
    }
    if (match.rematchDeclined) return { ok: false, error: 'Rematch declined' };
    if (match.nextMatchId) {
      return { ok: true };
    }

    if (!accept) {
      match.rematchDeclined = true;
      this.io.to(this.matchRoom(matchId)).emit('match:rematch', {
        matchId,
        requestedByPlayerId: playerId,
        acceptedPlayerIds: Array.from(match.rematchAccepts),
        declinedByPlayerId: playerId,
      });
      return { ok: true };
    }

    match.rematchAccepts.add(playerId);

    if (match.botIdentity) {
      if (this.getActiveMatchIdForPlayer(playerId)) {
        return { ok: false, error: 'You are already in another match' };
      }
      const nextMatch = await this.createAiMatch({
        humanPlayerId: playerId,
        bot: match.botIdentity,
        mode: match.mode,
        disguisedOnlineMatch: match.disguisedOnlineMatch,
      });
      match.nextMatchId = nextMatch.matchId;

      this.io.to(this.matchRoom(matchId)).emit('match:rematch', {
        matchId,
        requestedByPlayerId: playerId,
        acceptedPlayerIds: [playerId, match.players[1].id],
        newMatchId: nextMatch.matchId,
      });
      return { ok: true };
    }

    if (match.rematchAccepts.size === 2) {
      const [p1, p2] = match.players;
      if (this.getActiveMatchIdForPlayer(p1.id) || this.getActiveMatchIdForPlayer(p2.id)) {
        return { ok: false, error: 'One player is already in another match' };
      }
      const nextMatch = await this.createMatch(p1.id, p2.id);
      match.nextMatchId = nextMatch.matchId;

      this.io.to(this.matchRoom(matchId)).emit('match:rematch', {
        matchId,
        requestedByPlayerId: playerId,
        acceptedPlayerIds: Array.from(match.rematchAccepts),
        newMatchId: nextMatch.matchId,
      });
      return { ok: true };
    }

    this.io.to(this.matchRoom(matchId)).emit('match:rematch', {
      matchId,
      requestedByPlayerId: playerId,
      acceptedPlayerIds: Array.from(match.rematchAccepts),
    });

    return { ok: true };
  }

  async handleEmoteSend(
    playerId: string,
    matchId: string,
    emoteId: string,
  ): Promise<{ ok: boolean; error?: string; retryAfterMs?: number }> {
    const match = this.matches.get(matchId);
    if (!match) return { ok: false, error: 'Match not found' };
    if (!this.isParticipant(match, playerId)) {
      logger.security('unauthorized_emote_send', { playerId, matchId });
      return { ok: false, error: 'Unauthorized match access' };
    }
    if (isTerminalMatchState(match.state)) {
      return { ok: false, error: 'Emotes cannot be sent after match completion' };
    }

    const emote = getEmoteById(emoteId);
    if (!emote || !emote.unlockedByDefault) {
      return { ok: false, error: 'Invalid or locked emote' };
    }

    const now = Date.now();
    const lastSent = match.emoteLastSentAt.get(playerId) ?? 0;
    const elapsed = now - lastSent;
    if (elapsed < EMOTE_COOLDOWN_MS) {
      return {
        ok: false,
        error: 'Emote cooldown active',
        retryAfterMs: EMOTE_COOLDOWN_MS - elapsed,
      };
    }

    match.emoteLastSentAt.set(playerId, now);
    const sender = match.players.find((p) => p.id === playerId)!;

    this.io.to(this.matchRoom(matchId)).emit('emote:received', {
      matchId,
      senderId: sender.id,
      senderUsername: sender.username,
      isAi: Boolean(sender.isAi) && !match.disguisedOnlineMatch,
      emoteId: emote.id,
      sentAt: now,
    });

    return { ok: true };
  }

  private isParticipant(match: ActiveMatch, playerId: string): boolean {
    return match.players[0].id === playerId || match.players[1].id === playerId;
  }

  private clearMatchTimers(match: ActiveMatch): void {
    this.botEngine.clearMatchTimers(match.matchId);
    if (match.readyTimer) {
      clearTimeout(match.readyTimer);
      match.readyTimer = null;
    }
    if (match.botReadyTimer) {
      clearTimeout(match.botReadyTimer);
      match.botReadyTimer = null;
    }
    if (match.countdownTimer) {
      clearTimeout(match.countdownTimer);
      match.countdownTimer = null;
    }
    if (match.intermissionTimer) {
      clearTimeout(match.intermissionTimer);
      match.intermissionTimer = null;
    }
    for (const r of match.rounds) {
      if (r.roundTimer) {
        clearTimeout(r.roundTimer);
        r.roundTimer = null;
      }
    }
    for (const dt of match.disconnectTimers.values()) {
      clearTimeout(dt.timer);
    }
    match.disconnectTimers.clear();
  }

  private async persistMatchSnapshotToRedis(match: ActiveMatch): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.set(
        `countryclash:match:${match.matchId}:state`,
        JSON.stringify({
          matchId: match.matchId,
          mode: match.mode,
          state: match.state,
          scores: match.scores,
          currentRoundIndex: match.currentRoundIndex,
          updatedAt: Date.now(),
        }),
        'EX',
        3600,
      );
    } catch {
      // Best-effort coordination cache
    }
  }
}
