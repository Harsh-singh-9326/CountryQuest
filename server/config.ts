import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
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
  if (cachedFallbackSecret) {
    return cachedFallbackSecret;
  }

  // Persist an auto-generated random secret in data/.session-secret (or os.tmpdir on
  // read-only serverless filesystems) so processes share a key when SESSION_SECRET is unset.
  const candidates = [
    path.resolve(process.cwd(), 'data', '.session-secret'),
    path.join(os.tmpdir(), 'country-clash-session-secret'),
  ];

  for (const secretFile of candidates) {
    try {
      if (fs.existsSync(secretFile)) {
        const stored = fs.readFileSync(secretFile, 'utf8').trim();
        if (stored.length >= 32) {
          cachedFallbackSecret = stored;
          return stored;
        }
      }
      fs.mkdirSync(path.dirname(secretFile), { recursive: true });
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFile, generated, { mode: 0o600, flag: 'wx' });
      cachedFallbackSecret = generated;
      return generated;
    } catch {
      try {
        if (fs.existsSync(secretFile)) {
          const stored = fs.readFileSync(secretFile, 'utf8').trim();
          if (stored.length >= 32) {
            cachedFallbackSecret = stored;
            return stored;
          }
        }
      } catch {
        // Try next writable location
      }
    }
  }

  cachedFallbackSecret = crypto.randomBytes(32).toString('hex');
  return cachedFallbackSecret;
}

function resolveDefaultSqlitePath(): string {
  const configured = process.env.SQLITE_DB_PATH?.trim();
  if (configured) {
    return path.resolve(process.cwd(), configured);
  }
  const localDataDir = path.resolve(process.cwd(), 'data');
  try {
    fs.accessSync(localDataDir, fs.constants.W_OK);
    return path.join(localDataDir, 'country-clash.sqlite');
  } catch {
    return path.join(os.tmpdir(), 'country-clash.sqlite');
  }
}

export function getConfig(): AppConfig {
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || null;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || null;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;
  const requestedAuth = process.env.AUTH_PROVIDER?.trim().toLowerCase();
  const authProvider: 'local' | 'supabase' =
    requestedAuth === 'supabase' && supabaseUrl && supabaseServiceRoleKey ? 'supabase' : 'local';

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
    gameServerUrl: process.env.NEXT_PUBLIC_GAME_SERVER_URL?.trim() || 'http://localhost:3101',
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
    sqliteDbPath: resolveDefaultSqlitePath(),
    redisUrl: process.env.REDIS_URL?.trim() || null,
    socketMaxHttpBufferSize: Number(process.env.SOCKET_MAX_HTTP_BUFFER_SIZE || 16384),
    rateLimitWindowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000),
    rateLimitMaxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 120),
    logLevel: process.env.LOG_LEVEL?.trim() || 'info',
  };
}
