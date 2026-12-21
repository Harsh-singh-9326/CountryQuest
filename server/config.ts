import crypto from 'node:crypto';
import path from 'node:path';

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  webPort: number;
  gameServerPort: number;
  appUrl: string;
  gameServerUrl: string;
  corsOrigins: string[];
  authProvider: 'local' | 'supabase';
  sessionSecret: string;
  supabaseUrl: string | null;
  supabaseAnonKey: string | null;
  supabaseServiceRoleKey: string | null;
  databaseUrl: string | null;
  dbPoolMax: number;
  sqliteDbPath: string;
  redisUrl: string | null;
  socketMaxHttpBufferSize: number;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  logLevel: string;
}

let cachedFallbackSecret: string | null = null;

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 32 && !configured.startsWith('replace-with-')) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production' && !configured) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters in production');
  }
  if (!cachedFallbackSecret) {
    // Deterministic dev secret per workspace path if unset in local dev, so Next.js and Game Server share the same signing key across processes!
    cachedFallbackSecret = crypto
      .createHash('sha256')
      .update(`country-clash-dev-secret:${process.cwd()}`)
      .digest('hex');
  }
  return cachedFallbackSecret;
}

export function getConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  const requestedAuth = process.env.AUTH_PROVIDER?.trim().toLowerCase();
  const authProvider: 'local' | 'supabase' =
    requestedAuth === 'supabase' && supabaseUrl && supabaseServiceRoleKey
      ? 'supabase'
      : 'local';

  const corsRaw =
    process.env.CORS_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'http://localhost:3100';

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    webPort: Number(process.env.WEB_PORT || 3100),
    gameServerPort: Number(process.env.GAME_SERVER_PORT || 3101),
    appUrl: process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3100',
    gameServerUrl:
      process.env.NEXT_PUBLIC_GAME_SERVER_URL?.trim() || 'http://localhost:3101',
    corsOrigins: corsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    authProvider,
    sessionSecret: resolveSessionSecret(),
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    databaseUrl: process.env.DATABASE_URL?.trim() || null,
    dbPoolMax: Number(process.env.DB_POOL_MAX || 20),
    sqliteDbPath: path.resolve(
      process.cwd(),
      process.env.SQLITE_DB_PATH?.trim() || './data/country-clash.sqlite'
    ),
    redisUrl: process.env.REDIS_URL?.trim() || null,
    socketMaxHttpBufferSize: Number(process.env.SOCKET_MAX_HTTP_BUFFER_SIZE || 16384),
    rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120),
    logLevel: process.env.LOG_LEVEL?.trim() || 'info',
  };
}
