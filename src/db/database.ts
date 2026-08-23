import fs from 'fs';
import path from 'path';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { config } from '../config';
import { logger } from '../utils/logger';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// pg-mem is a devDependency used ONLY in tests.
// We load it dynamically so that the production bundle (Vercel) never
// tries to resolve a module that isn't installed.
type IMemoryDb = any;
let newDb: (() => IMemoryDb) | undefined;

function sanitizePostgresUri(uri?: string): string | undefined {
  if (!uri || !uri.startsWith('postgres')) return uri;
  try {
    const match = uri.match(/^(postgres(?:ql)?:\/\/[^:]+:)(.+)(@[^@]+)$/);
    if (match) {
      const [, prefix, rawPass, suffix] = match;
      const cleanPass = encodeURIComponent(decodeURIComponent(rawPass));
      return `${prefix}${cleanPass}${suffix}`;
    }
  } catch {
    // fallback to original
  }
  return uri;
}

export class DatabaseManager {
  private static instance: DatabaseManager | null = null;
  private pool: Pool;
  private isMemory = false;
  private memDbInstance: IMemoryDb | null = null;

  private constructor(customConnectionString?: string) {
    const rawConnStr = customConnectionString ?? config.databaseUrl;
    const connStr = sanitizePostgresUri(rawConnStr);

    if (connStr === ':memory:' || (!connStr && config.isTest)) {
      this.isMemory = true;
      logger.info('Initializing in-memory PostgreSQL engine (pg-mem) for testing');
      // Dynamically load pg-mem only in test/memory mode so production never
      // requires a devDependency that won't be installed.
      if (!newDb) {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        newDb = require('pg-mem').newDb;
      }
      const memDb = newDb!();
      
      // Register custom functions/types needed by PostgreSQL
      memDb.public.registerFunction({
        name: 'now',
        returns: memDb.public.getType('timestamp with time zone' as any),
        implementation: () => new Date().toISOString()
      });
      // pg-mem does not provide PostgreSQL advisory-lock functions. Register
      // compatible no-op signatures so the same transaction path can be
      // exercised in unit tests; real PostgreSQL provides the actual lock.
      memDb.public.registerFunction({
        name: 'hashtext',
        args: [memDb.public.getType('text' as any)],
        returns: memDb.public.getType('integer' as any),
        implementation: (value: string) => {
          let hash = 0;
          for (let i = 0; i < value.length; i++) {
            hash = ((hash << 5) - hash + value.charCodeAt(i)) | 0;
          }
          return hash;
        }
      });
      memDb.public.registerFunction({
        name: 'pg_advisory_xact_lock',
        args: [memDb.public.getType('integer' as any)],
        returns: memDb.public.getType('boolean' as any),
        implementation: () => true
      });

      this.memDbInstance = memDb;
      const pgAdapter = memDb.adapters.createPg();
      this.pool = new pgAdapter.Pool() as unknown as Pool;
    } else {
      if (!connStr) {
        logger.warn('DATABASE_URL is not set. Database operations will fail unless configured.');
      }

      // Configure SSL for remote PostgreSQL (Supabase requires SSL)
      const isRemote = connStr && (connStr.includes('supabase.co') || connStr.includes('pooler.supabase.com') || connStr.includes('sslmode=require'));
      
      this.pool = new Pool({
        connectionString: connStr || undefined,
        max: config.isProduction ? 10 : 5,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 5000,
        ssl: isRemote ? { rejectUnauthorized: false } : undefined
      });

      this.pool.on('error', (err) => {
        logger.error({ err }, 'Unexpected idle PostgreSQL client error');
      });

      logger.info({ isRemote, isProduction: config.isProduction }, 'PostgreSQL connection pool initialized');
    }
  }

  public static getInstance(customConnectionString?: string): DatabaseManager {
    if (!DatabaseManager.instance) {
      DatabaseManager.instance = new DatabaseManager(customConnectionString);
    }
    return DatabaseManager.instance;
  }

  public static async resetInstanceForTesting(customConnectionString = ':memory:'): Promise<DatabaseManager> {
    if (DatabaseManager.instance) {
      try {
        await DatabaseManager.instance.close();
      } catch {
        // ignore close error during test teardown
      }
      DatabaseManager.instance = null;
    }
    DatabaseManager.instance = new DatabaseManager(customConnectionString);
    await DatabaseManager.instance.runMigrations();
    return DatabaseManager.instance;
  }

  public getPool(): Pool {
    return this.pool;
  }

  public async query<R extends QueryResultRow = any>(
    text: string,
    params?: any[],
    client?: PoolClient
  ): Promise<QueryResult<R>> {
    if (client) {
      return client.query<R>(text, params);
    }
    return this.pool.query<R>(text, params);
  }

  public async transaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();

    if (this.isMemory && this.memDbInstance) {
      const backup = this.memDbInstance.backup();
      try {
        const result = await fn(client);
        return result;
      } catch (error) {
        backup.restore();
        throw error;
      } finally {
        client.release();
      }
    }

    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch (rollbackErr) {
        logger.error({ rollbackErr }, 'Error rolling back transaction');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  public async runMigrations(): Promise<void> {
    const schemaPath = path.resolve(__dirname, 'schema.sql');
    let schemaSql: string;

    if (fs.existsSync(schemaPath)) {
      schemaSql = fs.readFileSync(schemaPath, 'utf8');
    } else {
      // Fallback for bundled / serverless environments
      schemaSql = `
        CREATE TABLE IF NOT EXISTS signals (
          signal_id VARCHAR(32) PRIMARY KEY,
          current_aspect VARCHAR(10) NOT NULL CHECK (current_aspect IN ('RED', 'YELLOW', 'GREEN')),
          last_packet_id BIGINT NOT NULL,
          last_seen TIMESTAMPTZ NOT NULL,
          status VARCHAR(16) NOT NULL CHECK (status IN ('ONLINE', 'DEGRADED', 'OFFLINE', 'UNKNOWN')),
          last_aspect_change TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS receivers (
          receiver_id VARCHAR(32) PRIMARY KEY,
          name VARCHAR(64) NOT NULL,
          last_seen TIMESTAMPTZ NOT NULL,
          status VARCHAR(16) NOT NULL CHECK (status IN ('ONLINE', 'OFFLINE', 'UNKNOWN')),
          ip_address VARCHAR(45),
          api_key_hash VARCHAR(64),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS signal_events (
          id BIGSERIAL PRIMARY KEY,
          signal_id VARCHAR(32) NOT NULL,
          receiver_id VARCHAR(32) NOT NULL,
          packet_id BIGINT NOT NULL,
          aspect VARCHAR(10) NOT NULL,
          message_type VARCHAR(20) NOT NULL,
          raw_packet TEXT NOT NULL,
          crc_received VARCHAR(8) NOT NULL,
          crc_calculated VARCHAR(8) NOT NULL,
          is_valid BOOLEAN NOT NULL DEFAULT true,
          validation_error TEXT,
          processing_status VARCHAR(20) NOT NULL CHECK (processing_status IN ('ACCEPTED', 'DUPLICATE', 'OUT_OF_ORDER', 'REJECTED')),
          received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_events_signal_id_received ON signal_events(signal_id, received_at DESC);
        CREATE INDEX IF NOT EXISTS idx_events_receiver_id_received ON signal_events(receiver_id, received_at DESC);
        CREATE INDEX IF NOT EXISTS idx_events_message_type ON signal_events(message_type);
        CREATE INDEX IF NOT EXISTS idx_signals_status ON signals(status);
        CREATE INDEX IF NOT EXISTS idx_receivers_status ON receivers(status);
      `;
    }

    await this.pool.query(schemaSql);
    logger.info('Database schema and migrations executed successfully');
  }

  public async checkHealth(): Promise<{ connected: boolean; error?: string }> {
    try {
      const result = await this.pool.query('SELECT 1 as result');
      return { connected: result.rows[0]?.result === 1 || result.rows[0]?.result === '1' };
    } catch (err: any) {
      return { connected: false, error: err?.message || 'Database connection error' };
    }
  }

  public async close(): Promise<void> {
    try {
      await this.pool.end();
      logger.info('Database connection pool closed');
    } catch (err) {
      logger.error({ err }, 'Error closing database pool');
    }
  }
}

export const getDatabase = (): Pool => DatabaseManager.getInstance().getPool();
