import { z } from 'zod';
import type {
  ActiveMatchSnapshot,
  GameMode,
  HangmanBoardState,
  MatchEndPayload,
  MatchState,
  PlayerSummary,
  RoundChallengeClientPayload,
  RoundEndPayload,
} from './types.js';

export const QueueJoinSchema = z
  .object({
    preferredRegion: z.string().max(32).optional(),
  })
  .strict();

export const CreateAiMatchSchema = z
  .object({
    botId: z.string().min(1).max(64).optional(),
    randomizeBot: z.boolean().default(false),
    difficulty: z.enum(['easy', 'medium', 'hard', 'expert']).default('medium'),
    countrySelectionMode: z.enum(['auto_weighted', 'random', 'manual']).default('auto_weighted'),
    preferredCountryIso3: z.string().length(3).optional(),
    botCountryIso3: z.string().length(3).optional(),
    mode: z.enum(['RANDOM', 'FLAG_ROULETTE', 'COUNTRY_HANGMAN', 'BORDER_BATTLE']).default('RANDOM'),
  })
  .strict();

export const MatchReadySchema = z
  .object({
    matchId: z.string().uuid(),
    ready: z.boolean().default(true),
  })
  .strict();

export const AnswerSubmitSchema = z
  .object({
    matchId: z.string().uuid(),
    roundId: z.string().uuid(),
    answer: z.string().min(1).max(64),
  })
  .strict();

export const HangmanGuessSchema = z
  .object({
    matchId: z.string().uuid(),
    roundId: z.string().uuid(),
    letter: z
      .string()
      .trim()
      .length(1)
      .regex(/^[A-Za-z]$/, 'Letter must be A-Z'),
  })
  .strict();

export const HangmanSolveSchema = z
  .object({
    matchId: z.string().uuid(),
    roundId: z.string().uuid(),
    guess: z.string().trim().min(2).max(100),
  })
  .strict();

export const MatchRematchSchema = z
  .object({
    matchId: z.string().uuid(),
    accept: z.boolean().default(true),
  })
  .strict();

export const PlayerReconnectSchema = z
  .object({
    matchId: z.string().uuid().optional(),
  })
  .strict();

export const EmoteSendSchema = z
  .object({
    matchId: z.string().uuid(),
    emoteId: z.string().min(1).max(64),
  })
  .strict();

export interface QueueStatusEvent {
  inQueue: boolean;
  waitTimeMs: number;
  currentRatingRange: number;
  queueSize: number;
  statusText: string;
}

export interface MatchFoundEvent {
  matchId: string;
  mode: GameMode;
  state: MatchState;
  isAiMatch?: boolean;
  players: PlayerSummary[];
  readyDeadlineAt: number;
}

export interface MatchReadyEvent {
  matchId: string;
  state: MatchState;
  readyPlayerIds: string[];
  countdownEndsAt: number | null;
}

export interface MatchStartEvent {
  matchId: string;
  mode: GameMode;
  state: MatchState;
  isAiMatch?: boolean;
  players: PlayerSummary[];
  totalRounds: number;
}

export interface RoundStartEvent {
  matchId: string;
  round: RoundChallengeClientPayload;
  scores: Record<string, number>;
}

export interface AnswerResultEvent {
  matchId: string;
  roundId: string;
  accepted: boolean;
  isCorrect?: boolean;
  reason?: string;
  hangmanBoard?: HangmanBoardState;
  locked: boolean;
  pointsAwarded?: number;
}

export interface ScoreUpdateEvent {
  matchId: string;
  roundId: string;
  scores: Record<string, number>;
  submittedPlayerIds: string[];
  completedPlayerIds?: string[];
  roundEndsAt?: number;
}

export interface PlayerDisconnectEvent {
  matchId: string;
  playerId: string;
  username: string;
  gracePeriodMs: number;
  graceEndsAt: number;
}

export interface PlayerReconnectEvent {
  matchId: string;
  playerId: string;
  username: string;
  snapshot?: ActiveMatchSnapshot;
}

export interface MatchCancelledEvent {
  matchId: string;
  reason: 'ready_timeout' | 'player_cancelled' | 'server_error';
  message: string;
}

export interface RematchStatusEvent {
  matchId: string;
  requestedByPlayerId: string;
  acceptedPlayerIds: string[];
  declinedByPlayerId?: string;
  newMatchId?: string;
}

export interface SocketErrorEvent {
  code: string;
  message: string;
}

export interface EmoteReceivedEvent {
  matchId: string;
  senderId: string;
  senderUsername: string;
  isAi: boolean;
  emoteId: string;
  sentAt: number;
}

export interface ClientToServerEvents {
  'queue:join': (
    payload: z.infer<typeof QueueJoinSchema>,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'queue:leave': (ack?: (res: { ok: boolean }) => void) => void;
  'match:create-ai': (
    payload: z.infer<typeof CreateAiMatchSchema>,
    ack?: (res: { ok: boolean; matchId?: string; error?: string }) => void,
  ) => void;
  'match:leave': (
    payload: { matchId: string },
    ack: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'match:ready': (
    payload: z.infer<typeof MatchReadySchema>,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'answer:submit': (
    payload: z.infer<typeof AnswerSubmitSchema>,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'hangman:guess': (
    payload: z.infer<typeof HangmanGuessSchema>,
    ack?: (res: { ok: boolean; error?: string; board?: HangmanBoardState }) => void,
  ) => void;
  'hangman:solve': (
    payload: z.infer<typeof HangmanSolveSchema>,
    ack?: (res: {
      ok: boolean;
      error?: string;
      board?: HangmanBoardState;
      correct?: boolean;
    }) => void,
  ) => void;
  'match:rematch': (
    payload: z.infer<typeof MatchRematchSchema>,
    ack?: (res: { ok: boolean; error?: string }) => void,
  ) => void;
  'player:reconnect': (
    payload: z.infer<typeof PlayerReconnectSchema>,
    ack?: (res: { ok: boolean; snapshot?: ActiveMatchSnapshot | null; error?: string }) => void,
  ) => void;
  'emote:send': (
    payload: z.infer<typeof EmoteSendSchema>,
    ack?: (res: { ok: boolean; error?: string; retryAfterMs?: number }) => void,
  ) => void;
}

export interface ServerToClientEvents {
  'queue:status': (payload: QueueStatusEvent) => void;
  'match:found': (payload: MatchFoundEvent) => void;
  'match:ready': (payload: MatchReadyEvent) => void;
  'match:start': (payload: MatchStartEvent) => void;
  'round:start': (payload: RoundStartEvent) => void;
  'answer:result': (payload: AnswerResultEvent) => void;
  'score:update': (payload: ScoreUpdateEvent) => void;
  'round:end': (payload: RoundEndPayload) => void;
  'match:end': (payload: MatchEndPayload) => void;
  'player:disconnect': (payload: PlayerDisconnectEvent) => void;
  'player:reconnect': (payload: PlayerReconnectEvent) => void;
  'match:cancelled': (payload: MatchCancelledEvent) => void;
  'match:rematch': (payload: RematchStatusEvent) => void;
  'emote:received': (payload: EmoteReceivedEvent) => void;
  'error:event': (payload: SocketErrorEvent) => void;
}
