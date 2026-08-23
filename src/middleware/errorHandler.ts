import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { PacketValidationError } from '../services/packetValidator';
import { logger } from '../utils/logger';

export function errorHandler(
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Handle PacketValidationError
  if (err instanceof PacketValidationError) {
    res.status(400).json({
      success: false,
      error: {
        code: err.code || 'INVALID_PACKET',
        message: err.message
      }
    });
    return;
  }

  // Handle Zod validation errors
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload or parameters',
        details: err.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message
        }))
      }
    });
    return;
  }

  // Handle JSON parse errors
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON payload'
      }
    });
    return;
  }

  // General internal server error
  logger.error(
    {
      err: {
        message: err.message,
        stack: err.stack,
        name: err.name
      },
      url: req.originalUrl,
      method: req.method,
      ip: req.ip
    },
    'Unhandled server error'
  );

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected internal error occurred'
    }
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `The requested endpoint ${req.method} ${req.originalUrl} does not exist`
    }
  });
}
