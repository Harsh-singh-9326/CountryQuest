'use client';

import { useRouter } from 'next/navigation';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  CreateAiMatchSchema,
  EmoteReceivedEvent,
  QueueStatusEvent,
  RematchStatusEvent,
  ServerToClientEvents,
} from '../../shared/events';
import {
  DEFAULT_EQUIPPED_EMOTES,
  EMOTE_DISPLAY_MS,
} from '../../shared/emotes';
import type { z } from 'zod';
import type {
  ActiveMatchSnapshot,
  HangmanBoardState,
  MatchEndPayload,
  RoundEndPayload,
} from '../../shared/types';
import { useAuth } from './AuthProvider';

export type SocketConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

interface SocketContextValue {
  connectionStatus: SocketConnectionStatus;
  connectionError: string | null;
  queueStatus: QueueStatusEvent;
  activeMatch: ActiveMatchSnapshot | null;
  lastAnswerFeedback: {
    roundId: string;
    accepted: boolean;
    reason?: string;
    locked: boolean;
    pointsAwarded?: number;
  } | null;
  rematchStatus: RematchStatusEvent | null;
  cancelledNotice: { matchId: string; message: string } | null;
  equippedEmotes: string[];
  muteEmotes: boolean;
  setMuteEmotes: (mute: boolean) => void;
  activeEmotesByPlayer: Record<string, EmoteReceivedEvent>;
  joinQueue: () => Promise<{ ok: boolean; error?: string }>;
  leaveQueue: () => Promise<void>;
  startAiMatch: (
    payload: z.infer<typeof CreateAiMatchSchema>
  ) => Promise<{ ok: boolean; matchId?: string; error?: string }>;
  sendReady: (matchId: string, ready?: boolean) => Promise<{ ok: boolean; error?: string }>;
  sendEmote: (
    matchId: string,
    emoteId: string
  ) => Promise<{ ok: boolean; error?: string; retryAfterMs?: number }>;
  submitAnswer: (
    matchId: string,
    roundId: string,
    answer: string
  ) => Promise<{ ok: boolean; error?: string }>;
  guessHangmanLetter: (
    matchId: string,
    roundId: string,
    letter: string
  ) => Promise<{ ok: boolean; error?: string; board?: HangmanBoardState }>;
  solveHangmanName: (
    matchId: string,
    roundId: string,
    guess: string
  ) => Promise<{ ok: boolean; error?: string; board?: HangmanBoardState; correct?: boolean }>;
  sendRematch: (matchId: string, accept?: boolean) => Promise<{ ok: boolean; error?: string }>;
  requestReconnectSnapshot: (matchId?: string) => Promise<ActiveMatchSnapshot | null>;
  clearCancelledNotice: () => void;
  retryConnection: () => void;
}

const DEFAULT_QUEUE_STATUS: QueueStatusEvent = {
  inQueue: false,
  waitTimeMs: 0,
  currentRatingRange: 100,
  queueSize: 0,
  statusText: 'Idle',
};

const SocketContext = createContext<SocketContextValue | null>(null);

function resolveGameServerUrl(): string {
  if (typeof window === 'undefined') {
    return process.env.NEXT_PUBLIC_GAME_SERVER_URL || 'http://localhost:3101';
  }
  const envUrl = process.env.NEXT_PUBLIC_GAME_SERVER_URL;
  if (envUrl && envUrl.trim().length > 0) return envUrl;
  return `${window.location.protocol}//${window.location.hostname}:3101`;
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user, socketToken, refreshUser } = useAuth();
  const router = useRouter();
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

  const [connectionStatus, setConnectionStatus] =
    useState<SocketConnectionStatus>('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [queueStatus, setQueueStatus] =
    useState<QueueStatusEvent>(DEFAULT_QUEUE_STATUS);
  const [activeMatch, setActiveMatch] = useState<ActiveMatchSnapshot | null>(null);
  const [lastAnswerFeedback, setLastAnswerFeedback] =
    useState<SocketContextValue['lastAnswerFeedback']>(null);
  const [rematchStatus, setRematchStatus] = useState<RematchStatusEvent | null>(null);
  const [cancelledNotice, setCancelledNotice] = useState<{
    matchId: string;
    message: string;
  } | null>(null);
  const [equippedEmotes, setEquippedEmotes] = useState<string[]>(DEFAULT_EQUIPPED_EMOTES);
  const [muteEmotes, setMuteEmotesState] = useState(false);
  const muteEmotesRef = useRef(false);
  const [activeEmotesByPlayer, setActiveEmotesByPlayer] = useState<
    Record<string, EmoteReceivedEvent>
  >({});
  const emoteTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const [connectNonce, setConnectNonce] = useState(0);

  muteEmotesRef.current = muteEmotes;

  useEffect(() => {
    if (!user) return;
    fetch('/api/emotes/deck', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.deck) {
          setEquippedEmotes(data.deck.equippedEmotes ?? DEFAULT_EQUIPPED_EMOTES);
          setMuteEmotesState(Boolean(data.deck.muteEmotes));
        }
      })
      .catch(() => {});
  }, [user?.id]);

  useEffect(() => {
    if (!user || !socketToken) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setConnectionStatus('idle');
      setConnectionError(null);
      setQueueStatus(DEFAULT_QUEUE_STATUS);
      setActiveMatch(null);
      return;
    }

    setConnectionStatus('connecting');
    setConnectionError(null);

    const url = resolveGameServerUrl();
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(url, {
      auth: { token: socketToken },
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus('connected');
      setConnectionError(null);
    });

    socket.on('disconnect', (reason) => {
      if (reason === 'io client disconnect') {
        setConnectionStatus('idle');
      } else {
        setConnectionStatus('reconnecting');
      }
    });

    socket.on('connect_error', (err) => {
      setConnectionStatus('error');
      setConnectionError(err.message || 'Unable to connect to game server');
    });

    socket.on('queue:status', (status) => {
      setQueueStatus(status);
    });

    socket.on('match:found', (payload) => {
      setQueueStatus(DEFAULT_QUEUE_STATUS);
      setCancelledNotice(null);
      setRematchStatus(null);
      setLastAnswerFeedback(null);
      setActiveMatch({
        matchId: payload.matchId,
        state: payload.state,
        mode: payload.mode,
        isAiMatch: payload.isAiMatch,
        players: payload.players,
        scores: Object.fromEntries(payload.players.map((p) => [p.id, 0])),
        currentRoundNumber: 0,
        totalRounds: 5,
        round: null,
        submittedPlayerIds: [],
        opponentDisconnected: false,
        reconnectGraceEndsAt: null,
        countdownEndsAt: null,
        completedRounds: [],
        finalResult: null,
      });
      router.push(`/match/${payload.matchId}`);
    });

    socket.on('match:ready', (payload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          state: payload.state,
          countdownEndsAt: payload.countdownEndsAt,
          players: prev.players.map((p) => ({
            ...p,
            ready: payload.readyPlayerIds.includes(p.id),
          })),
        };
      });
    });

    socket.on('match:start', (payload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          state: payload.state,
          countdownEndsAt: null,
          players: payload.players,
        };
      });
    });

    socket.on('round:start', (payload) => {
      setLastAnswerFeedback(null);
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          state: 'ACTIVE',
          currentRoundNumber: payload.round.roundNumber,
          round: payload.round,
          scores: payload.scores,
          submittedPlayerIds: [],
        };
      });
    });

    socket.on('answer:result', (payload) => {
      setLastAnswerFeedback({
        roundId: payload.roundId,
        accepted: payload.accepted,
        reason: payload.reason,
        locked: payload.locked,
        pointsAwarded: payload.pointsAwarded,
      });

      if (payload.hangmanBoard) {
        setActiveMatch((prev) => {
          if (!prev || !prev.round || prev.round.mode !== 'COUNTRY_HANGMAN') return prev;
          return {
            ...prev,
            round: {
              ...prev.round,
              board: payload.hangmanBoard!,
            },
          };
        });
      }
    });

    socket.on('score:update', (payload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          scores: payload.scores,
          submittedPlayerIds: payload.submittedPlayerIds,
        };
      });
    });

    socket.on('round:end', (payload: RoundEndPayload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        const alreadyRecorded = prev.completedRounds.some(
          (r) => r.roundId === payload.roundId
        );
        return {
          ...prev,
          state: 'ROUND_COMPLETED',
          scores: payload.scores,
          completedRounds: alreadyRecorded
            ? prev.completedRounds
            : [...prev.completedRounds, payload],
        };
      });
    });

    socket.on('match:end', (payload: MatchEndPayload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          state: payload.state,
          finalResult: payload,
          completedRounds: payload.rounds,
        };
      });
      void refreshUser();
    });

    socket.on('player:disconnect', (payload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        return {
          ...prev,
          opponentDisconnected: payload.playerId !== user.id,
          reconnectGraceEndsAt: payload.graceEndsAt,
          players: prev.players.map((p) =>
            p.id === payload.playerId ? { ...p, connected: false } : p
          ),
        };
      });
    });

    socket.on('player:reconnect', (payload) => {
      if (payload.snapshot) {
        setActiveMatch(payload.snapshot);
      } else {
        setActiveMatch((prev) => {
          if (!prev || prev.matchId !== payload.matchId) return prev;
          return {
            ...prev,
            opponentDisconnected: false,
            reconnectGraceEndsAt: null,
            players: prev.players.map((p) =>
              p.id === payload.playerId ? { ...p, connected: true } : p
            ),
          };
        });
      }
    });

    socket.on('match:cancelled', (payload) => {
      setCancelledNotice({ matchId: payload.matchId, message: payload.message });
      setActiveMatch((prev) =>
        prev && prev.matchId === payload.matchId
          ? { ...prev, state: 'CANCELLED' }
          : prev
      );
    });

    socket.on('match:rematch', (payload) => {
      setRematchStatus(payload);
    });

    socket.on('emote:received', (payload) => {
      // Muting hides incoming opponent reactions without affecting gameplay
      if (muteEmotesRef.current && payload.senderId !== user.id) {
        return;
      }
      setActiveEmotesByPlayer((prev) => ({ ...prev, [payload.senderId]: payload }));
      const prevTimer = emoteTimersRef.current[payload.senderId];
      if (prevTimer) clearTimeout(prevTimer);
      emoteTimersRef.current[payload.senderId] = setTimeout(() => {
        setActiveEmotesByPlayer((prev) => {
          const next = { ...prev };
          delete next[payload.senderId];
          return next;
        });
      }, EMOTE_DISPLAY_MS);
    });

    socket.on('error:event', (payload) => {
      setConnectionError(payload.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id, socketToken, connectNonce, router, refreshUser]);

  const joinQueue = useCallback(async () => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected to game server' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.emit('queue:join', {}, (res) => resolve(res));
    });
  }, []);

  const leaveQueue = useCallback(async () => {
    const s = socketRef.current;
    if (!s || !s.connected) return;
    await new Promise<void>((resolve) => {
      s.emit('queue:leave', () => resolve());
    });
    setQueueStatus(DEFAULT_QUEUE_STATUS);
  }, []);

  const startAiMatch = useCallback(
    async (payload: z.infer<typeof CreateAiMatchSchema>) => {
      const s = socketRef.current;
      if (!s || !s.connected) return { ok: false, error: 'Not connected to game server' };
      return new Promise<{ ok: boolean; matchId?: string; error?: string }>((resolve) => {
        s.emit('match:create-ai', payload, (res) => resolve(res));
      });
    },
    []
  );

  const sendReady = useCallback(async (matchId: string, ready = true) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.emit('match:ready', { matchId, ready }, (res) => resolve(res));
    });
  }, []);

  const sendEmote = useCallback(async (matchId: string, emoteId: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string; retryAfterMs?: number }>((resolve) => {
      s.emit('emote:send', { matchId, emoteId }, (res) => resolve(res));
    });
  }, []);

  const setMuteEmotes = useCallback((mute: boolean) => {
    setMuteEmotesState(mute);
    if (mute) {
      setActiveEmotesByPlayer((prev) => {
        if (!user) return {};
        return prev[user.id] ? { [user.id]: prev[user.id] } : {};
      });
    }
    void fetch('/api/emotes/deck', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ muteEmotes: mute }),
    }).catch(() => {});
  }, [user]);

  const submitAnswer = useCallback(
    async (matchId: string, roundId: string, answer: string) => {
      const s = socketRef.current;
      if (!s || !s.connected) return { ok: false, error: 'Not connected' };
      return new Promise<{ ok: boolean; error?: string }>((resolve) => {
        s.emit('answer:submit', { matchId, roundId, answer }, (res) => resolve(res));
      });
    },
    []
  );

  const guessHangmanLetter = useCallback(
    async (matchId: string, roundId: string, letter: string) => {
      const s = socketRef.current;
      if (!s || !s.connected) return { ok: false, error: 'Not connected' };
      return new Promise<{ ok: boolean; error?: string; board?: HangmanBoardState }>(
        (resolve) => {
          s.emit('hangman:guess', { matchId, roundId, letter }, (res) => resolve(res));
        }
      );
    },
    []
  );

  const solveHangmanName = useCallback(
    async (matchId: string, roundId: string, guess: string) => {
      const s = socketRef.current;
      if (!s || !s.connected) return { ok: false, error: 'Not connected' };
      return new Promise<{
        ok: boolean;
        error?: string;
        board?: HangmanBoardState;
        correct?: boolean;
      }>((resolve) => {
        s.emit('hangman:solve', { matchId, roundId, guess }, (res) => resolve(res));
      });
    },
    []
  );

  const sendRematch = useCallback(async (matchId: string, accept = true) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.emit('match:rematch', { matchId, accept }, (res) => resolve(res));
    });
  }, []);

  const requestReconnectSnapshot = useCallback(async (matchId?: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return null;
    return new Promise<ActiveMatchSnapshot | null>((resolve) => {
      s.emit('player:reconnect', matchId ? { matchId } : {}, (res) => {
        if (res.ok && res.snapshot) {
          setActiveMatch(res.snapshot);
          resolve(res.snapshot);
        } else {
          resolve(null);
        }
      });
    });
  }, []);

  const retryConnection = useCallback(() => {
    setConnectNonce((n) => n + 1);
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connectionStatus,
        connectionError,
        queueStatus,
        activeMatch,
        lastAnswerFeedback,
        rematchStatus,
        cancelledNotice,
        equippedEmotes,
        muteEmotes,
        setMuteEmotes,
        activeEmotesByPlayer,
        joinQueue,
        leaveQueue,
        startAiMatch,
        sendReady,
        sendEmote,
        submitAnswer,
        guessHangmanLetter,
        solveHangmanName,
        sendRematch,
        requestReconnectSnapshot,
        clearCancelledNotice: () => setCancelledNotice(null),
        retryConnection,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
