import './env.js';
import { getDb } from '../server/db/index.js';
import { logger } from '../server/logger.js';

async function main() {
  const db = await getDb();
  const ok = await db.healthCheck();
  if (!ok) {
    throw new Error('Database health check failed after migration');
  }
  logger.info('db.migration_complete', {
    mode: process.env.DATABASE_URL ? 'postgres' : 'sqlite',
  });
  await db.close();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
