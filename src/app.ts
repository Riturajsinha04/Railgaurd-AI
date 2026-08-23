import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { config } from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import v1Routes from './routes';
import { logger } from './utils/logger';

export function createApp(): Express {
  const app = express();

  // Guard: if the environment is misconfigured, return 503 on every request
  // instead of crashing the serverless function with process.exit().
  if (config.configError) {
    app.use((_req: Request, res: Response) => {
      res.status(503).json({
        success: false,
        error: {
          code: 'MISCONFIGURED',
          message: 'Server is not configured correctly. Check environment variables.',
          detail: config.configError
        }
      });
    });
    return app;
  }

  // 1. Security Headers
  app.use(helmet());

  // 2. CORS
  app.use(
    cors({
      origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(','),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Receiver-Id']
    })
  );

  // 3. Request Logging
  if (!config.isTest) {
    app.use(
      pinoHttp({
        logger,
        autoLogging: {
          ignore: (req) => req.url === '/api/v1/health'
        }
      })
    );
  }

  // 4. Rate Limiting
  app.use('/api/', apiRateLimiter);

  // 5. Body Parsing with Size Limit
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // 6. Base Root Info Endpoint
  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'FogSafe Railway Signal Communication API',
      version: '1.0.0',
      description: 'Production backend for railway signal packet ingestion, validation, and real-time monitoring',
      docs: '/api/v1/health',
      endpoints: {
        ingest: 'POST /api/v1/ingest/packet',
        signals: 'GET /api/v1/signals',
        signalById: 'GET /api/v1/signals/:signalId',
        signalEvents: 'GET /api/v1/signals/:signalId/events',
        signalStatus: 'GET /api/v1/signals/:signalId/status',
        receivers: 'GET /api/v1/receivers',
        receiverById: 'GET /api/v1/receivers/:receiverId',
        receiverStatus: 'GET /api/v1/receivers/:receiverId/status',
        health: 'GET /api/v1/health'
      }
    });
  });

  // 7. Mount Versioned API Routes
  app.use('/api/v1', v1Routes);

  // 8. 404 Handler
  app.use(notFoundHandler);

  // 9. Centralized Error Handler
  app.use(errorHandler);

  return app;
}
