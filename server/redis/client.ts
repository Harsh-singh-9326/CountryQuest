import Redis from 'ioredis';
import { getConfig } from '../config.js';
import { logger } from '../logger.js';

export interface RedisClients {
  pubClient: Redis;
  subClient: Redis;
  commandClient: Redis;
}

let cachedClients: RedisClients | null = null;

export async function getRedisClients(): Promise<RedisClients | null> {
  if (cachedClients) return cachedClients;
  const cfg = getConfig();
  if (!cfg.redisUrl) {
    return null;
  }

  try {
    const pubClient = new Redis(cfg.redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: true,
    });
    const subClient = pubClient.duplicate();
    const commandClient = pubClient.duplicate();

    pubClient.on('error', (err) => logger.error('redis.pub_error', { error: err.message }));
    subClient.on('error', (err) => logger.error('redis.sub_error', { error: err.message }));
    commandClient.on('error', (err) => logger.error('redis.cmd_error', { error: err.message }));

    await Promise.all([
      pubClient.connect(),
      subClient.connect(),
      commandClient.connect(),
    ]);

    cachedClients = { pubClient, subClient, commandClient };
    logger.info('redis.connected');
    return cachedClients;
  } catch (err) {
    logger.warn('redis.connection_failed_fallback_local', {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function closeRedisClients(): Promise<void> {
  if (!cachedClients) return;
  await Promise.allSettled([
    cachedClients.pubClient.quit(),
    cachedClients.subClient.quit(),
    cachedClients.commandClient.quit(),
  ]);
  cachedClients = null;
}
