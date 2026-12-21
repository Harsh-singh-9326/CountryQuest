type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'security';

const REDACT_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'accesstoken',
  'secret',
  'service_role',
  'supabaseservicerolekey',
  'authorization',
  'cookie',
]);

function sanitizeMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => sanitizeMeta(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeMeta(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function logEvent(
  level: LogLevel,
  event: string,
  meta?: Record<string, unknown>
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ? (sanitizeMeta(meta) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(payload);
  if (level === 'error' || level === 'security') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (event: string, meta?: Record<string, unknown>) => logEvent('debug', event, meta),
  info: (event: string, meta?: Record<string, unknown>) => logEvent('info', event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => logEvent('warn', event, meta),
  error: (event: string, meta?: Record<string, unknown>) => logEvent('error', event, meta),
  security: (event: string, meta?: Record<string, unknown>) => logEvent('security', event, meta),
};
