import { config } from '../config';
import { DatabaseManager } from './database';
import { logger } from '../utils/logger';

async function runStandaloneMigration() {
  if (!config.databaseUrl) {
    console.error('\n❌ [ERROR] DATABASE_URL is not set in your environment variables.');
    console.error('👉 Please set DATABASE_URL with your Supabase PostgreSQL connection string.\n');
    process.exit(1);
  }

  logger.info('Starting FogSafe PostgreSQL schema migration on Supabase...');
  const dbManager = DatabaseManager.getInstance();

  try {
    await dbManager.runMigrations();
    console.log('\n✅ [SUCCESS] FogSafe PostgreSQL schema and indexes applied successfully to Supabase!\n');
    await dbManager.close();
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Migration failed');
    console.error('\n❌ [FAILED] Migration error:', err);
    await dbManager.close();
    process.exit(1);
  }
}

runStandaloneMigration();
