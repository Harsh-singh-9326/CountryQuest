import { getConfig } from '../config.js';
import { logger } from '../logger.js';
import { PostgresAdapter } from './postgres-adapter.js';
import { SqliteAdapter } from './sqlite-adapter.js';
import type { DatabaseRepository } from './types.js';

let repoInstance: DatabaseRepository | null = null;
let initPromise: Promise<DatabaseRepository> | null = null;

export async function getDb(): Promise<DatabaseRepository> {
  if (repoInstance) return repoInstance;
  if (!initPromise) {
    initPromise = (async () => {
      const cfg = getConfig();
      const adapter: DatabaseRepository = cfg.databaseUrl
        ? new PostgresAdapter(cfg.databaseUrl, cfg.dbPoolMax)
        : new SqliteAdapter(cfg.sqliteDbPath);

      await adapter.init();
      logger.info('db.initialized', {
        backend: cfg.databaseUrl ? 'postgres' : 'sqlite',
      });
      repoInstance = adapter;
      return adapter;
    })();
  }
  return initPromise;
}

export async function resetDbForTests(dbPath?: string): Promise<DatabaseRepository> {
  if (repoInstance) {
    await repoInstance.close();
    repoInstance = null;
    initPromise = null;
  }
  if (dbPath) {
    process.env.SQLITE_DB_PATH = dbPath;
  }
  return getDb();
}
