import { createApp } from './app';
import { config } from './config';
import { DatabaseManager } from './db/database';
import { logger } from './utils/logger';

async function bootstrap() {
  try {
    // 1. Initialize Database & run schema migrations
    const dbManager = DatabaseManager.getInstance();
    if (config.databaseUrl) {
      try {
        await dbManager.runMigrations();
      } catch (migrationErr) {
        logger.warn({ err: migrationErr }, 'Schema migration warning (tables may already exist)');
      }
    }

    // 2. Create Express App
    const app = createApp();

    // 3. Start Listening
    const server = app.listen(config.port, config.host, () => {
      logger.info(
        {
          port: config.port,
          host: config.host,
          env: config.nodeEnv
        },
        `🚀 FogSafe Railway Backend listening at http://${config.host}:${config.port}`
      );
    });

    // 4. Graceful Shutdown
    const shutdown = async (signal: string) => {
      logger.info({ signal }, 'Graceful shutdown initiated');
      server.close(async () => {
        logger.info('HTTP server closed');
        try {
          await DatabaseManager.getInstance().close();
        } catch (e) {
          logger.error({ err: e }, 'Error closing DB during shutdown');
        }
        process.exit(0);
      });

      // Force exit if shutdown takes too long
      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 5000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    logger.fatal({ err }, 'Failed to bootstrap FogSafe server');
    process.exit(1);
  }
}

bootstrap();
