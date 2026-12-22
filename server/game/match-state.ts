import crypto from 'node:crypto';
import type { BotIdentity } from '../../src/shared/ai-types.js';
import type {
  CountryRecord,
  GameMode,
  HangmanBoardState,
  MatchEndPayload,
  MatchState,
  PlayerSummary,
  RoundEndPayload,
} from '../../src/shared/types.js';
import {
  generateBorderBattleChoices,
  pickChallengeCountries,
  type ServerBorderChoice,
} from '../geo/country-store.js';
import { MATCH_ROUNDS_COUNT } from '../../src/shared/constants.js';
interface InternalSubmission {
  playerId: string;
  submittedAnswer: string;
  submittedLabel: string | null;
  isCorrect: boolean;
  receivedAtMs: number;
  submissionSeq: number;
  responseTimeMs: number;
}

export interface InternalHangmanState {
  board: HangmanBoardState;
  completedAtMs: number | null;
  completionSeq: number;
  completionBonus: number;
  firstBonus: number;
  timeBonus: number;
}

export interface InternalRound {
  roundId: string;
  roundNumber: number;
  country: CountryRecord;
  choices: ServerBorderChoice[] | null;
  startedAtMs: number;
  endsAtMs: number;
  completed: boolean;
  submissions: Map<string, InternalSubmission>;
  hangmanStates: Map<string, InternalHangmanState>;
  roundTimer: ReturnType<typeof setTimeout> | null;
}

export interface ActiveMatch {
  matchId: string;
  mode: GameMode;
  state: MatchState;
  isAiMatch: boolean;
  disguisedOnlineMatch: boolean;
  botIdentity: BotIdentity | null;
  startedAtIso: string | null;
  players: [PlayerSummary, PlayerSummary];
  readySet: Set<string>;
  scores: Record<string, number>;
  rounds: InternalRound[];
  currentRoundIndex: number; // -1 before round 1
  completedRoundPayloads: RoundEndPayload[];
  finalResult: MatchEndPayload | null;
  readyTimer: ReturnType<typeof setTimeout> | null;
  botReadyTimer: ReturnType<typeof setTimeout> | null;
  countdownTimer: ReturnType<typeof setTimeout> | null;
  countdownEndsAt: number | null;
  intermissionTimer: ReturnType<typeof setTimeout> | null;
  disconnectTimers: Map<string, { timer: ReturnType<typeof setTimeout>; graceEndsAt: number }>;
  disconnectedPlayers: Set<string>;
  rematchAccepts: Set<string>;
  rematchDeclined: boolean;
  nextMatchId: string | null;
  emoteLastSentAt: Map<string, number>;
  submissionSeqCounter: number;
  createdAtMs: number;
}

export function newMatch(
  matchId: string,
  mode: GameMode,
  p1: PlayerSummary,
  p2: PlayerSummary,
  bot: BotIdentity | null = null,
  disguisedOnlineMatch = false,
): ActiveMatch {
  const selectedCountries = pickChallengeCountries(mode, MATCH_ROUNDS_COUNT);
  const rounds: InternalRound[] = selectedCountries.map((country, idx) => ({
    roundId: crypto.randomUUID(),
    roundNumber: idx + 1,
    country,
    choices: mode === 'BORDER_BATTLE' ? generateBorderBattleChoices(country) : null,
    startedAtMs: 0,
    endsAtMs: 0,
    completed: false,
    submissions: new Map(),
    hangmanStates: new Map(),
    roundTimer: null,
  }));

  return {
    matchId,
    mode,
    state: 'WAITING',
    isAiMatch: Boolean(bot) && !disguisedOnlineMatch,
    disguisedOnlineMatch,
    botIdentity: bot,
    startedAtIso: null,
    players: [
      { ...p1, ready: false, connected: true },
      { ...p2, ready: false, connected: true },
    ],
    readySet: new Set(),
    scores: { [p1.id]: 0, [p2.id]: 0 },
    rounds,
    currentRoundIndex: -1,
    completedRoundPayloads: [],
    finalResult: null,
    readyTimer: null,
    botReadyTimer: null,
    countdownTimer: null,
    countdownEndsAt: null,
    intermissionTimer: null,
    disconnectTimers: new Map(),
    disconnectedPlayers: new Set(),
    rematchAccepts: new Set(),
    rematchDeclined: false,
    nextMatchId: null,
    emoteLastSentAt: new Map(),
    submissionSeqCounter: 0,
    createdAtMs: Date.now(),
  };
}
