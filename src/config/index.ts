import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(10000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().default('0.0.0.0'),

  // PostgreSQL connection string (Supabase Managed PostgreSQL)
  DATABASE_URL: z.string().optional().default(''),

  // Separate keys for Transmitter (writes/ingest) and Receiver (reads/queries)
  TRANSMITTER_API_KEY: z.string().optional().default(''),
  // Backward compatibility alias for TRANSMITTER_API_KEY
  INGEST_API_KEY: z.string().optional().default(''),

  RECEIVER_API_KEY: z.string().optional().default(''),

  // Sequence reset / reboot detection threshold
  SEQUENCE_RESET_THRESHOLD: z.coerce.number().default(20),

  SIGNAL_TIMEOUT_SECONDS: z.coerce.number().default(60),
  RECEIVER_TIMEOUT_SECONDS: z.coerce.number().default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().default(1000),
  CORS_ORIGIN: z.string().default('*'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info')
});

const parsedEnv = envSchema.safeParse(process.env);

// ── IMPORTANT: Do NOT call process.exit() here. ──────────────────────────────
// This module is evaluated at import time in Vercel serverless functions.
// Calling process.exit() during module load crashes the function before any
// request handler can respond. Instead we export a configError string and let
// the application handle it gracefully (e.g. return HTTP 503).
// ─────────────────────────────────────────────────────────────────────────────

let configError: string | null = null;

if (!parsedEnv.success) {
  configError = `Invalid environment variables: ${JSON.stringify(parsedEnv.error.format())}`;
  console.error('❌ [CONFIG ERROR]', configError);
}

const data = parsedEnv.success ? parsedEnv.data : envSchema.parse({
  // Provide safe defaults so the rest of the module can export something
  // even if validation failed; the app will refuse requests via configError.
  PORT: 3000,
  NODE_ENV: 'production',
  HOST: '0.0.0.0',
  DATABASE_URL: '',
  TRANSMITTER_API_KEY: '',
  INGEST_API_KEY: '',
  RECEIVER_API_KEY: '',
  SEQUENCE_RESET_THRESHOLD: 20,
  SIGNAL_TIMEOUT_SECONDS: 60,
  RECEIVER_TIMEOUT_SECONDS: 120,
  RATE_LIMIT_WINDOW_MS: 60000,
  RATE_LIMIT_MAX_REQUESTS: 1000,
  CORS_ORIGIN: '*',
  LOG_LEVEL: 'info'
});

const resolvedTransmitterKey = data.TRANSMITTER_API_KEY || data.INGEST_API_KEY || '';

// In production, warn about missing critical variables (but do NOT exit —
// let the HTTP layer return 503 so the function stays alive and debuggable).
if (data.NODE_ENV === 'production') {
  if (!resolvedTransmitterKey.trim()) {
    const msg =
      '[FATAL CONFIG] Production deployment requires TRANSMITTER_API_KEY. ' +
      'Generate one with: openssl rand -hex 32, then add it to the Render Environment Variables dashboard.';
    console.error('\n❌', msg, '\n');
    if (!configError) configError = msg;
  }
  if (!data.DATABASE_URL.trim()) {
    const msg =
      '[FATAL CONFIG] Production deployment requires DATABASE_URL. ' +
      'Obtain your Supabase connection string from Supabase Dashboard > Project Settings > Database, then set it in the Render Environment Variables dashboard.';
    console.error('\n❌', msg, '\n');
    if (!configError) configError = msg;
  }
}

export const config = {
  port: data.PORT,
  nodeEnv: data.NODE_ENV,
  host: data.HOST,
  databaseUrl: data.DATABASE_URL,
  transmitterApiKey: resolvedTransmitterKey,
  receiverApiKey: data.RECEIVER_API_KEY,
  sequenceResetThreshold: data.SEQUENCE_RESET_THRESHOLD,
  signalTimeoutSeconds: data.SIGNAL_TIMEOUT_SECONDS,
  receiverTimeoutSeconds: data.RECEIVER_TIMEOUT_SECONDS,
  rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
  rateLimitMaxRequests: data.RATE_LIMIT_MAX_REQUESTS,
  corsOrigin: data.CORS_ORIGIN,
  logLevel: data.LOG_LEVEL,
  isProduction: data.NODE_ENV === 'production',
  isTest: data.NODE_ENV === 'test',
  /** Non-null when the environment is misconfigured. The app uses this to refuse requests with HTTP 503. */
  configError
};
