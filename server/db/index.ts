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
      if (cfg.databaseUrl) {
        const pg = new PostgresAdapter(cfg.databaseUrl, cfg.dbPoolMax);
        await pg.init();
        logger.info('db.initialized', { backend: 'postgres' });
        repoInstance = pg;
        return pg;
      }

      const sqlite = new SqliteAdapter(cfg.sqliteDbPath);
      await sqlite.init();
      logger.info('db.initialized', { backend: 'sqlite' });
      repoInstance = sqlite;
      return sqlite;
    })().catch((error) => {
      initPromise = null;
      throw error;
    });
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
    process.env.DATABASE_URL = '';
    process.env.REDIS_URL = '';
    process.env.SQLITE_DB_PATH = dbPath;
  }
  return getDb();
}
