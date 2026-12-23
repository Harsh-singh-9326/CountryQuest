import crypto from 'node:crypto';
import http from 'node:http';
import { Server, type Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import {
  GAME_MODES,
  MATCHMAKING_TICK_MS,
  PLAY_ONLINE_BOT_FALLBACK_MS,
} from '../src/shared/constants.js';
import {
  AnswerSubmitSchema,
  CreateAiMatchSchema,
  EmoteSendSchema,
  HangmanGuessSchema,
  HangmanSolveSchema,
  MatchReadySchema,
  MatchRematchSchema,
  PlayerReconnectSchema,
  QueueJoinSchema,
  type ClientToServerEvents,
  type ServerToClientEvents,
} from '../src/shared/events.js';
import {
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifyAuthToken,
  type SessionUser,
} from './auth/session.js';
import { BotMatchService } from './bots/bot-match-service.js';
import { generateRandomBotIdentity } from './bots/bot-identities.js';
import { getConfig } from './config.js';
import { getDb } from './db/index.js';
import { MatchManager } from './game/match-manager.js';
import { logger } from './logger.js';
import { MatchmakingQueue } from './matchmaking/queue.js';
import { closeRedisClients, getRedisClients } from './redis/client.js';
import { SlidingWindowRateLimiter } from './security/rate-limiter.js';

export interface GameServerRuntime {
  httpServer: http.Server;
  io: Server<ClientToServerEvents, ServerToClientEvents>;
  queue: MatchmakingQueue;
  matchManager: MatchManager;
  stop: () => Promise<void>;
}

interface AuthedSocket extends Socket<ClientToServerEvents, ServerToClientEvents> {
  data: {
    user: SessionUser;
  };
}

export async function createGameServer(): Promise<GameServerRuntime> {
  const cfg = getConfig();
  const db = await getDb();
  const redisClients = await getRedisClients();
  const rateLimiter = new SlidingWindowRateLimiter();

  const httpServer = http.createServer(async (req, res) => {
    if (req.url === '/health' || req.url === '/api/health') {
      const dbOk = await db.healthCheck();
      const status = dbOk ? 200 : 503;
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: dbOk,
          service: 'country-clash-game-server',
          db: dbOk ? 'ok' : 'error',
          redis: redisClients ? 'connected' : 'standalone',
          connectedUsers: io.engine.clientsCount,
          queueSize: queue.size,
          activeMatches: matchManager.getActiveMatchCount(),
          timestamp: new Date().toISOString(),
        }),
      );
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  });

  const explicitCorsConfigured = Boolean(process.env.CORS_ORIGIN?.trim());

  const allowedOrigin = (origin?: string) =>
    !origin ||
    cfg.corsOrigins.includes(origin) ||
    (!explicitCorsConfigured && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) ||
    (!cfg.isProduction && !explicitCorsConfigured && /^https?:\/\/[^/]+:(3100|3110)$/.test(origin));
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, allowedOrigin(origin)),
      credentials: true,
    },
    allowRequest: (req, callback) => callback(null, allowedOrigin(req.headers.origin)),
    maxHttpBufferSize: cfg.socketMaxHttpBufferSize,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  if (redisClients) {
    io.adapter(createAdapter(redisClients.pubClient, redisClients.subClient));
    logger.info('socketio.redis_adapter_enabled');
  }

  const queue = new MatchmakingQueue(redisClients?.commandClient ?? null);
  const matchManager = new MatchManager(io, redisClients?.commandClient ?? null);
  const botMatchService = new BotMatchService(matchManager);

  // WebSocket Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const authToken =
        typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : undefined;
      const cookies = parseCookieHeader(socket.handshake.headers.cookie);
      const cookieToken = cookies[SESSION_COOKIE_NAME];
      const token = authToken || cookieToken;

      if (!token) {
        logger.security('ws_auth_missing', { ip: socket.handshake.address });
        return next(new Error('Authentication required'));
      }

      const user = await verifyAuthToken(token);
      if (!user) {
        logger.security('ws_auth_invalid', { ip: socket.handshake.address });
        return next(new Error('Invalid or expired session token'));
      }

      (socket as AuthedSocket).data.user = user;
      next();
    } catch (err) {
      logger.error('ws_auth_error', {
        error: err instanceof Error ? err.message : String(err),
      });
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', async (rawSocket) => {
    const socket = rawSocket as AuthedSocket;
    const user = socket.data.user;
    await socket.join(`user:${user.id}`);

    logger.info('ws.connected', { userId: user.id, socketId: socket.id });

    // Automatic reconnection restoration if player has an active match
    const existingMatchId = matchManager.getActiveMatchIdForPlayer(user.id);
    if (existingMatchId) {
      const snap = await matchManager.handlePlayerReconnect(user.id, existingMatchId);
      if (snap) {
        socket.emit('player:reconnect', {
          matchId: existingMatchId,
          playerId: user.id,
          username: user.username,
          snapshot: snap,
        });
      }
    }

    const checkRate = (action: string, maxPerMin = 90): boolean => {
      const allowed = rateLimiter.consume(`${user.id}:${action}`, maxPerMin, 60_000);
      if (!allowed) {
        logger.security('ws_rate_limited', { userId: user.id, action });
        socket.emit('error:event', {
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please slow down.',
        });
      }
      return allowed;
    };

    // Socket.IO clients may omit acknowledgements. Ignore malformed callbacks.
    socket.use((packet, next) => {
      const callbackIndex = packet[0] === 'queue:leave' ? 1 : 2;
      if (packet.length > callbackIndex && typeof packet[callbackIndex] !== 'function') return;
      next();
    });
    socket.on('queue:join', async (rawPayload, ack) => {
      if (!checkRate('queue', 20)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = QueueJoinSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid queue payload' });
      }

      if (matchManager.getActiveMatchIdForPlayer(user.id)) {
        return ack?.({
          ok: false,
          error: 'You are already in an active match',
        });
      }
      if (queue.has(user.id)) {
        return ack?.({
          ok: false,
          error: 'You are already in the matchmaking queue',
        });
      }

      const summary = await db.getPlayerSummary(user.id);
      if (!socket.connected) return;
      if (!summary) {
        return ack?.({ ok: false, error: 'Player profile not found' });
      }

      queue.enqueue({
        playerId: user.id,
        username: summary.username,
        rating: summary.rating,
        joinedAt: Date.now(),
        preferredRegion: parsed.data.preferredRegion,
      });

      socket.emit('queue:status', {
        inQueue: true,
        waitTimeMs: 0,
        currentRatingRange: MatchmakingQueue.computeAllowedRange(0),
        queueSize: queue.size,
        statusText: 'Searching for an opponent near your rating...',
      });

      ack?.({ ok: true });
      await runMatchmakingTick();
    });

    socket.on('queue:leave', (ack) => {
      const removed = queue.remove(user.id);
      socket.emit('queue:status', {
        inQueue: false,
        waitTimeMs: 0,
        currentRatingRange: 0,
        queueSize: queue.size,
        statusText: 'Left matchmaking queue',
      });
      ack?.({ ok: removed });
    });

    socket.on('match:create-ai', async (rawPayload, ack) => {
      if (!checkRate('create_ai', 20)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = CreateAiMatchSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        return ack?.({
          ok: false,
          error: parsed.error.issues[0]?.message ?? 'Invalid AI battle configuration',
        });
      }
      if (matchManager.getActiveMatchIdForPlayer(user.id)) {
        return ack?.({ ok: false, error: 'You are already in an active match' });
      }
      if (queue.has(user.id)) {
        queue.remove(user.id);
      }

      try {
        const result = await botMatchService.startAiBattle({
          humanPlayerId: user.id,
          botId: parsed.data.botId,
          randomizeBot: parsed.data.randomizeBot,
          difficulty: parsed.data.difficulty,
          countrySelectionMode: parsed.data.countrySelectionMode,
          preferredCountryIso3: parsed.data.preferredCountryIso3,
          botCountryIso3: parsed.data.botCountryIso3,
          mode: parsed.data.mode,
        });
        ack?.({ ok: true, matchId: result.matchId });
      } catch (err) {
        ack?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to start AI match',
        });
      }
    });

    socket.on('match:leave', async (raw, ack) => {
      const parsed = PlayerReconnectSchema.safeParse(raw);
      if (!parsed.success || !parsed.data.matchId)
        return ack?.({ ok: false, error: 'Invalid match' });
      ack?.(await matchManager.leave(user.id, parsed.data.matchId));
    });

    socket.on('match:ready', async (rawPayload, ack) => {
      if (!checkRate('ready', 30)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = MatchReadySchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid ready payload' });
      }
      const res = await matchManager.handlePlayerReady(
        user.id,
        parsed.data.matchId,
        parsed.data.ready,
      );
      ack?.(res);
    });

    socket.on('answer:submit', async (rawPayload, ack) => {
      if (!checkRate('answer', 40)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = AnswerSubmitSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid answer payload' });
      }
      const res = await matchManager.handleAnswerSubmit(
        user.id,
        parsed.data.matchId,
        parsed.data.roundId,
        parsed.data.answer,
      );
      ack?.(res);
    });

    socket.on('hangman:guess', async (rawPayload, ack) => {
      if (!checkRate('hangman_guess', 90)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = HangmanGuessSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid letter guess' });
      }
      const res = await matchManager.handleHangmanGuess(
        user.id,
        parsed.data.matchId,
        parsed.data.roundId,
        parsed.data.letter,
      );
      ack?.(res);
    });

    socket.on('hangman:solve', async (rawPayload, ack) => {
      if (!checkRate('hangman_solve', 30)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = HangmanSolveSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid country name guess' });
      }
      const res = await matchManager.handleHangmanSolve(
        user.id,
        parsed.data.matchId,
        parsed.data.roundId,
        parsed.data.guess,
      );
      ack?.(res);
    });

    socket.on('match:rematch', async (rawPayload, ack) => {
      if (!checkRate('rematch', 20)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = MatchRematchSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid rematch payload' });
      }
      const res = await matchManager.handleRematch(
        user.id,
        parsed.data.matchId,
        parsed.data.accept,
      );
      ack?.(res);
    });

    socket.on('player:reconnect', async (rawPayload, ack) => {
      if (!checkRate('reconnect', 30)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = PlayerReconnectSchema.safeParse(rawPayload ?? {});
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid reconnect payload' });
      }
      const snapshot = await matchManager.handlePlayerReconnect(user.id, parsed.data.matchId);
      ack?.({ ok: Boolean(snapshot), snapshot });
    });

    socket.on('emote:send', async (rawPayload, ack) => {
      if (!checkRate('emote', 40)) return ack?.({ ok: false, error: 'Rate limited' });
      const parsed = EmoteSendSchema.safeParse(rawPayload);
      if (!parsed.success) {
        return ack?.({ ok: false, error: 'Invalid emote payload' });
      }
      const res = await matchManager.handleEmoteSend(
        user.id,
        parsed.data.matchId,
        parsed.data.emoteId,
      );
      ack?.(res);
    });

    socket.on('disconnect', async () => {
      logger.info('ws.disconnected', { userId: user.id, socketId: socket.id });
      const remaining = await io.in(`user:${user.id}`).fetchSockets();
      if (remaining.length === 0) {
        queue.remove(user.id);
      }
      await matchManager.handlePlayerDisconnect(user.id);
    });
  });

  let matchmakingLock = false;
  async function runMatchmakingTick(): Promise<void> {
    if (matchmakingLock) return;
    matchmakingLock = true;
    try {
      const now = Date.now();
      const pairs = queue.findMatches(now);
      for (const pair of pairs) {
        try {
          await matchManager.createMatch(pair.player1.playerId, pair.player2.playerId);
        } catch (err) {
          logger.error('matchmaking.pair_creation_failed', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // If no real opponent is found within PLAY_ONLINE_BOT_FALLBACK_MS, match with an
      // automated challenger acting seamlessly as a live online player.
      for (const entry of queue.getAll()) {
        if (now - entry.joinedAt < PLAY_ONLINE_BOT_FALLBACK_MS) continue;
        if (matchManager.getActiveMatchIdForPlayer(entry.playerId)) {
          queue.remove(entry.playerId);
          continue;
        }
        queue.remove(entry.playerId);
        const difficulty =
          entry.rating >= 1450
            ? 'hard'
            : entry.rating >= 1150
              ? 'medium'
              : entry.rating >= 950
                ? 'medium'
                : 'easy';
        const bot = generateRandomBotIdentity({
          difficulty,
          useProceduralName: true,
          countrySelectionMode: 'random',
          excludeCountryIso3s: ['PRK', 'CHN'],
        });
        const mode = GAME_MODES[crypto.randomInt(0, GAME_MODES.length)];
        try {
          await matchManager.createDisguisedOnlineMatch({
            humanPlayerId: entry.playerId,
            bot,
            mode,
          });
        } catch (err) {
          logger.error('matchmaking.online_fallback_failed', {
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      // Broadcast live queue status to remaining waiting players
      for (const entry of queue.getAll()) {
        const waitTimeMs = now - entry.joinedAt;
        const currentRatingRange = MatchmakingQueue.computeAllowedRange(waitTimeMs);
        const statusText = `Searching within ±${currentRatingRange} Elo...`;

        io.to(`user:${entry.playerId}`).emit('queue:status', {
          inQueue: true,
          waitTimeMs,
          currentRatingRange,
          queueSize: queue.size,
          statusText,
        });
      }
    } finally {
      matchmakingLock = false;
    }
  }

  const tickTimer = setInterval(() => {
    void runMatchmakingTick();
  }, MATCHMAKING_TICK_MS);

  const cleanupTimer = setInterval(() => {
    rateLimiter.cleanup();
  }, 60_000);

  return {
    httpServer,
    io,
    queue,
    matchManager,
    stop: async () => {
      clearInterval(tickTimer);
      clearInterval(cleanupTimer);
      matchManager.shutdown();
      await io.close();
      matchManager.shutdown();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
      await closeRedisClients();
    },
  };
}

// Run standalone if invoked directly as main entrypoint
const isMain =
  process.argv[1]?.endsWith('server/index.ts') || process.argv[1]?.endsWith('server/index.js');

if (isMain) {
  const cfg = getConfig();
  createGameServer()
    .then(({ httpServer, stop }) => {
      httpServer.listen(cfg.gameServerPort, () => {
        logger.info('game_server.listening', {
          port: cfg.gameServerPort,
          authProvider: cfg.authProvider,
        });
      });

      const shutdown = async () => {
        logger.info('game_server.shutting_down');
        await stop();
        process.exit(0);
      };
      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
    })
    .catch((err) => {
      logger.error('game_server.startup_failed', {
        error: err instanceof Error ? err.message : String(err),
      });
      process.exit(1);
    });
}
