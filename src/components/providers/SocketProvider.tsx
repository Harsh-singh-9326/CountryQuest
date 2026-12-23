'use client';

import { useRouter } from 'next/navigation';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  CreateAiMatchSchema,
  EmoteReceivedEvent,
  QueueStatusEvent,
  RematchStatusEvent,
  ServerToClientEvents,
} from '../../shared/events';
import { DEFAULT_EQUIPPED_EMOTES, EMOTE_DISPLAY_MS } from '../../shared/emotes';
import { isTerminalMatchState } from '../../shared/state-machine';
import type { z } from 'zod';
import type {
  ActiveMatchSnapshot,
  HangmanBoardState,
  MatchEndPayload,
  RoundEndPayload,
} from '../../shared/types';
import { useAuth } from './AuthProvider';

// This client always supplies acknowledgements, so Socket.IO can infer timeout callbacks.
type Requests = {
  [K in keyof ClientToServerEvents]: (
    ...args: Required<Parameters<ClientToServerEvents[K]>>
  ) => void;
};

export type SocketConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error';

interface SocketContextValue {
  connectionStatus: SocketConnectionStatus;
  connectionError: string | null;
  queueStatus: QueueStatusEvent;
  activeMatch: ActiveMatchSnapshot | null;
  lastAnswerFeedback: {
    roundId: string;
    accepted: boolean;
    isCorrect?: boolean;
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
  applyDeck: (ids: string[], muted: boolean) => void;
  leaveMatch: (id: string) => Promise<{ ok: boolean; error?: string }>;
  joinQueue: () => Promise<{ ok: boolean; error?: string }>;
  leaveQueue: () => Promise<void>;
  startAiMatch: (
    payload: z.infer<typeof CreateAiMatchSchema>,
  ) => Promise<{ ok: boolean; matchId?: string; error?: string }>;
  sendReady: (matchId: string, ready?: boolean) => Promise<{ ok: boolean; error?: string }>;
  sendEmote: (
    matchId: string,
    emoteId: string,
  ) => Promise<{ ok: boolean; error?: string; retryAfterMs?: number }>;
  submitAnswer: (
    matchId: string,
    roundId: string,
    answer: string,
  ) => Promise<{ ok: boolean; error?: string }>;
  guessHangmanLetter: (
    matchId: string,
    roundId: string,
    letter: string,
  ) => Promise<{ ok: boolean; error?: string; board?: HangmanBoardState }>;
  solveHangmanName: (
    matchId: string,
    roundId: string,
    guess: string,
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
  const envUrl = process.env.NEXT_PUBLIC_GAME_SERVER_URL?.trim();
  if (envUrl && envUrl.length > 0) {
    try {
      const parsed = new URL(envUrl);
      const isLocalTarget = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (isLocalTarget && parsed.hostname !== window.location.hostname) {
        return `${window.location.protocol}//${window.location.hostname}:${parsed.port || '3101'}`;
      }
    } catch {
      // Use raw configured URL below
    }
    return envUrl;
  }
  if (window.location.protocol === 'https:' && !window.location.port) {
    return window.location.origin;
  }
  const gamePort = window.location.port === '8080' ? '8081' : '3101';
  return `${window.location.protocol}//${window.location.hostname}:${gamePort}`;
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { user, settings, socketToken, refreshUser } = useAuth();
  const router = useRouter();
  const tokenRef = useRef(socketToken);
  tokenRef.current = socketToken;
  const authenticated = Boolean(socketToken);
  const socketRef = useRef<Socket<ServerToClientEvents, Requests> | null>(null);

  const [connectionStatus, setConnectionStatus] = useState<SocketConnectionStatus>('idle');
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatusEvent>(DEFAULT_QUEUE_STATUS);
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
    if (!user || !authenticated) {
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
    const socket: Socket<ServerToClientEvents, Requests> = io(url, {
      auth: (provide) => provide({ token: tokenRef.current }),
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
      setQueueStatus(DEFAULT_QUEUE_STATUS);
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
        readyDeadlineAt: payload.readyDeadlineAt,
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
      // Players already committed by picking Play Online or Start Battle — auto-ready immediately.
      socket.emit('match:ready', { matchId: payload.matchId, ready: true }, () => {});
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
          ownAnswer: undefined,
          scores: payload.scores,
          submittedPlayerIds: [],
        };
      });
    });

    socket.on('answer:result', (payload) => {
      setLastAnswerFeedback({
        roundId: payload.roundId,
        accepted: payload.accepted,
        isCorrect: payload.isCorrect,
        reason: payload.reason,
        locked: payload.locked,
        pointsAwarded: payload.pointsAwarded,
      });

      if (payload.hangmanBoard) {
        setActiveMatch((prev) => {
          if (
            !prev ||
            prev.matchId !== payload.matchId ||
            prev.round?.roundId !== payload.roundId ||
            prev.round.mode !== 'COUNTRY_HANGMAN'
          )
            return prev;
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
          round:
            prev.round && payload.roundEndsAt && prev.round.roundId === payload.roundId
              ? { ...prev.round, endsAt: payload.roundEndsAt }
              : prev.round,
        };
      });
    });

    socket.on('round:end', (payload: RoundEndPayload) => {
      setActiveMatch((prev) => {
        if (!prev || prev.matchId !== payload.matchId) return prev;
        const alreadyRecorded = prev.completedRounds.some((r) => r.roundId === payload.roundId);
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
            p.id === payload.playerId ? { ...p, connected: false } : p,
          ),
        };
      });
    });

    socket.on('player:reconnect', (payload) => {
      if (payload.snapshot && payload.playerId === user.id) {
        setActiveMatch(payload.snapshot);
        if (
          !isTerminalMatchState(payload.snapshot.state) &&
          typeof window !== 'undefined' &&
          !window.location.pathname.startsWith('/match/') &&
          window.location.pathname !== '/matchmaking'
        ) {
          router.push(`/match/${payload.matchId}`);
        }
      } else {
        setActiveMatch((prev) => {
          if (!prev || prev.matchId !== payload.matchId) return prev;
          return {
            ...prev,
            opponentDisconnected: false,
            reconnectGraceEndsAt: null,
            players: prev.players.map((p) =>
              p.id === payload.playerId ? { ...p, connected: true } : p,
            ),
          };
        });
      }
    });

    socket.on('match:cancelled', (payload) => {
      setCancelledNotice({ matchId: payload.matchId, message: payload.message });
      setActiveMatch((prev) =>
        prev && prev.matchId === payload.matchId ? { ...prev, state: 'CANCELLED' } : prev,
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
      Object.values(emoteTimersRef.current).forEach(clearTimeout);
      emoteTimersRef.current = {};
      setActiveEmotesByPlayer({});
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id, authenticated, connectNonce, router, refreshUser]);

  const leaveMatch = useCallback(async (matchId: string) => {
    const socket = socketRef.current;
    if (!socket?.connected) return { ok: false, error: 'Not connected' };
    return socket
      .timeout(6000)
      .emitWithAck('match:leave', { matchId })
      .catch(() => ({ ok: false, error: 'Connection lost' }));
  }, []);

  const joinQueue = useCallback(async () => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected to game server' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.timeout(6000).emit(
        'queue:join',
        { preferredRegion: settings?.preferredRegion },
        (err, res) =>
          resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, [settings?.preferredRegion]);

  const leaveQueue = useCallback(async () => {
    const s = socketRef.current;
    if (!s || !s.connected) return;
    await new Promise<void>((resolve) => {
      s.timeout(6000).emit('queue:leave', () => resolve());
    });
    setQueueStatus(DEFAULT_QUEUE_STATUS);
  }, []);

  const startAiMatch = useCallback(async (payload: z.infer<typeof CreateAiMatchSchema>) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected to game server' };
    return new Promise<{ ok: boolean; matchId?: string; error?: string }>((resolve) => {
      s.timeout(6000).emit('match:create-ai', payload, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const sendReady = useCallback(async (matchId: string, ready = true) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.timeout(6000).emit('match:ready', { matchId, ready }, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const sendEmote = useCallback(async (matchId: string, emoteId: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string; retryAfterMs?: number }>((resolve) => {
      s.timeout(6000).emit('emote:send', { matchId, emoteId }, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const setMuteEmotes = useCallback(
    (mute: boolean) => {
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
    },
    [user],
  );

  const submitAnswer = useCallback(async (matchId: string, roundId: string, answer: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.timeout(6000).emit('answer:submit', { matchId, roundId, answer }, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const guessHangmanLetter = useCallback(
    async (matchId: string, roundId: string, letter: string) => {
      const s = socketRef.current;
      if (!s || !s.connected) return { ok: false, error: 'Not connected' };
      return new Promise<{ ok: boolean; error?: string; board?: HangmanBoardState }>((resolve) => {
        s.timeout(6000).emit('hangman:guess', { matchId, roundId, letter }, (err, res) =>
          resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
        );
      });
    },
    [],
  );

  const solveHangmanName = useCallback(async (matchId: string, roundId: string, guess: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{
      ok: boolean;
      error?: string;
      board?: HangmanBoardState;
      correct?: boolean;
    }>((resolve) => {
      s.timeout(6000).emit('hangman:solve', { matchId, roundId, guess }, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const sendRematch = useCallback(async (matchId: string, accept = true) => {
    const s = socketRef.current;
    if (!s || !s.connected) return { ok: false, error: 'Not connected' };
    return new Promise<{ ok: boolean; error?: string }>((resolve) => {
      s.timeout(6000).emit('match:rematch', { matchId, accept }, (err, res) =>
        resolve(err ? { ok: false, error: 'Server did not respond. Try again.' } : res),
      );
    });
  }, []);

  const requestReconnectSnapshot = useCallback(async (matchId?: string) => {
    const s = socketRef.current;
    if (!s || !s.connected) return null;
    return new Promise<ActiveMatchSnapshot | null>((resolve) => {
      s.timeout(6000).emit('player:reconnect', matchId ? { matchId } : {}, (err, res) => {
        if (err) return resolve(null);
        if (res.ok && res.snapshot) {
          setActiveMatch((current) =>
            current &&
            !['MATCH_COMPLETED', 'ABANDONED', 'CANCELLED'].includes(current.state) &&
            current.matchId !== res.snapshot?.matchId
              ? current
              : (res.snapshot ?? null),
          );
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
        applyDeck: (ids, muted) => {
          setEquippedEmotes(ids);
          setMuteEmotesState(muted);
        },
        leaveMatch,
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
