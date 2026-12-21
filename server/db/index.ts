import path from 'node:path';
import { getConfig } from '../config.js';
import { logger } from '../logger.js';
import { JsonFileAdapter } from './json-adapter.js';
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

      try {
        const sqlite = new SqliteAdapter(cfg.sqliteDbPath);
        await sqlite.init();
        logger.info('db.initialized', { backend: 'sqlite' });
        repoInstance = sqlite;
        return sqlite;
      } catch (err) {
        logger.warn('db.sqlite_unavailable_using_json_store', {
          error: err instanceof Error ? err.message : String(err),
        });
        const json = new JsonFileAdapter(
          path.resolve(path.dirname(cfg.sqliteDbPath), 'country-clash.json')
        );
        await json.init();
        repoInstance = json;
        return json;
      }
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
